// Image files live in Cloudinary. CLOUDINARY_URL (cloudinary://key:secret@cloud) is a secret: it never reaches the browser.
const FOLDER = 'portfolio';

function account(env) {
  const match = String(env.CLOUDINARY_URL || '').trim().match(/^cloudinary:\/\/(\d+):([\w-]+)@([\w-]+)$/);
  if (!match) throw new Error('CLOUDINARY_URL is missing or malformed.');
  const [, key, secret, cloud] = match;
  return { key, secret, cloud };
}

const publicId = (name) => `${FOLDER}/${name.replace(/\.\w+$/, '')}`;

// A signed API call: the signature is a SHA-1 of the sorted parameters followed by the secret.
async function call(env, action, params, file) {
  const { key, secret, cloud } = account(env);
  const signed = { ...params, timestamp: Math.floor(Date.now() / 1000) };
  const base = Object.keys(signed).sort().map((k) => `${k}=${signed[k]}`).join('&');
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(base + secret));
  const form = new FormData();
  for (const [k, v] of Object.entries(signed)) form.set(k, v);
  form.set('api_key', key);
  form.set('signature', [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''));
  if (file) form.set('file', new Blob([file]));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/${action}`, { method: 'POST', body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Cloudinary ${action} failed: ${data.error?.message || response.status}`);
  return data;
}

export const putImage = (env, name, bytes) => call(env, 'upload', { public_id: publicId(name) }, bytes);

export const deleteImage = (env, name) => call(env, 'destroy', { public_id: publicId(name), invalidate: 'true' });

// Delivered as stored (no transformations), so viewing uses bandwidth only.
export function getImage(env, name) {
  const { cloud } = account(env);
  return fetch(`https://res.cloudinary.com/${cloud}/image/upload/${FOLDER}/${name}`);
}
