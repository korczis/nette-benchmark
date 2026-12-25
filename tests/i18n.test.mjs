// Every text of the site exists in every language: no text outside the dictionary, no missing or
// unused entry, and the two versions of the paper and of each lesson hold the same sections, sources and numbers.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const files = (dir, ext) => readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })
  .filter((f) => f.endsWith(ext)).map((f) => `${dir}/${f}`);
// Prose is translated as a whole page: pairs of an English and a Czech file.
const LESSONS = 'app/src/Presentation/Academy/lessons';
const PROSE = [
  ['en', 'cs'].map((language) => `app/src/Presentation/Home/${language}.latte`),
  ['en', 'cs'].map((language) => `app/src/Presentation/Paper/${language}.latte`),
  ...files(LESSONS, '.en.latte').map((file) => [file, file.replace('.en.', '.cs.')]),
];
const dictionary = JSON.parse(read('app/lang/cs.json'));
const templates = files('app/src/Presentation', '.latte');

// Names that are the same in every language.
const NAMES = ['korczis', 'Nette benchmark', 'Nette', 'PHP', 'Latte · Tailwind · Flowbite', 'API', 'MCP ↗', 'llms.txt', 'JSON', 'CSV', 'commit', 'README', 'p50 ms', 'p99 ms', 'MB'];

/** What a reader sees of a template outside its tags: text and the spoken or shown attributes. */
export function literals(template) {
  const plain = template
    .replace(/\{\*[\s\S]*?\*\}/g, '')
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, '')
    .replace(/\{(?:[^{}]|\{[^{}]*\})*\}/g, '\u0000');
  const attributes = [...plain.matchAll(/\s(?:aria-label|title|alt|placeholder)="([^"]*)"/g)].map((m) => m[1]);
  const text = plain.replace(/<(?:"[^"]*"|[^>"])*>/g, '\n').split(/[\n\u0000]/);
  return [...attributes, ...text]
    .map((t) => t.replace(/&\w+;/g, ' ').replace(/^[\s·,.:()]+|[\s·,.:()]+$/g, ''))
    .filter((t) => /\p{L}{2}/u.test(t) && !NAMES.includes(t));
}

/** Every dictionary key the code asks for. */
function keys() {
  const unquote = (s) => s.replace(/\\'/g, "'");
  const found = new Set();
  for (const file of templates) {
    for (const m of read(file).matchAll(/\{_'((?:\\'|[^'])*)'|\('((?:\\'|[^'])*)'\|translate/g)) found.add(unquote(m[1] ?? m[2]));
  }
  for (const file of files('app/src', '.php')) {
    const code = read(file);
    for (const m of code.matchAll(/->t\('((?:\\'|[^'])*)'\)/g)) found.add(unquote(m[1]));
    for (const call of code.matchAll(/->translate\(([\s\S]*?)\);/g)) {
      for (const m of call[1].matchAll(/'((?:\\'|[^'])*)'/g)) found.add(unquote(m[1]));
    }
  }
  // The names of the arms, the claims and the verdicts that the report can write.
  const report = read('bench/report.mjs');
  for (const m of report.matchAll(/\b(?:name|what|claim): '((?:\\'|[^'])*)'/g)) found.add(unquote(m[1]));
  for (const m of report.matchAll(/'(supported|refuted|undecided)'/g)) found.add(m[1]);
  return found;
}

test('the check sees a text that is not in the dictionary', () => {
  assert.deepEqual(literals('<p title="Hello there">{$x} plain text</p>'), ['Hello there', 'plain text']);
  assert.deepEqual(literals("<p class=\"a\" title=\"{_'Hello'}\">{_'text'} <b>PHP {$v}</b></p>{* note *}"), []);
});

test('no template outside the translated prose holds a text of its own', () => {
  for (const file of templates.filter((f) => !PROSE.flat().includes(f))) {
    assert.deepEqual(literals(read(file)), [], file);
  }
});

test('the dictionary holds every text and nothing else', () => {
  const used = keys();
  assert.deepEqual([...used].filter((k) => !(k in dictionary)).sort(), [], 'missing');
  assert.deepEqual(Object.keys(dictionary).filter((k) => !used.has(k)).sort(), [], 'unused');
});

test('a translation keeps the placeholders and is not empty', () => {
  const slots = (s) => (s.match(/%[ds]|\{\w+\}/g) ?? []).sort().join();
  for (const [english, czech] of Object.entries(dictionary)) {
    assert.ok(czech.trim(), english);
    assert.equal(slots(czech), slots(english), english);
  }
});

test('the catalogue has every text in Czech', () => {
  const { projects, categories } = JSON.parse(read('data/projects.json'));
  for (const row of projects) for (const key of ['tagline', 'summary']) assert.ok(row[`${key}_cs`], `${row.repo} ${key}`);
  for (const row of categories) for (const key of ['name', 'description']) assert.ok(row[`${key}_cs`], `${row.key} ${key}`);
});

test('both versions of the paper and of every lesson have the same sections, items, sources and numbers', () => {
  const outline = (file) => {
    const text = read(file);
    return {
      sections: [...text.matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1]),
      items: text.split('<li').length,
      paragraphs: text.split('<p').length,
      sources: [...text.matchAll(/#ref-\d/g)].map((m) => m[0]).sort(),
      numbers: [...text.matchAll(/\{(?!var|_|if|else|import|block|\/)[^{}]*\$(?:[^{}]|\{[^{}]*\})*\}/g)]
        .map((m) => m[0].replace(/date:'[^']*'/, 'date')).sort(),
    };
  };
  for (const [english, czech] of PROSE) assert.deepEqual(outline(czech), outline(english), czech);
});
