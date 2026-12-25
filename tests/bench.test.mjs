// The statistics and the report, on data whose right answer is known.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, median, rng, shuffle } from '../bench/stats.mjs';
import { csv, interval, num, summarise } from '../bench/report.mjs';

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
function raw({ driverPercent = 50, commit = 'abcdef0', quick = false, slow = 1 } = {}) {
  const plan = { rounds: 2, seconds: 1, levels: [1, 64], loads: [0.5], limits: { driverPercent: 80, serverPercent: 90 } };
  const rounds = [0, 1].flatMap((round) => Object.entries(RPS).flatMap(([arm, rps]) => [
    ...plan.levels.map((concurrency) => ({
      kind: 'capacity', round, arm, concurrency, rps: rps / slow, cpuMsPerRequest: (2000 / rps) * slow, p50: 1, p99: 2, driverPercent, serverPercent: 60,
    })),
    { kind: 'latency', round, arm, load: 0.5, rate: 10, p50: 1, p99: 2 },
  ]));
  return { generatedAt: '2026-01-01T00:00:00Z', commit, quick, plan, versions: {}, footprint: {}, host: {}, rounds };
}

test('the summary pairs the arms, so a slow runner does not move a ratio', () => {
  const s = summarise([raw(), raw({ slow: 2 }), raw({ slow: 3 })]);
  assert.deepEqual(Object.values(s.headline.slowdown).map((v) => Number(v.toFixed(9))), [50, 50, 50]);
  assert.equal(s.headline.cachedShare.value, 0.98);
  assert.deepEqual(s.runners.map((r) => [r.staticRps, Math.round(r.slowdown)]), [[1000, 50], [500, 50], [1000 / 3, 50]]);
  assert.equal(s.headline.aa.value, 1);
  assert.ok(Math.abs(s.headline.frameworkShare.value - 0.9) < 1e-9);
  assert.deepEqual(s.hypotheses.map((h) => h.verdict), ['supported', 'supported', 'supported', 'supported']);
  assert.ok(s.capacity.every((c) => !c.lowerBound));
  assert.ok(!s.capacity.some((c) => c.arm === 'static-aa'));
});

test('a saturated driver marks the result as a lower bound', () => {
  assert.ok(summarise([raw(), raw(), raw()].map(() => raw({ driverPercent: 95 }))).capacity.every((c) => c.lowerBound));
});

test('refuses too few runners, quick runs and mixed commits', () => {
  assert.throws(() => summarise([raw(), raw()]), /at least 3/);
  assert.throws(() => summarise([raw(), raw(), raw({ quick: true })]), /--quick/);
  assert.throws(() => summarise([raw(), raw(), raw({ commit: '1234567' })]), /different commits/);
});

test('numbers keep three significant digits', () => {
  assert.equal(num(96161), '96,200');
  assert.equal(num(0.018712), '0.0187');
  assert.equal(interval({ value: 2, low: 1.5, high: 2.25 }), '2 (1.5–2.25)');
});

test('the CSV file holds every run of every machine, with empty cells where nothing applies', () => {
  const raws = [raw(), raw({ slow: 2 })];
  const [head, ...rows] = csv(raws).trim().split('\n').map((line) => line.split(','));
  assert.equal(rows.length, raws[0].rounds.length + raws[1].rounds.length);
  assert.ok(rows.every((row) => row.length === head.length));
  const cell = (row, name) => row[head.indexOf(name)];
  assert.equal(cell(rows.at(-1), 'machine'), '2');
  assert.equal(cell(rows.find((r) => cell(r, 'kind') === 'latency'), 'connections'), '');
});
