// Extracts the project catalogue from the Zola hub into the one dataset that every arm renders, so
// the benchmark compares servers and not two sets of content. Run:
//   node bench/extract-data.mjs <hub-root> data/projects.json
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const words = (text = '') => text.split(/\s+/).filter(Boolean).join(' ');

/** The dataset from the parsed data/projects.toml of the hub. */
export function dataset(hub) {
  return {
    source: 'korczis.github.io/data/projects.toml',
    categories: Object.entries(hub.categories ?? {}).map(([key, c]) => ({
      key,
      name: c.name ?? key,
      name_cs: c.name_cs ?? c.name ?? key,
      description: c.description ?? '',
      description_cs: c.description_cs ?? c.description ?? '',
      icon: c.icon ?? 'square',
    })),
    projects: (hub.projects ?? []).map((p) => {
      if (!p.repo) throw new Error(`a project without a repo: ${p.name}`);
      return {
        repo: p.repo,
        name: p.name ?? p.repo,
        tagline: p.tagline ?? '',
        tagline_cs: p.tagline_cs ?? p.tagline ?? '',
        summary: words(p.summary),
        summary_cs: words(p.summary_cs),
        category: p.category ?? 'tools',
        url: p.url ?? null,
        stack: p.stack ?? [],
        featured: Boolean(p.featured),
      };
    }),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [hub = '../korczis.github.io', out = 'data/projects.json'] = process.argv.slice(2);
  const { parse } = createRequire(new URL('../app/assets/package.json', import.meta.url))('smol-toml');
  const data = dataset(parse(readFileSync(join(hub, 'data/projects.toml'), 'utf8')));
  writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`wrote ${out}: ${data.projects.length} projects, ${data.categories.length} categories`);
}
