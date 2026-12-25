#!/usr/bin/env node
// Build the static GitHub Pages site from the running Nette app: snapshot every page
// the sitemap lists, plus the SEO files, assets and a 404, and rewrite root-relative
// links for the repository subpath (/nette-benchmark). Dependency-free.
//
//   node scripts/build-pages.mjs http://127.0.0.1:8099 public /nette-benchmark
//
// The canonical, OpenGraph and JSON-LD URLs are already absolute (the app renders them
// from SITE_URL), so only href="/..." and src="/..." need the base-path prefix. Writes
// flat <path>.html files so Pages serves /projects and /projects/ai without a redirect.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import http from 'node:http';

const base = (process.argv[2] || 'http://127.0.0.1:8099').replace(/\/$/, '');
const outDir = process.argv[3] || 'public';
const basePath = (process.argv[4] || '/nette-benchmark').replace(/\/$/, '');

function get(path, { binary = false } = {}) {
  return new Promise((resolve, reject) => {
    http.get(base + path, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        resolve({ status: res.statusCode, body: binary ? buf : buf.toString('utf8') });
      });
    }).on('error', reject);
  });
}

// Prefix root-relative href/src with the base path; leave //, http(s) and # alone.
function rewrite(html) {
  return html.replace(/(href|src|data-rows)="\/(?!\/)/g, `$1="${basePath}/`);
}

async function write(rel, body) {
  const file = join(outDir, rel);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, body);
  console.log(`  ${rel}  (${Buffer.byteLength(body)} bytes)`);
}

// Derive the page paths from the sitemap, never a hand-kept list.
const sitemap = await get('/sitemap.xml');
if (sitemap.status !== 200) throw new Error(`sitemap: HTTP ${sitemap.status}`);
const locs = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const paths = locs.map((u) => u.replace(/^https?:\/\/[^/]+/, '').replace(basePath, '') || '/');

console.log(`Building Pages site into ${outDir}${basePath ? ` (base ${basePath})` : ''}`);

let count = 0;
// The assets are the files the pages ask for, never a hand-kept list.
const assets = new Set(['og.png']);
for (const p of paths) {
  const res = await get(p);
  if (res.status !== 200) throw new Error(`${p}: HTTP ${res.status}`);
  // / -> index.html ; /projects -> projects.html ; /projects/ai -> projects/ai.html
  const rel = p === '/' ? 'index.html' : `${p.replace(/^\//, '')}.html`;
  for (const [, name] of res.body.matchAll(/"\/assets\/([\w.-]+)/g)) assets.add(name);
  await write(rel, rewrite(res.body));
  count++;
}

// SEO files: already absolute, copied verbatim.
for (const f of ['sitemap.xml', 'robots.txt', 'llms.txt']) {
  const res = await get('/' + f);
  if (res.status !== 200) throw new Error(`${f}: HTTP ${res.status}`);
  await write(f, res.body);
}

// JSON API endpoints: snapshot to flat files under /api (served as-is by Pages).
for (const f of ['api/catalogue.json', 'api/results.json', 'api/rounds.csv', 'api/academy.json', 'api/openapi.json']) {
  const res = await get('/' + f);
  if (res.status !== 200) throw new Error(`${f}: HTTP ${res.status}`);
  await write(f, res.body);
}

// Assets (binary-safe).
for (const a of assets) {
  const res = await get('/assets/' + a, { binary: true });
  if (res.status !== 200) throw new Error(`assets/${a}: HTTP ${res.status}`);
  await write('assets/' + a, res.body);
}

// 404 page (GitHub Pages serves /404.html for unknown paths).
const notFound = await get('/projects/__page_not_found__');
if (notFound.status !== 404) throw new Error(`404 page: HTTP ${notFound.status}`);
await write('404.html', rewrite(notFound.body));

// The commit this site was built from, so a check can tell which version production serves.
const health = JSON.parse((await get('/healthz')).body);
await write('build.json', `${JSON.stringify({ commit: health.commit })}\n`);

// Tell Pages not to run Jekyll.
await write('.nojekyll', '');

console.log(`\nDone: ${count} pages + SEO files + assets + 404.`);
