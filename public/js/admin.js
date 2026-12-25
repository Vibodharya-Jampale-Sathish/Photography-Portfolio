import { cameraName } from './exif.js';

const $ = (selector, root = document) => root.querySelector(selector);
const login = $('#login');
const desk = $('#desk');
const list = $('#list');
const wallStatus = $('#wall-status');
const settingsForm = $('#settings');
let photos = [];
let saved = {}; // the settings as last stored

async function api(path, { method = 'GET', json, body } = {}) {
  const response = await fetch(`/api/${path}`, {
    method,
    body: json ? JSON.stringify(json) : body,
    headers: json ? { 'Content-Type': 'application/json' } : {},
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && path !== 'login') showLogin();
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

function renderStorage({ used, limit }) {
  const meter = $('#used');
  meter.max = limit;
  meter.high = limit * 0.9;
  meter.value = used;
  $('#used-text').textContent = `${used < 1e9 ? `${(used / 1e6).toFixed(1)} MB` : `${(used / 1e9).toFixed(2)} GB`} of ${limit / 1e9} GB used.${used > limit * 0.99 ? ' Delete some photos to make room.' : ''}`;
}

function showLogin() { desk.hidden = true; login.hidden = false; }

async function load({ fillSettings = false } = {}) {
  const data = await api('studio');
  photos = data.photos;
  login.hidden = true;
  desk.hidden = false;
  render();
  renderStorage(data.storage);
  saved = data.settings;
  renderSlots();
  if (fillSettings) {
    for (const [key, value] of Object.entries(data.settings)) {
      if (settingsForm.elements[key]) settingsForm.elements[key].value = value;
    }
  }
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// Run a change, show the outcome, and resync if it failed.
async function change(work, message = 'Saved.') {
  wallStatus.textContent = '';
  try {
    await work();
    wallStatus.textContent = message;
  } catch (error) {
    await load().catch(() => {});
    wallStatus.textContent = error.message;
  }
}

function render() {
  $('#count').textContent = photos.length ? `(${photos.length})` : '';
  list.replaceChildren(...photos.map(item));
}

function item(photo, index) {
  const patch = (values) => api(`photos/${photo.id}`, { method: 'PATCH', json: values });
  const text = (key, label, className = '', extra = {}) => {
    const input = el('input', { value: photo[key], ...extra });
    // Saves after a pause in typing as well as on leaving the field, and says so right underneath.
    const note = el('small', { role: 'status' });
    let timer;
    let queue = Promise.resolve();
    const save = () => {
      clearTimeout(timer);
      queue = queue.then(async () => {
        const value = input.value;
        if (value === photo[key]) return;
        note.textContent = 'Saving…';
        try {
          await patch({ [key]: value });
          photo[key] = value;
          note.textContent = 'Saved ✓';
        } catch (error) {
          note.textContent = `Not saved: ${error.message}`;
        }
      });
    };
    input.addEventListener('input', () => { note.textContent = ''; clearTimeout(timer); timer = setTimeout(save, 900); });
    input.addEventListener('change', save);
    return el('label', { className }, label, input, note);
  };
  const toggle = (key, label) => {
    const box = el('input', { type: 'checkbox', checked: Boolean(photo[key]) });
    box.addEventListener('change', () => change(async () => {
      await patch({ [key]: box.checked });
      await load();
    }));
    return el('label', {}, box, label);
  };
  const button = (label, onclick, props = {}) => el('button', { type: 'button', textContent: label, onclick, ...props });
  const names = new Set([...desk.dataset.collections.split(','), photo.series].filter(Boolean));
  const picker = el('select', {}, el('option', { value: '', textContent: 'No collection' }), ...[...names].map((n) => el('option', { textContent: n })));
  picker.value = photo.series;
  picker.addEventListener('change', () => change(async () => {
    await patch({ series: picker.value });
    photo.series = picker.value;
  }));
  const series = el('label', {}, 'Collection', picker);

  const thumb = el('img', { src: `/media/${photo.key_sm}`, alt: photo.alt || photo.title || 'Photograph', draggable: true, loading: 'lazy' });
  const row = el('li', { className: 'item' }, thumb, el('div', { className: 'fields' },
    text('title', 'Title'), series, text('device', 'Shot on'), text('place', 'Place'), text('year', 'Year', '', { inputMode: 'numeric' }),
    text('alt', 'Description for screen readers', 'wide'),
    el('div', { className: 'actions' },
      button('↑ Earlier', () => move(index, index - 1), { disabled: index === 0 }),
      button('↓ Later', () => move(index, index + 1), { disabled: index === photos.length - 1 }),
      toggle('is_cover', 'Lead photograph'),
      toggle('hidden', 'Hide from wall'),
      button('Delete', () => {
        if (!confirm(`Delete “${photo.title || 'this photograph'}” for good?`)) return;
        change(async () => {
          await api(`photos/${photo.id}`, { method: 'DELETE' });
          await load();
        }, 'Deleted.');
      }, { className: 'delete' }),
    )));
  row.dataset.index = index;
  thumb.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('application/x-photo', String(index));
    row.classList.add('dragging');
  });
  thumb.addEventListener('dragend', () => row.classList.remove('dragging'));
  return row;
}

function move(from, to) {
  if (from === to || to < 0 || to >= photos.length) return;
  photos.splice(to, 0, ...photos.splice(from, 1));
  render();
  change(() => api('order', { method: 'PUT', json: { ids: photos.map((p) => p.id) } }), 'Order saved.');
}

list.addEventListener('dragover', (e) => {
  if (e.dataTransfer.types.includes('application/x-photo')) e.preventDefault();
});
list.addEventListener('drop', (e) => {
  const row = e.target.closest('.item');
  const from = e.dataTransfer.getData('application/x-photo');
  if (!row || from === '') return;
  e.preventDefault();
  move(Number(from), Number(row.dataset.index));
});

/* Which photograph sits where on the About page. */
const chooser = $('#chooser');

function picks() {
  try {
    return JSON.parse(saved.about_picks) || {};
  } catch {
    return {};
  }
}

function renderSlots() {
  const current = picks();
  const titles = saved.interests.split('\n').map((line) => line.split('|')[0].trim()).filter(Boolean);
  const print = (n) => ({
    name: `Top print ${n + 2}`,
    choice: current.prints?.[n],
    set: (next, id) => { next.prints = [next.prints?.[0] || '', next.prints?.[1] || '']; next.prints[n] = id; },
  });
  const slots = [
    { name: 'Portrait (front print)', choice: saved.portrait, portrait: true },
    print(0),
    print(1),
    ...titles.map((title, i) => ({
      name: `${String(i + 1).padStart(2, '0')} ${title}`,
      choice: current.chapters?.[title],
      set: (next, id) => { next.chapters = { ...next.chapters, [title]: id }; },
    })),
  ];
  $('#slots').replaceChildren(...slots.map((slot) => {
    const photo = photos.find((p) => p.id === slot.choice);
    const face = photo ? el('img', { src: `/media/${photo.key_sm}`, alt: photo.title || 'Chosen photograph', loading: 'lazy' })
      : el('span', { textContent: slot.choice === 'none' ? 'No picture' : 'Automatic' });
    const button = el('button', { type: 'button', onclick: () => choose(slot) }, face);
    button.setAttribute('aria-label', `Change picture for ${slot.name}`);
    return el('li', {}, button, el('p', { textContent: slot.name }));
  }));
}

function choose(slot) {
  const option = (id, face, label) => {
    const button = el('button', { type: 'button', onclick: () => { chooser.close(); savePick(slot, id); } }, face);
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String((slot.choice || '') === id));
    return el('li', {}, button);
  };
  $('#h-chooser').textContent = `Picture for ${slot.name}`;
  $('#choices').replaceChildren(
    option('', el('span', { textContent: 'Automatic' }), 'Automatic'),
    option('none', el('span', { textContent: 'No picture' }), 'No picture'),
    ...photos.map((p, i) => option(p.id, el('img', { src: `/media/${p.key_sm}`, alt: '', loading: 'lazy' }), `${p.title || `Photograph ${i + 1}`}${p.hidden ? ' (hidden from wall)' : ''}`)),
  );
  chooser.showModal();
}

