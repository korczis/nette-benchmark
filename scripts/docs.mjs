#!/usr/bin/env node
// Keeps README.md in step with data/academy.json and data/commands.json, and proves the commands
// that the README and the academy teach.
//
//   node scripts/docs.mjs            # write the derived blocks of README.md
//   node scripts/docs.mjs --check    # exit 1 when one is stale (CI)
//   node scripts/docs.mjs --run      # run every command marked "ci" exactly as published
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const SITE = 'https://korczis.github.io/nette-benchmark';

const fence = (rows) => {
  const width = Math.max(...rows.map((r) => r.run.length));
  return ['```bash', ...rows.map((r) => `${r.run.padEnd(width)}  # ${r.what}`), '```'].join('\n');
};

/** The derived blocks of the README: name => text. */
export function blocks({ lessons }, commands) {
  return {
    lessons: [
      '| Lesson | What you do in it |',
      '| --- | --- |',
      ...lessons.map((l) => `| [${l.title}](${SITE}/academy/${l.slug}) ([česky](${SITE}/cs/academy/${l.slug})) | ${l.summary} |`),
    ].join('\n'),
    measure: fence(commands.measure),
    app: fence(commands.app),
  };
}

export function fill(page, texts) {
  return Object.entries(texts).reduce((out, [name, text]) => {
    const block = new RegExp(`(<!-- ${name}:begin -->\\n)[\\s\\S]*?(\\n<!-- ${name}:end -->)`);
    if (!block.test(out)) throw new Error(`README.md has no block '${name}'`);
    return out.replace(block, (_, begin, end) => begin + text + end);
  }, page);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const commands = JSON.parse(read('data/commands.json'));
  const page = read('README.md');
  const fresh = fill(page, blocks(JSON.parse(read('data/academy.json')), commands));
  if (process.argv.includes('--run')) {
    for (const { run } of Object.values(commands).flat().filter((c) => c.ci)) {
      console.log(`$ ${run}`);
      execSync(run, { cwd: fileURLToPath(root), stdio: 'inherit' });
    }
  } else if (process.argv.includes('--check')) {
    if (fresh !== page) {
      console.error('README.md is stale, run node scripts/docs.mjs');
      process.exit(1);
    }
    console.log('README.md is up to date');
  } else {
    writeFileSync(new URL('README.md', root), fresh);
    console.log('Wrote README.md');
  }
}
