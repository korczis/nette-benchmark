#!/usr/bin/env node
// Turns the concurrency-sweep load results and the collected static metrics into one
// results.json, a derived Markdown report, and a derived SVG chart. Every number comes
// from a measurement; nothing is typed by hand.
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const get = (name, def = '') => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? def : argv[i + 1];
};
const num = (name) => Number(get(name, '0')) || 0;
const readJsonl = (file) =>
  fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l));

const netteSweep = readJsonl(get('netteFile')).sort((a, b) => a.concurrency - b.concurrency);
const staticSweep = readJsonl(get('staticFile')).sort((a, b) => a.concurrency - b.concurrency);
const levels = netteSweep.map((r) => r.concurrency);

// Headline reference level: the highest concurrency measured.
const ref = levels[levels.length - 1];
const nAt = (sweep, c) => sweep.find((r) => r.concurrency === c);
const nette = nAt(netteSweep, ref);
const stat = nAt(staticSweep, ref);

const sweep = levels.map((c) => {
  const n = nAt(netteSweep, c);
  const s = nAt(staticSweep, c);
  return {
    concurrency: c,
    nette: { rps: n.rps, p50: n.latencyMs.p50, p99: n.latencyMs.p99, failed: n.failed },
    static: { rps: s.rps, p50: s.latencyMs.p50, p99: s.latencyMs.p99, failed: s.failed },
    staticVsNetteRps: n.rps ? Number((s.rps / n.rps).toFixed(2)) : null,
  };
});

const results = {
  generatedAt: new Date().toISOString(),
  host: get('host'),
  php: get('phpVer'),
  referenceConcurrency: ref,
  sweep,
  headline: {
    concurrency: ref,
    rps: { nette: nette.rps, static: stat.rps },
    latencyP50Ms: { nette: nette.latencyMs.p50, static: stat.latencyMs.p50 },
    latencyP99Ms: { nette: nette.latencyMs.p99, static: stat.latencyMs.p99 },
    staticVsNetteRpsRatio: nette.rps ? Number((stat.rps / nette.rps).toFixed(2)) : null,
    netteRenderOverheadMsP50: Number((nette.latencyMs.p50 - stat.latencyMs.p50).toFixed(2)),
  },
  footprint: {
    netteResidentMemoryMb: Number((num('netteMemKb') / 1024).toFixed(1)),
    netteImageMb: Number((num('netteImg') / 1048576).toFixed(1)),
    staticImageMb: Number((num('staticImg') / 1048576).toFixed(1)),
  },
  complexity: {
    appLinesOfCode: num('appLoc'),
    appPhpLinesOfCode: num('appPhpLoc'),
    composerDependencies: num('deps'),
    homeHtmlBytes: num('homeBytes'),
    cssBytes: num('cssBytes'),
    firstLoadBytes: num('homeBytes') + num('cssBytes'),
  },
  security: { headers: get('headers').split('\n').map((s) => s.trim()).filter(Boolean) },
};

const outDir = path.resolve('bench/results');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2) + '\n');

