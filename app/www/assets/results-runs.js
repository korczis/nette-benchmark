// Every single run on /results: one point per run, read from the same CSV a reader can download.
(() => {
  const { data, text, ink, line, num, onTheme, loadOnView, setParam, reduced } = window.viz;
  const el = document.getElementById('runs-chart');
  const level = document.getElementById('runs-level');
  const initial = level.value;
  const SYMBOLS = ['circle', 'rect', 'triangle', 'diamond', 'roundRect'];
  // One colour per machine; the arms are on the axis.
  const machineColours = () => (document.documentElement.classList.contains('dark')
    ? ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767']
    : ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']);
  let rows = null;
  let chart = null;

  function parse(csv) {
    const [head, ...body] = csv.trim().split('\n').map((l) => l.split(','));
    return body.map((cells) => Object.fromEntries(head.map((name, i) => [name, cells[i]])));
  }

  function draw() {
    if (!window.echarts || !rows) return;
    if (!chart) {
      chart = window.echarts.init(el);
      new ResizeObserver(() => { chart.resize(); draw(); }).observe(el);
    }
    const shown = rows.filter((r) => r.kind === 'capacity' && r.connections === level.value);
    const machines = [...new Set(rows.map((r) => r.machine))];
    const step = 0.85 / machines.length; // the width of one machine within an arm
    const narrow = (el.clientWidth - 88) / data.arms.length < 70;
    const axis = { nameLocation: 'middle', nameTextStyle: { color: ink() }, axisLabel: { color: ink() } };
    chart.setOption({
      color: machineColours(),
      animation: !reduced,
      aria: { enabled: true, label: { description: el.getAttribute('aria-label') } },
      grid: { left: 72, right: 16, top: 64, bottom: narrow ? 96 : 48 },
      legend: { type: 'scroll', top: 0, textStyle: { color: ink() } },
      tooltip: {
        confine: true,
        formatter: ({ marker, seriesName, data: point }) => `${marker} ${seriesName}, ${text('round', point.round)}<br>${point.arm}: <b>${num(point.value[1])}</b>`,
      },
      xAxis: { ...axis, type: 'value', min: -0.5, max: data.arms.length - 0.5, interval: 0.5, splitLine: { show: false }, axisTick: { show: false }, axisLine: { lineStyle: { color: line() } }, axisLabel: { color: ink(), ...(narrow ? { rotate: 45 } : { width: (el.clientWidth - 88) / data.arms.length - 4, overflow: 'break' }), formatter: (v) => data.arms[v]?.name ?? '' } },
      yAxis: { ...axis, type: 'log', name: text('rps'), nameGap: 56, axisLine: { show: false }, axisTick: { show: false }, splitLine: { lineStyle: { color: line() } }, axisLabel: { color: ink(), formatter: num } },
      series: machines.map((m, i) => ({
        name: text('machine', m),
        type: 'scatter',
        symbol: SYMBOLS[i % SYMBOLS.length],
        symbolSize: 6,
        // Within an arm the machines stand side by side, and so do their rounds: on this axis they
        // agree so closely that they would hide each other.
        data: shown.filter((r) => r.machine === m && data.arms.some((a) => a.id === r.arm)).map((r) => {
          const arm = data.arms.findIndex((a) => a.id === r.arm);
          return { value: [arm + (i - (machines.length - 1) / 2) * step + (Number(r.round) - 2) * step * 0.18, Number(r.rps)], round: r.round, arm: data.arms[arm].name };
        }),
      })),
    }, true);
  }

  // An unknown value in the address falls back to the default.
  function fromAddress() {
    const wanted = new URLSearchParams(location.search).get('connections');
    level.value = [...level.options].some((o) => o.value === wanted) ? wanted : initial;
    draw();
  }

  level.addEventListener('change', () => { setParam('connections', level.value); draw(); });
  window.addEventListener('popstate', fromAddress);
  onTheme(draw);
  fromAddress();
  loadOnView(el, async () => {
    const response = await fetch(el.dataset.rows);
    if (!response.ok) throw new Error(`${el.dataset.rows}: HTTP ${response.status}`);
    rows = parse(await response.text());
    draw();
  });
})();
