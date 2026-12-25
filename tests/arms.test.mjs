// The Rust and Elixir arms: their templates are generated from the Latte ones, and what they
// download comes from the public registries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { args, parse } from '../bench/arms/latte.mjs';
import { emit, files } from '../bench/arms/port.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const both = (source, parts) => [0, 1].map((target) => emit(parse(source, parts), target));

test('the committed templates are the ones the generator writes', () => {
  for (const [path, content] of Object.entries(files())) {
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
    assert.equal(read(path), content, `${path}: run node bench/arms/port.mjs`);
  }
});

test('values are escaped for their place, and texts are translated', () => {
  assert.deepEqual(both('<a title="{$lang}">{$lang}</a>'), [
    '<a title="{{ view.lang|attr }}">{{ view.lang|text }}</a>',
    '<a title="<%= attr(@lang) %>"><%= text(@lang) %></a>',
  ]);
  assert.deepEqual(both("{_'It\\'s %d, not more', $projectCount}"), [
    '{{ view.t1("It\'s %d, not more", &view.project_count)|text }}',
    '<%= text(t(@lang, "It\'s %d, not more", [@project_count])) %>',
  ]);
});

test('white space follows Latte: a tag alone on its line leaves none, others keep theirs', () => {
  assert.equal(both('<ul>\n\t{foreach $projects as $p}\n\t<li></li>\n\t{/foreach}\n</ul>')[0],
    '<ul>\n{% for p in projects %}\t<li></li>\n{% endfor %}</ul>');
  assert.equal(both('\t{if $iterator->last}a{else}b{/if}\n')[0], '{% if loop.last %}\ta{% else %}b{% endif %}\n');
  assert.equal(both('<b>\n\t{include content}\n</b>', { content: '<i></i>\n' })[0], '<b>\n<i></i>\n</b>');
  assert.equal(both('a\n{* gone *}\nb')[0], 'a\nb');
});

test('attributes of Latte become loops, conditions and classes', () => {
  const [askama] = both("<li n:foreach=\"$projects as $p\" n:if=\"$p['featured']\" class=\"x\">{$p['name']}</li>\n");
  assert.equal(askama, '{% for p in projects %}{% if p.featured %}<li class="x">{{ p.name|text }}</li>\n{% endif %}{% endfor %}');
  const [nav] = both("<a href=\"{page('/')}\" n:class=\"'x', $navSection === 'Hub' || $navSection === 'Projects' ? 'on' : 'off'\">y</a>");
  assert.equal(nav, '<a href="{{ view.page("/")|attr }}" class="x {{ view.nav(["Hub", "Projects"], "on", "off")|attr }}">y</a>');
});

test('what the generator does not know is an error, never a wrong page', () => {
  assert.throws(() => both('{$unknown}'), /no translation of: \$unknown/);
  assert.throws(() => both('{foreach $a as $b}{/foreach}'), /no translation/);
  assert.throws(() => both('{if $x}'), /never closed/);
  assert.throws(() => both('{include nothing}'), /unknown \{include nothing\}/);
  assert.throws(() => both('<li n:foreach="$projects as $p">'), /never closed/);
  assert.throws(() => both('a {$lang'), /unclosed tag/);
  assert.throws(() => both('<%= 1 %>'), /reads as a tag/);
  assert.deepEqual(args("'a, \\'b\\'', $c['d, e'], f(1, 2)"), ["'a, \\'b\\''", "$c['d, e']", 'f(1, 2)']);
});

test('Latte outside the known subset is refused instead of copied', () => {
  for (const source of [
    '<div title="a > b" n:if="$ok">X</div>',
    '{if $a}A{elseif $b}B{/if}',
    `<div n:class="'a', $x, 'c'">X</div>`,
    '<div n:class="active, $x">X</div>',
  ]) assert.throws(() => parse(source), /not understood/, source);
  assert.throws(() => emit(parse('{toString}'), 0), /no translation/);
});

test('a value inside an attribute is escaped for it, whatever stands around it', () => {
  const places = (source, parts) => parse(source, parts).flatMap(function flat(n) {
    return n.kind === 'expr' ? [n.attribute] : n.kind === 'if' ? n.then.flatMap(flat) : [];
  });
  assert.deepEqual(places('<div x-show="n > 0" title="{$a}">{$b}</div>'), [true, false]);
  assert.deepEqual(places('<div title="{include p}">{include p}</div>', { p: '{$a}' }), [true, false]);
  assert.deepEqual(places('<div title="{if $x}{$a}{/if}">{if $x}{$b}{/if}</div>'), [true, false]);
});

test('the locks name the public registries only', () => {
  const cargo = [...read('bench/arms/rust/Cargo.lock').matchAll(/^source = "(.*)"$/gm)].map((m) => m[1]);
  assert.ok(cargo.length > 10);
  assert.deepEqual([...new Set(cargo)], ['registry+https://github.com/rust-lang/crates.io-index']);
  const mix = read('bench/arms/elixir/mix.lock').trim().split('\n').slice(1, -1);
  assert.ok(mix.length > 3);
  for (const line of mix) assert.match(line, /^ {2}"\w+": \{:hex, .* "hexpm", "[0-9a-f]{64}"\},$/);
});
