'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { runTool, firstLines } = require('./exec');

// One checker message in the shape the page shows. item is 1-based, 0 when it is about the whole pack.
const issue = (code, message, extra = {}) => ({ item: 0, field: '', code, message, where: '', pack: false, ...extra });
// The public shape (the where and pack fields are for the server only).
const pub = (i) => ({ item: i.item, field: i.field, code: i.code, message: i.message });
const pubList = (v) => (v || []).map(pub);

const ISSUE_LINE = /^(ERROR|WARN)\s+\[([A-Za-z0-9_]+)\]\s+(.*?):\s(.*)$/;
const ITEM_NO = /\bitem (\d+)\b/;
const ROW_NO = /^row (\d+):\s*(.*)$/;
const FIELD_NAMES = ['prompt', 'options', 'correct', 'steps', 'pairs', 'answer', 'hint', 'letters', 'categories', 'items', 'tolerance', 'unit', 'expression', 'explanation', 'difficulty', 'gaps', 'text', 'type', 'topic', 'image', 'audio', 'skill', 'id'];
const FIELD_RES = FIELD_NAMES.map((f) => [f, new RegExp(`(^|[^a-z_])"?${f}"?([^a-z_]|$)`)]);

// Lesson checker lines: `ERROR [code] [section N ][lesson ]<path>.lesson.json message` (no colon after the path).
const LESSON_LINE = /^(ERROR|WARN)\s+\[([A-Za-z0-9_]+)\]\s+(?:section (\d+)\s+)?(?:lesson\s+)?(\S+\.lesson\.json)\s+(.*)$/;
const LESSON_FIELDS = [['title', 'title'], ['summary', 'summary'], ['heading', 'heading'], ['paragraph', 'text'], ['step', 'steps'], ['problem', 'problem'], ['answer', 'answer'],
  ['tip', 'text'], ['term', 'keyTerms'], ['meaning', 'keyTerms'], ['alt', 'alt'], ['diagram', 'diagram'], ['readMinutes', 'readMinutes'], ['count', 'count']];
function lessonField(msg) {
  const low = msg.toLowerCase();
  let best = '', at = low.length + 1;
  for (const [w, f] of LESSON_FIELDS) { const i = low.indexOf(w.toLowerCase()); if (i >= 0 && i < at) { best = f; at = i; } }
  return best;
}

function guessField(msg) {
  let best = '', at = msg.length + 1;
  for (const [f, re] of FIELD_RES) {
    const m = re.exec(msg);
    if (m && m.index < at) { best = f; at = m.index; }
  }
  return best;
}

// Reads the checker's lines. rowBase is the file line of the CSV header row (item n is row rowBase+n).
function parseIssues(out, packID, rowBase, scope) {
  const errs = [], warns = [], others = [];
  for (let line of out.split('\n')) {
    line = line.replace(/\r+$/, '');
    const lm = LESSON_LINE.exec(line);
    if (lm) {
      const is = issue(lm[2], lm[5], { item: lm[3] ? parseInt(lm[3], 10) : 0, where: lm[4], lesson: true });
      is.field = lessonField(is.message);
      is.pack = is.where.endsWith(`/${packID}.lesson.json`);
      if (lm[1] === 'ERROR') (is.pack ? errs : others).push(is);
      else if (is.pack) warns.push(is);
      continue;
    }
    const m = ISSUE_LINE.exec(line);
    if (!m) continue;
    const is = issue(m[2], m[4], { where: m[3] });
    const rm = ROW_NO.exec(is.message);
    if (rm && is.code === 'csv') {
      const n = parseInt(rm[1], 10);
      if (n > rowBase) is.item = n - rowBase;
      is.message = rm[2];
    } else {
      const im = ITEM_NO.exec(is.where);
      if (im) is.item = parseInt(im[1], 10);
    }
    is.field = guessField(is.message);
    is.pack = is.where.includes(`(${packID})`) || is.where.includes(`/${packID}/`) ||
      is.where.includes(`/${packID}.`) || is.message.includes(packID) ||
      (scope !== '' && is.where.startsWith(scope)) || is.code === 'csv';
    if (m[1] === 'ERROR') (is.pack ? errs : others).push(is);
    else if (is.pack) warns.push(is);
  }
  return { errors: errs, warnings: warns, otherErrors: others };
}

