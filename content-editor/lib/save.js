'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { readPackCSV } = require('./csvio');
const { applyItems, isObj } = require('./items');
const { EDITABLE_SUBJECTS, readPackDoc } = require('./packs');
const { issue, checkPack } = require('./checker');
const { allowedPath, OK_SHA } = require('./repo');
const { newEditId, editMessage } = require('./edits');

const MAX_ITEMS = 500;
const MAX_PROMPT_CHARS = 600;
const MESSAGE_FORM = /^[^\x00-\x1f\x7f]{3,120}$/u;

function validMessage(m) {
  return typeof m === 'string' && MESSAGE_FORM.test(m) && m.trim() === m;
}

function checkItemsShape(items) {
  if (!Array.isArray(items) || items.length === 0) return 'a pack needs at least one item';
  if (items.length > MAX_ITEMS) return `a pack holds at most ${MAX_ITEMS} items`;
  for (let i = 0; i < items.length; i++) {
    for (const k of ['prompt', 'text']) {
      const v = items[i][k];
      if (typeof v === 'string' && Array.from(v).length > MAX_PROMPT_CHARS) {
        return `item ${i + 1}: ${k} is over ${MAX_PROMPT_CHARS} characters`;
      }
    }
  }
  return null;
}

// The new CSV for a pack from the page's items, in a work copy.
function prepare(work, packID, items) {
  const doc = readPackDoc(work, packID);
  if (!EDITABLE_SUBJECTS.has(doc.subject)) throw new Error('this subject is not editable here');
  const raw = fs.readFileSync(path.join(work, 'packs', packID, packID + '.csv'), 'utf8');
  const p = readPackCSV(raw);
  const text = applyItems(p, doc.items, items, doc.topic);
  return { csvText: text, rowBase: p.head.length, scope: `${doc.subject}/${doc.year}/${doc.topic}` };
}

// Checks a draft against the current tip without committing anything.
function validateItems(svc, packID, items) {
  return svc.sem.run(async () => {
    const { dir: work, done } = await svc.repo.workCopy(svc.repo.tip());
    try {
      let prep;
      try { prep = prepare(work, packID, items); } catch (e) {
        return { errors: [issue('schema', e.message)], warnings: [], otherErrors: [] };
      }
      return await checkPack(svc.cfg, work, packID, prep.csvText, prep.rowBase, prep.scope);
    } finally { await done(); }
  });
}

function logEdit(svc, rec) {
  rec.time = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  if (!svc.cfg.logFile) return;
  try {
    fs.mkdirSync(path.dirname(svc.cfg.logFile), { recursive: true });
    fs.appendFileSync(svc.cfg.logFile, JSON.stringify(rec) + '\n', { mode: 0o640 });
  } catch (e) {
    process.stderr.write(`amc: cannot write ${svc.cfg.logFile}: ${e.code || 'error'}\n`);
  }
}

async function conflict(svc, packID) {
  let theirs = null;
  await svc.repo.rw.withRead(async () => {
    try { theirs = readPackDoc(svc.cfg.repoDir, packID); theirs.base = svc.repo.tipSHA; } catch { /* none */ }
  });
  return { status: 409, theirs, message: 'This pack changed. Reload.' };
}

// Applies the page's items to the pack and commits to the working copy, after the checker passes (spec sections 5
// and 6). Nothing is pushed: the owner publishes the edits later with the publish-content-edits workflow.
function save(svc, user, packID, base, message, items) {
  const shape = checkItemsShape(items);
  if (shape) return { status: 422, errors: [issue('schema', shape)] };
  return svc.repo.saveMu.run(async () => {
    const tip = svc.repo.tip();
    if (typeof base !== 'string' || !OK_SHA.test(base)) {
      return { status: 422, errors: [issue('schema', 'base is not a commit id')] };
    }
    try { await svc.repo.git(svc.cfg.repoDir, 'cat-file', '-e', base + '^{commit}'); } catch { return conflict(svc, packID); }
    if (base !== tip && !tip.startsWith(base)) {
      let names;
      try {
        names = await svc.repo.git(svc.cfg.repoDir, 'diff', '--name-only', base, tip, '--',
          `packs/${packID}/${packID}.csv`, `packs/${packID}/${packID}.json`, `packs/${packID}/${packID}.ids`);
      } catch (e) { return { status: 500, message: e.message }; }
      if (names !== '') return conflict(svc, packID);
    }
    let w;
    try { w = await svc.repo.workCopy(tip); } catch (e) { return { status: 500, message: e.message }; }
    try { return await trySave(svc, w.dir, user, packID, message, items); } finally { await w.done(); }
  });
}

async function trySave(svc, work, user, packID, message, items) {
  const { repo } = svc;
  let prep;
  try { prep = prepare(work, packID, items); } catch (e) { return { status: 422, errors: [issue('schema', e.message)] }; }
  let res;
  try { res = await checkPack(svc.cfg, work, packID, prep.csvText, prep.rowBase, prep.scope); } catch (e) {
    return { status: 500, message: 'The checker could not run: ' + e.message };
  }
  if (res.errors.length > 0) return { status: 422, errors: res.errors, warnings: res.warnings };
  try {
    const files = await repo.changedFiles(work);
    if (files.length === 0) return { status: 200, noChange: true, warnings: res.warnings };
    for (const f of files) {
      if (!allowedPath(packID, f)) return { status: 500, message: `Refused: the save would change ${f}, which the editor may not touch.` };
    }
    await repo.git(work, 'add', '--', ...files);
    const editId = newEditId();
    await repo.git(work, '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', editMessage(message, user, editId));
    const sha = await repo.git(work, 'rev-parse', 'HEAD');
    await repo.advance(sha);
    logEdit(svc, { user, pack: packID, commit: sha, editId, message });
    return { status: 200, commit: sha, editId, warnings: res.warnings };
  } catch (e) {
    return { status: 500, message: e.message };
  }
}

module.exports = { validMessage, checkItemsShape, validateItems, save, logEdit, isObj };
