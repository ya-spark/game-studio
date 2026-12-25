'use strict';
// Lessons (docs/specs/learn-lessons.md section 8): <pack>.lesson.json beside the pack, saved through the same flow as
// everything else. A new lesson starts hidden from students; "retiring" one moves it to retired/lessons/.
const fs = require('node:fs');
const path = require('node:path');
const { isObj } = require('./items');
const { issue, validateLessonFile } = require('./checker');
const { findPack } = require('./paths');
const { change } = require('./change');
const { withTopics } = require('./verify');

const MAX_LESSON_BYTES = 128 * 1024;
const lessonRel = (root, id) => { const loc = findPack(root, id); return loc ? `${loc.dir}/${id}.lesson.json` : null; };

function readLesson(dir, id) {
  const rel = lessonRel(dir, id);
  if (!rel || !fs.existsSync(path.join(dir, rel))) return null;
  return JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8'));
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
  const isNew = !old;
  const out = { ...lesson };
  const v = Number.isInteger(old?.version) ? old.version : 1;
  out.id = `${packID}.lesson`;
  out.pack = packID;
  out.version = markUpdated && !isNew ? v + 1 : v;
  if (isNew) { out.status = 'draft'; out.hidden = true; }
  // keep the key order of the file: id, pack, version, lang first
  const { id, pack, version, lang, ...rest } = out;
  return { id, pack, version, lang: lang ?? old?.lang ?? 'en-AU', ...rest };
}

function write(work, packID, lesson, markUpdated) {
  const rel = lessonRel(work, packID);
  if (!rel) throw new Error('add questions to this activity before writing its lesson');
  const old = readLesson(work, packID);
  fs.writeFileSync(path.join(work, rel), fileText(finalLesson(old, packID, lesson, markUpdated)));
  return { rel, isNew: !old };
}

// Checks a draft against the current tip. Nothing is committed.
function validateLesson(svc, packID, lesson, markUpdated) {
  const bad = shapeProblem(lesson);
  if (bad) return Promise.resolve({ errors: [issue('schema', bad)], warnings: [] });
  return svc.sem.run(async () => {
    const w = await svc.repo.workCopy(svc.repo.tip());
    try {
      let rel;
      try { ({ rel } = write(w.dir, packID, lesson, markUpdated)); } catch (e) { return { errors: [issue('schema', e.message)], warnings: [] }; }
      const r = await validateLessonFile(svc.cfg, w.dir, packID, path.join(w.dir, rel));
      return { errors: r.errors, warnings: r.warnings };
    } finally { await w.done(); }
  });
}

async function saveLesson(svc, user, packID, base, message, lesson, markUpdated) {
  const bad = shapeProblem(lesson);
  if (bad) return { status: 422, errors: [issue('schema', bad)] };
  if (!base) return { status: 422, errors: [issue('schema', 'base is not a commit id')] };
  const rel = await svc.repo.rw.withRead(async () => lessonRel(svc.cfg.repoDir, packID));
  if (!rel) return { status: 422, errors: [issue('schema', 'add questions to this activity before writing its lesson')] };
  return change(svc, {
    user, base, message, watch: [rel], pack: packID, focus: packID, allow: (f) => f === rel, log: { lesson: true },
    theirs: () => svc.repo.rw.withRead(async () => { const l = readLesson(svc.cfg.repoDir, packID); return l ? { lesson: l, base: svc.repo.tipSHA } : null; }),
  }, (work) => { write(work, packID, lesson, markUpdated); });
}

module.exports = { readLesson, validateLesson, saveLesson, lessonRel, fileText, finalLesson, withTopics };
