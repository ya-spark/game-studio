'use strict';
// Saving and checking the questions of one pack (live, draft, or the first questions of a new activity).
const { issue } = require('./checker');
const { allowedPath } = require('./repo');
const { findPack, packOfFile } = require('./paths');
const { verify } = require('./verify');
const { writeQuestions, Rejected } = require('./writepack');
const { change, validMessage, logEdit } = require('./change');
const model = require('./model');
const { isObj } = require('./items');

const MAX_ITEMS = 500;
const MAX_PROMPT_CHARS = 600;

function checkItemsShape(items) {
  if (!Array.isArray(items) || items.length === 0) return 'an activity needs at least one question';
  if (items.length > MAX_ITEMS) return `an activity holds at most ${MAX_ITEMS} questions`;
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

// The files a question save of this pack may change.
const allowFor = (id, isNew) => (f) => allowedPath(id, f) || (packOfFile(f) === id && /^(staging|retired)\//.test(f)) || (isNew && (f === 'hierarchy.yaml' || f.startsWith('docs/hierarchy/')));

// Checks a draft against the current tip without committing anything.
function validateItems(svc, packID, items) {
  return svc.sem.run(async () => {
    const { dir: work, done } = await svc.repo.workCopy(svc.repo.tip());
    try {
      let out;
      try { out = await writeQuestions(svc.cfg, work, packID, items); } catch (e) {
        if (e instanceof Rejected) return { errors: e.errors, warnings: e.warnings, otherErrors: [] };
        return { errors: [issue('schema', e.message)], warnings: [], otherErrors: [] };
      }
      const files = await svc.repo.changedFiles(work);
      const r = await verify(svc.cfg, work, files, packID);
      return { errors: r.errors, warnings: [...out.warnings, ...r.warnings.filter((w) => !out.warnings.some((x) => x.message === w.message))], otherErrors: [] };
    } finally { await done(); }
  });
}

async function theirs(svc, id) {
  return svc.repo.rw.withRead(async () => {
    try { const d = model.packDoc(svc.cfg.repoDir, id); if (d) d.base = svc.repo.tipSHA; return d; } catch { return null; }
  });
}

// Applies the page's questions to the pack and commits to the working copy, after the checker passes (spec sections 5
// and 6). Nothing is pushed: the owner publishes the edits later with the publish-content-edits workflow.
async function save(svc, user, packID, base, message, items) {
  const shape = checkItemsShape(items);
  if (shape) return { status: 422, errors: [issue('schema', shape)] };
  if (!base) return { status: 422, errors: [issue('schema', 'base is not a commit id')] };
  const loc = await svc.repo.rw.withRead(async () => findPack(svc.cfg.repoDir, packID));
  const isNew = !loc;
  const watch = loc ? ['csv', 'json', 'ids'].map((x) => `${loc.dir}/${packID}.${x}`) : [`packs/${packID}`, `staging`, 'hierarchy.yaml'];
  return change(svc, {
    user, base, message, watch, pack: packID, focus: packID, allow: allowFor(packID, isNew), theirs: () => theirs(svc, packID),
  }, (work) => writeQuestions(svc.cfg, work, packID, items).then((o) => ({ warnings: o.warnings })));
}

module.exports = { validMessage, checkItemsShape, validateItems, save, logEdit, isObj };
