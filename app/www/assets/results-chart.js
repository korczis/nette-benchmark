// The interactive chart on /results. The page's JSON script tag holds the series (derived from
// results.json); the metric lives in the URL, so a view is a link. ECharts is self-hosted and
// fetched only when the chart nears the viewport.
(() => {
  const el = document.getElementById('results-chart');
  const frame = document.getElementById('chart-frame');
  const dialog = document.getElementById('chart-dialog');
  const maxButton = document.getElementById('chart-max');
  const buttons = [...document.querySelectorAll('[data-metric]')];
  const data = JSON.parse(document.getElementById('bench-data').textContent);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const METRICS = { rps: 'Requests per second', p50: 'Latency p50 (ms)', p99: 'Latency p99 (ms)' };
  const isDark = () => document.documentElement.classList.contains('dark');
  let chart = null;

  // An unknown value in the address falls back to the default.
  function metric() {
    const m = new URLSearchParams(location.search).get('metric');
    return Object.hasOwn(METRICS, m) ? m : 'rps';
  }

  function option() {
    const m = metric();
    const dark = isDark();
    const ink = dark ? '#cbd5e1' : '#475569';
    const line = dark ? '#334155' : '#e2e8f0';
    const axis = { nameLocation: 'middle', nameTextStyle: { color: ink }, axisLabel: { color: ink } };
    const series = (name, key, symbol) => ({
      name, type: 'line', symbol, symbolSize: 9, lineStyle: { width: 2 }, data: data[m][key],
    });
    return {
      color: dark ? ['#3987e5', '#d95926'] : ['#2a78d6', '#eb6834'],
      animation: !reduced,
      aria: { enabled: true, label: { description: el.getAttribute('aria-label') } },
      grid: { left: 64, right: 16, top: 40, bottom: 48 },
      legend: { top: 0, textStyle: { color: ink } },
      tooltip: { trigger: 'axis', confine: true },
      xAxis: {
        ...axis, type: 'category', name: 'Concurrent connections', nameGap: 30,
        data: data.concurrency, axisLine: { lineStyle: { color: line } },
      },
      yAxis: {
        ...axis, type: 'value', name: METRICS[m], nameGap: 48,
        splitLine: { lineStyle: { color: line } },
      },
      series: [series('Nette', 'nette', 'circle'), series('Static', 'static', 'rect')],
    };
  }

  function draw() {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.metric === metric()));
    if (!window.echarts) return;
    if (!chart) {
      chart = window.echarts.init(el);
      new ResizeObserver(() => chart.resize()).observe(el);
    }
    chart.setOption(option(), true);
  }

  for (const b of buttons) {
    b.addEventListener('click', () => {
      const url = new URL(location.href);
      url.searchParams.set('metric', b.dataset.metric);
      history.pushState(null, '', url);
      draw();
    });
  }
  window.addEventListener('popstate', draw);

  let wasDark = isDark();
  new MutationObserver(() => {
    if (isDark() === wasDark) return;
    wasDark = isDark();
    draw();
  }).observe(document.documentElement, { attributeFilter: ['class'] });

  // Maximize moves the frame into a native modal dialog: Escape, focus and inertness come free.
  const home = frame.parentElement;
  maxButton.addEventListener('click', () => {
    if (dialog.open) { dialog.close(); return; }
    dialog.append(frame);
    el.classList.replace('h-90', 'h-full');
    maxButton.textContent = 'Close';
    dialog.showModal();
  });
  dialog.addEventListener('close', () => {
    home.prepend(frame);
    el.classList.replace('h-full', 'h-90');
    maxButton.textContent = 'Maximize';
    maxButton.focus();
  });

  draw();
  new IntersectionObserver((entries, observer) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    const script = document.createElement('script');
    script.src = el.dataset.src;
    script.onload = draw;
    document.head.append(script);
  }, { rootMargin: '200px' }).observe(el);
})();