// packs/<id>/<id>.json only. Other .json files in a pack folder (a lesson, <id>.lesson.json) are not packs
// and must not be read as one.
function packJSONFiles(root) {
  const out = [];
  for (const e of fs.readdirSync(path.join(root, 'packs'), { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const f = path.join(root, 'packs', e.name, e.name + '.json');
    if (fs.existsSync(f)) out.push(f);
  }
  return out;
}

const checkerArgs = (cfg) => cfg.checker.split(/\s+/).filter(Boolean);

// Runs `validate` over every pack file of the work copy (never over *.lesson.json).
async function validateWork(cfg, work, packID, rowBase, scope) {
  const args = [...checkerArgs(cfg), 'validate', ...packJSONFiles(work),
    '--root', work, '--topics', path.join(work, 'topics.yaml'), '--catalogue', path.join(work, 'catalogue.json')];
  const { out } = await runTool(work, args);
  const res = { raw: out, ...parseIssues(out, packID, rowBase, scope) };
  if (!out.includes('error(s)') && res.errors.length === 0) {
    throw new Error('the checker gave no summary line: ' + firstLines(out, 3));
  }
  return res;
}

// Builds the pack from csvText in the work copy and runs the same steps as the pipeline
// (docs/ADD_A_PACK.md): from-csv, gen_skills.py, validate on all packs, gen_skills.py --check.
// Nothing is committed here. On success the work copy holds the new pack files and skills.yaml.
async function checkPack(cfg, work, packID, csvText, rowBase, scope) {
  const csvPath = path.join(work, 'packs', packID, packID + '.csv');
  fs.writeFileSync(csvPath, csvText);
  const base = checkerArgs(cfg);
  let { out, code } = await runTool(work, [...base, 'from-csv', csvPath, '--out', path.join(work, 'packs', packID),
    '--root', work, '--topics', path.join(work, 'topics.yaml'), '--catalogue', path.join(work, 'catalogue.json')]);
  const rawFirst = out;
  if (code !== 0) {
    const res = { raw: rawFirst, ...parseIssues(out, packID, rowBase, scope) };
    if (res.errors.length === 0) res.errors = [issue('tool', 'the checker refused the pack: ' + firstLines(out, 3))];
    return res;
  }
  const gen = path.join(work, 'scripts', 'gen_skills.py');
  let r = await runTool(work, [cfg.python, gen]);
  if (r.code !== 0) throw new Error('gen_skills.py failed: ' + firstLines(r.out, 3));
  const res2 = await validateWork(cfg, work, packID, rowBase, scope);
  res2.raw = rawFirst + res2.raw;
  if (res2.errors.length === 0) {
    r = await runTool(work, [cfg.python, gen, '--check']);
    if (r.code !== 0) throw new Error('skills.yaml is out of step: ' + firstLines(r.out, 2));
  }
  return res2;
}

// Runs `validate-lessons` over one lesson file in the work copy. Returns { errors, warnings, raw } (this lesson only).
async function validateLessonFile(cfg, work, packID) {
  const file = path.join(work, 'packs', packID, packID + '.lesson.json');
  const { out } = await runTool(work, [...checkerArgs(cfg), 'validate-lessons', file, '--root', work]);
  if (!/lesson\(s\):/.test(out)) throw new Error('the checker gave no summary line: ' + firstLines(out, 3));
  return { raw: out, ...parseIssues(out, packID, 0, '') };
}

module.exports = { validateLessonFile, issue, pub, pubList, parseIssues, guessField, checkPack, validateWork, packJSONFiles };
