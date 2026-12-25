// The interactive chart on /results. The page's JSON script tag holds the estimates (from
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
  // Capacity is measured per connection count, latency per offered load.
  const METRICS = {
    rps: { name: 'Requests per second', rows: data.capacity, x: 'concurrency', y: 'rps' },
    cpu: { name: 'CPU time per request (ms)', rows: data.capacity, x: 'concurrency', y: 'cpuMs' },
    p50: { name: 'Latency p50 (ms)', rows: data.latency, x: 'load', y: 'p50' },
    p99: { name: 'Latency p99 (ms)', rows: data.latency, x: 'load', y: 'p99' },
  };
  const COLOURS = {
    light: ['#2a78d6', '#1baf7a', '#eda100', '#eb6834'],
    dark: ['#3987e5', '#199e70', '#c98500', '#d95926'],
  };
  const SYMBOLS = ['circle', 'rect', 'triangle', 'diamond'];
  const num = (v) => Number(v.toPrecision(3)).toLocaleString('en-US', { maximumFractionDigits: 6 });
  const isDark = () => document.documentElement.classList.contains('dark');
  let chart = null;

  // An unknown value in the address falls back to the default.
  function metric() {
    const m = new URLSearchParams(location.search).get('metric');
    return Object.hasOwn(METRICS, m) ? m : 'rps';
  }

  function option() {
    const m = METRICS[metric()];
    const dark = isDark();
    const ink = dark ? '#cbd5e1' : '#475569';
    const line = dark ? '#334155' : '#e2e8f0';
    const axis = { nameLocation: 'middle', nameTextStyle: { color: ink }, axisLabel: { color: ink } };
    const steps = [...new Set(m.rows.map((r) => r[m.x]))];
    const row = (arm, step) => m.rows.find((r) => r.arm === arm && r[m.x] === step);
    return {
      color: COLOURS[dark ? 'dark' : 'light'],
      animation: !reduced,
      aria: { enabled: true, label: { description: el.getAttribute('aria-label') } },
      grid: { left: 72, right: 16, top: 64, bottom: 48 },
      legend: { top: 0, textStyle: { color: ink } },
      tooltip: {
        trigger: 'axis',
        confine: true,
        formatter: (points) => [points[0].axisValueLabel, ...points.map((p) => {
          const r = row(data.arms[p.seriesIndex].id, steps[p.dataIndex]);
          const e = r[m.y];
          return `${p.marker} ${p.seriesName}: ${r.lowerBound && m.y === 'rps' ? '≥ ' : ''}<b>${num(e.value)}</b> (${num(e.low)}–${num(e.high)})`;
        })].join('<br>'),
      },
      xAxis: {
        ...axis, type: 'category', nameGap: 30, axisLine: { lineStyle: { color: line } },
        name: m.x === 'load' ? 'Offered load, share of what Nette can serve' : 'Connections',
        data: steps.map((s) => (m.x === 'load' ? `${s * 100} %` : String(s))),
      },
      yAxis: {
        ...axis, type: 'log', name: m.name, nameGap: 56, splitLine: { lineStyle: { color: line } },
        axisLabel: { color: ink, formatter: num },
      },
      series: data.arms.map((arm, i) => ({
        name: arm.name, type: 'line', symbol: SYMBOLS[i], symbolSize: 9, showAllSymbol: true, lineStyle: { width: 2 },
        data: steps.map((s) => row(arm.id, s)[m.y].value),
      })),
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
