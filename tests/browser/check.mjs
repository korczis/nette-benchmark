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
  { path: '/', name: 'home', expect: 'Why believe it' },
  { path: '/hub', name: 'hub', expect: 'Featured work' },
  { path: '/projects', name: 'projects', expect: 'Projects' },
  { path: '/projects/ai', name: 'category-ai', expect: 'AI engineering' },
  { path: '/results', name: 'results', expect: 'Benchmark results' },
  { path: '/paper', name: 'paper', expect: 'Threats to validity' },
  { path: '/cs', name: 'cs-home', expect: 'Proč tomu věřit' },
  { path: '/cs/hub', name: 'cs-hub', expect: 'Vybrané projekty' },
  { path: '/cs/projects', name: 'cs-projects', expect: 'Projekty' },
  { path: '/cs/projects/ai', name: 'cs-category-ai', expect: 'Další kategorie' },
  { path: '/cs/results', name: 'cs-results', expect: 'Výsledky benchmarku' },
  { path: '/cs/paper', name: 'cs-paper', expect: 'Co ohrožuje platnost' },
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
  page.on('response', (r) => r.status() >= 400 && consoleErrors.push(`${r.status()} ${r.url()}`));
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
  await step('every card of the front page leads to a page that exists', async () => {
    const links = await page.locator('nav[aria-labelledby=next] a').evaluateAll((all) => all.map((a) => a.href));
    const states = await Promise.all(links.map(async (url) => (await page.request.get(url)).status()));
    return links.length === 6 && states.every((s) => s === 200);
  });
  await step('the picture has one bar per arm, as long as its measured share', async () => {
    const { headline, capacity } = await (await page.request.get(base + '/api/results.json')).json();
    const rps = capacity.filter((c) => c.concurrency === headline.concurrency).map((c) => c.rps.value);
    const drawn = await page.locator('[data-bars] svg').evaluateAll((all) => all.map((svg) =>
      svg.querySelector('rect').getBoundingClientRect().width / svg.getBoundingClientRect().width));
    return drawn.length === rps.length && drawn.every((share, i) => Math.abs(share - rps[i] / Math.max(...rps)) < 0.01);
  });
  await step('the front page answers every hypothesis', async () => {
    const verdicts = await page.locator('section[aria-labelledby=questions] tbody tr').count();
    return verdicts === (await (await page.request.get(base + '/api/results.json')).json()).hypotheses.length;
  });
  await step('the language switch leads to the same page and back', async () => {
    await page.goto(base + '/hub', { waitUntil: 'load' });
    const other = (code) => page.locator(`header a[hreflang=${code}]`).getAttribute('href');
    const czech = await other('cs');
    await page.goto(new URL(czech, base + '/').href, { waitUntil: 'load' });
    return czech.endsWith('/cs/hub') && (await other('en')).endsWith('/hub');
  });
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
  await step('and tells a screen reader so', async () => await page.locator('[data-theme-toggle]').first().getAttribute('aria-pressed') === String(!wasDark));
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
  await step('ECharts and p5 are not loaded on other pages', () => !requests.some((u) => /echarts|p5/.test(u)));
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
  // The simulator: what it says, and that the canvas really draws and moves.
  const nette = page.locator('[data-sim-arm]').last();
  const picture = () => page.locator('#simulator canvas').evaluate((c) => c.toDataURL());
  const settled = () => page.locator('#simulator canvas').waitFor({ timeout: 10000 });
  await page.goto(base + '/results?load=500', { waitUntil: 'networkidle' });
  await page.locator('#simulator').scrollIntoViewIfNeeded();
  await settled();
  await step('simulator: Nette keeps up with 500 requests/s', async () => /keeps up/.test(await nette.textContent()));
  await step('simulator: it moves', async () => {
    const before = await picture();
    await page.waitForTimeout(300);
    return await picture() !== before;
  });
  await page.locator('#sim-pause').click();
  await step('simulator: Pause stops it', async () => {
    await page.waitForTimeout(100);
    const before = await picture();
    await page.waitForTimeout(300);
    return await picture() === before && await page.locator('#sim-pause').textContent() === 'Play';
  });
  await page.locator('#sim-rate').press('End');
  await step('simulator: Nette falls behind at the highest load', async () => /falls behind by/.test(await nette.textContent())
    && /[?&]load=\d+/.test(page.url()));
  await page.reload({ waitUntil: 'networkidle' });
  await step('simulator: the load survives a reload', async () => /falls behind by/.test(await nette.textContent()));
  await page.locator('#simulator').scrollIntoViewIfNeeded();
  await settled();
  await page.locator('[data-maximize=sim-frame]').click();
  await step('simulator: maximizes', () => page.waitForFunction(() => {
    const box = document.getElementById('simulator');
    return document.querySelector('dialog[open]') && box.querySelector('canvas').clientHeight === box.clientHeight;
  }).then(() => true));
  await page.screenshot({ path: `${outDir}/simulator-max-${vp.tag}.png` });
  await page.keyboard.press('Escape');
  await step('simulator: Escape restores it', () => page.evaluate(() => !document.querySelector('dialog[open]')));
  // Every run: the points on the chart are the rows of the CSV file.
  await page.goto(base + '/results?connections=16', { waitUntil: 'networkidle' });
  await page.locator('#runs-chart').scrollIntoViewIfNeeded();
  const points = () => page.evaluate(() => window.echarts?.getInstanceByDom(document.getElementById('runs-chart'))
    ?.getOption().series.reduce((n, s) => n + s.data.length, 0));
  await step('runs: the chart holds every row of the CSV file', async () => {
    await page.waitForFunction(() => window.echarts?.getInstanceByDom(document.getElementById('runs-chart')));
    const csv = await (await page.request.get(new URL(await page.locator('#runs-chart').getAttribute('data-rows'), page.url()).href)).text();
    const rows = csv.trim().split('\n').slice(1).map((l) => l.split(',')).filter((c) => c[1] === 'capacity' && c[4] === '16' && c[3] !== 'static-aa');
    return rows.length > 0 && await points() === rows.length;
  });
  await page.locator('#runs-level').selectOption('64');
  await step('runs: the choice is kept in the address', () => /connections=64/.test(page.url()));
  await page.goto(base + '/results?connections=7', { waitUntil: 'networkidle' });
  await step('runs: an invalid choice falls back', async () => await page.locator('#runs-level').inputValue() === '64');

  // Languages: the switch leads to the same page, and the scripts speak the language of the page.
  await page.goto(base + '/results', { waitUntil: 'networkidle' });
  if (await menu.isVisible()) await menu.click();
  await page.locator('header a[hreflang=cs]').click();
  await page.waitForLoadState('networkidle');
  await step('language: the switch opens the same page in Czech', async () => /\/cs\/results$/.test(page.url())
    && await page.evaluate(() => document.documentElement.lang) === 'cs');
  await step('language: the simulator speaks Czech', async () => /stíhá/.test(await nette.textContent())
    && /požadavků/.test(await page.locator('#sim-rate-value').textContent()));

  await page.goto(base + '/results?load=nonsense', { waitUntil: 'networkidle' });
  await step('simulator: an invalid load falls back', async () => /2,000 requests/.test(await page.locator('#sim-rate-value').textContent()));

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

  // The academy: every lesson of the sitemap loads, and every demo answers its slider.
  const lessonPaths = [...(await (await page.request.get(base + '/sitemap.xml')).text()).matchAll(/<loc>[^<]*?((?:\/cs)?\/academy[^<]*)</g)].map((m) => m[1]);
  await step('academy: every lesson is a target of at least 44 px', async () => {
    await page.goto(base + '/academy', { waitUntil: 'load' });
    const heights = await page.locator('main h2 a').evaluateAll((all) => all.map((a) => a.getBoundingClientRect().height));
    return heights.length > 0 && heights.every((h) => h >= 44);
  });
  await step('academy: the sitemap lists lessons in both languages', async () => lessonPaths.some((p) => p.startsWith('/cs/')) && lessonPaths.some((p) => p.startsWith('/academy/')));
  const demos = new Set();
  for (const path of lessonPaths) {
    await page.goto(base + path, { waitUntil: 'load' });
    await step(`${path} shows its heading and does not scroll sideways`, () => page.evaluate(() => document.querySelector('h1').textContent.length > 0
      && document.documentElement.scrollWidth <= innerWidth));
    const chart = page.locator('#demo-chart');
    if (!await chart.count()) continue;
    demos.add(await chart.getAttribute('data-demo'));
    await step(`${path} draws, and the slider changes the sentence, the figure and the address`, async () => {
      await chart.scrollIntoViewIfNeeded();
      const drawn = () => page.evaluate(() => {
        const instance = window.echarts?.getInstanceByDom(document.getElementById('demo-chart'));
        return instance && JSON.stringify(instance.getOption().series.map((s) => [s.data, s.markPoint?.data]));
      });
      await page.waitForFunction(() => window.echarts?.getInstanceByDom(document.getElementById('demo-chart')));
      const before = [await page.locator('#demo-result').textContent(), await drawn()];
      await page.locator('#demo-slider').focus();
      await page.keyboard.press('Home');
      const after = [await page.locator('#demo-result').textContent(), await drawn()];
      const lowest = await page.locator('#demo-slider').getAttribute('min');
      return before.every((text, i) => text && text !== after[i]) && !after[0].includes('{')
        && new URL(page.url()).searchParams.get('value') === lowest;
    });
  }
  await step('academy: all demos were tried', async () => demos.size === 5);
  await page.goto(base + '/academy/few-machines?value=nonsense', { waitUntil: 'networkidle' });
  await step('academy: an invalid value falls back', async () => await page.locator('#demo-slider').inputValue() === '5');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(base + '/cs/academy', { waitUntil: 'load' });
  await step('the Czech menu fits where it stops collapsing', () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
    && [...document.querySelectorAll('header a')].every((a) => a.getBoundingClientRect().height < 60)));
  await page.setViewportSize({ width: vp.w, height: vp.h });

  // Search engines cut a longer description; the sitemap names every page.
  await step('every page has a title of 10 to 65 and a description of 50 to 170 characters', async () => {
    const paths = [...(await (await page.request.get(base + '/sitemap.xml')).text()).matchAll(/<loc>https?:\/\/[^/]+(?:\/nette-benchmark)?([^<]*)</g)].map((m) => m[1]);
    const lengths = await Promise.all(paths.map(async (path) => {
      const html = await (await page.request.get(base + path)).text();
      return [path, ...await page.evaluate((h) => {
        const doc = new DOMParser().parseFromString(h, 'text/html');
        return [doc.title.length, doc.querySelector('meta[name=description]').content.length];
      }, html)];
    }));
    const wrong = lengths.filter(([, title, n]) => title < 10 || title > 65 || n < 50 || n > 170);
    if (wrong.length) console.log(wrong);
    return paths.length > 0 && wrong.length === 0;
  });

  // A library or a data file that does not arrive leaves a sentence, not an empty box.
  for (const [what, pattern, figure] of [['library', '**/echarts.min.js*', '#results-chart'], ['data', '**/rounds.csv*', '#runs-chart']]) {
    const offline = await ctx.newPage();
    await offline.route(pattern, (route) => route.fulfill({ status: 503, body: '' }));
    await offline.goto(base + '/results', { waitUntil: 'networkidle' });
    await offline.locator(figure).scrollIntoViewIfNeeded();
    await step(`a ${what} that fails to load is reported in the figure`, async () => {
      await offline.waitForFunction((s) => /could not be loaded/.test(document.querySelector(s).textContent), figure, { timeout: 5000 });
      return true;
    });
    await offline.close();
  }
  await ctx.close();
}
await browser.close();

console.log(failures === 0 ? '\nAll browser checks passed.' : `\n${failures} browser check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
