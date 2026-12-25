#!/usr/bin/env node
// Real-browser check and screenshots with Playwright (Chromium). Loads each page at
// phone and desktop width, asserts the rendered content and a clean console, and saves
// a PNG per page per width. Run inside the Playwright image:
//   docker run --rm --network host -v "$PWD:/repo" -w /repo/tests/browser \
//     mcr.microsoft.com/playwright:v1.66.1-noble sh -c "npm ci && node check.mjs http://127.0.0.1:8088"
import { chromium } from 'playwright';
import fs from 'node:fs';

const base = (process.argv[2] || 'http://127.0.0.1:8088').replace(/\/$/, '');
const outDir = new URL('../../docs/shots', import.meta.url).pathname;
fs.mkdirSync(outDir, { recursive: true });

const pages = [
  { path: '/', name: 'home', expect: 'Featured work' },
  { path: '/projects', name: 'projects', expect: 'Projects' },
  { path: '/projects/ai', name: 'category-ai', expect: 'AI engineering' },
  { path: '/results', name: 'results', expect: 'Benchmark results' },
  { path: '/paper', name: 'paper', expect: 'Threats to validity' },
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
  const step = async (name, run) => {
    let ok = false;
    try { ok = await run(); } catch (e) { name += ` (${String(e).split('\n')[0]})`; }
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${vp.tag} ${name}`);
    if (!ok) failures++;
  };
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const dark = () => page.evaluate(() => document.documentElement.classList.contains('dark'));
  const menu = page.locator('[aria-controls=nav-menu]');
  if (await menu.isVisible()) {
    await menu.click();
    await step('the menu opens', () => page.locator('#nav-menu').isVisible());
  }
  const wasDark = await dark();
  await page.locator('[data-theme-toggle]').first().click();
  await step('the theme button switches the theme', async () => await dark() !== wasDark);
  await page.reload({ waitUntil: 'networkidle' });
  await step('the theme survives a reload', async () => await dark() !== wasDark);
  await page.evaluate(() => localStorage.clear());

  // What the chart shows, read from the ECharts instance and the button state.
  const shows = (axis) => page.waitForFunction((name) => {
    const el = document.getElementById('results-chart');
    const chart = window.echarts?.getInstanceByDom(el);
    return chart?.getOption().yAxis[0].name === name && chart.getWidth() === el.clientWidth;
  }, axis, { timeout: 10000 }).then(() => true);
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await step('ECharts is not loaded on other pages', () => !requests.some((u) => u.includes('echarts')));
  await page.goto(base + '/results?metric=bogus', { waitUntil: 'networkidle' });
  await page.locator('#results-chart').scrollIntoViewIfNeeded();
  await step('an unknown metric falls back to throughput', () => shows('Requests per second'));
  await page.locator('[data-metric=p99]').click();
  await step('p99 button', async () => await shows('Latency p99 (ms)') && page.url().includes('metric=p99'));
  await page.locator('[data-metric=cpu]').click();
  await step('CPU button', () => shows('CPU time per request (ms)'));
  await page.locator('[data-metric=p99]').click();
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#results-chart').scrollIntoViewIfNeeded();
  await step('the metric survives a reload', () => shows('Latency p99 (ms)'));
  await page.locator('[data-metric=p50]').click();
  await page.goBack();
  await step('Back restores the metric', () => shows('Latency p99 (ms)'));
  await page.evaluate(() => document.documentElement.classList.toggle('dark'));
  await step('redraws for the theme', () => page.waitForFunction(() => window.echarts
    .getInstanceByDom(document.getElementById('results-chart')).getOption().color[0] === '#3987e5').then(() => true));
  await page.locator('#chart-max').click();
  await step('maximizes', async () => await shows('Latency p99 (ms)')
    && page.locator('#results-chart').evaluate((el) => el.clientHeight > innerHeight * 0.6));
  await page.screenshot({ path: `${outDir}/results-max-${vp.tag}.png` });
  await page.keyboard.press('Escape');
  await step('Escape restores it', async () => await shows('Latency p99 (ms)')
    && page.evaluate(() => !document.getElementById('chart-dialog').open
      && document.activeElement.id === 'chart-max'));
  await page.locator('#chart-max').click();
  await page.locator('#chart-max').click();
  await step('the Close button restores it', () => page.evaluate(() => !document.getElementById('chart-dialog').open));
  for (const p of pages) {
    await page.goto(base + p.path, { waitUntil: 'networkidle' });
    await step(`${p.path} does not scroll sideways`, () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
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
