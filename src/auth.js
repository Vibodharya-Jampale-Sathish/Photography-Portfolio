const enc = new TextEncoder();
const WEEK = 60 * 60 * 24 * 7;
const WINDOW = 15 * 60;
const MAX_FAILS = 8;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

// Compare without leaking how many characters matched.
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const configured = (env) => Boolean(env.ADMIN_PASSWORD && env.SESSION_SECRET);

// Changing either secret signs every existing session out.
const sign = (env, expires) => hmac(env.SESSION_SECRET + env.ADMIN_PASSWORD, `session:${expires}`);

const cookieName = (url) => (url.protocol === 'https:' ? '__Host-session' : 'session');

function cookie(url, value, maxAge) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${cookieName(url)}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export async function signedIn(request, env) {
  if (!configured(env)) return false;
  const name = cookieName(new URL(request.url));
  const found = (request.headers.get('Cookie') || '').split(/;\s*/).find((c) => c.startsWith(name + '='));
  if (!found) return false;
  const [expires, signature] = found.slice(name.length + 1).split('.');
  if (!signature || !(Number(expires) > Date.now() / 1000)) return false;
  return same(signature, await sign(env, expires));
}

export async function logIn(request, env) {
  const url = new URL(request.url);
  if (!configured(env)) return Response.json({ error: 'Admin password is not set up yet.' }, { status: 503 });

  const now = Math.floor(Date.now() / 1000);
  const ip = await hmac(env.SESSION_SECRET, request.headers.get('CF-Connecting-IP') || 'local');
  await env.DB.prepare('DELETE FROM login_attempts WHERE at < ?').bind(now - WINDOW).run();
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ?').bind(ip).first();
  if (n >= MAX_FAILS) return Response.json({ error: 'Too many tries. Wait 15 minutes.' }, { status: 429 });

  const body = await request.json().catch(() => ({}));
  const [given, real] = await Promise.all([
    hmac(env.SESSION_SECRET, String(body?.password ?? '')),
    hmac(env.SESSION_SECRET, env.ADMIN_PASSWORD),
  ]);
  if (!same(given, real)) {
    await env.DB.prepare('INSERT INTO login_attempts (ip, at) VALUES (?, ?)').bind(ip, now).run();
    return Response.json({ error: 'That password is not right.' }, { status: 401 });
  }

  const expires = now + WEEK;
  return Response.json({ ok: true }, {
    headers: { 'Set-Cookie': cookie(url, `${expires}.${await sign(env, String(expires))}`, WEEK) },
  });
}

export function logOut(request) {
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie(new URL(request.url), '', 0) } });
}
