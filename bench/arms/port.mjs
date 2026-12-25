#!/usr/bin/env node
// Writes the templates of the Rust and Elixir arms from the Latte templates of the application, so
// the three always render the same page. An expression without a translation below is an error.
//
//   node bench/arms/port.mjs            # write
//   node bench/arms/port.mjs --check    # exit 1 when a committed template is stale (CI)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from './latte.mjs';

const root = new URL('../../', import.meta.url);
const latte = (name) => readFileSync(new URL(`app/src/Presentation/${name}.latte`, root), 'utf8');

// PHP expression => [askama (Rust), EEx (Elixir)].
const EXPRESSIONS = {
  "$lang": ['view.lang', '@lang'],
  '$pageTitle': ['view.page_title', '@page_title'],
  '$desc': ['view.desc', '@desc'],
  '$canonical': ['view.canonical', '@canonical'],
  '$siteUrl': ['view.site_url', '@site_url'],
  '$code': ['a.code', 'a.code'],
  "$a['path']": ['a.path', 'a.path'],
  "$a['name']": ['a.name', 'a.name'],
  "$alternates['en']['path']": ['view.alternates[0].path', 'hd(@alternates).path'],
  "$lang === 'cs' ? 'cs_CZ' : 'en_US'": ['view.locale()', 'locale(@lang)'],
  "$title ?? 'Nette benchmark'": ['view.og_title()', '@title || "Nette benchmark"'],
  '$netteVersion': ['view.nette_version', '@nette_version'],
  '$phpVersion': ['view.php_version', '@php_version'],
  "$p['name']": ['p.name', 'p.name'],
  "$p['tagline']": ['p.tagline', 'p.tagline'],
  "$p['summary']": ['p.summary', 'p.summary'],
  "$p['url']": ['url', 'p.url'],
  "$p['repo']": ['p.repo', 'p.repo'],
  '$tech': ['tech', 'tech'],
  "$categories[$p['category']]['name']": ['view.category_name(&p.category)', 'category_name(@categories, p.category)'],
  'page("/projects/$p[category]")': ['view.category_page(&p.category)', 'page(@lang, "/projects/#{p.category}")'],
  'page("/projects/$key")': ['view.category_page(&cat.key)', 'page(@lang, "/projects/#{cat.key}")'],
  'page("/projects/$k")': ['view.category_page(&c.key)', 'page(@lang, "/projects/#{c.key}")'],
  '$counts[$key]': ['view.count(&cat.key)', '@counts[cat.key]'],
  '$counts[$k]': ['view.count(&c.key)', '@counts[c.key]'],
  '$key': ['cat.key', 'cat.key'],
  "$cat['name']": ['cat.name', 'cat.name'],
  "$cat['description']": ['cat.description', 'cat.description'],
  "$c['name']": ['c.name', 'c.name'],
  "$b['name']": ['b.name', 'b.name'],
  "$b['path']": ['b.path', 'b.path'],
  "$category['name']": ['category.name', '@category.name'],
  "$category['description']": ['category.description', '@category.description'],
  '$projectCount': ['view.project_count', '@project_count'],
  'count($categories)': ['view.categories.len()', 'length(@categories)'],
  'count($projects)': ['projects.len()', 'length(@projects)'],
};
const LOOPS = {
  '$alternates as $code => $a': ['a in view.alternates', 'a <- @alternates'],
  '$featured as $p': ['p in featured', 'p <- @featured'],
  "$p['stack'] as $tech": ['tech in p.stack', 'tech <- p.stack'],
  '$categories as $key => $cat': ['cat in view.categories', 'cat <- @categories'],
  '$categories as $k => $c': ['c in view.categories', 'c <- @categories'],
  '$breadcrumbs as $b': ['b in view.breadcrumbs', '{b, last} <- with_last(@breadcrumbs)'],
  '$byCategory[$key] as $p': ['p in view.by_category(&cat.key)', 'p <- @by_category[cat.key]'],
  '$projects as $p': ['p in projects', 'p <- @projects'],
};
const TESTS = {
  '$code !== $lang': ['a.code != view.lang', 'a.code != @lang'],
  "$p['url']": ['let Some(url) = p.url', 'p.url'],
  "$p['featured']": ['p.featured', 'p.featured'],
  '$iterator->last': ['loop.last', 'last'],
  '$counts[$key] > 0': ['view.count(&cat.key) > 0', '@counts[cat.key] > 0'],
  "$k !== $category['key'] && $counts[$k] > 0": ['c.key != category.key && view.count(&c.key) > 0', 'c.key != @category.key and @counts[c.key] > 0'],
};

