'use strict';
// Edits that are saved on the VPS but not published yet, and the commands the workflows call:
//   unpublished   list them            export   list them with a patch the publish workflow applies
//   mark-published   remember that edits are on GitHub now
//   sync   load the published game-content into the working copy (the deploy; refuses when edits would be lost)
//   check-tree   run the checker over a whole checkout (the publish workflow)
// Every commit the editor makes carries an `Edit-Id:` line. It survives the rebase that publishing does, so it is
// how an edit is told apart from the published copy of itself.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { runTool, firstLines } = require('./exec');
const { Repo, UPSTREAM_REF } = require('./repo');

const RS = '\x1e', FS = '\x1f';
const PACK_PATH = /^packs\/([^/]+)\//;
const EDIT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

class Refused extends Error {}

const newEditId = () => crypto.randomUUID();

// The commit message of an editor commit: the note, then the trailers.
function editMessage(note, user, editId, extra = []) {
  return [note, '', ...extra, `Edited by: ${user}`, `Edit-Id: ${editId}`].join('\n');
}

function parseBody(body) {
  const e = { message: '', user: '', editId: '', revertsEdit: '', revertsSha: '', isUndo: false };
  const lines = body.trim().split('\n');
  e.message = lines[0].trim();
  for (const l of lines) {
    if (l.startsWith('Edited by: ')) e.user = l.slice('Edited by: '.length).trim();
    else if (l.startsWith('Edit-Id: ')) e.editId = l.slice('Edit-Id: '.length).trim();
    else if (l.startsWith('Reverts-Edit: ')) { e.revertsEdit = l.slice('Reverts-Edit: '.length).trim(); e.isUndo = true; }
    else if (l.startsWith('Reverts ')) { e.revertsSha = l.slice('Reverts '.length).trim(); e.isUndo = true; }
  }
  return e;
}

// Commits of a git log call (newest first), parsed. args are the log arguments (a range, -n, --author).
async function readLog(repo, ...args) {
  const out = await repo.git(repo.cfg.repoDir, 'log', ...args, `--format=${RS}%H${FS}%cI${FS}%B${FS}`, '--name-only');
  const all = [];
  for (const rec of out.split(RS)) {
    if (rec.trim() === '') continue;
    const parts = rec.split(FS);
    if (parts.length < 4) continue;
    const e = { commit: parts[0], time: parts[1], pack: '', lesson: false, ...parseBody(parts[2]) };
    for (const f of parts.slice(3).join(FS).split('\n')) {
      const m = PACK_PATH.exec(f.trim());
      if (m) { e.pack = e.pack || m[1]; if (f.trim().endsWith('.lesson.json')) e.lesson = true; }
    }
    all.push(e);
  }
  return all;
}

function readPublished(cfg) {
  try {
    return new Set(fs.readFileSync(cfg.publishedFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean));
  } catch { return new Set(); }
}

function writePublished(cfg, set) {
  fs.mkdirSync(path.dirname(cfg.publishedFile), { recursive: true });
  fs.writeFileSync(cfg.publishedFile, [...set].join('\n') + (set.size ? '\n' : ''), { mode: 0o640 });
}

// Edits made since the working copy was loaded and not marked published, oldest first.
async function unpublished(repo) {
  const up = await repo.upstream();
  if (up === '') return [];
  const list = await repo.rw.withRead(() => readLog(repo, `${up}..main`));
  const done = readPublished(repo.cfg);
  return list.reverse().filter((e) => !(e.editId && done.has(e.editId)));
}

const publicEdit = (e) => ({ commit: e.commit, editId: e.editId, time: e.time, message: e.message, pack: e.pack, user: e.user, isUndo: e.isUndo, lesson: !!e.lesson });

// What the publish workflow reads over SSH: the edits and one patch stream (git am) with all of them.
async function exportEdits(repo) {
  const list = await unpublished(repo);
  let patch = '';
  for (const e of list) {
    patch += await repo.gitRaw(repo.cfg.repoDir, 'format-patch', '-1', '--stdout', '--binary', '--full-index', '--no-signature', e.commit);
  }
  return {
    upstream: await repo.upstream(), head: repo.tip() || await repo.git(repo.cfg.repoDir, 'rev-parse', 'HEAD'),
    count: list.length, editIds: list.map((e) => e.editId).filter(Boolean), edits: list.map(publicEdit), patch,
  };
}

