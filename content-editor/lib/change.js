'use strict';
// The one way anything is saved: a temporary copy of the content, the change, the checks, then one commit in the
// editor's working copy. Nothing is committed when a check fails, a file outside the allow list changed, or the same
// files were saved by someone else since the page was loaded.
const fs = require('node:fs');
const path = require('node:path');
const { OK_SHA } = require('./repo');
const { issue } = require('./checker');
const { editorFile } = require('./paths');
const { verify, py } = require('./verify');
const { firstLines } = require('./exec');
const { Rejected } = require('./writepack');
const { newEditId, editMessage } = require('./edits');

const MESSAGE_FORM = /^[^\x00-\x1f\x7f]{3,120}$/u;
const validMessage = (m) => typeof m === 'string' && MESSAGE_FORM.test(m) && m.trim() === m;
const clip = (m) => { const s = m.replace(/[\x00-\x1f\x7f]+/g, ' ').trim(); return s.length > 120 ? s.slice(0, 119) + '…' : s; };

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

const changedSince = async (repo, base, tip, files) => (await repo.git(repo.cfg.repoDir, 'diff', '--name-only', '--no-renames', base, tip, '--', ...files)) !== '';

// opts: user, base (the commit the page loaded; '' = no check), message or a function giving it after the change,
// watch (files that must be unchanged since base before the change is made), allow (extra filter on changed files),
// focus (a pack id: only its checker messages block), trailers, pack (for history), theirs(): the newer version for 409.
// apply(work) makes the change and may return {message, warnings, pack}. Resolves to {status, ...}.
function change(svc, opts, apply) {
  return svc.repo.saveMu.run(async () => {
    const { repo } = svc;
    const tip = repo.tip();
    const base = opts.base ?? '';
    const conflict = async () => ({ status: 409, theirs: opts.theirs ? await opts.theirs() : null, message: 'This was changed since you opened it. Reload to see the newest version.' });
    if (base !== '') {
      if (typeof base !== 'string' || !OK_SHA.test(base)) return { status: 422, errors: [issue('schema', 'base is not a commit id')] };
      try { await repo.git(svc.cfg.repoDir, 'cat-file', '-e', base + '^{commit}'); } catch { return conflict(); }
    }
    const stale = base !== '' && base !== tip && !tip.startsWith(base);
    if (stale && opts.watch?.length && await changedSince(repo, base, tip, opts.watch)) return conflict();
    let w;
    try { w = await repo.workCopy(tip); } catch (e) { return { status: 500, message: e.message }; }
    try {
      let out;
      try { out = (await apply(w.dir)) || {}; } catch (e) {
        if (e instanceof Rejected) return { status: 422, errors: e.errors, warnings: e.warnings };
        if (e.code === 'CONFLICT') return { status: 409, message: e.message };
        if (e.name === 'ToolError' || e.code) return { status: 500, message: e.message };
        return { status: 422, errors: [issue('schema', e.message)] };
      }
      let files = await repo.changedFiles(w.dir);
      // the trail steps are generated from the packs, topics and step names: keep them in step with any change to those
      if (files.some((f) => /^(packs\/|topics\.yaml$|skill_names\.yaml$)/.test(f))) {
        const r = await py(svc.cfg, w.dir, 'gen_skills.py');
        if (r.code !== 0) return { status: 500, message: 'gen_skills.py failed: ' + firstLines(r.out, 3) };
        files = await repo.changedFiles(w.dir);
      }
      if (files.length === 0) return { status: 200, noChange: true, warnings: out.warnings, ...out.data };
      for (const f of files) {
        if (!editorFile(f) || (opts.allow && !opts.allow(f))) return { status: 500, message: `Refused: the change would touch ${f}, which the editor may not.` };
      }
      if (stale && await changedSince(repo, base, tip, files)) return conflict();
      let res;
      try { res = await verify(svc.cfg, w.dir, files, opts.focus); } catch (e) { return { status: 500, message: 'The checker could not run: ' + e.message }; }
      if (res.errors.length) return { status: 422, errors: res.errors, warnings: res.warnings };
      await repo.git(w.dir, 'add', '-A', '--', ...files);
      const editId = newEditId();
      const message = clip(out.message || opts.message);
      const pack = out.pack ?? opts.pack;
      const trailers = [...(opts.trailers ?? []), ...(pack ? [`Pack: ${pack}`] : [])];
      await repo.git(w.dir, '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', editMessage(message, opts.user, editId, trailers));
      const sha = await repo.git(w.dir, 'rev-parse', 'HEAD');
      await repo.advance(sha);
      logEdit(svc, { user: opts.user, pack: pack || '', commit: sha, editId, message, ...opts.log });
      return { status: 200, commit: sha, editId, warnings: [...(out.warnings ?? []), ...res.warnings], ...out.data };
    } catch (e) {
      return { status: 500, message: e.message };
    } finally { await w.done(); }
  });
}

module.exports = { change, validMessage, logEdit, clip };
