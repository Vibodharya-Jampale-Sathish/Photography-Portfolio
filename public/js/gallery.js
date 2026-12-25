import Lenis from './vendor/lenis.mjs';
import { zoomable } from './zoom.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Weighted, gliding scroll for wheels and trackpads. Touch screens keep their own.
const lenis = still ? null : new Lenis({ autoRaf: true, lerp: 0.085, anchors: true });

const onScroll = () => document.body.classList.toggle('scrolled', scrollY > 90);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* The tossed prints lean gently with the pointer. */
const hero = document.querySelector('.hero');
if (hero && !still && matchMedia('(pointer: fine)').matches) {
  let frame = 0;
  hero.addEventListener('pointermove', (e) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      hero.querySelectorAll('.toss').forEach((print, i) => {
        const depth = 14 + (i % 3) * 14;
        print.style.translate = `${(0.5 - e.clientX / innerWidth) * depth}px ${(0.5 - e.clientY / innerHeight) * depth}px`;
      });
    });
  });
}

/* Glass reveal: wait until the photograph is both on screen and loaded. */
const frames = [...document.querySelectorAll('.work > a, .lead > a, .chapter > .frame')];
if (!still && 'IntersectionObserver' in window) {
  const loaded = (img) => (img.complete ? Promise.resolve() : new Promise((done) => {
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }));
  // Each pass replays: uncover on the way in, reset once completely out of sight.
  const timers = new WeakMap();
  const enter = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting && !e.target.dataset.shown).forEach(({ target }, i) => {
      target.dataset.shown = '1';
      const delay = Math.min(i, 3) * 110;
      target.parentElement.style.setProperty('--delay', `${delay}ms`);
      const run = (timers.get(target)?.run || 0) + 1;
      const state = { run };
      timers.set(target, state);
      loaded(target.querySelector('img')).then(() => {
        if (timers.get(target) !== state || !target.dataset.shown) return;
        target.classList.add('in');
        state.timer = setTimeout(() => target.classList.add('done'), delay + 1700);
      });
    });
  }, { rootMargin: '-6% 0px -6% 0px' });
  const leave = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, boundingClientRect } of entries) {
      if (isIntersecting) continue;
      clearTimeout(timers.get(target)?.timer);
      delete target.dataset.shown;
      target.classList.remove('in', 'done');
      // Coming back from above, the pane slides the other way.
      target.classList.toggle('above', boundingClientRect.top < 0);
    }
  });
  for (const frame of frames) { frame.classList.add('reveal'); enter.observe(frame); leave.observe(frame); }
}

/* Light spill: the average colour of the photograph nearest the middle of the screen. */
const spill = document.querySelector('.spill');
const colours = new WeakMap();
function colourOf(img) {
  if (!colours.has(img)) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.filter = 'saturate(2.2)';
    context.drawImage(img, 0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    colours.set(img, `rgb(${r} ${g} ${b})`);
  }
  return colours.get(img);
}
if (spill && 'IntersectionObserver' in window) {
  const watch = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      const tint = () => spill.style.setProperty('--hue', colourOf(target));
      if (target.complete && target.naturalWidth) tint();
      else target.addEventListener('load', tint, { once: true });
    }
  }, { rootMargin: '-45% 0px -45% 0px' });
  const pictures = document.querySelectorAll('.work img, .lead img, .portrait');
  pictures.forEach((img) => watch.observe(img));
  const first = pictures[0];
  if (first) {
    const tint = () => spill.style.setProperty('--hue', colourOf(first));
    if (first.complete && first.naturalWidth) tint();
    else first.addEventListener('load', tint, { once: true });
  }
}

const viewer = document.querySelector('.viewer');
const links = [...document.querySelectorAll('[data-viewer]')];

