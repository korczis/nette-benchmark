// Loaded in <head> without defer: sets the theme before first paint, then serves the toggle.
(() => {
  const root = document.documentElement;
  let stored = null;
  try { stored = localStorage.getItem('color-theme'); } catch { /* storage is blocked */ }
  const dark = stored ? stored === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.classList.toggle('dark', dark);

  /** Tells a screen reader whether dark mode is on. */
  const announce = () => {
    for (const toggle of document.querySelectorAll('[data-theme-toggle]')) {
      toggle.setAttribute('aria-pressed', String(root.classList.contains('dark')));
    }
  };
  document.addEventListener('DOMContentLoaded', announce);

  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-theme-toggle]')) return;
    const theme = root.classList.toggle('dark') ? 'dark' : 'light';
    announce();
    try { localStorage.setItem('color-theme', theme); } catch { /* storage is blocked */ }
  });
})();
