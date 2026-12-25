#!/usr/bin/env node
// Combines the raw files of several runners into bench/results/results.json, the figure
// docs/results.svg and the results block of README.md. Every published number comes from here.
//
//   node bench/report.mjs            # write
//   node bench/report.mjs --check    # exit 1 when a committed file is stale (CI)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { estimate, median } from './stats.mjs';

const ALL_ARMS = [
  { id: 'static', name: 'Static', what: 'nginx sends a prebuilt file' },
  { id: 'cached', name: 'Nette, cached', what: 'Nette behind nginx fastcgi_cache, always a hit' },
  { id: 'floor', name: 'PHP floor', what: 'PHP-FPM sends the prebuilt file, no framework' },
  { id: 'nette', name: 'Nette', what: 'Nette renders every request' },
  { id: 'rust', name: 'Rust', what: 'axum and askama render every request, with the catalogue in memory' },
  { id: 'elixir', name: 'Elixir', what: 'Bandit and EEx render every request, with the catalogue in memory' },
  { id: 'rust-reload', name: 'Rust, reading', what: 'the Rust arm, which reads the catalogue file for every request as PHP does' },
  { id: 'elixir-reload', name: 'Elixir, reading', what: 'the Elixir arm, which reads the catalogue file for every request as PHP does' },
];
// The range of n machines covers the true median with probability 1 - 2 / 2^n: 94 % for five,
// but only 75 % for three.
const MIN_RUNNERS = 5;

/** Groups one measure as [runner][round], the shape estimate() resamples. */
const grouped = (raws, match, measure) => raws.map((raw) => raw.rounds.filter(match).map(measure));

