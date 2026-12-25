// What the figures on /results share: the data, the palette, loading a library on view, and
// maximizing a figure. The page's JSON script tag holds the estimates from results.json.
window.viz = (() => {
  const data = JSON.parse(document.getElementById('bench-data').textContent);
  /** A text of the page's language, with {n} filled in. */
  const text = (key, n) => data.texts[key].replace('{n}', n);
  const isDark = () => document.documentElement.classList.contains('dark');

  /** One colour per arm, in the order of data.arms. An arm that reads the catalogue for every
   * request has the colour of its twin and is told apart by a dashed line or a hollow mark. */
  const reads = (id) => id.endsWith('-reload');
  const HUES = {
    static: ['#2a78d6', '#3987e5'], cached: ['#1baf7a', '#199e70'], floor: ['#eda100', '#c98500'],
    nette: ['#eb6834', '#d95926'], rust: ['#6250d6', '#9085e9'], elixir: ['#e87ba4', '#d55181'],
  };
  const colours = () => data.arms.map(({ id }) => HUES[id.replace('-reload', '')][Number(isDark())]);
  const ink = () => (isDark() ? '#cbd5e1' : '#475569');
  const line = () => (isDark() ? '#334155' : '#e2e8f0');

  /** Three significant digits, as bench/report.mjs prints them. */
  const num = (v) => Number(v.toPrecision(3)).toLocaleString(data.lang, { maximumFractionDigits: 6 });

  function onTheme(run) {
    let was = isDark();
    new MutationObserver(() => {
      if (isDark() === was) return;
      was = isDark();
      run();
    }).observe(document.documentElement, { attributeFilter: ['class'] });
  }

  const loading = {};
  function library(src) {
    loading[src] ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`cannot load ${src}`));
      document.head.append(script);
    });
    return loading[src];
  }

  /** Fetches the library named in data-src when the element nears the viewport. */
  function loadOnView(el, run) {
    new IntersectionObserver((entries, observer) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      // The text and the tables hold the same facts, so a figure that cannot load says so and stops.
      library(el.dataset.src).then(run).catch((error) => {
        console.error(error);
        el.textContent = text('failed');
      });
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
      button.textContent = text('close');
      dialog.showModal();
    });
    dialog.addEventListener('close', () => {
      home.prepend(frame);
      canvas.classList.replace('h-full', 'h-90');
      button.textContent = text('maximize');
      button.focus();
    });
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { data, text, colours, reads, ink, line, num, onTheme, loadOnView, setParam, reduced };
})();