async function savePick(slot, id) {
  const status = $('#about-status');
  status.textContent = '';
  let body;
  if (slot.portrait) body = { portrait: id };
  else {
    const next = picks();
    slot.set(next, id);
    body = { about_picks: JSON.stringify(next) };
  }
  try {
    await api('settings', { method: 'PUT', json: body });
    Object.assign(saved, body);
    renderSlots();
    status.textContent = 'Saved.';
  } catch (error) {
    status.textContent = error.message;
  }
}

/* Uploading: shrink in the browser so storage stays small and camera metadata (including GPS) never leaves this device. */
async function decode(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This browser can’t read that file. Export it as a JPEG and try again.');
  }
}

async function resize(bitmap, longEdge, quality) {
  const scale = Math.min(1, longEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = el('canvas', {
    width: Math.max(1, Math.round(bitmap.width * scale)),
    height: Math.max(1, Math.round(bitmap.height * scale)),
  });
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const encode = (type) => new Promise((done) => canvas.toBlob(done, type, quality));
  let blob = await encode('image/webp');
  if (blob?.type !== 'image/webp') blob = await encode('image/jpeg'); // Safari can't write WebP
  if (!blob) throw new Error('Could not process that image.');
  return { blob, width: canvas.width, height: canvas.height };
}

async function send(file, series, row) {
  const state = $('span:last-child', row);
  try {
    state.textContent = 'Preparing…';
    const device = await cameraName(file);
    const bitmap = await decode(file);
    const lg = await resize(bitmap, 2400, 0.85);
    const sm = await resize(bitmap, 1200, 0.82);
    const small = Math.max(bitmap.width, bitmap.height) < 1600;
    bitmap.close();
    const form = new FormData();
    form.set('series', series);
    form.set('device', device);
    form.set('lg', lg.blob);
    form.set('sm', sm.blob);
    form.set('width', lg.width);
    form.set('height', lg.height);
    form.set('sm_width', sm.width);
    state.textContent = 'Uploading…';
    await api('photos', { method: 'POST', body: form });
    if (small) state.textContent = 'Added. This file is small and may look soft; a larger export will look sharper.';
    else row.remove();
    return true;
  } catch (error) {
    row.classList.add('failed');
    state.textContent = error.message;
    return false;
  }
}

let pipeline = Promise.resolve();
function addFiles(files) {
  const series = $('#upload-series').value; // fixed now, so a later change doesn't move this batch
  const jobs = [...files].map((file) => {
    const row = el('li', {}, el('span', { textContent: file.name }), el('span', { textContent: 'Waiting' }));
    $('#queue').append(row);
    return [file, row];
  });
  // One at a time keeps phone memory in check.
  pipeline = pipeline.then(async () => {
    let added = 0;
    for (const [file, row] of jobs) added += await send(file, series, row);
    if (added) await load();
    wallStatus.textContent = added ? `Added ${added} of ${jobs.length}.` : '';
  }).catch((error) => { wallStatus.textContent = error.message; });
}

const drop = $('.drop');
$('#files').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add('over'); });
for (const type of ['dragleave', 'drop']) drop.addEventListener(type, () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); });
// A file dropped just outside the box shouldn't navigate away mid-upload.
for (const type of ['dragover', 'drop']) window.addEventListener(type, (e) => e.preventDefault());

login.addEventListener('submit', async (e) => {
  e.preventDefault();
  const status = $('.status', login);
  status.textContent = '';
  try {
    await api('login', { method: 'POST', json: { password: login.password.value } });
    login.reset();
    await load({ fillSettings: true });
  } catch (error) {
    status.textContent = error.message;
  }
});

settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const status = $('.status', settingsForm);
  status.textContent = '';
  try {
    const body = Object.fromEntries(new FormData(settingsForm));
    await api('settings', { method: 'PUT', json: body });
    Object.assign(saved, body);
    renderSlots(); // the list of stops may have changed
    status.textContent = 'Saved.';
  } catch (error) {
    status.textContent = error.message;
  }
});

$('#logout').addEventListener('click', async () => {
  await api('logout', { method: 'POST' }).catch(() => {});
  location.reload();
});

load({ fillSettings: true }).catch(showLogin);
