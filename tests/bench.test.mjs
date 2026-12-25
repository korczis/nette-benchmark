// The statistics and the report, on data whose right answer is known.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, median, rng, shuffle } from '../bench/stats.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dataset } from '../bench/extract-data.mjs';
import { csv, interval, load, num, summarise } from '../bench/report.mjs';

test('median, and a shuffle that a seed reproduces', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(shuffle(items, rng(7)), shuffle(items, rng(7)));
  assert.notDeepEqual(shuffle(items, rng(7)), shuffle(items, rng(8)));
  assert.deepEqual(shuffle(items, rng(7)).sort(), items);
});

test('the interval covers the estimate, and runners that disagree widen it', () => {
  assert.deepEqual(estimate([[5, 5], [5, 5], [5, 5]]), { value: 5, low: 5, high: 5 });
  const close = estimate([[9, 10, 11], [9, 10, 11], [9, 10, 11]]);
  const apart = estimate([[1, 2, 3], [9, 10, 11], [19, 20, 21]]);
  assert.ok(close.low <= 10 && close.high >= 10);
  assert.ok(apart.high - apart.low > close.high - close.low);
});

const RPS = { static: 1000, 'static-aa': 1000, cached: 980, floor: 200, nette: 20 };
function raw({ driverPercent = 30, commit = 'abcdef0', quick = false, slow = 1 } = {}) {
  const plan = { rounds: 2, seconds: 1, levels: [1, 64], loads: [0.5], limits: { driverPercent: 80, serverPercent: 90 } };
  const rounds = [0, 1].flatMap((round) => Object.entries(RPS).flatMap(([arm, rps]) => [
    ...plan.levels.map((concurrency) => ({
      kind: 'capacity', round, arm, concurrency, rps: rps / slow, cpuMsPerRequest: (2000 / rps) * slow, p50: 1, p99: 2, driverPercent, serverPercent: 60,
    })),
    { kind: 'latency', round, arm, load: 0.5, rate: 10, p50: 1, p99: 2 },
  ]));
  return { generatedAt: '2026-01-01T00:00:00Z', commit, quick, plan, versions: {}, footprint: {}, host: {}, rounds };
}

const five = (options) => Array.from({ length: 5 }, () => raw(options));

test('the summary pairs the arms, so a slow runner does not move a ratio', () => {
  const s = summarise([1, 2, 3, 4, 5].map((slow) => raw({ slow })));
  assert.deepEqual(Object.values(s.headline.slowdown).map((v) => Number(v.toFixed(9))), [50, 50, 50]);
  assert.equal(s.headline.cachedShare.value, 0.98);
  assert.deepEqual(s.runners.map((r) => [r.staticRps, Math.round(r.slowdown)]), [[1000, 50], [500, 50], [1000 / 3, 50], [250, 50], [200, 50]]);
  assert.equal(s.headline.aa.value, 1);
  assert.ok(Math.abs(s.headline.frameworkShare.value - 0.9) < 1e-9);
  assert.deepEqual(s.hypotheses.map((h) => h.verdict), ['supported', 'supported', 'supported', 'supported']);
  assert.ok(s.capacity.every((c) => !c.lowerBound));
  assert.ok(!s.capacity.some((c) => c.arm === 'static-aa'));
});

test('the arms of other runtimes add their ratios and hypotheses', () => {
  Object.assign(RPS, { rust: 400, elixir: 60, 'rust-reload': 160, 'elixir-reload': 30 });
  const s = summarise(five());
  for (const arm of ['rust', 'elixir', 'rust-reload', 'elixir-reload']) delete RPS[arm];
  const round = (v) => Number(v.value.toFixed(9));
  assert.deepEqual(Object.fromEntries(Object.entries(s.headline.runtimes).map(([k, v]) => [k, round(v)])),
    { rust: 20, elixir: 3, rustReading: 8, elixirReading: 1.5, rustKept: 0.4, elixirKept: 0.5 });
  assert.deepEqual(s.hypotheses.slice(4).map((h) => [h.id, h.verdict]),
    [['H5', 'supported'], ['H6', 'supported'], ['H7', 'refuted'], ['H8', 'refuted']]);
  assert.equal(s.arms.length, 8);
  assert.equal(s.runners[0].rustRps, 400);
  assert.equal(summarise(five()).headline.runtimes, undefined);
});

