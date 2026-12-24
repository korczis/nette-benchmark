#!/usr/bin/env node
// Host-independent HTTP load driver. No dependencies, so it runs the same in a
// node:alpine container on any host. Keep-alive, fixed concurrency, fixed wall-clock
// duration; records every request's latency and reports percentiles and throughput.
//
// Usage:
//   node run.mjs --base http://127.0.0.1:8080 --label nette \
//       --paths / /projects /projects/ai --conc 50 --duration 10 --warmup 3
import http from 'node:http';
import { performance } from 'node:perf_hooks';

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const next = argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
};
const optList = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const out = [];
  for (let j = i + 1; j < argv.length && !argv[j].startsWith('--'); j++) out.push(argv[j]);
  return out.length ? out : def;
};

const base = String(opt('base', 'http://127.0.0.1:8080')).replace(/\/$/, '');
const label = String(opt('label', 'target'));
const paths = optList('paths', ['/']);
const conc = Number(opt('conc', 50));
const durationMs = Number(opt('duration', 10)) * 1000;
const warmupMs = Number(opt('warmup', 3)) * 1000;

const agent = new http.Agent({ keepAlive: true, maxSockets: conc });

function once(url) {
  return new Promise((resolve) => {
    const start = performance.now();
    const req = http.get(url, { agent }, (res) => {
      let bytes = 0;
      res.on('data', (c) => (bytes += c.length));
      res.on('end', () =>
        resolve({ ms: performance.now() - start, code: res.statusCode, bytes }),
      );
    });
    req.on('error', () => resolve({ ms: performance.now() - start, code: 0, bytes: 0 }));
  });
}

async function phase(endAt, record) {
  let idx = 0;
  async function worker() {
    while (performance.now() < endAt) {
      const url = base + paths[idx++ % paths.length];
      const r = await once(url);
      if (record) record(r);
    }
  }
  await Promise.all(Array.from({ length: conc }, () => worker()));
}

function pct(sorted, p) {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[i];
}

const main = async () => {
  // Warm the caches (DI container compile, Latte compile, opcache) before measuring.
  await phase(performance.now() + warmupMs, null);

  const lat = [];
  let ok = 0;
  let bad = 0;
  let bytes = 0;
  const t0 = performance.now();
  await phase(performance.now() + durationMs, (r) => {
    if (r.code >= 200 && r.code < 400) {
      ok++;
      lat.push(r.ms);
      bytes += r.bytes;
    } else {
      bad++;
    }
  });
  const wall = (performance.now() - t0) / 1000;
  lat.sort((a, b) => a - b);
  const total = ok + bad;

  const result = {
    label,
    base,
    paths,
    concurrency: conc,
    durationSeconds: Number(wall.toFixed(3)),
    requests: total,
    ok,
    failed: bad,
    rps: Number((ok / wall).toFixed(1)),
    latencyMs: {
      min: Number((lat[0] ?? 0).toFixed(2)),
      p50: Number(pct(lat, 50).toFixed(2)),
      p90: Number(pct(lat, 90).toFixed(2)),
      p99: Number(pct(lat, 99).toFixed(2)),
      max: Number((lat[lat.length - 1] ?? 0).toFixed(2)),
      mean: Number((lat.reduce((a, b) => a + b, 0) / (lat.length || 1)).toFixed(2)),
    },
    bytesPerResponseMean: ok ? Math.round(bytes / ok) : 0,
  };
  process.stdout.write(JSON.stringify(result) + '\n');
};

main();
