// The models behind the demos, on data whose right answer is known, and the documents derived from
// the lessons and commands.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { blocks, fill } from '../scripts/docs.mjs';
import '../app/www/assets/academy-models.js';

const { seen, percentile, loops, coverage, survey, mixed } = globalThis.academyModels;
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { lessons } = JSON.parse(read('data/academy.json'));
const commands = JSON.parse(read('data/commands.json'));

test('a generator never sees more than its own limit', () => {
  assert.equal(seen(60000, 7900), 7900);
  assert.equal(seen(1100, 7900), 1100);
});

test('percentile takes the value that the share of the sample does not exceed', () => {
  assert.equal(percentile([4, 1, 3, 2], 0.5), 2);
  assert.equal(percentile([4, 1, 3, 2], 0.99), 4);
});

test('a stop shows in the p99 of the fixed rate and not in that of the closed loop', () => {
  const calm = loops(0);
  assert.deepEqual([calm.closedP99, calm.openP99], [5, 5]);
  const stopped = loops(1000);
  assert.equal(stopped.closedP99, 5);
  assert.ok(stopped.openP99 > 900, stopped.openP99);
  // Both meet the same longest wait: the whole stop and the answer after it.
  for (const points of [stopped.closed, stopped.open]) assert.equal(Math.max(...points.map(([, ms]) => ms)), 1005);
});

test('the range covers the median as often as the formula says', () => {
  assert.equal(coverage(3), 0.75);
  assert.equal(coverage(5), 0.9375);
  for (const n of [3, 5, 8]) {
    const share = survey(n, 20000).filter((s) => s.hit).length / 20000;
    assert.ok(Math.abs(share - coverage(n)) < 0.015, `${n}: ${share}`);
  }
  assert.deepEqual(survey(5), survey(5));
});

test('a cache mixes times, so its two ends are the measured capacities', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
  near(mixed(1, 50000, 1000), 50000);
  near(mixed(0, 50000, 1000), 1000);
  near(mixed(0.5, 1000, 1000), 1000);
  assert.ok(mixed(0.9, 50000, 1000) < 10000);
});

test('every lesson has a page in both languages, texts of a usable length and a known demo', () => {
  const dir = 'app/src/Presentation/Academy/lessons';
  assert.deepEqual(
    readdirSync(new URL(`../${dir}`, import.meta.url)).sort(),
    lessons.flatMap((l) => [`${l.slug}.cs.latte`, `${l.slug}.en.latte`]).sort(),
  );
  const script = read('app/www/assets/academy.js');
  for (const lesson of lessons) {
    for (const key of ['title', 'title_cs']) assert.ok(lesson[key], `${lesson.slug} ${key}`);
    for (const key of ['summary', 'summary_cs']) assert.ok(lesson[key].length >= 50 && lesson[key].length <= 170, `${lesson.slug} ${key}`);
    if (lesson.demo) assert.ok(script.includes(`    ${lesson.demo}(value) {`), lesson.demo);
  }
  for (const command of Object.values(commands).flat()) assert.ok(command.run && command.what && command.what_cs, command.run);
});

test('the README is derived from the lessons and commands, and a missing block is an error', () => {
  const page = read('README.md');
  assert.equal(fill(page, blocks({ lessons }, commands)), page);
  assert.match(blocks({ lessons }, commands).measure, /```bash\nnode bench/);
  assert.throws(() => fill('nothing here', { lessons: 'x' }), /no block 'lessons'/);
});
