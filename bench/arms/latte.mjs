// Parses the part of Latte that the measured pages use into a small tree:
//   text, expr (a printed value), t (a translated text), for, if.
// It follows Latte's own rules for white space, because the arms must return the same bytes.

/** The end of a {tag} that starts at `from`; braces may nest and strings may hold any character. */
function tagEnd(source, from) {
  let depth = 0;
  for (let i = from; i < source.length; i++) {
    const c = source[i];
    if (c === "'" || c === '"') {
      for (i++; source[i] !== c; i++) if (source[i] === '\\') i++;
    } else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i + 1;
  }
  throw new Error(`unclosed tag: ${source.slice(from, from + 60)}`);
}

const VOID = new Set(['meta', 'link', 'input', 'br', 'img', 'path']);

/** The whole element that opens at `from`: [end of the opening tag, end of the element]. */
function element(source, from) {
  const name = /^<(\w+)/.exec(source.slice(from))[1];
  const openEnd = (start) => {
    for (let i = start; i < source.length; i++) {
      if (source[i] === '{' && /\S/.test(source[i + 1])) i = tagEnd(source, i) - 1;
      else if (source[i] === '"') { for (i++; source[i] !== '"'; i++) if (source[i] === '{') i = tagEnd(source, i) - 1; } else if (source[i] === '>') return i + 1;
    }
    throw new Error(`unclosed <${name}>`);
  };
  const end = openEnd(from);
  if (VOID.has(name)) return [end, end];
  const any = new RegExp(`<(/?)${name}\\b`, 'g');
  any.lastIndex = end;
  for (let depth = 1, m = any.exec(source); m; m = any.exec(source)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return [end, source.indexOf('>', m.index) + 1];
  }
  throw new Error(`<${name}> is never closed`);
}

/** A part that stands alone on its lines owns the indentation before it and the newline after it. */
function lines(source, from, to) {
  const start = source.lastIndexOf('\n', from - 1) + 1;
  const alone = /^[ \t]*$/.test(source.slice(start, from)) && /^[ \t]*(\n|$)/.test(source.slice(to));
  if (!alone) return [from, to];
  const newline = source.indexOf('\n', to);
  return [start, newline < 0 ? source.length : newline + 1];
}

const PAIRED = /^(if|foreach|block|define)\b/;

/** Splits "a, b['x'], c(d)" at its top-level commas. */
export function args(text) {
  const out = [''];
  let depth = 0;
  let quote = '';
  let escaped = false;
  for (const c of text) {
    if (escaped) escaped = false;
    else if (quote && c === '\\') escaped = true;
    else if (quote) quote = c === quote ? '' : quote;
    else if (c === "'" || c === '"') quote = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    if (c === ',' && !depth && !quote) out.push(''); else out[out.length - 1] += c;
  }
  return out.map((a) => a.trim()).filter(Boolean);
}

/**
 * @param {string} source a template
 * @param {Record<string, string>} parts what {include name} stands for
 * @param {boolean} inTag whether it starts inside <...>, where a printed value is an attribute
 */
