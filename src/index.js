import { signedIn, logIn, logOut } from './auth.js';
import { getSettings, getPhotos, SETTING_FIELDS } from './data.js';
import * as pages from './pages.js';
import { putImage, getImage, deleteImage } from './cloudinary.js';

const MAX_FILE = 8 * 1024 * 1024;
const PHOTO_TEXT = { title: 120, series: 40, place: 80, year: 10, alt: 300, device: 80 };
const CSP = "default-src 'self'; img-src 'self' blob: data:; style-src 'self'; style-src-attr 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

const secure = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': CSP,
  'Strict-Transport-Security': 'max-age=31536000',
};

const html = (body, status = 200, extra = {}) =>
  new Response(body, { status, headers: { ...secure, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...extra } });
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error, status = 400) => json({ error }, status);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path.startsWith('/api/')) return await api(request, env, path);
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
      if (path.startsWith('/media/')) return await media(env, path.slice(7));

      const settings = await getSettings(env);
      if (path === '/') {
        const photos = await getPhotos(env);
        return html(pages.home({ settings, photos, series: url.searchParams.get('series') || '', origin: url.origin }));
      }
      if (path === '/about') {
        // Hidden photographs can still be chosen for this page.
        return html(pages.about({ settings, photos: await getPhotos(env, { includeHidden: true }), origin: url.origin }));
      }
      if (path === '/admin') return html(pages.admin({ settings }), 200, { 'X-Robots-Tag': 'noindex' });
      return html(pages.notFound({ settings }), 404);
    } catch (error) {
      console.error(error);
      return path.startsWith('/api/') ? fail('Something went wrong. Try again.', 500) : new Response('Something went wrong.', { status: 500 });
    }
  },
};

