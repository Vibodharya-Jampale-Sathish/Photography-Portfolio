// Pinch, wheel, click and drag zoom for the viewer. The picture follows your fingers and never slides off the screen.
const MAX = 4;

export function zoomable(img, { onUse, onSwipe }) {
  const stage = img.parentElement;
  const fingers = new Map();
  let scale = 1;
  let x = 0;
  let y = 0;
  let travelled = 0;
  let began = null;

  const paint = (smooth) => {
    // Limits come from the photograph itself, not the letterboxed space around it.
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    // Nothing has loaded yet when a picture first opens, so there is no room to move.
    const fit = img.naturalWidth ? Math.min(width / img.naturalWidth, height / img.naturalHeight) : 0;
    const roomX = Math.max(0, (img.naturalWidth * fit * scale - width) / 2);
    const roomY = Math.max(0, (img.naturalHeight * fit * scale - height) / 2);
    x = Math.min(roomX, Math.max(-roomX, x));
    y = Math.min(roomY, Math.max(-roomY, y));
    img.classList.toggle('moving', !smooth);
    img.classList.toggle('zoomed', scale > 1);
    img.style.transform = scale > 1 ? `translate(${x}px, ${y}px) scale(${scale})` : '';
  };

  // Screen position measured from the middle of the stage.
  const local = (e) => {
    const box = stage.getBoundingClientRect();
    return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 };
  };

  // Change scale while keeping the point under the pointer where it is.
  const zoomAt = (point, next, smooth = false) => {
    next = Math.min(MAX, Math.max(1, next));
    x = point.x - (point.x - x) * (next / scale);
    y = point.y - (point.y - y) * (next / scale);
    scale = next;
    paint(smooth);
  };

  const reset = () => { fingers.clear(); scale = 1; x = 0; y = 0; paint(false); };

  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.isPrimary) { fingers.clear(); travelled = 0; began = local(e); }
    else travelled = Infinity; // a second finger is a pinch, never a tap or swipe
    if (scale > 1 || !e.isPrimary) onUse();
    fingers.set(e.pointerId, local(e));
    stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener('pointermove', (e) => {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    const now = local(e);
    travelled += Math.hypot(now.x - last.x, now.y - last.y);
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    fingers.set(e.pointerId, now);
    if (other) {
      const before = { x: (last.x + other.x) / 2, y: (last.y + other.y) / 2 };
      const after = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
      x += after.x - before.x;
      y += after.y - before.y;
      zoomAt(after, scale * (Math.hypot(now.x - other.x, now.y - other.y) / (Math.hypot(last.x - other.x, last.y - other.y) || 1)));
    } else if (scale > 1) {
      x += now.x - last.x;
      y += now.y - last.y;
      paint(false);
    }
  });

  stage.addEventListener('pointerup', (e) => {
    if (!fingers.delete(e.pointerId) || fingers.size) return;
    const end = local(e);
    if (travelled < 8) {
      onUse();
      if (scale > 1) reset();
      else zoomAt(end, 2.5, true);
      img.classList.remove('moving');
    } else if (scale === 1 && e.pointerType === 'touch' && travelled !== Infinity) {
      const dx = end.x - began.x;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(end.y - began.y) * 1.5) onSwipe(dx < 0 ? 1 : -1);
    }
  });
  stage.addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));

  // Mouse wheel, and trackpad pinch in Chrome and Firefox.
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    onUse();
    // A mouse wheel arrives in big notches, so ease between them; a trackpad is already continuous.
    zoomAt(local(e), scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), !e.ctrlKey && Math.abs(e.deltaY) >= 50);
  }, { passive: false });

  // Trackpad pinch in Safari on a Mac. On phones the pointer events above already cover it.
  let from = 1;
  stage.addEventListener('gesturestart', (e) => { e.preventDefault(); from = scale; });
  stage.addEventListener('gesturechange', (e) => { e.preventDefault(); if (!fingers.size) zoomAt(local(e), from * e.scale); });

  addEventListener('resize', () => paint(false));
  return { reset };
}
