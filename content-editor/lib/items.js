'use strict';
// Items in the pack JSON shape, turned into CSV cells (the inverse of the Dart importer's field rules).

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// esc writes s for a cell that is split on unescaped separators. specials are the characters that
// must be escaped here; a backslash that would be read as an escape is doubled.
function esc(s, specials) {
  const cs = Array.from(s.trim());
  let b = '';
  cs.forEach((c, i) => {
    if (specials.includes(c)) b += '\\' + c;
    else if (c === '\\' && i + 1 < cs.length && '|=/\\'.includes(cs[i + 1])) b += '\\\\';
    else b += c;
  });
  return b;
}

function str(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return String(v);
}

function strList(v) { return Array.isArray(v) ? v.map(str) : []; }

function joinEsc(list, specials) { return list.map((s) => esc(s, specials)).join('|'); }
function joinSlash(list) { return list.map((s) => esc(s, '/|')).join('/'); }

const typeFields = new Map([
  ['mcq', ['prompt', 'options', 'correct', 'expression']],
  ['series', ['prompt', 'steps']],
  ['pairs', ['prompt', 'pairs']],
  ['word', ['answer', 'hint', 'letters']],
  ['category', ['prompt', 'categories', 'items']],
  ['numeric', ['prompt', 'answer', 'tolerance', 'unit', 'expression']],
  ['cloze', ['text', 'gaps', 'choices']],
]);
const commonFields = ['id', 'seq', 'difficulty', 'type', 'topic', 'explanation', 'image', 'image_alt', 'audio', 'skill', 'figure', 'calculator'];

const has = (o, k) => Object.hasOwn(o, k);
const isInt = (s) => /^[+-]?\d+$/.test(s);

// {"1": ["a","b"]} -> 1=a/b
function gapCell(v) {
  const g = isObj(v) ? v : {};
  const keys = Object.keys(g).sort((a, b) => {
    if (isInt(a) && isInt(b)) return parseInt(a, 10) - parseInt(b, 10);
    return a < b ? -1 : a > b ? 1 : 0;
  });
  return keys.map((k) => esc(k, '|=') + '=' + strList(g[k]).map((w) => esc(w, '/|=')).join('/')).join('|');
}