export function summarise(all) {
  const raws = all.filter((raw) => !raw.invalid);
  if (raws.length < MIN_RUNNERS) throw new Error(`needs at least ${MIN_RUNNERS} valid runners, got ${raws.length}`);
  if (raws.some((r) => r.quick)) throw new Error('a --quick run measures nothing and cannot be reported');
  if (new Set(raws.map((r) => r.commit)).size > 1) throw new Error('the runners measured different commits');
  if (new Set(raws.map((r) => JSON.stringify(r.plan))).size > 1) throw new Error('the runners used different plans');
  const [first] = raws;
  const { levels, loads, limits } = first.plan;
  const has = (arm) => first.rounds.some((r) => r.arm === arm);
  const ARMS = ALL_ARMS.filter(({ id }) => has(id));
  const top = levels.at(-1);

  const at = (arm, concurrency) => (r) => r.kind === 'capacity' && r.arm === arm && r.concurrency === concurrency;
  const capacity = levels.flatMap((concurrency) => ARMS.map(({ id }) => {
    const pick = (measure) => estimate(grouped(raws, at(id, concurrency), measure));
    const runs = raws.flatMap((raw) => raw.rounds.filter(at(id, concurrency)));
    // wrk runs one thread per connection, at most two, so one connection can fill only one CPU.
    const busy = limits.driverPercent * (Math.min(2, concurrency) / 2);
    return {
      arm: id,
      concurrency,
      rps: pick((r) => r.rps),
      cpuMs: pick((r) => r.cpuMsPerRequest),
      p50: pick((r) => r.p50),
      p99: pick((r) => r.p99),
      // The driver, not the server, set this number: the true capacity is at least this.
      lowerBound: median(runs.map((r) => r.driverPercent)) > busy
        && median(runs.map((r) => r.serverPercent)) < limits.serverPercent,
    };
  }));
  const latency = loads.flatMap((load) => ARMS.map(({ id }) => {
    const match = (r) => r.kind === 'latency' && r.arm === id && r.load === load;
    return {
      arm: id,
      load,
      rate: median(raws.flatMap((raw) => raw.rounds.filter(match).map((r) => r.rate))),
      p50: estimate(grouped(raws, match, (r) => r.p50)),
      p99: estimate(grouped(raws, match, (r) => r.p99)),
    };
  }));

  /** a's measure over b's per round of one runner, so what a whole round shares cancels. */
  const paired = (raw, a, b, measure) => raw.rounds.filter(at(a, top)).map((x) => {
    const y = raw.rounds.find((r) => at(b, top)(r) && r.round === x.round);
    return measure(x) / measure(y);
  });
  const ratio = (a, b, measure) => estimate(raws.map((raw) => paired(raw, a, b, measure)));
  const rps = (r) => r.rps;
  const cpu = (r) => r.cpuMsPerRequest;
  const aa = ratio('static-aa', 'static', rps);
  const slowdown = ratio('static', 'nette', rps);
  const cachedShare = ratio('cached', 'static', rps);
  const frameworkShare = estimate(raws.map((raw) => paired(raw, 'floor', 'nette', cpu).map((share) => 1 - share)));
  const p99Half = latency.find((l) => l.arm === 'nette' && l.load === 0.5).p99;

  // How often per second another runtime serves the page that Nette renders, and what reading the
  // catalogue for every request leaves of that.
  const runtimes = has('rust') ? {
    rust: ratio('rust', 'nette', rps),
    elixir: ratio('elixir', 'nette', rps),
    rustReading: ratio('rust-reload', 'nette', rps),
    elixirReading: ratio('elixir-reload', 'nette', rps),
    rustKept: ratio('rust-reload', 'rust', rps),
    elixirKept: ratio('elixir-reload', 'elixir', rps),
  } : null;

  // A hypothesis holds or fails only when the whole interval is on one side of its bound.
  const judge = (e, bound, side) => {
    if (side === 'above') return e.low > bound ? 'supported' : e.high < bound ? 'refuted' : 'undecided';
    return e.high < bound ? 'supported' : e.low > bound ? 'refuted' : 'undecided';
  };
  // Where the driver set the limit, the true ratio may be higher (a's cell) or lower (b's), so a
  // verdict that this could turn over is left undecided.
  const limited = (arm) => capacity.find((c) => c.arm === arm && c.concurrency === top).lowerBound;
  const judgeRatio = (e, bound, a, b) => {
    const verdict = judge(e, bound, 'above');
    return (verdict === 'supported' && limited(b)) || (verdict === 'refuted' && limited(a)) ? 'undecided' : verdict;
  };
  return {
    schema: 'nette-benchmark/results/v2',
    generatedAt: raws.map((r) => r.generatedAt).sort().at(-1),
    commit: first.commit,
    plan: { ...first.plan, runners: raws.length },
    versions: first.versions,
    footprint: first.footprint,
    runners: raws.map((raw) => {
      const { cpu: model, arch, vcpus, threadsPerCore, stealPercent } = raw.host;
      const rate = (arm) => median(raw.rounds.filter(at(arm, top)).map(rps));
      return {
        machine: raw.machine,
        cpu: model, arch, vcpus, threadsPerCore, stealPercent,
        staticRps: rate('static'),
        netteRps: rate('nette'),
        ...(runtimes && { rustRps: rate('rust'), elixirRps: rate('elixir') }),
        slowdown: median(paired(raw, 'static', 'nette', rps)),
        cachedShare: median(paired(raw, 'cached', 'static', rps)),
      };
    }),
    rejected: all.filter((raw) => raw.invalid).map(({ machine, invalid }) => ({ machine, reason: invalid })),
    arms: ARMS,
    capacity,
    latency,
    headline: { concurrency: top, slowdown, cachedShare, frameworkShare, aa, ...(runtimes && { runtimes }) },
    hypotheses: [
      { id: 'H1', claim: 'Static serves more than 10 times as many requests per second as Nette.', unit: '×', estimate: slowdown, verdict: judgeRatio(slowdown, 10, 'static', 'nette') },
      { id: 'H2', claim: 'Behind nginx fastcgi_cache, Nette reaches more than 90 % of static throughput.', unit: '×', estimate: cachedShare, verdict: judgeRatio(cachedShare, 0.9, 'cached', 'static') },
      { id: 'H3', claim: 'More than half of the CPU time of a Nette request is spent above the PHP floor.', unit: 'share', estimate: frameworkShare, verdict: judge(frameworkShare, 0.5, 'above') },
      { id: 'H4', claim: 'At half of its own capacity, Nette answers 99 % of requests within 50 ms.', unit: 'ms', estimate: p99Half, verdict: judge(p99Half, 50, 'below') },
      ...(runtimes ? [
        { id: 'H5', claim: 'Rust serves more than 5 times as many requests per second as Nette.', unit: '×', estimate: runtimes.rust, verdict: judgeRatio(runtimes.rust, 5, 'rust', 'nette') },
        { id: 'H6', claim: 'Elixir serves more than 2 times as many requests per second as Nette.', unit: '×', estimate: runtimes.elixir, verdict: judgeRatio(runtimes.elixir, 2, 'elixir', 'nette') },
        { id: 'H7', claim: 'Rust keeps more than half of its throughput when it reads the catalogue for every request.', unit: 'share', estimate: runtimes.rustKept, verdict: judgeRatio(runtimes.rustKept, 0.5, 'rust-reload', 'rust') },
        { id: 'H8', claim: 'Elixir still serves more than 2 times as many requests per second as Nette when it reads the catalogue for every request.', unit: '×', estimate: runtimes.elixirReading, verdict: judgeRatio(runtimes.elixirReading, 2, 'elixir-reload', 'nette') },
      ] : []),
    ],
  };
}

