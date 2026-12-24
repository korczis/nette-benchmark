#!/usr/bin/env node
// Real-browser check and screenshots with Playwright (Chromium). Loads each page at
// phone and desktop width, asserts the rendered content and a clean console, and saves
// a PNG per page per width. Run inside the Playwright image:
//   docker run --rm --network host -v "$PWD/bench:/bench" \
//     -w /bench mcr.microsoft.com/playwright:v1.49.1-jammy \
//     sh -c "npm i playwright@1.49.1 >/dev/null 2>&1; node browser-check.mjs http://127.0.0.1:8088"
import { chromium } from 'playwright';
import fs from 'node:fs';

const base = (process.argv[2] || 'http://127.0.0.1:8088').replace(/\/$/, '');
const outDir = '/bench/shots';
fs.mkdirSync(outDir, { recursive: true });

const pages = [
  { path: '/', name: 'home', expect: 'Featured work' },
  { path: '/projects', name: 'projects', expect: 'Projects' },
  { path: '/projects/ai', name: 'category-ai', expect: 'AI engineering' },
];
const widths = [
  { w: 390, h: 844, tag: 'phone' },
  { w: 1280, h: 900, tag: 'desktop' },
];

let failures = 0;
const browser = await chromium.launch();
for (const vp of widths) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  for (const p of pages) {
    const res = await page.goto(base + p.path, { waitUntil: 'networkidle' });
    const status = res?.status();
    const body = await page.content();
    const ok = status === 200 && body.includes(p.expect);
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${vp.tag} ${p.path} (HTTP ${status}, "${p.expect}" ${body.includes(p.expect) ? 'found' : 'MISSING'})`);
    if (!ok) failures++;
    await page.screenshot({ path: `${outDir}/${p.name}-${vp.tag}.png`, fullPage: true });
  }
  if (consoleErrors.length) {
    console.log(`  FAIL ${vp.tag} console errors: ${consoleErrors.slice(0, 3).join(' | ')}`);
    failures++;
  } else {
    console.log(`  ok   ${vp.tag} clean console`);
  }
  await ctx.close();
}
await browser.close();

console.log(failures === 0 ? '\nAll browser checks passed.' : `\n${failures} browser check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