test('a saturated driver marks the result as a lower bound', () => {
  const bounds = (driverPercent) => summarise(five({ driverPercent })).capacity.map((c) => [c.concurrency, c.lowerBound]);
  assert.ok(bounds(95).every(([, bound]) => bound));
  // One connection means one wrk thread: half of the two CPUs is already all it can use.
  assert.ok(bounds(48).every(([concurrency, bound]) => bound === (concurrency === 1)));
});

test('a verdict that a saturated driver could turn over is left undecided', () => {
  const verdict = (limited, rps) => {
    const raws = five();
    for (const r of raws.flatMap((x) => x.rounds)) {
      if (rps[r.arm]) r.rps = rps[r.arm];
      if (r.arm === limited) r.driverPercent = 95;
    }
    return summarise(raws).hypotheses.slice(0, 2).map((h) => h.verdict);
  };
  const close = { static: 100, nette: 20 };
  assert.equal(verdict('', close)[0], 'refuted');
  assert.equal(verdict('static', close)[0], 'undecided', 'static may be faster than measured');
  assert.equal(verdict('static', {})[0], 'supported', 'a faster static only strengthens it');
  assert.equal(verdict('', {})[1], 'supported');
  assert.equal(verdict('static', {})[1], 'undecided', 'the share of a faster static would be smaller');
});

test('refuses too few runners, quick runs and mixed commits', () => {
  assert.throws(() => summarise(five().slice(1)), /at least 5/);
  assert.throws(() => summarise([...five(), raw({ quick: true })]), /--quick/);
  assert.throws(() => summarise([...five(), raw({ commit: '1234567' })]), /different commits/);
});

test('a rejected machine is counted with its reason and measures nothing', () => {
  const rejected = { machine: 6, invalid: 'the hypervisor stole 3.0 % of the CPU time' };
  const s = summarise([...five(), rejected]);
  assert.equal(s.plan.runners, 5);
  assert.deepEqual(s.rejected, [{ machine: 6, reason: rejected.invalid }]);
  assert.equal(csv([rejected]).trim().split('\n').length, 1);
  assert.throws(() => summarise([...five().slice(1), rejected]), /got 4/);
});

test('a machine keeps the number of its file, in numeric order', () => {
  const dir = mkdtempSync(join(tmpdir(), 'raw-'));
  for (const n of [10, 2, 1]) writeFileSync(join(dir, `runner-${n}.json`), '{}');
  assert.deepEqual(load(dir).map((r) => r.machine), [1, 2, 10]);
  rmSync(dir, { recursive: true });
});

test('numbers keep three significant digits', () => {
  assert.equal(num(96161), '96,200');
  assert.equal(num(0.018712), '0.0187');
  assert.equal(interval({ value: 2, low: 1.5, high: 2.25 }), '2 (1.5–2.25)');
});

test('the CSV file holds every run of every machine, with empty cells where nothing applies', () => {
  const raws = [{ ...raw(), machine: 1 }, { ...raw({ slow: 2 }), machine: 2 }];
  const [head, ...rows] = csv(raws).trim().split('\n').map((line) => line.split(','));
  assert.equal(rows.length, raws[0].rounds.length + raws[1].rounds.length);
  assert.ok(rows.every((row) => row.length === head.length));
  const cell = (row, name) => row[head.indexOf(name)];
  assert.equal(cell(rows.at(-1), 'machine'), '2');
  assert.equal(cell(rows.find((r) => cell(r, 'kind') === 'latency'), 'connections'), '');
});

test('the extractor fills what the hub leaves out and refuses a project without a repo', () => {
  const data = dataset({
    categories: { web: { name: 'Web' }, ai: {} },
    projects: [{ repo: 'a', summary: ' two\n  words ', featured: true }, { repo: 'b', name: 'B', url: 'https://b', category: 'web' }],
  });
  assert.deepEqual(data.categories.map((c) => [c.key, c.name, c.name_cs, c.icon]), [['web', 'Web', 'Web', 'square'], ['ai', 'ai', 'ai', 'square']]);
  assert.deepEqual(data.projects.map((p) => [p.name, p.summary, p.category, p.url, p.featured]), [['a', 'two words', 'tools', null, true], ['B', '', 'web', 'https://b', false]]);
  assert.throws(() => dataset({ projects: [{ name: 'x' }] }), /without a repo: x/);
  const committed = JSON.parse(readFileSync(new URL('../data/projects.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(committed.projects[0]), Object.keys(data.projects[0]), 'the committed dataset has the same shape');
});

test('the repository holds no Python', () => {
  const files = execFileSync('git', ['ls-files'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
  assert.deepEqual(files.split('\n').filter((f) => /\.(py|ipynb)$/.test(f)), []);
});
