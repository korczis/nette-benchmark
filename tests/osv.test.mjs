import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { packages, vulnerabilities } from '../bench/osv-check.mjs';

const read = (file) => packages(file, readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
const answer = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 503, json: async () => body });

test('every locked package from a registry is asked about', () => {
  const rust = 'bench/arms/rust/Cargo.lock';
  const text = readFileSync(new URL(`../${rust}`, import.meta.url), 'utf8');
  assert.equal(read(rust).length, text.match(/^source = /gm).length);
  assert.ok(read(rust).some((q) => q.package.name === 'axum' && q.package.ecosystem === 'crates.io'));
  assert.ok(read('bench/arms/elixir/mix.lock').some((q) => q.package.name === 'bandit' && q.package.ecosystem === 'Hex'));
});

test('a file it cannot read is refused, never passed', () => {
  assert.throws(() => packages('yarn.lock', ''), /neither/);
  assert.throws(() => packages('mix.lock', '%{}'), /no package/);
  assert.equal(spawnSync('node', ['bench/osv-check.mjs']).status, 2);
});

test('a known vulnerability is named, and an incomplete answer is an error', async () => {
  const queries = packages('mix.lock', '{:hex, :a, "1.0.0"}, {:hex, :b, "2.0.0"}');
  assert.deepEqual(await vulnerabilities(queries, answer({ results: [{}, { vulns: [{ id: 'X-1' }] }] })), ['b 2.0.0: X-1']);
  await assert.rejects(vulnerabilities(queries, answer({ results: [{}] })), /every package/);
  await assert.rejects(vulnerabilities(queries, answer({}, false)), /503/);
});