if (viewer && links.length && viewer.showModal) {
  const img = viewer.querySelector('img');
  const stage = img.parentElement;
  const [title, detail, device] = viewer.querySelectorAll('figcaption cite, figcaption span');
  const counter = viewer.querySelector('output');
  let index = 0;
  let playing = false;
  let timer = null;
  let turn = 0;
  const play = viewer.querySelector('[data-play]');
  const copy = viewer.querySelector('[data-copy]');
  const ask = viewer.querySelector('[data-ask]');
  const idOf = (link) => link.pathname.match(/([a-f0-9-]{36})-lg/)?.[1];
  const stop = () => {
    playing = false;
    clearTimeout(timer);
    play.textContent = 'Play slideshow';
    play.setAttribute('aria-pressed', 'false');
  };
  const open = (i) => {
    // Forget the last picture so it never flashes up while this one loads.
    img.removeAttribute('src');
    img.alt = '';
    for (const node of [title, detail, device, counter]) node.textContent = '';
    lenis?.stop();
    viewer.showModal();
    show(i);
  };
  const zoom = zoomable(img, { onUse: () => stop(), onSwipe: (step) => { stop(); show(index + step); } });

  // The next photograph is fetched and decoded first, so picture and caption change together.
  const show = async (next, fade = 220) => {
    index = (next + links.length) % links.length;
    const link = links[index];
    const mine = ++turn;
    const coming = new Image();
    coming.src = link.href;
    const waiting = setTimeout(() => img.classList.add('waiting'), 250);
    await coming.decode().catch(() => {});
    clearTimeout(waiting);
    if (mine !== turn) return false; // a newer step overtook this one

    // Leave a copy of the old picture on top and fade it away over the new one.
    stage.querySelector('.leaving')?.remove();
    if (!still && viewer.open && img.getAttribute('src')) {
      const leaving = img.cloneNode();
      leaving.className = 'leaving';
      leaving.alt = '';
      stage.append(leaving);
      leaving.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, easing: 'ease', fill: 'forwards' }).finished.then(() => leaving.remove());
      img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, easing: 'ease' });
    }
    zoom.reset();
    img.classList.remove('waiting');
    img.src = link.href;
    img.alt = link.querySelector('img').alt;
    title.textContent = link.dataset.title;
    detail.textContent = link.dataset.detail;
    device.textContent = link.dataset.device;
    counter.textContent = `${index + 1} of ${links.length}`;
    history.replaceState(null, '', `#photo-${idOf(link)}`);
    copy.textContent = 'Copy link';
    if (ask) {
      const subject = `About your photograph${link.dataset.title ? ` “${link.dataset.title}”` : ''}`;
      ask.href = `mailto:${viewer.dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(location.href)}`;
    }
    // Fetch the neighbours so stepping through feels immediate.
    for (const n of [index + 1, index - 1]) new Image().src = links[(n + links.length) % links.length].href;
    return true;
  };

  links.forEach((link, i) => link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    open(i);
  }));

  viewer.querySelector('[data-close]').addEventListener('click', () => viewer.close());
  for (const button of viewer.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => { stop(); show(index + Number(button.dataset.step)); });
  }
  viewer.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    stop();
    show(index + (event.key === 'ArrowRight' ? 1 : -1));
  });
  viewer.addEventListener('close', () => {
    stop();
    turn++;
    stage.querySelector('.leaving')?.remove();
    zoom.reset();
    history.replaceState(null, '', location.pathname + location.search);
    lenis?.start();
    links[index].focus({ preventScroll: false });
  });

  // Each photograph gets its full time on screen, counted from when it has actually appeared.
  const queue = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!playing) return;
      if (await show(index + 1, 900) && playing) queue();
    }, 4500);
  };
  play.addEventListener('click', () => {
    if (playing) return stop();
    playing = true;
    zoom.reset();
    play.textContent = 'Pause slideshow';
    play.setAttribute('aria-pressed', 'true');
    queue();
  });

  const save = viewer.querySelector('[data-download]');
  save.addEventListener('click', async () => {
    stop();
    save.disabled = true;
    save.textContent = 'Preparing…';
    try {
      const { downloadMarked } = await import('./download.js');
      await downloadMarked(links[index].href, viewer.dataset.owner, links[index].dataset.title);
      save.textContent = 'Download';
    } catch {
      save.textContent = 'Download failed, try again';
    }
    save.disabled = false;
  });

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copy.textContent = 'Link copied';
    } catch {
      copy.textContent = 'Copy it from the address bar';
    }
  });

  // A shared link opens straight onto that photograph.
  const shared = links.findIndex((link) => location.hash === `#photo-${idOf(link)}`);
  if (shared >= 0) open(shared);
}
