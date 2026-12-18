'use strict';
// Lesson editing (docs/specs/learn-lessons.md section 8): packs/<id>/<id>.lesson.json, saved through the same flow as
// questions: work copy, the real checker (validate-lessons), refuse on error, one local commit with the note, undo,
// history. Only that one file can change.
const fs = require('node:fs');
const path = require('node:path');
const { isObj } = require('./items');
const { issue, validateLessonFile } = require('./checker');
const { allowedPath, OK_SHA } = require('./repo');
const { newEditId, editMessage } = require('./edits');
const { logEdit } = require('./save');

const MAX_LESSON_BYTES = 128 * 1024;
const lessonRel = (id) => `packs/${id}/${id}.lesson.json`;

function readLesson(dir, id) {
  let f = path.join(dir, lessonRel(id));
  if (!fs.existsSync(f)) { // a staged pack's lesson (read only; saves never reach here, the server refuses staged packs)
    const loc = require('./packs').packLocation(dir, id);
    if (loc && loc.staged) f = path.join(dir, loc.dir, id + '.lesson.json');
  }
  if (!fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

// The text the file holds: 2-space JSON, one newline at the end, like the files game-content already has.
const fileText = (lesson) => JSON.stringify(lesson, null, 2) + '\n';

// What the page sent, made safe: an object with a sections array, never larger than the limit. The identity fields and
// the version are set here, not taken from the page: id and pack follow the pack, version moves only when asked.
function shapeProblem(lesson) {
  if (!isObj(lesson)) return 'the lesson is not an object';
  if (!Array.isArray(lesson.sections)) return 'the lesson needs a list of sections';
  if (Buffer.byteLength(JSON.stringify(lesson)) > MAX_LESSON_BYTES) return 'the lesson is too big';
  return null;
}
function finalLesson(old, packID, lesson, markUpdated) {
  const out = { ...lesson };
  const v = Number.isInteger(old.version) ? old.version : 1;
  out.id = `${packID}.lesson`;
  out.pack = packID;
  out.version = markUpdated ? v + 1 : v;
  // keep the key order of the file: id, pack, version, lang first
  const { id, pack, version, lang, ...rest } = out;
  return { id, pack, version, lang: lang ?? old.lang ?? 'en-AU', ...rest };
}

async function withWork(svc, tip, fn) {
  const w = await svc.repo.workCopy(tip);
  try { return await fn(w.dir); } finally { await w.done(); }
}

// Checks a draft against the current tip. Nothing is committed.
function validateLesson(svc, packID, lesson, markUpdated) {
  const bad = shapeProblem(lesson);
  if (bad) return Promise.resolve({ errors: [issue('schema', bad)], warnings: [] });
  return svc.sem.run(() => withWork(svc, svc.repo.tip(), async (work) => {
    const old = readLesson(work, packID);
    if (!old) return { errors: [issue('schema', 'this pack has no lesson')], warnings: [] };
    fs.writeFileSync(path.join(work, lessonRel(packID)), fileText(finalLesson(old, packID, lesson, markUpdated)));
    const r = await validateLessonFile(svc.cfg, work, packID);
    return { errors: r.errors, warnings: r.warnings };
  }));
}

async function conflict(svc, packID) {
  let theirs = null;
  await svc.repo.rw.withRead(async () => {
    try { const l = readLesson(svc.cfg.repoDir, packID); if (l) theirs = { lesson: l, base: svc.repo.tipSHA }; } catch { /* none */ }
  });
  return { status: 409, theirs, message: 'This lesson changed. Reload.' };
}

function saveLesson(svc, user, packID, base, message, lesson, markUpdated) {
  const bad = shapeProblem(lesson);
  if (bad) return { status: 422, errors: [issue('schema', bad)] };
  return svc.repo.saveMu.run(async () => {
    const { repo } = svc;
    const tip = repo.tip();
    if (typeof base !== 'string' || !OK_SHA.test(base)) return { status: 422, errors: [issue('schema', 'base is not a commit id')] };
    try { await repo.git(svc.cfg.repoDir, 'cat-file', '-e', base + '^{commit}'); } catch { return conflict(svc, packID); }
    if (base !== tip && !tip.startsWith(base)) {
      let names;
      try { names = await repo.git(svc.cfg.repoDir, 'diff', '--name-only', base, tip, '--', lessonRel(packID)); } catch (e) { return { status: 500, message: e.message }; }
      if (names !== '') return conflict(svc, packID);
    }
    let w;
    try { w = await repo.workCopy(tip); } catch (e) { return { status: 500, message: e.message }; }
    try { return await trySaveLesson(svc, w.dir, user, packID, message, lesson, !!markUpdated); } finally { await w.done(); }
  });
}

async function trySaveLesson(svc, work, user, packID, message, lesson, markUpdated) {
  const { repo } = svc;
  const old = readLesson(work, packID);
  if (!old) return { status: 422, errors: [issue('schema', 'this pack has no lesson')] };
  fs.writeFileSync(path.join(work, lessonRel(packID)), fileText(finalLesson(old, packID, lesson, markUpdated)));
  let res;
  try { res = await validateLessonFile(svc.cfg, work, packID); } catch (e) { return { status: 500, message: 'The checker could not run: ' + e.message }; }
  if (res.errors.length > 0) return { status: 422, errors: res.errors, warnings: res.warnings };
  try {
    const files = await repo.changedFiles(work);
    if (files.length === 0) return { status: 200, noChange: true, warnings: res.warnings };
    for (const f of files) {
      if (f !== lessonRel(packID) || !allowedPath(packID, f)) return { status: 500, message: `Refused: the save would change ${f}, which the lesson editor may not touch.` };
    }
    await repo.git(work, 'add', '--', ...files);
    const editId = newEditId();
    await repo.git(work, '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', editMessage(message, user, editId));
    const sha = await repo.git(work, 'rev-parse', 'HEAD');
    await repo.advance(sha);
    logEdit(svc, { user, pack: packID, commit: sha, editId, message, lesson: true });
    return { status: 200, commit: sha, editId, warnings: res.warnings };
  } catch (e) {
    return { status: 500, message: e.message };
  }
}

module.exports = { readLesson, validateLesson, saveLesson, lessonRel };