export function parse(source, parts = {}, inTag = false) {
  source = source.replace(/<(path)\b([^>]*?)\s*\/>/g, '<$1$2></$1>'); // Latte closes foreign elements
  const nodes = [];
  let quote = ''; // of the attribute value that the text is inside of
  const text = (value) => {
    if (!value) return;
    if (/\sn:[\w-]+=/.test(value)) throw new Error(`n:attribute not understood: ${value.trim().slice(0, 80)}`);
    for (const c of value) {
      if (!inTag) inTag = c === '<';
      else if (quote) quote = c === quote ? '' : quote;
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') inTag = false;
    }
    nodes.push({ kind: 'text', value });
  };
  const sub = (value) => parse(value, parts, inTag);
  let at = 0;
  const next = /<\w+(?=[^<>]*?\sn:(?:foreach|if|class)=)|\{(?=[^\s'"{}])/g;
  for (let m = next.exec(source); m; m = next.exec(source)) {
    const from = m.index;
    if (m[0] !== '{') {
      const [openEnd, end] = element(source, from);
      const open = source.slice(from, openEnd);
      const loop = / n:foreach="((?:[^"])*)"/.exec(open);
      const when = / n:if="((?:[^"])*)"/.exec(open);
      if (loop || when) {
        const [start, stop] = lines(source, from, end);
        text(source.slice(at, start));
        const plain = open.replace(loop?.[0] ?? '\0', '').replace(when?.[0] ?? '\0', '');
        let body = sub(source.slice(start, from) + plain + source.slice(openEnd, stop));
        if (when) body = [{ kind: 'if', test: when[1], then: body, else: [] }];
        if (loop) body = [{ kind: 'for', over: loop[1], body }];
        nodes.push(...body);
        at = stop;
      } else {
        const classes = / n:class="([^"]*)"/.exec(open);
        text(source.slice(at, from));
        nodes.push(...parse(source.slice(from, from + classes.index), parts));
        inTag = true;
        const [always, choice, ...more] = args(classes[1]);
        if (!/^'[^']*'$/.test(always) || !choice || more.length) throw new Error(`n:class not understood: ${classes[1]}`);
        text(` class="${always.slice(1, -1)} `);
        nodes.push({ kind: 'expr', php: choice, attribute: true });
        text('"');
        at = from + classes.index + classes[0].length;
      }
      next.lastIndex = at;
      continue;
    }
    if (source[from + 1] === '*') {
      const end = source.indexOf('*}', from) + 2;
      const [start, stop] = lines(source, from, end);
      text(source.slice(at, start));
      at = stop;
      next.lastIndex = at;
      continue;
    }
    const end = tagEnd(source, from);
    const tag = source.slice(from + 1, end - 1);
    if (/^else/.test(tag)) throw new Error(`{${tag}} not understood`); // {else} is read with its {if}
    const paired = PAIRED.exec(tag)?.[1];
    if (paired) {
      let [start, bodyFrom] = lines(source, from, end);
      // Not alone but first on its line: the indentation belongs to the first branch.
      const indent = start === from ? /(?:^|\n)([ \t]+)$/.exec(source.slice(at, from))?.[1] ?? '' : '';
      start -= indent.length;
      text(source.slice(at, start));
      const marks = new RegExp(`\\{(/?)${paired}\\b|\\{else\\}`, 'g');
      marks.lastIndex = end;
      let depth = 1;
      let middle = null;
      let close = null;
      for (let k = marks.exec(source); k && !close; k = marks.exec(source)) {
        if (k[0] === '{else}') { if (depth === 1 && paired === 'if') middle = k.index; continue; }
        depth += k[1] ? -1 : 1;
        if (!depth) close = k.index;
        if (close) break;
      }
      if (close === null) throw new Error(`{${paired}} is never closed`);
      const [closeStart, closeStop] = lines(source, close, tagEnd(source, close));
      const inner = (a, b) => sub(source.slice(a, b));
      if (paired === 'block') nodes.push(...inner(bodyFrom, closeStart));
      else if (paired === 'foreach') nodes.push({ kind: 'for', over: tag.slice(8), body: inner(bodyFrom, closeStart) });
      else if (paired === 'if') {
        const [elseStart, elseStop] = middle === null ? [closeStart, closeStart] : lines(source, middle, middle + 6);
        nodes.push({ kind: 'if', test: tag.slice(3), then: sub(indent + source.slice(bodyFrom, elseStart)), else: inner(elseStop, closeStart) });
      }
      at = closeStop;
    } else if (/^(var|varType|import)\b/.test(tag)) {
      const [start, stop] = lines(source, from, end);
      text(source.slice(at, start));
      at = stop;
    } else {
      const [start, stop] = tag.startsWith('include ') ? lines(source, from, end) : [from, end];
      text(source.slice(at, start));
      if (tag.startsWith('include ')) {
        const name = args(tag.slice(8))[0];
        if (!(name in parts)) throw new Error(`unknown {include ${name}}`);
        nodes.push(...sub(parts[name]));
        at = stop;
      } else if (tag.startsWith('_')) {
        const [key, ...values] = args(tag.slice(1));
        nodes.push({ kind: 't', key: key.slice(1, -1).replaceAll("\\'", "'"), values, attribute: inTag });
        at = end;
      } else {
        nodes.push({ kind: 'expr', php: tag, attribute: inTag });
        at = end;
      }
    }
    next.lastIndex = at;
  }
  text(source.slice(at));
  return nodes;
}