function markPublished(cfg, ids) {
  const set = readPublished(cfg);
  for (const id of ids) {
    if (!EDIT_ID.test(id)) throw new Error(`not an edit id: ${id}`);
    set.add(id);
  }
  writePublished(cfg, set);
  return set.size;
}

// The edit ids found in the last commits of a ref (what is published).
async function publishedEditIds(repo, ref) {
  const out = await repo.git(repo.cfg.repoDir, 'log', '-n', '5000', '--format=%B', ref);
  const ids = new Set();
  for (const m of out.matchAll(/^Edit-Id: (\S+)\s*$/gm)) ids.add(m[1]);
  return ids;
}

// Loads the published game-content (a bundle file or any repository `git fetch` accepts; its HEAD) into the working
// copy and moves `main` to it. Refuses, changing nothing, when saved edits are not in it yet.
async function sync(cfg, source) {
  const repo = new Repo(cfg);
  if (!repo.hasRepo()) {
    fs.mkdirSync(cfg.repoDir, { recursive: true });
    await repo.git(cfg.repoDir, 'init', '--quiet');
  }
  try { await repo.git(cfg.repoDir, 'remote', 'remove', 'origin'); } catch { /* no remote: the normal case */ }
  await repo.git(cfg.repoDir, 'fetch', '--quiet', '--no-tags', '--force', '--update-shallow', source, 'HEAD:refs/amc/incoming');
  const incoming = await repo.git(cfg.repoDir, 'rev-parse', 'refs/amc/incoming');

  let head = '';
  try { head = await repo.git(cfg.repoDir, 'rev-parse', '--verify', '--quiet', 'HEAD^{commit}'); } catch { /* new working copy */ }
  const up = await repo.upstream();
  if (head !== '' && up !== '') {
    const mine = await readLog(repo, `${up}..${head}`);
    const there = await publishedEditIds(repo, 'refs/amc/incoming');
    const done = readPublished(cfg);
    const left = mine.filter((e) => !(e.editId && (there.has(e.editId) || done.has(e.editId))));
    if (left.length > 0) {
      const lines = left.reverse().map((e) => `  ${e.time}  ${e.pack || '-'}  ${e.message} (${e.user || 'unknown'})`);
      throw new Refused(`${left.length} edit(s) saved in the editor are not published yet; loading would lose them:\n${lines.join('\n')}\n` +
        'Run the publish-content-edits workflow in game-studio, then deploy again.');
    }
  }
  await repo.git(cfg.repoDir, 'checkout', '--quiet', '--force', '-B', 'main', incoming);
  await repo.git(cfg.repoDir, 'update-ref', UPSTREAM_REF, incoming);
  try { await repo.git(cfg.repoDir, 'worktree', 'prune'); } catch { /* nothing */ }
  writePublished(cfg, new Set());
  return incoming;
}

// Runs the checker over every pack of a checkout, then gen_skills.py --check. Returns { ok, text }.
async function checkTree(cfg, dir) {
  const root = path.resolve(dir);
  const files = [];
  for (const e of fs.readdirSync(path.join(root, 'packs'), { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const f = path.join(root, 'packs', e.name, e.name + '.json');
    if (fs.existsSync(f)) files.push(f);
  }
  const base = cfg.checker.split(/\s+/).filter(Boolean);
  const v = await runTool(root, [...base, 'validate', ...files, '--root', root, '--topics', path.join(root, 'topics.yaml'),
    '--catalogue', path.join(root, 'catalogue.json')]);
  const errs = v.out.split('\n').filter((l) => l.startsWith('ERROR'));
  const sum = /(\d+) error\(s\)/.exec(v.out);
  let ok = v.code === 0 && sum !== null && sum[1] === '0' && errs.length === 0;
  let text = errs.slice(0, 20).join('\n') || firstLines(v.out.split('\n').slice(-3).join('\n'), 3);
  if (ok) {
    const g = await runTool(root, [cfg.python, path.join(root, 'scripts', 'gen_skills.py'), '--check']);
    if (g.code !== 0) { ok = false; text = 'skills.yaml is out of step: ' + firstLines(g.out, 3); }
    else text = sum[0] + '; skills.yaml in step';
  }
  return { ok, text };
}

module.exports = { Refused, newEditId, editMessage, parseBody, readLog, readPublished, unpublished, exportEdits, markPublished, sync, checkTree, publicEdit, EDIT_ID };
