'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { OK_SHA } = require('./repo');
const { issue } = require('./checker');
const { readLog, unpublished } = require('./edits');
const { change } = require('./change');
const { editorFile } = require('./paths');
const hier = require('./hier');

// The last n commits made by the editor (author editor@activemindcraft.com), newest first. Each says whether it
// is published yet (published: it is in the content loaded from GitHub, or the publish workflow marked it).
async function history(svc, n, offset = 0) {
  const pending = new Set((await unpublished(svc.repo)).map((e) => e.commit));
  return svc.repo.rw.withRead(async () => {
    let all = await readLog(svc.repo, '-n', '1000', '--author=editor@activemindcraft.com');
    const revertedEdit = new Set(all.map((e) => e.revertsEdit).filter(Boolean));
    const revertedSha = all.map((e) => e.revertsSha).filter(Boolean);
    all = all.slice(offset, offset + n);
    return all.map((e) => ({
      commit: e.commit, editId: e.editId, time: e.time, message: e.message, pack: e.pack, user: e.user, isUndo: e.isUndo, lesson: !!e.lesson,
      undone: (e.editId !== '' && revertedEdit.has(e.editId)) || revertedSha.some((s) => e.commit.startsWith(s)),
      published: !pending.has(e.commit),
    }));
  });
}

const readOr = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };

// Reverts one of the last 10 editor commits with a new commit (history is never rewritten). The id counters never go
// back, so an id that was handed out is not handed out again.
async function undo(svc, user, commit) {
  if (typeof commit !== 'string' || !OK_SHA.test(commit)) return { status: 422, errors: [issue('schema', 'not a commit id')] };
  let target = null;
  for (const h of await history(svc, 10)) if (h.commit.startsWith(commit)) target = h;
  if (!target || target.isUndo || target.undone) {
    return { status: 422, errors: [issue('undo', 'Only one of the last 10 edits that is not already undone can be undone.')] };
  }
  const extra = target.editId ? [`Reverts-Edit: ${target.editId}`] : [`Reverts ${target.commit}`];
  return change(svc, {
    user, message: ('Undo: ' + target.message).slice(0, 120).trim(), trailers: extra, pack: target.pack, log: { undo: target.commit },
  }, async (work) => {
    const { repo } = svc;
    const files = (await repo.git(work, 'show', '--name-only', '--no-renames', '--format=', target.commit)).split('\n').filter(Boolean);
    if (!files.every(editorFile)) throw new Error('that edit holds files the editor may not change');
    const hBefore = readOr(path.join(work, 'hierarchy.yaml'));
    const next = hBefore ? hier.parse(hBefore).next : null;
    const counters = new Map();
    for (const f of files.filter((x) => x.endsWith('.ids'))) { const t = readOr(path.join(work, f)); if (t) counters.set(f, JSON.parse(t).next); }
    try { await repo.git(work, 'revert', '--no-commit', target.commit); } catch {
      try { await repo.git(work, 'revert', '--abort'); } catch { /* nothing to abort */ }
      throw Object.assign(new Error('This edit cannot be undone cleanly because something it touched was changed since. Change it by hand instead.'), { code: 'CONFLICT' });
    }
    for (const [f, n] of counters) {
      const t = readOr(path.join(work, f));
      if (!t) continue;
      const j = JSON.parse(t);
      if (j.next < n) fs.writeFileSync(path.join(work, f), JSON.stringify({ ...j, next: n }, null, 2) + '\n');
    }
    if (next) {
      const t = readOr(path.join(work, 'hierarchy.yaml'));
      const raised = t && hier.raiseNext(t, next);
      if (raised && raised !== t) fs.writeFileSync(path.join(work, 'hierarchy.yaml'), raised);
    }
    await repo.git(work, 'reset', '--quiet'); // unstaged: change() checks the list and adds it
  });
}

module.exports = { history, undo };
