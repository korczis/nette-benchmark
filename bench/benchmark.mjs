#!/usr/bin/env node
// Measures every arm on this host and writes the raw rounds to one JSON file. bench/report.mjs
// combines the files of several hosts. The run aborts, and writes nothing, when it is not valid.
//
//   node bench/benchmark.mjs --out bench/results/raw/local.json
//   node bench/benchmark.mjs --quick --out /tmp/quick.json   # exercises everything, measures nothing
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { median, rng, shuffle } from './stats.mjs';

const { values: opt } = parseArgs({
  options: {
    out: { type: 'string', default: 'bench/results/raw/local.json' },
    seed: { type: 'string', default: '1' },
    quick: { type: 'boolean', default: false },
  },
});
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = Number(opt.seed);
const random = rng(seed);

const ARMS = {
  static: 8001, 'static-aa': 8002, floor: 8003, cached: 8004, nette: 8005,
  rust: 8006, elixir: 8007, 'rust-reload': 8008, 'elixir-reload': 8009,
};
const RENDERED = ['nette', 'rust', 'elixir', 'rust-reload', 'elixir-reload']; // they serve every page
const PATHS = { '/hub': 'hub', '/projects': 'projects', '/projects/ai': 'category' };
const LEVELS = [1, 16, 64];
const LOADS = [0.25, 0.5, 0.75]; // of the nette arm's own capacity, the same rates for every arm
const plan = opt.quick
  ? { rounds: 1, seconds: 1, latencyRounds: 1, latencySeconds: 1, warmupSeconds: 1 }
  : { rounds: 5, seconds: 4, latencyRounds: 3, latencySeconds: 5, warmupSeconds: 10 };
const LIMITS = { stealPercent: 2, driverPercent: 80, serverPercent: 90 };

const SERVER = 'nb-server';
const DRIVER = 'nb-driver';
let pageBytes = 0; // the mean size of the measured pages
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });
const inDriver = (...args) => docker('exec', DRIVER, ...args);
const inServer = (script) => docker('exec', SERVER, 'sh', '-c', script).trim();
const say = (text) => console.error(`==> ${text}`);
class InvalidRun extends Error {}
const invalid = (reason) => { throw new InvalidRun(reason); };

/** Splits the CPUs in two without putting SMT siblings of one core on both sides. */
function splitCpus() {
  const text = docker('run', '--rm', '--entrypoint', 'sh', 'nette-bench:driver', '-c',
    'cat /sys/devices/system/cpu/cpu[0-9]*/topology/thread_siblings_list');
  const cores = [...new Set(text.trim().split('\n'))].map((list) => list.split(',').flatMap((part) => {
    const [from, to = from] = part.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  }));
  const server = [];
  const driver = [];
  for (const core of cores) {
    const side = server.length < 2 ? server : driver;
    if (side.length < 2) side.push(...core);
  }
  if (server.length !== 2 || driver.length !== 2) invalid(`needs two CPUs per side, got ${JSON.stringify(cores)}`);
  return { server: server.join(','), driver: driver.join(','), threadsPerCore: cores[0].length };
}

/** CPU seconds used so far by a container, from its own cgroup. */
const cpuSeconds = (name) => Number(/usage_usec (\d+)/.exec(docker('exec', name, 'cat', '/sys/fs/cgroup/cpu.stat'))[1]) / 1e6;
/** Host CPU ticks: [stolen by the hypervisor, all]. */
function ticks() {
  const t = inDriver('head', '-1', '/proc/stat').trim().split(/\s+/).slice(1, 9).map(Number);
  return [t[7], t.reduce((a, b) => a + b, 0)];
}

/** Runs one load and adds what it cost: CPU of each side and stolen time. */
function measured(cell, load) {
  const before = [cpuSeconds(SERVER), cpuSeconds(DRIVER), ticks()];
  const result = load();
  const after = [cpuSeconds(SERVER), cpuSeconds(DRIVER), ticks()];
  const { errors, seconds, ...rest } = result;
  if (!rest.requests) invalid(`${cell}: no request was answered`);
  if (errors.length) invalid(`${cell}: ${errors.join(', ')}`);
  return {
    ...rest,
    cpuMsPerRequest: ((after[0] - before[0]) * 1000) / result.requests,
    serverPercent: ((after[0] - before[0]) / seconds / 2) * 100,
    driverPercent: ((after[1] - before[1]) / seconds / 2) * 100,
    steal: after[2].map((v, i) => v - before[2][i]),
  };
}

