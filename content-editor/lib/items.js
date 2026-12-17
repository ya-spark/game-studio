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
  ['cloze', ['text', 'gaps']],
]);
const commonFields = ['id', 'seq', 'difficulty', 'type', 'topic', 'explanation', 'image', 'image_alt', 'audio', 'skill'];

const has = (o, k) => Object.hasOwn(o, k);
const isInt = (s) => /^[+-]?\d+$/.test(s);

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
      const g = isObj(it.gaps) ? it.gaps : {};
      const keys = Object.keys(g).sort((a, b) => {
        if (isInt(a) && isInt(b)) return parseInt(a, 10) - parseInt(b, 10);
        return a < b ? -1 : a > b ? 1 : 0;
      });
      c.set('gaps', keys.map((k) => esc(k, '|=') + '=' + joinSlash(strList(g[k]))).join('|'));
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

// applyItems writes the page's items into the pack CSV. Unchanged items keep their own row text (so a save
// with no real change leaves an empty diff). It returns the new CSV text. orig are the items of the built
// pack JSON, in the same order as the CSV rows.
function applyItems(p, orig, items, packTopic) {
  if (orig.length !== p.items.length) {
    throw new Error(`the pack JSON has ${orig.length} items but the CSV has ${p.items.length} rows; rebuild the pack first`);
  }
  const byID = new Map();
  orig.forEach((o, i) => byID.set(str(o.id), i));
  const seqCol = p.col('seq');
  let sameOrder = items.length === orig.length;
  items.forEach((it, i) => { if (sameOrder && str(it.id) !== str(orig[i].id)) sameOrder = false; });
  const rows = [];
  const used = new Set();
  items.forEach((it, pos) => {
    const id = str(it.id);
    if (id !== '') {
      if (!byID.has(id)) throw new Error(`item ${pos + 1} has an id that is not in this pack`);
      if (used.has(id)) throw new Error(`item ${pos + 1} repeats an id`);
      used.add(id);
      const oi = byID.get(id);
      if (sameItem(orig[oi], it)) {
        const row = p.items[oi].slice();
        while (row.length < p.header.length) row.push('');
        if (seqCol >= 0 && !sameOrder) row[seqCol] = String(pos + 1);
        rows.push(row);
        return;
      }
    }
    if (!has(it, 'topic')) it.topic = packTopic;
    let cells;
    try { cells = itemCells(it); } catch (e) { throw new Error(`item ${pos + 1}: ${e.message}`); }
    const row = new Array(p.header.length).fill('');
    for (const [k, v] of cells) {
      if (v === '') continue;
      const ci = p.col(k);
      if (ci < 0) throw new Error(`item ${pos + 1}: this pack's CSV has no ${JSON.stringify(k)} column`);
      row[ci] = v;
    }
    if (id !== '') { // an edited item keeps the columns the page does not show (preview flag)
      const oi = byID.get(id);
      const pc = p.col('preview');
      if (pc >= 0 && pc < p.items[oi].length) row[pc] = p.items[oi][pc];
    }
    if (seqCol >= 0) row[seqCol] = String(pos + 1);
    rows.push(row);
  });
  const q = Object.create(Object.getPrototypeOf(p));
  Object.assign(q, p, { items: rows });
  return q.text();
}

module.exports = { esc, str, strList, itemCells, sameItem, applyItems, isObj, deepEqual };
