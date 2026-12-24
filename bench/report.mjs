#!/usr/bin/env node
// Turns the two load-test results and the collected static metrics into one
// results.json and a derived Markdown report. Every number here comes from a
// measurement passed in; nothing is typed by hand.
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const get = (name, def = '') => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? def : argv[i + 1];
};
const num = (name) => Number(get(name, '0')) || 0;

const nette = JSON.parse(get('nette', '{}'));
const stat = JSON.parse(get('static', '{}'));

const results = {
  generatedAt: new Date().toISOString(),
  host: get('host'),
  php: get('phpVer'),
  runtime: { nette, static: stat },
  derived: {
    rps: { nette: nette.rps, static: stat.rps },
    latencyP50Ms: { nette: nette.latencyMs?.p50, static: stat.latencyMs?.p50 },
    latencyP99Ms: { nette: nette.latencyMs?.p99, static: stat.latencyMs?.p99 },
    staticVsNetteRpsRatio: nette.rps ? Number((stat.rps / nette.rps).toFixed(2)) : null,
    netteRenderOverheadMsP50:
      stat.latencyMs?.p50 != null && nette.latencyMs?.p50 != null
        ? Number((nette.latencyMs.p50 - stat.latencyMs.p50).toFixed(2))
        : null,
  },
  footprint: {
    netteResidentMemoryKb: num('netteMemKb'),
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
  security: {
    headers: get('headers').split('\n').map((s) => s.trim()).filter(Boolean),
  },
};

const outDir = path.resolve('bench/results');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2) + '\n');

const d = results.derived;
const f = results.footprint;
const c = results.complexity;
const kb = (n) => `${(n / 1024).toFixed(1)}&nbsp;KB`;
const md = `# Benchmark results

> Generated ${results.generatedAt} on \`${results.host}\`, PHP ${results.php}.
> Regenerate with \`bench/benchmark.sh\`; this file is derived and must not be edited by hand.

**What is compared.** The same three pages (home, projects index, one category),
rendering the same catalogue, served two ways on one host: **Nette** renders each
request through its presenters and Latte templates; **static** serves the identical
HTML snapshot through plain nginx. The gap between them is the cost of rendering
dynamically rather than shipping a prebuilt file.

## Runtime (concurrency ${nette.concurrency}, ${nette.durationSeconds}s each)

| Metric | Nette (dynamic) | Static (nginx) |
| --- | ---: | ---: |
| Requests served | ${nette.ok} | ${stat.ok} |
| Throughput (req/s) | **${nette.rps}** | **${stat.rps}** |
| Latency p50 (ms) | ${nette.latencyMs?.p50} | ${stat.latencyMs?.p50} |
| Latency p90 (ms) | ${nette.latencyMs?.p90} | ${stat.latencyMs?.p90} |
| Latency p99 (ms) | ${nette.latencyMs?.p99} | ${stat.latencyMs?.p99} |
| Mean latency (ms) | ${nette.latencyMs?.mean} | ${stat.latencyMs?.mean} |
| Failed requests | ${nette.failed} | ${stat.failed} |

- Static serves **${d.staticVsNetteRpsRatio}×** the throughput of Nette on this hardware.
- Dynamic rendering adds **${d.netteRenderOverheadMsP50}&nbsp;ms** at p50 over serving a prebuilt file.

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

${results.security.headers.map((h) => `- \`${h}\``).join('\n') || '- (none captured)'}

## How to read this

This is not "Nette is slow". A per-request framework will always serve fewer
requests than a web server handing back a file — that is arithmetic, not a verdict.
What the numbers bound is the *price* of dynamic rendering for this content, and
whether that price buys anything the static build does not. For a catalogue that
changes a few times a week, the static build wins on every axis here. The honest
conclusion is about fit, not worth: measure, then choose per workload.
`;

fs.mkdirSync(path.resolve('docs'), { recursive: true });
fs.writeFileSync(path.resolve('docs/RESULTS.md'), md);
console.log('wrote bench/results/results.json and docs/RESULTS.md');
