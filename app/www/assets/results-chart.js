// The chart on /results. The metric lives in the URL, so a view is a link.
(() => {
  const { data, text, colours, reads, ink, line, num, onTheme, loadOnView, setParam, reduced } = window.viz;
  const el = document.getElementById('results-chart');
  const buttons = [...document.querySelectorAll('[data-metric]')];
  // Capacity is measured per connection count, latency per offered load.
  const METRICS = {
    rps: { name: text('rps'), rows: data.capacity, x: 'concurrency', y: 'rps' },
    cpu: { name: text('cpu'), rows: data.capacity, x: 'concurrency', y: 'cpuMs' },
    p50: { name: text('p50'), rows: data.latency, x: 'load', y: 'p50' },
    p99: { name: text('p99'), rows: data.latency, x: 'load', y: 'p99' },
  };
  const SYMBOLS = ['circle', 'rect', 'triangle', 'diamond', 'roundRect', 'pin', 'emptyRoundRect', 'emptyPin'];
  let chart = null;

  // An unknown value in the address falls back to the default.
  function metric() {
    const m = new URLSearchParams(location.search).get('metric');
    return Object.hasOwn(METRICS, m) ? m : 'rps';
  }

  function option() {
    const m = METRICS[metric()];
    const axis = { nameLocation: 'middle', nameTextStyle: { color: ink() }, axisLabel: { color: ink() } };
    const steps = [...new Set(m.rows.map((r) => r[m.x]))];
    const row = (arm, step) => m.rows.find((r) => r.arm === arm && r[m.x] === step);
    return {
      color: colours(),
      animation: !reduced,
      aria: { enabled: true, label: { description: el.getAttribute('aria-label') } },
      grid: { left: 72, right: 16, top: 64, bottom: 48 },
      legend: { type: 'scroll', top: 0, textStyle: { color: ink() } },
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
        ...axis, type: 'category', nameGap: 30, axisLine: { lineStyle: { color: line() } },
        name: m.x === 'load' ? text('load') : text('connections'),
        data: steps.map((s) => (m.x === 'load' ? `${s * 100} %` : String(s))),
      },
      yAxis: {
        ...axis, type: 'log', name: m.name, nameGap: 56, splitLine: { lineStyle: { color: line() } },
        axisLabel: { color: ink(), formatter: num },
      },
      series: data.arms.map((arm, i) => ({
        name: arm.name, type: 'line', symbol: SYMBOLS[i], symbolSize: 9, showAllSymbol: true, lineStyle: { width: 2, type: reads(arm.id) ? 'dashed' : 'solid' },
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
      setParam('metric', b.dataset.metric);
      draw();
    });
  }
  window.addEventListener('popstate', draw);
  onTheme(draw);
  draw();
  loadOnView(el, draw);
})();
