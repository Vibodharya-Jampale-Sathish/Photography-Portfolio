import { SETTING_FIELDS, COLLECTIONS } from './data.js';

const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => escapes[c]);

const ratio = (p) => (p.width / p.height).toFixed(4);
const altText = (p) => p.alt || [p.title, p.place].filter(Boolean).join(', ') || 'Photograph';
const detail = (p) => [p.place, p.year].filter(Boolean).join(', ');
const shotOn = (p) => (p.device ? `Shot on ${p.device}` : '');
const shotLine = (p) => (p.device ? `<span>${esc(shotOn(p))}</span>` : '');
const srcset = (p) => `/media/${p.key_sm} ${p.sm_width}w, /media/${p.key_lg} ${p.width}w`;

function layout({ settings, title, current, body, description, image, scripts = ['/js/gallery.js'], styles = [], bare = false }) {
  const fullTitle = title ? `${title} · ${settings.name}` : `${settings.name} · Photographs`;
  const desc = description || settings.tagline || `Photographs by ${settings.name}`;
  const link = (href, label, key) => `<a href="${href}"${current === key ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc)}">
${image ? `<meta property="og:image" content="${esc(image)}">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="theme-color" content="#f1ede4">
<meta name="color-scheme" content="light dark">
<script src="/js/theme.js"></script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/eb-garamond-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/eb-garamond-latin-400-italic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/karla-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css">
${styles.map((s) => `<link rel="stylesheet" href="${s}">`).join('')}
</head>
<body class="${current === 'work' && !title ? 'opening' : ''}">
<div class="spill" aria-hidden="true"></div>
<div class="progress" aria-hidden="true"></div>
<a class="skip" href="#main">Skip to content</a>
<header class="masthead">
  <a class="wordmark" href="/">${esc(settings.name)}</a>
  <nav aria-label="Main">
    ${link('/', 'Work', 'work')}
    ${link('/about', 'About', 'about')}
    ${bare ? '' : '<a href="#contact">Contact</a>'}
    <button type="button" class="theme" data-theme-toggle aria-label="Switch between light and dark"><span></span></button>
  </nav>
</header>
<main id="main">
${body}
</main>
${bare ? '' : footer(settings)}
${bare ? '' : '<a class="to-top" href="#top" aria-label="Back to top">↑</a>'}
${scripts.map((s) => `<script src="${s}" type="module"></script>`).join('')}
</body>
</html>`;
}

function marquee(name) {
  const words = name.split(/\s+/).filter(Boolean);
  const longest = Math.max(7, ...words.map((w) => [...w].length));
  let i = 0;
  const spans = words.map((w) => `<span class="word">${[...w].map((c) => `<span style="--i:${i++}">${esc(c)}</span>`).join('')}</span>`);
  return `<p class="nameplate" style="--n:${longest}" aria-hidden="true">${spans.join(' ')}</p>`;
}

function contactLinks(s) {
  const handle = s.instagram.replace(/^@/, '');
  return [
    s.email && `<a href="mailto:${esc(s.email)}">${esc(s.email).replace('@', '<wbr>@')}</a>`,
    handle && `<a href="https://instagram.com/${encodeURIComponent(handle)}" rel="me noopener">Instagram @${esc(handle)}</a>`,
    s.location && `<span>${esc(s.location)}</span>`,
  ].filter(Boolean);
}

function footer(s) {
  return `<footer class="colophon" id="contact">
  <div class="contact">${contactLinks(s).join('')}</div>
  <p>© ${new Date().getFullYear()} ${esc(s.name)}. All photographs.</p>
</footer>`;
}

function work(p, index) {
  return `<li class="work" style="--r:${ratio(p)}">
  <a href="/media/${p.key_lg}" data-viewer data-title="${esc(p.title)}" data-detail="${esc(detail(p))}" data-device="${esc(shotOn(p))}">
    <img src="/media/${p.key_sm}" srcset="${srcset(p)}" sizes="(max-width: 640px) 92vw, ${Math.round(p.width / p.height * 380)}px"
      width="${p.width}" height="${p.height}" alt="${esc(altText(p))}" ${index < 4 ? '' : 'loading="lazy" '}decoding="async">
  </a>
  <p class="label"><b aria-hidden="true">${String(index + 1).padStart(2, '0')}</b><cite title="${esc(p.title)}">${esc(p.title) || '&nbsp;'}</cite><span>${esc(detail(p)) || '&nbsp;'}</span>${shotLine(p)}</p>
</li>`;
}

// The opening: the name, with a handful of prints tossed around it and a turning stamp underneath.
function hero(settings, photos, heading) {
  const tossed = photos.filter((p) => !p.is_cover).slice(-4);
  const roles = settings.roles.split(',').map((r) => r.trim()).filter(Boolean);
  const stamp = `${(roles.length ? roles : ['Photographs']).join(' • ')} • `;
  return `<section class="hero">
  <div class="tossed" aria-hidden="true">${tossed.map((p) => `<span class="toss" style="--r:${ratio(p)}"><img src="/media/${p.key_sm}" width="${p.width}" height="${p.height}" alt=""></span>`).join('')}</div>
  ${marquee(settings.name)}
  ${heading}
  <a class="stamp" href="#work" aria-label="${esc(roles.join(', '))}. Scroll to the photographs">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <path id="ring" fill="none" d="M60 60 m-46 0 a46 46 0 1 1 92 0 a46 46 0 1 1 -92 0"/>
      <text><textPath href="#ring" textLength="286" lengthAdjust="spacing">${esc(stamp)}</textPath></text>
    </svg>
    <span aria-hidden="true">↓</span>
  </a>
</section>`;
}

export function home({ settings, photos, series, origin }) {
  // Your collections always show, in their set order, followed by any others.
  const rank = (n) => (COLLECTIONS.includes(n) ? COLLECTIONS.indexOf(n) : COLLECTIONS.length);
  const names = [...new Set([...COLLECTIONS, ...photos.map((p) => p.series).filter(Boolean)])].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const active = names.includes(series) ? series : '';
  const cover = active ? null : photos.find((p) => p.is_cover);
  const wall = photos.filter((p) => (active ? p.series === active : p !== cover));
  const first = cover || wall[0];

  const lead = cover ? `<section class="lead" style="--r:${ratio(cover)}">
  <a href="/media/${cover.key_lg}" data-viewer data-title="${esc(cover.title)}" data-detail="${esc(detail(cover))}" data-device="${esc(shotOn(cover))}">
    <img src="/media/${cover.key_lg}" srcset="${srcset(cover)}" sizes="(max-width: 900px) 92vw, 70vw"
      width="${cover.width}" height="${cover.height}" alt="${esc(altText(cover))}" fetchpriority="high">
  </a>
  <p class="label"><cite>${esc(cover.title)}</cite><span>${esc(detail(cover))}</span>${shotLine(cover)}</p>
</section>` : '';

  const filters = names.length ? `<nav class="series" aria-label="Collections">
  <a href="/"${active ? '' : ' aria-current="true"'}>All</a>
  ${names.map((n) => `<a href="/?series=${encodeURIComponent(n)}"${n === active ? ' aria-current="true"' : ''}>${esc(n)}</a>`).join('')}
</nav>` : '';

  const heading = `<h1 class="${settings.tagline ? 'statement' : 'sr-only'}">${esc(settings.tagline || `Photographs by ${settings.name}`)}</h1>`;
  const body = `${active ? `<h1 class="collection">${esc(active)}</h1>` : hero(settings, photos, heading)}
<div id="work"></div>
${lead}
${filters}
${wall.length
    ? `<ul class="wall">${wall.map(work).join('\n')}</ul>`
    : photos.length && !active ? '' : `<p class="empty">${active ? `${esc(active)} photographs are coming soon.` : 'The walls are being hung. Check back soon.'}</p>`}
${viewer(settings)}`;

  return layout({ settings, current: 'work', title: active, body, image: first && `${origin}/media/${first.key_lg}` });
}

const viewer = (s) => `<dialog class="viewer" aria-label="Photograph viewer" data-email="${esc(s.email)}" data-owner="${esc(s.name)}">
  <div class="tools">
    <button type="button" data-play aria-pressed="false">Play slideshow</button>
    <button type="button" data-copy>Copy link</button>
    <button type="button" data-download>Download</button>
    ${s.email ? '<a data-ask href="#">Ask about this photo</a>' : ''}
    <button type="button" class="close" data-close>Close</button>
  </div>
  <figure><div class="stage"><img alt="" title="Click, scroll or pinch to zoom" draggable="false"></div><figcaption><cite></cite><span></span><span></span></figcaption></figure>
  <div class="steps">
    <button type="button" data-step="-1">Previous</button>
    <output aria-live="polite"></output>
    <button type="button" data-step="1">Next</button>
  </div>
</dialog>`;

// What the studio chose for this page: { prints: [second, third], chapters: { title: choice } }.
function aboutPicks(value) {
  try {
    return JSON.parse(value) || {};
  } catch {
    return {};
  }
}

export function about({ settings, photos, origin }) {
  const paragraphs = settings.bio.split(/\n\s*\n/).filter((t) => t.trim());
  const chapters = settings.interests.split('\n')
    .map((line) => line.split('|').map((part) => part.trim()))
    .filter(([title]) => title)
    .map(([title, ...rest]) => ({ title, text: rest.join(' | ') }));

  // A choice is a photograph's id, 'none' for an empty space, or nothing for automatic.
  const picks = aboutPicks(settings.about_picks);
  const byId = new Map(photos.map((p) => [p.id, p]));
  const printChoices = [settings.portrait, picks.prints?.[0], picks.prints?.[1]];
  const chapterChoices = chapters.map((c) => picks.chapters?.[c.title]);
  const used = new Set([...printChoices, ...chapterChoices]);

  // Automatic: the series with the same name, or failing that, the next unused photograph on the wall.
  const take = (series) => {
    const match = (p) => !p.hidden && !used.has(p.id);
    const found = photos.find((p) => match(p) && series && p.series.toLowerCase() === series.toLowerCase()) || photos.find(match);
    if (found) used.add(found.id);
    return found;
  };
  const resolve = (choice, series) => (choice === 'none' ? null : byId.get(choice) || take(series));

  chapters.forEach((chapter, i) => { chapter.photo = resolve(chapterChoices[i], chapter.title); });
  const [portrait, ...others] = printChoices.map((choice) => resolve(choice));
  const prints = [portrait, ...others].filter(Boolean);

  const print = (p) => `<figure class="print" style="--r:${ratio(p)}">
    <img src="/media/${p.key_sm}" srcset="${srcset(p)}" sizes="(max-width: 900px) 60vw, 26vw" width="${p.width}" height="${p.height}" alt="${esc(p === portrait ? p.alt || settings.name : altText(p))}">
  </figure>`;

  // The moving band reads out the words from "Under your name".
  const ribbon = settings.roles.split(',').map((r) => r.trim()).filter(Boolean).map((r) => `<span>${esc(r)}</span>`).join('');

  const body = `<article class="about">
  <header class="intro${prints.length ? '' : ' alone'}">
    <div class="bio">
      <h1>About</h1>
      ${paragraphs.length
    ? paragraphs.map((t) => `<p>${esc(t.trim())}</p>`).join('')
    : '<p>More about the person behind the camera is coming soon.</p>'}
    </div>
    ${prints.length ? `<div class="prints">${prints.map(print).join('')}</div>` : ''}
  </header>
  ${ribbon ? `<div class="ribbon" aria-hidden="true"><div>${ribbon.repeat(3)}</div><div>${ribbon.repeat(3)}</div></div>` : ''}
  ${chapters.length ? `<section class="journey" aria-label="What I love">
    <svg class="road" viewBox="0 0 100 300" preserveAspectRatio="none" aria-hidden="true"><path d="M50 0 C 50 30, 20 35, 22 55 S 80 115, 78 150 S 18 215, 22 250 S 50 280, 50 300"/></svg>
    ${chapters.map((c, i) => `<div class="chapter">
      ${c.photo ? `<a class="frame" style="--r:${ratio(c.photo)}"${c.photo.hidden ? '' : ` href="/#photo-${c.photo.id}"`}>
        <img src="/media/${c.photo.key_sm}" srcset="${srcset(c.photo)}" sizes="(max-width: 800px) 92vw, 36vw" width="${c.photo.width}" height="${c.photo.height}" alt="${esc(altText(c.photo))}" loading="lazy">
      </a>` : '<span></span>'}
      <div class="note">
        <b aria-hidden="true">${String(i + 1).padStart(2, '0')}</b>
        <h2>${esc(c.title)}</h2>
        <p>${esc(c.text)}</p>
        ${c.photo?.device ? `<p><small>${esc(shotOn(c.photo))}</small></p>` : ''}
      </div>
    </div>`).join('')}
  </section>` : ''}
  ${settings.email ? `<p class="hello"><a href="mailto:${esc(settings.email)}">Say hello <span aria-hidden="true">→</span></a></p>` : ''}
</article>`;
  return layout({ settings, current: 'about', title: 'About', body, image: portrait && `${origin}/media/${portrait.key_lg}` });
}

export function notFound({ settings }) {
  return layout({ settings, title: 'Not found', body: '<p class="empty">Nothing hangs here. <a href="/">Back to the work</a></p>' });
}

export function admin({ settings }) {
  const field = (name, label, type = 'text', hint = '') =>
    `<label>${label}<input name="${name}" type="${type}" maxlength="${SETTING_FIELDS[name]}">${hint ? `<small>${hint}</small>` : ''}</label>`;
  const body = `<div class="studio">
<h1>Studio</h1>
<form id="login" hidden>
  <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
  <button class="solid">Sign in</button>
  <p class="status" role="alert"></p>
</form>

<div id="desk" data-collections="${esc(COLLECTIONS.join(','))}" hidden>
  <section aria-labelledby="h-add">
    <h2 id="h-add">Add photographs</h2>
    <label class="into">Add these to
      <select id="upload-series"><option value="">No collection</option>${COLLECTIONS.map((c) => `<option>${c}</option>`).join('')}</select>
    </label>
    <label class="drop">
      <input type="file" id="files" accept="image/*" multiple>
      <span>Drop photos here, or choose files</span>
      <small>Resized in your browser before upload. Location data is removed.</small>
    </label>
    <ul id="queue" aria-live="polite"></ul>
  </section>

  <section aria-labelledby="h-storage">
    <h2 id="h-storage">Storage</h2>
    <meter id="used" min="0" value="0" aria-label="Storage used"></meter>
    <p id="used-text"></p>
  </section>

  <section aria-labelledby="h-wall">
    <h2 id="h-wall">On the wall <span id="count"></span></h2>
    <p class="hint">Drag to reorder, or use the arrows. Captions save as you type; wait for “Saved ✓” under the box.</p>
    <p class="status" id="wall-status" role="status"></p>
    <ul id="list"></ul>
  </section>

  <section aria-labelledby="h-about">
    <h2 id="h-about">About page pictures</h2>
    <p class="hint">Press a picture to change it. “Automatic” picks one for you. Photos hidden from the wall can be used here too.</p>
    <p class="status" id="about-status" role="status"></p>
    <ul id="slots"></ul>
  </section>

  <dialog id="chooser" aria-labelledby="h-chooser">
    <h2 id="h-chooser">Choose a picture</h2>
    <ul id="choices"></ul>
    <form method="dialog"><button>Cancel</button></form>
  </dialog>

  <section aria-labelledby="h-you">
    <h2 id="h-you">About you</h2>
    <form id="settings">
      ${field('name', 'Name')}
      ${field('tagline', 'Line above your work')}
      ${field('roles', 'Under your name', 'text', 'Separate with commas. Also used for the moving words on the About page.')}
      <label class="wide">Biography<textarea name="bio" rows="8" maxlength="${SETTING_FIELDS.bio}"></textarea><small>Leave a blank line between paragraphs.</small></label>
      ${field('email', 'Contact email', 'email', 'Shown publicly.')}
      ${field('instagram', 'Instagram handle')}
      ${field('location', 'Based in')}
      <label class="wide">Things you love<textarea name="interests" rows="5" maxlength="${SETTING_FIELDS.interests}"></textarea><small>One per line, as Title | a sentence. Each one is a stop on the About page; choose its picture above after saving.</small></label>
      <div class="wide"><button class="solid">Save details</button> <span class="status" role="status"></span></div>
    </form>
  </section>
  <button type="button" id="logout">Sign out</button>
</div>
</div>`;
  return layout({ settings, title: 'Studio', body, bare: true, scripts: ['/js/admin.js'], styles: ['/css/admin.css'] });
}
