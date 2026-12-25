// What the figures on /results share: the data, the palette, loading a library on view, and
// maximizing a figure. The page's JSON script tag holds the estimates from results.json.
window.viz = (() => {
  const data = JSON.parse(document.getElementById('bench-data').textContent);
  const isDark = () => document.documentElement.classList.contains('dark');

  /** One colour per arm, in the order of data.arms. */
  const colours = () => (isDark()
    ? ['#3987e5', '#199e70', '#c98500', '#d95926']
    : ['#2a78d6', '#1baf7a', '#eda100', '#eb6834']);
  const ink = () => (isDark() ? '#cbd5e1' : '#475569');
  const line = () => (isDark() ? '#334155' : '#e2e8f0');

  /** Three significant digits, as bench/report.mjs prints them. */
  const num = (v) => Number(v.toPrecision(3)).toLocaleString('en-US', { maximumFractionDigits: 6 });

  function onTheme(run) {
    let was = isDark();
    new MutationObserver(() => {
      if (isDark() === was) return;
      was = isDark();
      run();
    }).observe(document.documentElement, { attributeFilter: ['class'] });
  }

  /** Fetches the library named in data-src when the element nears the viewport. */
  function loadOnView(el, run) {
    new IntersectionObserver((entries, observer) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      const script = document.createElement('script');
      script.src = el.dataset.src;
      script.onload = run;
      document.head.append(script);
    }, { rootMargin: '200px' }).observe(el);
  }

  /** Changes one key of the address and keeps the others. */
  function setParam(key, value, { push = true } = {}) {
    const url = new URL(location.href);
    url.searchParams.set(key, value);
    history[push ? 'pushState' : 'replaceState'](null, '', url);
  }

  // Maximize moves a figure into its native modal dialog: Escape, focus and inertness come free.
  for (const button of document.querySelectorAll('[data-maximize]')) {
    const frame = document.getElementById(button.dataset.maximize);
    const canvas = frame.querySelector('[data-canvas]');
    const home = frame.parentElement;
    const dialog = home.querySelector('dialog');
    button.addEventListener('click', () => {
      if (dialog.open) { dialog.close(); return; }
      dialog.append(frame);
      canvas.classList.replace('h-90', 'h-full');
      button.textContent = 'Close';
      dialog.showModal();
    });
    dialog.addEventListener('close', () => {
      home.prepend(frame);
      canvas.classList.replace('h-full', 'h-90');
      button.textContent = 'Maximize';
      button.focus();
    });
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { data, colours, ink, line, num, onTheme, loadOnView, setParam, reduced };
})();
