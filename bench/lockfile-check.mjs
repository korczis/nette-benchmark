#!/usr/bin/env node
// Refuse any lockfile entry resolved from outside the public npm registry, without
// printing the URL. A private npm mirror would otherwise leak its host into the public
// history through the "resolved" field (owner doctrine: a lockfile is published too).
//   node bench/lockfile-check.mjs app/assets/package-lock.json
import { readFileSync } from 'node:fs';

const ALLOWED = ['registry.npmjs.org'];
const file = process.argv[2] || 'app/assets/package-lock.json';

let lock;
try {
  lock = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`lockfile-check: cannot read ${file}: ${e.message}`);
  process.exit(2);
}

const offenders = [];
for (const [name, pkg] of Object.entries(lock.packages || {})) {
  const url = pkg && pkg.resolved;
  if (!url) continue;
  let host;
  try {
    host = new URL(url).host;
  } catch {
    offenders.push(name || '(root)');
    continue;
  }
  if (!ALLOWED.includes(host)) offenders.push(name || '(root)');
}

if (offenders.length) {
  console.error(`lockfile-check: ${offenders.length} package(s) resolved outside the public registry:`);
  for (const o of offenders) console.error(`  - ${o}`);
  console.error('Reinstall with --registry=https://registry.npmjs.org and commit the clean lockfile.');
  process.exit(1);
}

const n = Object.values(lock.packages || {}).filter((p) => p && p.resolved).length;
console.log(`lockfile-check: ${n} resolved package(s), all from ${ALLOWED.join(', ')}. OK.`);
