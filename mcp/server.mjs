#!/usr/bin/env node
// A minimal, dependency-free MCP server (stdio, newline-delimited JSON-RPC 2.0) over the
// benchmark's project catalogue. It exposes the same data the site and the JSON API serve,
// so an agent can query the projects without scraping HTML. Read-only.
//
//   node mcp/server.mjs            # speaks MCP over stdin/stdout
//
// Tools: list_categories, list_projects (optional category filter), get_project (by repo),
// get_results (the committed benchmark results), list_lessons (the academy and its commands).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (...p) => JSON.parse(readFileSync(join(here, '..', ...p), 'utf8'));
const data = read('data', 'projects.json');

// Protocol revisions this server speaks, newest first.
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const categories = new Map(data.categories.map((c) => [c.key, c]));
const countsByCat = () => {
  const counts = Object.fromEntries([...categories.keys()].map((k) => [k, 0]));
  for (const p of data.projects) counts[p.category] = (counts[p.category] || 0) + 1;
  return counts;
};

const TOOLS = [
  {
    name: 'list_categories',
    description: 'List the project categories with their project counts.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_projects',
    description: 'List projects, optionally filtered to one category key.',
    inputSchema: {
      type: 'object',
      properties: { category: { type: 'string', description: 'Category key, e.g. "ai".' } },
      additionalProperties: false,
    },
  },
  {
    name: 'get_project',
    description: 'Get one project by its repository slug (the "repo" field).',
    inputSchema: {
      type: 'object',
      properties: { repo: { type: 'string', description: 'Repository slug.' } },
      required: ['repo'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_results',
    description: 'Get the committed benchmark results: throughput, latency, footprint.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_lessons',
    description: 'List the lessons of the academy, and the commands that reproduce the experiment.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

function runTool(name, args = {}) {
  if (name === 'list_categories') {
    const counts = countsByCat();
    return data.categories.map((c) => ({ key: c.key, name: c.name, count: counts[c.key] || 0 }));
  }
  if (name === 'list_projects') {
    const cat = args.category;
    if (cat && !categories.has(cat)) {
      throw new Error(`unknown category '${cat}'`);
    }
    const list = cat ? data.projects.filter((p) => p.category === cat) : data.projects;
    return list.map((p) => ({
      repo: p.repo, name: p.name, tagline: p.tagline,
      category: p.category, url: p.url, stack: p.stack, featured: !!p.featured,
    }));
  }
  if (name === 'get_project') {
    if (!args.repo) throw new Error('repo is required');
    const p = data.projects.find((x) => x.repo === args.repo);
    if (!p) throw new Error(`no project with repo '${args.repo}'`);
    return p;
  }
  if (name === 'get_results') return read('bench', 'results', 'results.json');
  if (name === 'list_lessons') return { ...read('data', 'academy.json'), commands: read('data', 'commands.json') };
  throw new Error(`unknown tool '${name}'`);
}

function reply(id, result) { send({ jsonrpc: '2.0', id, result }); }
function fail(id, code, message) { send({ jsonrpc: '2.0', id, error: { code, message } }); }
function send(msg) { process.stdout.write(JSON.stringify(msg) + '\n'); }

function handle(msg) {
  if (msg === null || typeof msg !== 'object' || Array.isArray(msg)) {
    return fail(null, -32600, 'invalid request');
  }
  const { id, method, params } = msg;
  if (id === undefined) return; // a notification is never answered
  if (method === 'initialize') {
    return reply(id, {
      protocolVersion: PROTOCOLS.includes(params?.protocolVersion)
        ? params.protocolVersion : PROTOCOLS[0],
      capabilities: { tools: {} },
      serverInfo: { name: 'nette-benchmark-catalogue', version: '1.0.0' },
    });
  }
  if (method === 'ping') return reply(id, {});
  if (method === 'tools/list') return reply(id, { tools: TOOLS });
  if (method === 'tools/call') {
    const { name, arguments: args } = params || {};
    try {
      const out = runTool(name, args || {});
      return reply(id, { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] });
    } catch (e) {
      return reply(id, { content: [{ type: 'text', text: 'Error: ' + e.message }], isError: true });
    }
  }
  fail(id, -32601, `method not found: ${method}`);
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk;
  let nl;
  while ((nl = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, nl).trim();
    buf = buf.slice(nl + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { fail(null, -32700, 'parse error'); continue; }
    handle(msg);
  }
});