async function media(env, key) {
  if (!/^[a-f0-9-]{36}-(sm|lg)\.(webp|jpg)$/.test(key)) return new Response('Not found', { status: 404 });
  const image = await getImage(env, key);
  if (!image.ok) return new Response('Not found', { status: 404 });
  return new Response(image.body, {
    headers: {
      // Cloudinary may deliver a re-compressed copy in another format, so pass its type through.
      'Content-Type': image.headers.get('Content-Type') || 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function api(request, env, path) {
  const method = request.method;
  // Writes must come from this site's own pages.
  if (method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin) return fail('Forbidden', 403);

  if (path === '/api/login' && method === 'POST') return logIn(request, env);
  if (!(await signedIn(request, env))) return fail('Please sign in.', 401);
  if (path === '/api/logout' && method === 'POST') return logOut(request);

  if (path === '/api/studio' && method === 'GET') {
    return json({ photos: await getPhotos(env, { includeHidden: true }), settings: await getSettings(env), storage: await storage(env) });
  }
  if (path === '/api/photos' && method === 'POST') return upload(request, env);
  if (path === '/api/order' && method === 'PUT') return reorder(request, env);
  if (path === '/api/settings' && method === 'PUT') return saveSettings(request, env);

  const match = path.match(/^\/api\/photos\/([a-f0-9-]{36})$/);
  if (match && method === 'PATCH') return editPhoto(request, env, match[1]);
  if (match && method === 'DELETE') return removePhoto(env, match[1]);
  return fail('Not found', 404);
}

const clean = (value, max) => String(value ?? '').trim().slice(0, max);

// Trust the bytes, not the file name or the browser's declared type.
function imageType(bytes) {
  const b = new Uint8Array(bytes.slice(0, 12));
  const text = String.fromCharCode(...b);
  if (text.startsWith('RIFF') && text.slice(8) === 'WEBP') return 'webp';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return null;
}

const removeFiles = (env, ...names) => Promise.all(names.map((name) => deleteImage(env, name)));

// Cloudinary's free plan has 25 monthly credits, shared by storage (1 per GB) and viewing traffic.
// Stopping uploads at 15 GB leaves the rest for visitors.
const LIMIT = 15e9;
const storage = async (env) => ({ used: await env.DB.prepare('SELECT COALESCE(SUM(bytes), 0) AS n FROM photos').first('n'), limit: LIMIT });

async function upload(request, env) {
  if (Number(request.headers.get('Content-Length')) > MAX_FILE * 2) return fail('That photo is too large.', 413);
  const form = await request.formData().catch(() => null);
  if (!form) return fail('Upload was incomplete.');

  const dims = ['width', 'height', 'sm_width'].map((k) => Number(form.get(k)));
  if (!dims.every((n) => Number.isInteger(n) && n > 0 && n <= 20000)) return fail('Missing image size.');

  const files = [];
  for (const size of ['sm', 'lg']) {
    const file = form.get(size);
    if (!file || typeof file === 'string' || file.size > MAX_FILE) return fail('That photo is missing or too large.');
    const bytes = await file.arrayBuffer();
    const type = imageType(bytes);
    if (!type) return fail('Only JPEG and WebP images can be stored.');
    files.push({ size, bytes, type });
  }

  const id = crypto.randomUUID();
  const [keySm, keyLg] = files.map((f) => `${id}-${f.size}.${f.type}`);
  const bytes = files.reduce((sum, f) => sum + f.bytes.byteLength, 0);
  if ((await storage(env)).used + bytes > LIMIT) {
    return fail('Your free storage is full. Delete some photos to make room.', 507);
  }
  try {
    await Promise.all(files.map((f, i) => putImage(env, [keySm, keyLg][i], f.bytes)));
  } catch (error) {
    console.error(error);
    await removeFiles(env, keySm, keyLg).catch(() => {});
    return fail('The photo could not be stored. Check the Cloudinary details and try again.', 500);
  }
  try {
    // New photographs hang first.
    await env.DB.prepare(
      `INSERT INTO photos (id, title, series, width, height, sm_width, key_sm, key_lg, device, bytes, position, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MIN(position), 0) - 1 FROM photos), ?)`,
    ).bind(id, clean(form.get('title'), PHOTO_TEXT.title), clean(form.get('series'), PHOTO_TEXT.series), ...dims, keySm, keyLg, clean(form.get('device'), PHOTO_TEXT.device), bytes, Date.now()).run();
  } catch (error) {
    await removeFiles(env, keySm, keyLg);
    throw error;
  }
  return json({ id }, 201);
}

async function editPhoto(request, env, id) {
  const body = (await request.json().catch(() => null)) || {};
  const sets = [];
  const values = [];
  for (const [field, max] of Object.entries(PHOTO_TEXT)) {
    if (field in body) { sets.push(`${field} = ?`); values.push(clean(body[field], max)); }
  }
  for (const flag of ['hidden', 'is_cover']) {
    if (flag in body) { sets.push(`${flag} = ?`); values.push(body[flag] ? 1 : 0); }
  }
  if (!sets.length) return fail('Nothing to change.');

  const statements = [env.DB.prepare(`UPDATE photos SET ${sets.join(', ')} WHERE id = ?`).bind(...values, id)];
  // Only one photograph can be the cover.
  if (body.is_cover) statements.unshift(env.DB.prepare('UPDATE photos SET is_cover = 0'));
  await env.DB.batch(statements);
  return json({ ok: true });
}

async function removePhoto(env, id) {
  const photo = await env.DB.prepare('SELECT key_sm, key_lg FROM photos WHERE id = ?').bind(id).first();
  if (!photo) return fail('That photo is already gone.', 404);
  await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id).run();
  await removeFiles(env, photo.key_sm, photo.key_lg);
  return json({ ok: true });
}

async function reorder(request, env) {
  const ids = (await request.json().catch(() => null))?.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 2000) return fail('Bad order.');
  // One statement, so a large collection stays within D1's per-request query limit.
  await env.DB.prepare(
    'UPDATE photos SET position = (SELECT key FROM json_each(?1) WHERE value = photos.id) WHERE id IN (SELECT value FROM json_each(?1))',
  ).bind(JSON.stringify(ids.map(String))).run();
  return json({ ok: true });
}

async function saveSettings(request, env) {
  const body = (await request.json().catch(() => null)) || {};
  const statements = Object.entries(SETTING_FIELDS)
    .filter(([key]) => key in body)
    .map(([key, max]) => env.DB.prepare(
      'INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2',
    ).bind(key, clean(body[key], max)));
  if (statements.length) await env.DB.batch(statements);
  return json({ ok: true });
}