const known = (table, key, target) => {
  if (!Object.hasOwn(table, key)) throw new Error(`no translation of: ${key}`);
  return table[key][target];
};

/** A printed value as [askama, EEx]. */
function value(php, target) {
  const call = /^(page|asset)\('([^']*)'\)$/.exec(php);
  if (call) return [`view.${call[1]}("${call[2]}")`, call[1] === 'page' ? `page(@lang, "${call[2]}")` : `asset("${call[2]}")`][target];
  const section = /^((?:(?: \|\| )?\$navSection === '\w+')+) \? '([^']*)' : '([^']*)'$/.exec(php);
  if (section) {
    const names = [...section[1].matchAll(/'(\w+)'/g)].map((m) => `"${m[1]}"`).join(', ');
    return [`view.nav([${names}], "${section[2]}", "${section[3]}")`, `if(@nav in [${names}], do: "${section[2]}", else: "${section[3]}")`][target];
  }
  return known(EXPRESSIONS, php, target);
}

const PRINT = [(code) => `{{ ${code} }}`, (code) => `<%= ${code} %>`];
const ESCAPE = [(code, attribute) => `${code}|${attribute ? 'attr' : 'text'}`, (code, attribute) => `${attribute ? 'attr' : 'text'}(${code})`];

export function emit(nodes, target) {
  return nodes.map((node) => {
    const body = (list) => emit(list, target);
    switch (node.kind) {
      case 'text':
        if (/\{[{%#]|<%/.test(node.value)) throw new Error(`the text reads as a tag: ${node.value}`);
        return node.value;
      case 't': {
        const key = JSON.stringify(node.key);
        const values = node.values.map((v) => value(v, target));
        const code = target
          ? `t(@lang, ${key}${values.length ? `, [${values.join(', ')}]` : ''})`
          : `view.t${values.length ? `${values.length}` : ''}(${[key, ...values.map((v) => `&${v}`)].join(', ')})`;
        return PRINT[target](ESCAPE[target](code, node.attribute));
      }
      case 'expr':
        // JSON for a script is encoded by the application, as Latte does it.
        if (node.php === '$jsonLd') return PRINT[target](['view.json_ld', 'raw(@json_ld)'][target]);
        return PRINT[target](ESCAPE[target](value(node.php, target), node.attribute));
      case 'for': {
        const head = known(LOOPS, node.over, target);
        return target ? `<%= for ${head} do %>${body(node.body)}<% end %>` : `{% for ${head} %}${body(node.body)}{% endfor %}`;
      }
      case 'if': {
        const test = known(TESTS, node.test, target);
        const other = node.else.length ? (target ? '<% else %>' : '{% else %}') + body(node.else) : '';
        return target ? `<%= if ${test} do %>${body(node.then)}${other}<% end %>` : `{% if ${test} %}${body(node.then)}${other}{% endif %}`;
      }
      default: throw new Error(`unknown node ${node.kind}`);
    }
  }).join('');
}

/** Every generated file: path => content. */
export function files() {
  const breadcrumb = /\{define breadcrumb[^}]*\}\n([\s\S]*?)\{\/define\}/.exec(latte('@parts'))[1];
  // Only the paper sets citation tags, and it is not measured.
  const layout = latte('@layout').replace(/^.*n:foreach="\$citation.*\n/m, '');
  const out = {};
  for (const [name, source] of Object.entries({ hub: 'Hub/default', projects: 'Projects/default', category: 'Projects/category' })) {
    const tree = parse(layout, { content: latte(source), breadcrumb });
    out[`bench/arms/rust/templates/${name}.html`] = `${emit(tree, 0)}\n`; // askama drops the last newline of a file
    out[`bench/arms/elixir/lib/bench/pages/${name}.html.eex`] = emit(tree, 1);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stale = [];
  for (const [path, content] of Object.entries(files())) {
    const file = new URL(path, root);
    if (process.argv.includes('--check')) {
      let old = null;
      try { old = readFileSync(file, 'utf8'); } catch { /* missing is stale */ }
      if (old !== content) stale.push(path);
    } else {
      mkdirSync(dirname(fileURLToPath(file)), { recursive: true });
      writeFileSync(file, content);
      console.log(`Wrote ${path}`);
    }
  }
  if (stale.length) {
    console.error(`stale, run node bench/arms/port.mjs: ${stale.join(', ')}`);
    process.exit(1);
  }
}
