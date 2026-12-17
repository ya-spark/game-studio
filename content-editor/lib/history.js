'use strict';
const path = require('node:path');
const { runTool, firstLines } = require('./exec');
const { allowedPath, OK_SHA } = require('./repo');
const { validateWork, issue } = require('./checker');
const { logEdit } = require('./save');
const { readLog, unpublished, newEditId, editMessage } = require('./edits');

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

// Reverts one of the last 10 editor commits with a new commit (history is never rewritten).
function undo(svc, user, commit) {
  if (typeof commit !== 'string' || !OK_SHA.test(commit)) return { status: 422, errors: [issue('schema', 'not a commit id')] };
  return svc.repo.saveMu.run(async () => {
    let hist;
    try { hist = await history(svc, 10); } catch (e) { return { status: 500, message: e.message }; }
    let target = null;
    for (const h of hist) if (h.commit.startsWith(commit)) target = h;
    if (!target || target.isUndo || target.undone) {
      return { status: 422, errors: [issue('undo', 'Only one of the last 10 edits that is not already undone can be undone.')] };
    }
    let w;
    try { w = await svc.repo.workCopy(svc.repo.tip()); } catch (e) { return { status: 500, message: e.message }; }
    try { return await tryUndo(svc, w.dir, user, target); } finally { await w.done(); }
  });
}

async function tryUndo(svc, work, user, t) {
  const { repo } = svc;
  try { await repo.git(work, 'revert', '--no-commit', t.commit); } catch {
    try { await repo.git(work, 'revert', '--abort'); } catch { /* nothing to abort */ }
    return { status: 409, message: 'This edit cannot be undone cleanly because the pack changed since. Edit the pack by hand instead.' };
  }
  try {
    const files = await repo.changedFiles(work);
    if (files.length === 0) return { status: 200, noChange: true };
    for (const f of files) {
      if (t.pack === '' || !allowedPath(t.pack, f)) return { status: 500, message: `Refused: the undo would change ${f}, which the editor may not touch.` };
    }
    // The checker runs on the reverted tree, with the pack JSON as it now stands.
    let res;
    try { res = await validateWork(svc.cfg, work, t.pack, 0, ''); } catch (e) {
      return { status: 500, message: 'The checker could not run: ' + e.message };
    }
    if (res.errors.length === 0) {
      const r = await runTool(work, [svc.cfg.python, path.join(work, 'scripts', 'gen_skills.py'), '--check']);
      if (r.code !== 0) res.errors.push(issue('skills', 'skills.yaml would be out of step: ' + firstLines(r.out, 2)));
    }
    if (res.errors.length > 0) return { status: 422, errors: res.errors, warnings: res.warnings };
    await repo.git(work, 'add', '--', ...files);
    let msg = 'Undo: ' + t.message;
    if (msg.length > 120) msg = msg.slice(0, 120);
    const editId = newEditId();
    const extra = t.editId ? [`Reverts-Edit: ${t.editId}`] : [`Reverts ${t.commit}`];
    await repo.git(work, '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', editMessage(msg, user, editId, extra));
    const sha = await repo.git(work, 'rev-parse', 'HEAD');
    await repo.advance(sha);
    logEdit(svc, { user, pack: t.pack, commit: sha, editId, message: msg, undo: t.commit });
    return { status: 200, commit: sha, editId, warnings: res.warnings };
  } catch (e) {
    return { status: 500, message: e.message };
  }
}

module.exports = { history, undo };