// itemCells turns one item into CSV cells (column name to text). Fields it does not know are an error, not dropped.
function itemCells(it) {
  const typ = str(it.type);
  if (!typeFields.has(typ)) {
    throw new Error(`type must be one of mcq, series, pairs, word, category, numeric, cloze (got ${JSON.stringify(typ)})`);
  }
  const allowed = new Set([...commonFields, ...typeFields.get(typ)]);
  for (const k of Object.keys(it)) {
    if (!allowed.has(k)) throw new Error(`field ${JSON.stringify(k)} is not used by type ${typ}`);
  }
  const c = new Map([['type', typ]]);
  for (const k of ['difficulty', 'topic', 'explanation', 'image', 'image_alt', 'audio', 'skill']) {
    if (has(it, k)) c.set(k, str(it[k]));
  }
  if (has(it, 'prompt')) c.set('prompt', str(it.prompt));
  if (has(it, 'figure') && it.figure !== null) {
    if (!isObj(it.figure)) throw new Error('the figure must be a diagram');
    c.set('figure', JSON.stringify(it.figure));
  }
  if (has(it, 'calculator') && it.calculator !== null) c.set('calculator', it.calculator === true ? 'yes' : it.calculator === false ? 'no' : str(it.calculator));
  switch (typ) {
    case 'mcq': {
      c.set('options', joinEsc(strList(it.options), '|'));
      const x = it.correct;
      if (Array.isArray(x)) {
        c.set('correct', x.map((e) => {
          const s = str(e);
          if (!isInt(s)) throw new Error('correct must be option numbers');
          return String(parseInt(s, 10) + 1);
        }).join('|'));
      } else if (x !== null && x !== undefined) {
        const s = str(x);
        if (!isInt(s)) throw new Error('correct must be an option number');
        c.set('correct', String(parseInt(s, 10) + 1));
      }
      if (has(it, 'expression')) c.set('expression', str(it.expression));
      break;
    }
    case 'series':
      c.set('steps', joinEsc(strList(it.steps), '|'));
      break;
    case 'pairs': {
      const l = Array.isArray(it.pairs) ? it.pairs : [];
      c.set('pairs', l.map((e) => {
        const m = isObj(e) ? e : {};
        return esc(str(m.left), '|=') + '=' + esc(str(m.right), '|');
      }).join('|'));
      break;
    }
    case 'word':
      for (const k of ['answer', 'hint', 'letters']) if (has(it, k)) c.set(k, str(it[k]));
      break;
    case 'category': {
      c.set('categories', joinEsc(strList(it.categories), '|'));
      const l = Array.isArray(it.items) ? it.items : [];
      c.set('items', l.map((e) => {
        const m = isObj(e) ? e : {};
        return esc(str(m.text), '|=') + '=' + esc(str(m.category), '|');
      }).join('|'));
      break;
    }
    case 'numeric':
      for (const k of ['answer', 'tolerance', 'unit', 'expression']) if (has(it, k)) c.set(k, str(it[k]));
      break;
    case 'cloze': {
      c.set('prompt', str(it.text));
      c.set('gaps', gapCell(it.gaps));
      if (has(it, 'choices')) c.set('choices', gapCell(it.choices));
      break;
    }
  }
  return c;
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => has(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

function withoutSeq(o) {
  const x = {};
  for (const k of Object.keys(o)) if (k !== 'seq') x[k] = o[k];
  return x;
}

// sameItem compares two items ignoring seq (the position is the order).
function sameItem(a, b) { return deepEqual(withoutSeq(a), withoutSeq(b)); }

// applyItems writes the page's items into the pack CSV. Unchanged items keep their own row text, and an edited item
// keeps the text of every cell it did not change (so a save with no real change leaves an empty diff). A column the file
// does not have yet (a first figure, a first calculator mark) is added at the end. It returns the new CSV text. orig are
// the items of the built pack JSON, in the same order as the CSV rows.
function applyItems(p, orig, items, packTopic) {
  if (orig.length !== p.items.length) {
    throw new Error(`the pack JSON has ${orig.length} items but the CSV has ${p.items.length} rows; rebuild the pack first`);
  }
  const byID = new Map();
  orig.forEach((o, i) => byID.set(str(o.id), i));
  const header = p.header.slice();
  const head = p.head.map((r) => r.slice());
  const col = (name) => header.indexOf(name);
  const addColumn = (name) => {
    header.push(name);
    const h = head[head.length - 1];
    while (h.length < header.length - 1) h.push('');
    h.push(name);
    return header.length - 1;
  };
  const put = (row, i, v) => { while (row.length <= i) row.push(''); row[i] = v; };
  let sameOrder = items.length === orig.length;
  items.forEach((it, i) => { if (sameOrder && str(it.id) !== str(orig[i].id)) sameOrder = false; });
  const rows = [];
  const used = new Set();
  items.forEach((it, pos) => {
    const id = str(it.id);
    let oi = -1;
    if (id !== '') {
      if (!byID.has(id)) throw new Error(`item ${pos + 1} has an id that is not in this pack`);
      if (used.has(id)) throw new Error(`item ${pos + 1} repeats an id`);
      used.add(id);
      oi = byID.get(id);
    }
    let row, cells, before = new Map();
    if (oi >= 0) {
      row = p.items[oi].slice();
      if (sameItem(orig[oi], it)) {
        if (col('seq') >= 0 && !sameOrder) put(row, col('seq'), String(pos + 1));
        rows.push(row);
        return;
      }
    } else {
      row = new Array(header.length).fill('');
      if (!has(it, 'topic') && packTopic) it = { ...it, topic: packTopic };
    }
    try {
      cells = itemCells(it);
      if (oi >= 0) before = itemCells(orig[oi]);
    } catch (e) { throw new Error(`item ${pos + 1}: ${e.message}`); }
    for (const k of new Set([...before.keys(), ...cells.keys()])) {
      const v = cells.get(k) ?? '';
      if (oi >= 0 && (before.get(k) ?? '') === v) continue;
      let ci = col(k);
      if (ci < 0) { if (v === '') continue; ci = addColumn(k); }
      put(row, ci, v);
    }
    if (col('seq') >= 0 && !(oi >= 0 && sameOrder)) put(row, col('seq'), String(pos + 1));
    rows.push(row);
  });
  const q = Object.create(Object.getPrototypeOf(p));
  Object.assign(q, p, { head, header, items: rows });
  return q.text();
}

module.exports = { gapCell, esc, str, strList, itemCells, sameItem, applyItems, isObj, deepEqual };
