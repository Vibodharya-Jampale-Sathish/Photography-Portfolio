// Loaded before the page paints, so a saved dark choice never flashes light.
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };
  const apply = (theme) => {
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101114' : '#f1ede4');
  };
  apply(saved() || (system.matches ? 'dark' : 'light'));
  system.addEventListener('change', () => { if (!saved()) apply(system.matches ? 'dark' : 'light'); });

  let wipes = 0;
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-theme-toggle]');
    if (!button) return;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const swap = () => { apply(next); try { localStorage.setItem('theme', next); } catch {} };
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return swap();
    const box = button.getBoundingClientRect();
    root.style.setProperty('--x', `${box.left + box.width / 2}px`);
    root.style.setProperty('--y', `${box.top + box.height / 2}px`);
    root.classList.add('theming');
    // A second press mid-wipe starts a new one, so only the last to finish tidies up.
    wipes++;
    document.startViewTransition(swap).finished.finally(() => { if (--wipes === 0) root.classList.remove('theming'); });
  });
})();