/** Three significant digits, thousands separated. */
export const num = (v) => Number(v.toPrecision(3)).toLocaleString('en-US', { maximumFractionDigits: 6 });
export const interval = (e) => `${num(e.value)} (${num(e.low)}–${num(e.high)})`;

function readme(results) {
  const { concurrency, slowdown, cachedShare } = results.headline;
  const factors = results.runners.map((r) => r.slowdown);
  const cell = (list, arm, key) => list.find((c) => c.arm === arm && (c.concurrency ?? c.load) === key);
  const rows = results.arms.map(({ id, name, what }) => {
    const c = cell(results.capacity, id, concurrency);
    return `| **${name}**: ${what} | ${c.lowerBound ? '≥ ' : ''}${interval(c.rps)} | ${interval(c.cpuMs)} | ${interval(cell(results.latency, id, 0.5).p99)} |`;
  });
  return [
    `Static served **${num(slowdown.value)} times** as many requests per second as Nette rendering every request (${num(Math.min(...factors))} to ${num(Math.max(...factors))} times, depending on the machine).`,
    `Behind nginx's response cache, Nette reached **${num(cachedShare.value * 100)} %** of static throughput.`,
    '',
    `| Arm | Requests/s at ${concurrency} connections | CPU ms per request | p99 ms at half of Nette's capacity |`,
    '| --- | ---: | ---: | ---: |',
    ...rows,
    '',
    `Medians with 95 % bootstrap intervals over ${results.plan.runners} GitHub-hosted runners, ${results.plan.rounds} capacity and ${results.plan.latencyRounds} latency rounds each, measured at commit \`${results.commit.slice(0, 7)}\`.`,
    '',
    ...(results.headline.runtimes ? [`Compared with Nette, Rust served **${num(results.headline.runtimes.rust.value)} times** and Elixir **${num(results.headline.runtimes.elixir.value)} times** as many requests per second; reading the catalogue for every request, as PHP does, ${num(results.headline.runtimes.rustReading.value)} and ${num(results.headline.runtimes.elixirReading.value)} times.`, ''] : []),
    '![Requests per second and CPU time per request for each arm, on logarithmic axes](docs/results.svg)',
  ].join('\n');
}

