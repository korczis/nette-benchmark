#!/usr/bin/env node
// Refuse a locked Rust or Elixir package with a known vulnerability, asking the public OSV
// database (https://osv.dev), which holds the RustSec and the Erlang ecosystem advisories.
// npm and Composer have their own audit commands; only package names and versions are sent.
//   node bench/osv-check.mjs bench/arms/rust/Cargo.lock bench/arms/elixir/mix.lock
// Exit 0: none known. 1: at least one. 2: it could not be judged, which is not a pass.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The packages of a Cargo.lock or a mix.lock that come from the public registry. */
export function packages(file, text) {
  const cargo = /name = "([^"]+)"\nversion = "([^"]+)"\nsource = "registry\+/g;
  const mix = /\{:hex, :"?([\w.]+)"?, "([^"]+)"/g;
  const [ecosystem, pattern] = { 'Cargo.lock': ['crates.io', cargo], 'mix.lock': ['Hex', mix] }[basename(file)] ?? [];
  if (!pattern) throw new Error(`${file} is neither a Cargo.lock nor a mix.lock`);
  const found = [...text.matchAll(pattern)].map(([, name, version]) => ({ package: { ecosystem, name }, version }));
  if (!found.length) throw new Error(`${file} names no package`);
  return found;
}

/** The known vulnerabilities of the packages, as lines to print. */
export async function vulnerabilities(queries, ask = fetch) {
  const response = await ask('https://api.osv.dev/v1/querybatch', {
    method: 'POST', body: JSON.stringify({ queries }), signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`OSV answered ${response.status}`);
  const { results } = await response.json();
  if (results?.length !== queries.length) throw new Error('OSV did not answer for every package');
  return results.flatMap(({ vulns = [] }, i) => vulns.map(({ id }) => `${queries[i].package.name} ${queries[i].version}: ${id}`));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const files = process.argv.slice(2);
    if (!files.length) throw new Error('name at least one lockfile');
    const queries = files.flatMap((file) => packages(file, readFileSync(file, 'utf8')));
    const known = await vulnerabilities(queries);
    known.forEach((line) => console.error(line));
    console.log(`osv-check: ${queries.length} packages, ${known.length} known vulnerabilities`);
    process.exitCode = known.length ? 1 : 0;
  } catch (error) {
    console.error(`osv-check: ${error.message}`);
    process.exitCode = 2;
  }
}
