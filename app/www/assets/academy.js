// The demo of a lesson: one slider, one sentence with the result, one ECharts figure. The sentence
// works without the figure. The value of the slider is kept in the address.
(() => {
  const { data, ink, line, num, onTheme, loadOnView, setParam, reduced, colours } = window.viz;
  const { seen, loops, coverage, survey, mixed } = globalThis.academyModels;
  const el = document.getElementById('demo-chart');
  const slider = document.getElementById('demo-slider');
  const output = document.getElementById('demo-value');
  const result = document.getElementById('demo-result');
  const initial = slider.value;
  const { texts } = data;
  const rough = (v) => Number(v.toPrecision(2));
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);

  const top = Math.max(...data.capacity.map((c) => c.concurrency));
  const capacity = Object.fromEntries(data.capacity.filter((c) => c.concurrency === top).map((c) => [c.arm, c.rps.value]));
  const axis = (name, rest = {}) => ({
    name, nameLocation: 'middle', nameGap: 52, nameTextStyle: { color: ink() }, axisLabel: { color: ink(), formatter: num },
    axisLine: { lineStyle: { color: line() } }, axisTick: { show: false }, splitLine: { lineStyle: { color: line() } }, ...rest,
  });
  const below = (name, rest = {}) => axis(name, { nameGap: 28, splitLine: { show: false }, ...rest });

  // Each demo turns the value of its slider into a shown value, the numbers of its sentence and a figure.
  const demos = {
    generator(value) {
      const limit = rough(10 ** value);
      const arms = data.arms.map(({ id }) => capacity[id]);
      const point = (name, rates, symbol) => ({ name, type: 'scatter', symbol, symbolSize: 14, data: rates });
      return {
        shown: num(limit),
        // Two digits: the published factor pairs the runs, so its third digit may differ.
        said: { seen: num(rough(seen(capacity.static, limit) / seen(capacity.nette, limit))), real: num(rough(capacity.static / capacity.nette)) },
        option: () => ({
          xAxis: below('', { type: 'category', data: data.arms.map((a) => a.name), axisLabel: { color: ink(), interval: 0, width: 72, overflow: 'break' } }),
          yAxis: axis(texts.y, { type: 'log', min: 100, max: 1e6 }),
          series: [point(texts.first, arms, 'emptyCircle'), point(texts.second, arms.map((rate) => seen(rate, limit)), 'diamond')],
        }),
      };
    },
    loops(value) {
      const run = loops(value);
      const points = (name, all, symbol) => ({ name, type: 'scatter', symbol, symbolSize: 6, data: all.map(([at, ms]) => [at / 1000, ms]) });
      return {
        shown: num(value),
        said: { closed: num(run.closedP99), open: num(run.openP99) },
        option: () => ({
          xAxis: below(texts.x, { type: 'value', min: 0, max: 10 }),
          yAxis: axis(texts.y, { type: 'log', min: 1, max: 10000 }),
          // The one slow answer of the closed loop is the point of the lesson, so it lies on top.
          series: [{ ...points(texts.first, run.closed, 'circle'), symbolSize: 9, z: 3 }, points(texts.second, run.open, 'triangle')],
        }),
      };
    },
    survey(value) {
      const all = survey(value);
      // An invisible bar lifts each visible one, from the lowest machine to the highest.
      const bar = (name, hit) => ({ name, type: 'bar', stack: 'range', data: all.map((s) => (s.hit === hit ? s.high - s.low : 0)) });
      return {
        shown: num(value),
        said: { share: num(coverage(value) * 100), hits: all.filter((s) => s.hit).length, all: all.length },
        option: () => ({
          legend: { data: [texts.first, texts.second] },
          xAxis: below(texts.x, { type: 'category', data: all.map((_, i) => i + 1), axisLabel: { color: ink() } }),
          yAxis: axis(texts.y, { type: 'value', min: 0, max: 4 }),
          series: [
            { type: 'bar', stack: 'range', silent: true, itemStyle: { color: 'transparent' }, data: all.map((s) => s.low) },
            { ...bar(texts.first, true), markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: ink(), type: 'solid', width: 2 }, data: [{ yAxis: 1 }] } },
            bar(texts.second, false),
          ],
        }),
      };
    },
    cache(value) {
      const at = (percent) => mixed(percent / 100, capacity.cached, capacity.nette);
      return {
        shown: num(value),
        said: { rate: num(at(value)), gain: num(at(value) / capacity.nette), share: num((at(value) / capacity.cached) * 100) },
        option: () => ({
          legend: { show: false },
          xAxis: below(texts.x, { type: 'value', min: 0, max: 100 }),
          yAxis: axis(texts.y, { type: 'value' }),
          series: [
            { name: texts.first, type: 'line', showSymbol: false, data: Array.from({ length: 101 }, (_, i) => [i, at(i)]) },
            { name: texts.first, type: 'scatter', symbolSize: 14, data: [[value, at(value)]] },
          ],
        }),
      };
    },
    memory(value) {
      const ids = ['rust', 'elixir'];
      const at = (id, n) => mixed(1 - 1 / n, capacity[id], capacity[`${id}-reload`]);
      const name = (id) => data.arms.find((a) => a.id === id).name;
      return {
        shown: num(value),
        said: Object.fromEntries(ids.map((id) => [id, num(rough(at(id, value) / capacity.nette))])),
        option: () => ({
          legend: { data: [...ids, 'nette'].map(name) },
          xAxis: below(texts.x, { type: 'value', min: 1, max: 50 }),
          yAxis: axis(texts.y, { type: 'log' }),
          color: [colours()[0], colours()[3], ink()],
          series: [
            ...ids.map((id) => ({ name: name(id), type: 'line', showSymbol: false, data: Array.from({ length: 50 }, (_, i) => [i + 1, at(id, i + 1)]), markPoint: { symbol: 'circle', symbolSize: 14, label: { show: false }, data: [{ coord: [value, at(id, value)] }] } })),
            { name: name('nette'), type: 'line', showSymbol: false, lineStyle: { type: 'dashed' }, data: [[1, capacity.nette], [50, capacity.nette]] },
          ],
        }),
      };
    },
  };

  let chart = null;
  function draw() {
    const { shown, said, option } = demos[el.dataset.demo](Number(slider.value));
    output.textContent = fill(texts.value, { n: shown });
    slider.setAttribute('aria-valuetext', output.textContent);
    result.textContent = fill(texts.result, said);
    if (!window.echarts) return;
    if (!chart) {
      chart = window.echarts.init(el);
      new ResizeObserver(() => chart.resize()).observe(el);
    }
    const palette = colours();
    const { legend, ...rest } = option();
    chart.setOption({
      color: [palette[0], palette[3]],
      animation: !reduced,
      aria: { enabled: true, label: { description: el.getAttribute('aria-label') } },
      grid: { left: 76, right: 16, top: 40, bottom: 48 },
      legend: { top: 0, textStyle: { color: ink() }, ...legend },
      tooltip: { confine: true },
      ...rest,
    }, true);
  }

  // The range input clamps a number that is out of range; anything else keeps the default.
  function fromAddress() {
    const wanted = new URLSearchParams(location.search).get('value');
    slider.value = wanted !== null && wanted !== '' && Number.isFinite(Number(wanted)) ? wanted : initial;
    draw();
  }

  slider.addEventListener('input', draw);
  slider.addEventListener('change', () => setParam('value', slider.value, { push: false }));
  window.addEventListener('popstate', fromAddress);
  onTheme(draw);
  fromAddress();
  loadOnView(el, draw);
})();
