// Copy the self-hosted vendor JS (Flowbite + Alpine) into www/assets.
// Open-source packages from the public npm registry; never a CDN (owner doctrine).
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'www', 'assets');
await mkdir(out, { recursive: true });

const files = [
  ['flowbite/dist/flowbite.min.js', 'flowbite.min.js'],
  // The CSP build: evaluates directives without eval, so script-src needs no 'unsafe-eval'.
  ['@alpinejs/csp/dist/cdn.min.js', 'alpine.min.js'],
  // ECharts for the results chart; loaded on view, never from a CDN.
  ['echarts/dist/echarts.min.js', 'echarts.min.js'],
  // p5.js for the load simulator on the results page; loaded on view.
  ['p5/lib/p5.min.js', 'p5.min.js'],
];
for (const [from, to] of files) {
  await copyFile(join(here, 'node_modules', from), join(out, to));
  console.log(`vendor: ${to}`);
}
