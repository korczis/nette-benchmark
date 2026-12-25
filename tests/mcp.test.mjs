// Drives the MCP server as a client does: a real process, newline-delimited JSON-RPC.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const catalogue = json('data/projects.json');

function talk(...messages) {
  const input = messages.map((m) => (typeof m === 'string' ? m : JSON.stringify(m))).join('\n') + '\n';
  const run = spawnSync('node', [fileURLToPath(new URL('mcp/server.mjs', root))], { input, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
}
const req = (method, params, id = 1) => ({ jsonrpc: '2.0', id, method, params });
function call(name, args) {
  const [{ result }] = talk(req('tools/call', { name, arguments: args }));
  const { text } = result.content[0];
  return result.isError ? { error: text } : JSON.parse(text);
}

test('handshake: known version echoed, unknown answered with ours, notification silent', () => {
  const out = talk(
    req('initialize', { protocolVersion: '2024-11-05' }, 1),
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', method: 'initialize', params: {} },
    req('initialize', { protocolVersion: '1999-01-01' }, 2),
    req('ping', {}, 3),
  );
  assert.deepEqual(out.map((m) => m.id), [1, 2, 3]);
  assert.equal(out[0].result.protocolVersion, '2024-11-05');
  assert.equal(out[1].result.protocolVersion, '2025-06-18');
});

test('every listed tool answers from the repository data', () => {
  const [{ result }] = talk(req('tools/list'));
  assert.deepEqual(result.tools.map((t) => t.name),
    ['list_categories', 'list_projects', 'get_project', 'get_results', 'list_lessons']);
  const guide = readFileSync(new URL('mcp/README.md', root), 'utf8');
  assert.deepEqual([...guide.matchAll(/^\| `(\w+)`/gm)].map((m) => m[1]), result.tools.map((t) => t.name));
  assert.deepEqual(call('list_lessons'), { ...json('data/academy.json'), commands: json('data/commands.json') });
  const cats = call('list_categories');
  assert.equal(cats.length, catalogue.categories.length);
  assert.equal(cats.reduce((n, c) => n + c.count, 0), catalogue.projects.length);
  assert.equal(call('list_projects').length, catalogue.projects.length);
  const ai = call('list_projects', { category: 'ai' });
  assert.ok(ai.length > 0 && ai.every((p) => p.category === 'ai'));
  const [first] = catalogue.projects;
  assert.deepEqual(call('get_project', { repo: first.repo }), first);
  assert.deepEqual(call('get_results'), json('bench/results/results.json'));
});

test('bad input is an error answer, never a crash', () => {
  assert.match(call('list_projects', { category: 'nope' }).error, /unknown category/);
  assert.match(call('get_project', {}).error, /repo is required/);
  assert.match(call('get_project', { repo: 'nope' }).error, /no project/);
  assert.match(call('nope').error, /unknown tool/);
  const out = talk('{broken', 'null', '', req('nope', {}, 9));
  assert.deepEqual(out.map((m) => m.error.code), [-32700, -32600, -32601]);
});