function figure(results, root) {
  const echarts = createRequire(join(root, 'app/assets/package.json'))('echarts');
  const { concurrency } = results.headline;
  const names = results.arms.map((a) => a.name).reverse();
  const values = (key) => results.arms.map((a) => {
    const c = results.capacity.find((x) => x.arm === a.id && x.concurrency === concurrency);
    return { value: [c[key].value, a.name], label: { formatter: `${c.lowerBound && key === 'rps' ? '≥ ' : ''}${num(c[key].value)}` } };
  }).reverse();
  const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 900, height: 120 + 45 * names.length });
  const label = { show: true, position: 'right', color: '#475569', fontSize: 14 };
  const text = { color: '#475569', fontSize: 14 };
  chart.setOption({
    animation: false,
    backgroundColor: '#ffffff',
    title: [
      { text: `Requests per second, ${concurrency} connections`, left: 130, top: 8, textStyle: { fontSize: 15, color: '#0f172a' } },
      { text: 'CPU ms per request', left: 560, top: 8, textStyle: { fontSize: 15, color: '#0f172a' } },
    ],
    grid: [{ left: 130, width: 330, top: 44, bottom: 36 }, { left: 560, width: 260, top: 44, bottom: 36 }],
    xAxis: [0, 1].map((gridIndex) => ({ gridIndex, type: 'log', ...[{ min: 100, max: 1e6 }, { min: 0.01, max: 10 }][gridIndex], axisLabel: { ...text, fontSize: 12 }, splitLine: { lineStyle: { color: '#e2e8f0' } } })),
    // Points, not bars: on a logarithmic axis the length of a bar means nothing.
    yAxis: [0, 1].map((gridIndex) => ({ gridIndex, type: 'category', data: names, axisLabel: { ...text, show: gridIndex === 0 }, axisTick: { show: false } })),
    series: ['rps', 'cpuMs'].map((key, i) => ({
      type: 'scatter', symbolSize: 14, xAxisIndex: i, yAxisIndex: i, data: values(key), label, itemStyle: { color: i ? '#eb6834' : '#2a78d6' },
    })),
  });
  const svg = chart.renderToSVGString().replace(/zr\d+-/g, 'c-');
  chart.dispose(); // its timers would keep the process alive
  return `${svg}\n`;
}

/** The raw files with the number of the machine from the file name, in numeric order. */
export function load(dir) {
  return readdirSync(dir).filter((f) => f.endsWith('.json'))
    .map((f) => ({ ...JSON.parse(readFileSync(join(dir, f), 'utf8')), machine: Number(/(\d+)\.json$/.exec(f)[1]) }))
    .sort((a, b) => a.machine - b.machine);
}

/** Every single run as one CSV row, in the order it was measured. */
export function csv(raws) {
  const columns = {
    machine: (r, raw) => raw.machine,
    kind: (r) => r.kind,
    round: (r) => r.round,
    arm: (r) => r.arm,
    connections: (r) => r.concurrency,
    load: (r) => r.load,
    offered_rps: (r) => r.rate,
    requests: (r) => r.requests,
    rps: (r) => r.rps,
    p50_ms: (r) => r.p50,
    p99_ms: (r) => r.p99,
    cpu_ms_per_request: (r) => r.cpuMsPerRequest,
    server_cpu_percent: (r) => r.serverPercent,
    driver_cpu_percent: (r) => r.driverPercent,
  };
  const lines = raws.filter((raw) => !raw.invalid)
    .flatMap((raw) => raw.rounds.map((r) => Object.values(columns).map((get) => get(r, raw) ?? '').join(',')));
  return `${[Object.keys(columns).join(','), ...lines].join('\n')}\n`;
}

function main() {
  const { values: opt } = parseArgs({ options: { check: { type: 'boolean', default: false } } });
  const root = resolve(fileURLToPath(import.meta.url), '../..');
  const raws = load(join(root, 'bench/results/raw'));
  const results = summarise(raws);
  const page = readFileSync(join(root, 'README.md'), 'utf8');
  const block = /(<!-- results:begin -->\n)[\s\S]*?(\n<!-- results:end -->)/;
  if (!block.test(page)) throw new Error('README.md has no results block');
  const files = {
    'bench/results/results.json': `${JSON.stringify(results, null, 2)}\n`,
    'bench/results/rounds.csv': csv(raws),
    'docs/results.svg': figure(results, root),
    'README.md': page.replace(block, (_, begin, end) => begin + readme(results) + end),
  };
  const stale = Object.entries(files).filter(([file, text]) => {
    if (!opt.check) { writeFileSync(join(root, file), text); return false; }
    return readFileSync(join(root, file), 'utf8') !== text;
  });
  if (stale.length) {
    console.error(`stale, run node bench/report.mjs: ${stale.map(([file]) => file).join(', ')}`);
    process.exit(1);
  }
  console.log(`${opt.check ? 'Up to date' : 'Wrote'}: ${Object.keys(files).join(', ')}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