function capacity(arm, concurrency, seconds) {
  return measured(`${arm} at concurrency ${concurrency}`, () => {
    const out = inDriver('wrk', '-t', String(Math.min(2, concurrency)), '-c', String(concurrency),
      '-d', `${seconds}s`, '-s', '/bench/driver/wrk.lua', `http://127.0.0.1:${ARMS[arm]}`);
    const r = JSON.parse(out.trim().split('\n').pop());
    const errors = ['connect', 'read', 'write', 'status', 'timeout'].filter((k) => r[k]).map((k) => `${r[k]} ${k} error(s)`);
    // The body hashes are checked before and after; this catches a wrong page under load.
    const bytes = r.bytes / r.requests;
    if (Math.abs(bytes / pageBytes - 1) > 0.05) errors.push(`${bytes.toFixed(0)} bytes per response, expected about ${pageBytes.toFixed(0)}`);
    return { seconds: r.seconds, requests: r.requests, errors, bytesPerRequest: bytes, rps: r.requests / r.seconds, p50: r.p50, p99: r.p99 };
  });
}

function latency(arm, rate, seconds) {
  return measured(`${arm} at ${rate} req/s`, () => {
    const out = inDriver('oha', '--no-tui', '--output-format', 'json', '--latency-correction', '-c', '64',
      '-q', String(rate), '-z', `${seconds}s`, '--urls-from-file', `/tmp/urls-${arm}`);
    const r = JSON.parse(out);
    const requests = r.statusCodeDistribution['200'] ?? 0;
    // oha drops what is still in flight at the deadline and reports that as an error of its own.
    const errors = [
      ...Object.entries(r.statusCodeDistribution).filter(([code]) => code !== '200'),
      ...Object.entries(r.errorDistribution).filter(([name]) => name !== 'aborted due to deadline'),
    ].map(([name, count]) => `${count} x ${name}`);
    const ms = (p) => r.latencyPercentiles[p] * 1000;
    return { seconds: r.summary.total, requests, errors, rps: requests / r.summary.total, p50: ms('p50'), p99: ms('p99') };
  });
}

/** Every arm must return the same bytes for every page; the cached arm must answer from its cache. */
function assertSameBodies() {
  for (const [path, name] of Object.entries(PATHS)) {
    const want = inServer(`sha256sum < /tmp/snapshot/${name}.html`);
    for (const [arm, port] of Object.entries(ARMS)) {
      const url = `http://127.0.0.1:${port}${path}`;
      if (inServer(`curl -fsS '${url}' | sha256sum`) !== want) invalid(`${arm} ${path}: body differs from the snapshot`);
      const head = inServer(`curl -sS -o /dev/null -D - '${url}'`);
      if (!/^HTTP\/1.1 200/.test(head)) invalid(`${arm} ${path}: not a 200`);
      if (/^x-cache: hit/im.test(head) !== (arm === 'cached')) invalid(`${arm} ${path}: unexpected cache state`);
    }
  }
}

/** The arms that render must agree on every page of the catalogue, in both languages. */
function assertSameSite() {
  const keys = JSON.parse(readFileSync(`${root}/data/projects.json`, 'utf8')).categories.map((c) => c.key);
  const paths = ['', '/cs'].flatMap((language) => ['/hub', '/projects', ...keys.map((k) => `/projects/${k}`)].map((p) => language + p));
  const sums = (arm) => inServer(`for p in ${paths.join(' ')}; do curl -fsS "http://127.0.0.1:${ARMS[arm]}$p" | sha256sum; done`).split('\n');
  const want = sums('nette');
  for (const arm of RENDERED) {
    const different = sums(arm).findIndex((sum, i) => sum !== want[i]);
    if (different >= 0) invalid(`${arm} ${paths[different]}: body differs from Nette`);
  }
  return paths.length;
}

