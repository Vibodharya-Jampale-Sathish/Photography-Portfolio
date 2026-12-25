// What gets photographed, in the order the wall lists them.
export const COLLECTIONS = ['Landscapes', 'Sky', 'Wildlife', 'Flora', 'Architecture', 'Aviation'];

export const SETTING_FIELDS = {
  name: 80,
  tagline: 160,
  bio: 3000,
  email: 120,
  instagram: 40,
  location: 80,
  portrait: 40,
  interests: 1500,
  roles: 120,
  about_picks: 4000,
};

export async function getSettings(env) {
  const out = Object.fromEntries(Object.keys(SETTING_FIELDS).map((k) => [k, '']));
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  for (const row of results) out[row.key] = row.value;
  out.name ||= 'Your Name';
  return out;
}

export async function getPhotos(env, { includeHidden = false } = {}) {
  const where = includeHidden ? '' : 'WHERE hidden = 0';
  const { results } = await env.DB.prepare(`SELECT * FROM photos ${where} ORDER BY position, created_at DESC`).all();
  return results;
}
