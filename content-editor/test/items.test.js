'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { readPackCSV, parseCSV, writeCSV } = require('../lib/csvio');
const { itemCells, applyItems, esc } = require('../lib/items');
const { parseTopics } = require('../lib/packs');
const { contentDir, packIDs } = require('./helpers');

const root = contentDir();
const opts = { skip: root ? false : 'no game-content checkout (set AMC_TEST_CONTENT)' };
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

// The CSV writer must write every real pack back byte for byte.
test('CSV round trip: all real packs byte for byte', opts, () => {
  const ids = packIDs(root);
  assert.ok(ids.length >= 100, `only ${ids.length} packs`);
  for (const id of ids) {
    const src = read('packs', id, id + '.csv');
    assert.strictEqual(readPackCSV(src).text(), src, `${id}: round trip differs`);
  }
});

// Every item of every real pack, encoded again from its JSON, gives the cells of its CSV row.
test('item encoding matches the CSV cells of all real packs', opts, () => {
  const bad = [];
  const sameNumber = (a, b) => a !== undefined && a !== '' && b !== '' && !Number.isNaN(Number(a)) && Number(a) === Number(b);
  for (const id of packIDs(root)) {
    const p = readPackCSV(read('packs', id, id + '.csv'));
    const pack = JSON.parse(read('packs', id, id + '.json'));
    if (pack.items.length !== p.items.length) { bad.push(`${id}: ${pack.items.length} items, ${p.items.length} rows`); continue; }
    pack.items.forEach((it, i) => {
      let cells;
      try { cells = itemCells(it); } catch (e) { bad.push(`${id} item ${i + 1}: ${e.message}`); return; }
      p.header.forEach((h, ci) => {
        if (h === 'seq' || h === 'preview') return;
        const want = (p.items[i][ci] ?? '').replace(/^[ \t]+|[ \t]+$/g, '');
        const got = cells.get(h) ?? '';
        if ((h === 'answer' || h === 'tolerance') && sameNumber(got, want)) return;
        if (got !== want) bad.push(`${id} item ${i + 1} column ${h}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
      });
    });
    assert.ok(bad.length <= 20, bad.slice(0, 20).join('\n'));
  }
  assert.deepStrictEqual(bad, []);
});

// With no real change, applyItems must give the same file (an empty diff).
test('applyItems with no change gives the same file for all real packs', opts, () => {
  for (const id of packIDs(root)) {
    const src = read('packs', id, id + '.csv');
    const pack = JSON.parse(read('packs', id, id + '.json'));
    const again = JSON.parse(read('packs', id, id + '.json'));
    assert.strictEqual(applyItems(readPackCSV(src), pack.items, again.items, pack.topic), src, `${id}: no-change save differs`);
  }
});

test('escaping and unknown fields', () => {
  assert.strictEqual(esc(' a|b ', '|'), 'a\\|b');
  assert.strictEqual(esc('a\\|b', '|'), 'a\\\\\\|b');
  assert.strictEqual(esc('é😀', '|'), 'é😀');
  assert.throws(() => itemCells({ type: 'mcq', options: ['a', 'b'], correct: 0, nope: 1 }), /not used by type mcq/);
  assert.throws(() => itemCells({ type: 'constructor' }), /type must be one of/);
  assert.throws(() => itemCells({ type: 'mcq', constructor: 1 }), /not used/);
  assert.strictEqual(itemCells({ type: 'mcq', prompt: 'p', options: ['a', 'b'], correct: 1 }).get('correct'), '2');
});

test('CSV parser: quotes, CRLF, BOM, final newline', () => {
  const rows = parseCSV('﻿a,"b,c",""\r\nd,"e""f",\r\n');
  assert.deepStrictEqual(rows, [['a', 'b,c', ''], ['d', 'e"f', '']]);
  assert.strictEqual(writeCSV(rows, true, true), 'a,"b,c",\r\nd,"e""f",\r\n');
  assert.throws(() => parseCSV('a,"b'), /quoted/);
});

test('parseTopics reads the real topics.yaml', opts, () => {
  const tree = parseTopics(read('topics.yaml'));
  assert.ok(tree.maths['7'].length >= 13);
  assert.ok(Object.keys(tree.english).length > 0);
});

test('loadHierarchy reads strand and outcome per pack from the hierarchy tables', opts, () => {
  const { loadHierarchy } = require('../lib/hierarchy');
  const h = loadHierarchy(path.resolve(__dirname, '..', '..', 'game-content'));
  const x = h.get('maths_7_angles_triangles');
  assert.ok(x, 'maths_7_angles_triangles has a row');
  assert.strictEqual(x.strand, 'Measurement');
  assert.ok(x.activity.length > 0);
  assert.ok(x.outcome.length > 0);
  assert.ok(!JSON.stringify([...h.values()]).includes('AC9'), 'official codes are never read');
  assert.strictEqual(loadHierarchy('/nonexistent').size, 0);
});

test('filterPacks filters by strand and outcome; packs without them never match', () => {
  const { filterPacks } = require('../lib/packs');
  const all = [
    { id: 'a', title: 'A', subject: 'maths', year: 7, topic: 't', strand: 'Number', outcome: 'O1' },
    { id: 'b', title: 'B', subject: 'maths', year: 7, topic: 't', strand: 'Number', outcome: 'O2' },
    { id: 'c', title: 'C', subject: 'maths', year: 7, topic: 't', strand: 'Algebra', outcome: 'O3' },
    { id: 'd', title: 'D', subject: 'maths', year: 9, topic: 't', strand: '', outcome: '' },
  ];
  const ids = (...a) => filterPacks(all, ...a).map((p) => p.id).join('');
  assert.strictEqual(ids('', '', '', '', 'Number', ''), 'ab');
  assert.strictEqual(ids('', '', '', '', 'Number', 'O2'), 'b');
  assert.strictEqual(ids('maths', '7', '', '', 'Algebra', 'O2'), '');
  assert.strictEqual(ids('', '9', '', '', 'Number', ''), '');
  assert.strictEqual(ids('', '', '', '', '', ''), 'abcd');
});

test('difficulty words and per-difficulty counts at constraint set 1', () => {
  const D = require('../web/difficulty.js');
  assert.deepStrictEqual([1, 2, 3, 4, undefined].map(D.word), ['easy', 'medium', 'hard', 'D4', '?']);
  const items = [
    { type: 'mcq', difficulty: 1, prompt: 'a', options: ['1', '2', '3', '4'] },
    { type: 'mcq', difficulty: 1, prompt: 'a', options: ['1', '2', '3', '123456'] }, // wide option: not constraint set 1
    { type: 'numeric', difficulty: 3, prompt: 'a', answer: 999 },
    { type: 'numeric', difficulty: 3, prompt: 'a', answer: 1000 }, // too big: not constraint set 1
    { type: 'series', difficulty: 2, prompt: 'a', steps: ['a', 'b', 'c'] },
  ];
  const c = D.counts(items);
  assert.strictEqual(c.mcq[1], 1); assert.strictEqual(c.numeric[3], 1); assert.strictEqual(c.numeric[1], 0);
  assert.ok(D.lines(items).every((l) => l.short));
  assert.ok(D.lines(Array.from({ length: 20 }, () => ({ type: 'mcq', difficulty: 2, prompt: 'x', options: ['a', 'b'] })).concat(Array.from({ length: 20 }, () => ({ type: 'numeric', difficulty: 2, prompt: 'x', answer: 5 })))).find((l) => l.d === 2).short === false);
});