/** Memory of each program after the load, in bytes: private pages, and shared ones counted once. */
function memory() {
  const out = {};
  for (const line of inServer("awk 'FNR == 1 { if (name) print name, anon, shared; name = anon = shared = 0 } /^Name:/ { name = $2 } /^RssAnon:/ { anon = $2 } /^RssShmem:/ { shared = $2 } END { print name, anon, shared }' /proc/[0-9]*/status").split('\n')) {
    const [name, anon, shared] = line.split(' ');
    out[name] ??= { anon: 0, shared: 0 };
    out[name].anon += Number(anon);
    out[name].shared = Math.max(out[name].shared, Number(shared));
  }
  const bytes = (name) => {
    if (!out[name]) invalid(`${name} is not running after the measurement`);
    return (out[name].anon + out[name].shared) * 1024;
  };
  return { nette: bytes('php-fpm'), rust: bytes('bench-rust'), elixir: bytes('beam.smp') };
}

function cleanup() {
  try { docker('rm', '-f', SERVER, DRIVER); } catch { /* not running */ }
}

function main() {
  const dirty = execFileSync('git', ['status', '--porcelain', '--', '.', ':!bench/results'], { cwd: root, encoding: 'utf8' });
  if (dirty && !opt.quick) invalid('there are uncommitted changes, so no commit describes what would be measured');
  cleanup();
  say('Building the images');
  const commit = process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  docker('build', '-q', '-f', `${root}/docker/Dockerfile`, '-t', 'nette-bench:nette', root);
  docker('build', '-q', '-f', `${root}/bench/server/Dockerfile`, '-t', 'nette-bench:server', `${root}/bench/arms`);
  docker('build', '-q', '-t', 'nette-bench:driver', `${root}/bench/driver`);

  const cpus = splitCpus();
  docker('run', '-d', '--name', SERVER, '--cpuset-cpus', cpus.server, '--no-healthcheck', '-v', `${root}/bench:/bench:ro`,
    '--entrypoint', '/bench/server/start.sh', 'nette-bench:server');
  docker('run', '-d', '--name', DRIVER, '--cpuset-cpus', cpus.driver, '--network', `container:${SERVER}`,
    '-v', `${root}/bench:/bench:ro`, 'nette-bench:driver');

  say('Taking the snapshot from the nette arm and checking that all arms agree');
  for (const arm of RENDERED) inServer(`curl -fsS -o /dev/null --retry 40 --retry-delay 1 --retry-all-errors http://127.0.0.1:${ARMS[arm]}/hub`);
  inServer('mkdir -p /tmp/snapshot');
  for (const [path, name] of Object.entries(PATHS)) {
    inServer(`curl -fsS 'http://127.0.0.1:${ARMS.nette}${path}' > /tmp/snapshot/${name}.html && curl -fsS -o /dev/null 'http://127.0.0.1:${ARMS.cached}${path}'`);
  }
  assertSameBodies();
  const comparedPages = assertSameSite();
  pageBytes = Number(inServer('cat /tmp/snapshot/*.html | wc -c')) / Object.keys(PATHS).length;
  for (const [arm, port] of Object.entries(ARMS)) {
    inDriver('sh', '-c', `printf '%s\\n' ${Object.keys(PATHS).map((p) => `http://127.0.0.1:${port}${p}`).join(' ')} > /tmp/urls-${arm}`);
  }

  say('Warming up');
  for (const arm of ['static', 'floor', 'cached']) capacity(arm, 16, 1);
  for (const arm of RENDERED) capacity(arm, 16, plan.warmupSeconds);

  const rounds = [];
  for (let round = 0; round < plan.rounds; round++) {
    say(`Capacity, round ${round + 1} of ${plan.rounds}`);
    const cells = Object.keys(ARMS).flatMap((arm) => LEVELS.map((concurrency) => ({ arm, concurrency })));
    for (const cell of shuffle(cells, random)) {
      rounds.push({ kind: 'capacity', round, ...cell, ...capacity(cell.arm, cell.concurrency, plan.seconds) });
    }
  }
  const netteMax = median(rounds.filter((r) => r.arm === 'nette' && r.concurrency === 16).map((r) => r.rps));
  for (let round = 0; round < plan.latencyRounds; round++) {
    say(`Latency at fixed rates, round ${round + 1} of ${plan.latencyRounds}`);
    const cells = Object.keys(ARMS).filter((a) => a !== 'static-aa').flatMap((arm) => LOADS.map((load) => ({ arm, load })));
    for (const cell of shuffle(cells, random)) {
      const rate = Math.round(netteMax * cell.load);
      const r = latency(cell.arm, rate, plan.latencySeconds);
      if (!opt.quick && r.rps < rate * 0.95) invalid(`${cell.arm} did not keep up with ${rate} req/s`);
      rounds.push({ kind: 'latency', round, ...cell, rate, ...r });
    }
  }
  assertSameBodies();

  const [stolen, total] = rounds.reduce(([a, b], r) => [a + r.steal[0], b + r.steal[1]], [0, 0]);
  const stealPercent = (stolen / total) * 100;
  if (stealPercent > LIMITS.stealPercent) invalid(`the hypervisor stole ${stealPercent.toFixed(1)} % of the CPU time`);

  const lock = JSON.parse(readFileSync(`${root}/app/composer.lock`, 'utf8'));
  const version = (name) => lock.packages.find((p) => p.name === name).version.replace(/^v/, '');
  const locked = (pattern, file) => pattern.exec(readFileSync(`${root}/bench/arms/${file}`, 'utf8'))[1];
  const lines = (...ext) => Number(inServer(`find /var/www/app/src ${ext.map((e) => `-name '*.${e}'`).join(' -o ')} | xargs cat | wc -l`));
  const size = (path) => Number(inServer(`curl -fsS 'http://127.0.0.1:${ARMS.nette}${path}' | wc -c`));
  const css = Number(inServer('wc -c < /var/www/app/www/assets/app.css'));
  const result = {
    schema: 'nette-benchmark/raw/v3',
    generatedAt: new Date().toISOString(),
    commit,
    quick: opt.quick,
    seed,
    plan: { ...plan, levels: LEVELS, loads: LOADS, paths: Object.keys(PATHS), limits: LIMITS },
    host: {
      cpu: inServer("sed -n 's/^model name[^:]*: //p' /proc/cpuinfo | head -1") || 'not reported',
      arch: inServer('uname -m'),
      vcpus: Number(inDriver('grep', '-c', '^processor', '/proc/cpuinfo')),
      ...cpus,
      stealPercent,
    },
    versions: {
      php: inServer('php -r "echo PHP_VERSION;"'),
      nginx: inServer('nginx -v 2>&1').replace(/.*\//, ''),
      nette: version('nette/application'),
      latte: version('latte/latte'),
      axum: locked(/name = "axum"\nversion = "([^"]+)"/, 'rust/Cargo.lock'),
      bandit: locked(/:bandit, "([^"]+)"/, 'elixir/mix.lock'),
      wrk: inDriver('sh', '-c', 'wrk -v 2>&1 | head -1').split(' ')[1],
      oha: inDriver('oha', '--version').trim().split(' ')[1],
    },
    footprint: {
      imageBytes: Number(docker('image', 'inspect', 'nette-bench:nette', '-f', '{{.Size}}')),
      memoryBytes: memory(),
      comparedPages,
      composerPackages: lock.packages.length,
      phpLines: lines('php'),
      templateLines: lines('latte'),
      homeHtmlBytes: size('/hub'),
      cssBytes: css,
    },
    rounds,
  };
  write(result);
}

function write(result) {
  mkdirSync(dirname(resolve(opt.out)), { recursive: true });
  writeFileSync(opt.out, `${JSON.stringify(result, null, 1)}\n`);
  say(`Wrote ${opt.out}`);
}

try {
  main();
} catch (error) {
  // A rejected machine leaves a file too, so the report can say how many there were and why.
  if (error instanceof InvalidRun) {
    write({ schema: 'nette-benchmark/raw/v3', generatedAt: new Date().toISOString(), seed, invalid: error.message });
  }
  throw error;
} finally {
  cleanup();
}
