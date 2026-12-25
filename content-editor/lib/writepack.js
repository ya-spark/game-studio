'use strict';
// Writes a pack's questions: the CSV (the source), then the real tool builds the JSON and the .ids file. Used by the
// question save, by "copy to another activity" and when an activity gets its first questions.
const fs = require('node:fs');
const path = require('node:path');
const { runTool, firstLines } = require('./exec');
const { readPackCSV, writeCSV } = require('./csvio');
const { applyItems, itemCells, sameItem, str } = require('./items');
const { issue, parseIssues, checkerArgs } = require('./checker');
const { findPack } = require('./paths');
const { withTopics, py } = require('./verify');
const model = require('./model');
const hier = require('./hier');

class Rejected extends Error {
  constructor(errors, warnings = []) { super(errors[0]?.message || 'refused'); this.errors = errors; this.warnings = warnings; }
}
const reject = (message, code = 'schema') => { throw new Rejected([issue(code, message)]); };

const COLUMNS = ['type', 'seq', 'difficulty', 'topic', 'prompt', 'explanation', 'image', 'image_alt', 'audio', 'preview', 'options', 'correct',
  'steps', 'pairs', 'answer', 'hint', 'letters', 'categories', 'items', 'tolerance', 'unit', 'expression', 'gaps', 'skill', 'figure', 'choices', 'calculator'];

const file = (work, rel) => path.join(work, rel);
const readText = (work, rel) => fs.readFileSync(file(work, rel), 'utf8');
const writeText = (work, rel, text) => { fs.mkdirSync(path.dirname(file(work, rel)), { recursive: true }); fs.writeFileSync(file(work, rel), text); };

// Builds <dir>/<id>.csv into the json and ids. Draft packs are checked with their activity added to the topics.
async function buildPack(cfg, work, dir, id, meta, draft, rowBase = 0) {
  const scope = `${meta.subject}/${meta.year}/${meta.topic}`;
  return withTopics(work, draft ? [meta] : [], async (topicsFile) => {
    const { out, code } = await runTool(work, [...checkerArgs(cfg), 'from-csv', file(work, path.join(dir, id + '.csv')), '--out', file(work, dir),
      '--root', work, '--topics', topicsFile, '--catalogue', file(work, 'catalogue.json')]);
    const res = parseIssues(out, id, rowBase, scope);
    if (code !== 0) throw new Rejected(res.errors.length ? res.errors : [issue('tool', 'the checker refused the pack: ' + firstLines(out, 3))], res.warnings);
    return res.warnings;
  });
}

// The page's ids are kept: entries of removed questions leave the ids file (their ids are never used again), and every
// kept question's entry is moved to its new place so the tool gives it the same id.
function keepIds(work, dir, id, orig, items) {
  const rel = path.join(dir, id + '.ids');
  let book;
  try { book = JSON.parse(readText(work, rel)); } catch { return; }
  const byId = new Map(book.rows.map((e) => [e.id, e]));
  const origById = new Map(orig.map((o) => [o.id, o]));
  let changed = false;
  const rows = [];
  items.forEach((it, i) => {
    const e = it.id && byId.get(it.id);
    if (!e) return;
    const c = itemCells(it);
    const key = `${c.get('type')}:${(c.get('prompt') || c.get('answer') || '').toLowerCase()}`;
    const same = sameItem(origById.get(it.id), it);
    if (e.row !== i || (!same && e.key !== key)) changed = true;
    rows.push({ id: e.id, hash: same ? e.hash : '', key: same ? e.key : key, row: i });
  });
  if (changed || rows.length !== book.rows.length) writeText(work, rel, JSON.stringify({ ...book, rows }, null, 2) + '\n');
}

// The <pack>.difficulty.txt side file some packs have, kept in step with the questions.
function sidecar(work, dir, id) {
  const rel = path.join(dir, id + '.difficulty.txt');
  if (!fs.existsSync(file(work, rel))) return;
  const items = JSON.parse(readText(work, path.join(dir, id + '.json'))).items;
  const word = { 1: 'easy', 2: 'medium', 3: 'hard' };
  writeText(work, rel, items.map((it) => `${it.id}\t${word[it.difficulty] ?? it.difficulty ?? ''}\n`).join(''));
}

// A new draft pack for an activity that has no questions yet (the pack id is <subject>_<year>_<activity id>).
function newPackFiles(work, doc) {
  if (!doc.at?.activity?.id) reject('only an activity of the content map can get new questions');
  const dir = path.join('staging', 'y' + doc.year, doc.id);
  if (fs.existsSync(file(work, dir))) reject('a folder for this activity already exists');
  const meta = [['id', doc.id], ['version', '1'], ['subject', doc.subject], ['year', String(doc.year)], ['topic', doc.topic], ['title', doc.title], ['status', 'draft']];
  writeText(work, path.join(dir, doc.id + '.csv'), writeCSV([...meta.map(([k, v]) => ['#meta', k, v]), COLUMNS], false, true));
  const act = doc.at.activity.id;
  let text = readText(work, 'hierarchy.yaml');
  text = hier.setActivityField(text, act, 'pack', doc.id);
  text = hier.setActivityField(text, act, 'status', 'staged');
  writeText(work, 'hierarchy.yaml', text);
  return dir;
}

// Replaces the questions of one pack in the work copy. Returns { warnings, files the change may touch }.
async function writeQuestions(cfg, work, id, items) {
  const doc = model.packDoc(work, id);
  if (!doc) reject('there is no such activity');
  if (!model.SUBJECTS.includes(doc.subject)) reject('this subject is not editable here');
  const loc = findPack(work, id);
  const dir = loc ? loc.dir : newPackFiles(work, doc);
  const draft = loc ? loc.where === 'draft' : true;
  const raw = readText(work, path.join(dir, id + '.csv'));
  let csv, rowBase;
  try {
    const p = readPackCSV(raw);
    rowBase = p.head.length;
    csv = applyItems(p, doc.items, items, doc.topic);
  } catch (e) { reject(e.message); }
  if (loc) keepIds(work, dir, id, doc.items, items);
  writeText(work, path.join(dir, id + '.csv'), csv);
  const warnings = await buildPack(cfg, work, dir, id, { subject: doc.subject, year: doc.year, topic: doc.topic }, draft, rowBase);
  sidecar(work, dir, id);
  if (!draft) {
    const r = await py(cfg, work, 'gen_skills.py');
    if (r.code !== 0) throw new Error('gen_skills.py failed: ' + firstLines(r.out, 3));
  }
  return { warnings, rowBase, isNew: !loc };
}

// Changes a #meta row (value null: removes it) and keeps everything else of the CSV.
function setMeta(work, dir, id, key, value) {
  const rel = path.join(dir, id + '.csv');
  const raw = readText(work, rel);
  const p = readPackCSV(raw);
  const i = p.head.findIndex((r) => (r[0] || '').trim() === '#meta' && (r[1] || '').trim() === key);
  if (i >= 0) { if (value === null) p.head.splice(i, 1); else p.head[i][2] = value; } else if (value !== null) p.head.splice(p.head.length - 1, 0, ['#meta', key, value]);
  writeText(work, rel, p.text());
}

module.exports = { Rejected, reject, buildPack, writeQuestions, setMeta, sidecar, readText, writeText, str };