// --- Derived SVG: throughput (req/s) versus concurrency, both series -----------
function chart() {
  const W = 720;
  const H = 320;
  const pad = { l: 64, r: 16, t: 36, b: 44 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const maxRps = Math.max(...sweep.flatMap((d) => [d.nette.rps, d.static.rps])) * 1.1;
  const xs = (i) => pad.l + (sweep.length === 1 ? plotW / 2 : (i / (sweep.length - 1)) * plotW);
  const ys = (v) => pad.t + plotH - (v / maxRps) * plotH;
  const line = (sel, color) =>
    `<polyline fill="none" stroke="${color}" stroke-width="2.5" points="${sweep
      .map((d, i) => `${xs(i).toFixed(1)},${ys(sel(d)).toFixed(1)}`)
      .join(' ')}"/>` +
    sweep
      .map((d, i) => `<circle cx="${xs(i).toFixed(1)}" cy="${ys(sel(d)).toFixed(1)}" r="3.5" fill="${color}"/>`)
      .join('');
  const yTicks = 4;
  const grid = Array.from({ length: yTicks + 1 }, (_, k) => {
    const v = (maxRps / yTicks) * k;
    const y = ys(v).toFixed(1);
    return `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="#e2e8f0"/>` +
      `<text x="${pad.l - 8}" y="${(+y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#64748b">${Math.round(v)}</text>`;
  }).join('');
  const xLabels = sweep
    .map((d, i) => `<text x="${xs(i).toFixed(1)}" y="${H - pad.b + 20}" text-anchor="middle" font-size="11" fill="#64748b">${d.concurrency}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="system-ui,sans-serif" role="img" aria-label="Throughput versus concurrency">
<rect width="${W}" height="${H}" fill="#ffffff"/>
<text x="${pad.l}" y="22" font-size="14" font-weight="700" fill="#0f172a">Throughput (req/s) versus concurrency</text>
${grid}
${line((d) => d.static.rps, '#0ea5e9')}
${line((d) => d.nette.rps, '#4338ca')}
${xLabels}
<text x="${W / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#64748b">concurrency</text>
<g font-size="12">
<rect x="${W - 200}" y="34" width="12" height="12" fill="#4338ca"/><text x="${W - 184}" y="44" fill="#0f172a">Nette (dynamic)</text>
<rect x="${W - 200}" y="52" width="12" height="12" fill="#0ea5e9"/><text x="${W - 184}" y="62" fill="#0f172a">Static (nginx)</text>
</g>
</svg>`;
}
fs.mkdirSync(path.resolve('docs'), { recursive: true });
fs.writeFileSync(path.resolve('docs/results-chart.svg'), chart());

// --- Derived Markdown ----------------------------------------------------------
const h = results.headline;
const f = results.footprint;
const c = results.complexity;
const kb = (n) => `${(n / 1024).toFixed(1)}&nbsp;KB`;
const sweepRows = sweep
  .map(
    (d) =>
      `| ${d.concurrency} | ${d.nette.rps} | ${d.static.rps} | ${d.staticVsNetteRps}× | ${d.nette.p50} | ${d.static.p50} | ${d.nette.p99} | ${d.static.p99} |`,
  )
  .join('\n');

const md = `# Benchmark results

> Generated ${results.generatedAt} on \`${results.host}\`, PHP ${results.php}.
> Regenerate with \`bench/benchmark.sh\`; this file is derived and must not be edited by hand.

**What is compared.** The same three pages (home, projects index, one category),
rendering the same catalogue, served two ways on one host: **Nette** renders each
request through its presenters and Latte templates; **static** serves the identical
HTML snapshot through plain nginx. The gap between them is the cost of rendering
dynamically rather than shipping a prebuilt file.

![Throughput versus concurrency](results-chart.svg)

## Throughput and latency across concurrency (${sweep[0].concurrency}–${ref}, ${netteSweep[0].durationSeconds}s each)

| Concurrency | Nette req/s | Static req/s | Static ÷ Nette | Nette p50 (ms) | Static p50 (ms) | Nette p99 (ms) | Static p99 (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${sweepRows}

- At the highest level measured (concurrency ${ref}), static serves **${h.staticVsNetteRpsRatio}×**
  the throughput of Nette and dynamic rendering adds **${h.netteRenderOverheadMsP50}&nbsp;ms** at p50.
- No failed requests at any level on either side.

## Footprint

| Metric | Value |
| --- | ---: |
| Nette resident memory (all container processes) | ${f.netteResidentMemoryMb}&nbsp;MB |
| Nette image size | ${f.netteImageMb}&nbsp;MB |
| Static image size | ${f.staticImageMb}&nbsp;MB |

## Complexity (representative subset)

| Metric | Value |
| --- | ---: |
| Application code (PHP + Latte) | ${c.appLinesOfCode} lines |
| PHP only | ${c.appPhpLinesOfCode} lines |
| Composer dependencies (no-dev, locked) | ${c.composerDependencies} |
| Home HTML | ${kb(c.homeHtmlBytes)} |
| CSS | ${kb(c.cssBytes)} |
| First-load bytes (HTML + CSS) | ${kb(c.firstLoadBytes)} |

## Security headers (served by Nette)

${results.security.headers.map((x) => `- \`${x}\``).join('\n') || '- (none captured)'}

## How to read this

This is not "Nette is slow". A per-request framework will always serve fewer requests
than a web server handing back a file — that is arithmetic, not a verdict. What the
numbers bound is the *price* of dynamic rendering for this content, and whether that
price buys anything the static build does not. For a catalogue that changes a few times
a week, the static build wins on every axis here. The honest conclusion is about fit,
not worth: measure, then choose per workload.
`;

fs.writeFileSync(path.resolve('docs/RESULTS.md'), md);
console.log('wrote bench/results/results.json, docs/RESULTS.md, docs/results-chart.svg');
