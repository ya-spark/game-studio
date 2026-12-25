'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { runTool, firstLines } = require('./exec');
const { Mutex, RWLock } = require('./locks');

const OK_SHA = /^[0-9a-f]{7,40}$/;
const UPSTREAM_REF = 'refs/amc/upstream';

// Repo is the server's working copy of game-content on the VPS. It has no remote and no credentials: the
// deploy-editor workflow loads the published content into it (lib/edits.js sync), saves and undos are
// commits on its `main` branch, and the publish-content-edits workflow reads them out over SSH.
// refs/amc/upstream marks the last published commit the working copy was loaded from.
// Every edit is made in a temporary work copy (a git worktree) so a failed check leaves nothing behind.
class Repo {
  constructor(cfg) {
    this.cfg = cfg;
    this.rw = new RWLock();     // readers of the working copy's files; write lock while it moves
    this.saveMu = new Mutex();  // one save or undo at a time
    this.tipSHA = '';
    this.home = path.join(path.dirname(cfg.repoDir), 'home');
    fs.mkdirSync(this.home, { recursive: true, mode: 0o700 });
    fs.mkdirSync(cfg.tmpDir, { recursive: true });
  }

  env() {
    return {
      GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', HOME: this.home,
      GIT_AUTHOR_NAME: 'Content editor', GIT_AUTHOR_EMAIL: 'editor@activemindcraft.com',
      GIT_COMMITTER_NAME: 'Content editor', GIT_COMMITTER_EMAIL: 'editor@activemindcraft.com', LC_ALL: 'C.UTF-8',
    };
  }

  async git(dir, ...args) { return (await this.gitRaw(dir, ...args)).trim(); }

  async gitRaw(dir, ...args) {
    const { out, code } = await runTool(dir, ['git', ...args], this.env());
    if (code !== 0) throw Object.assign(new Error(`git ${args[0]}: ${firstLines(out, 4)}`), { out });
    return out;
  }

  hasRepo() { return fs.existsSync(path.join(this.cfg.repoDir, '.git')); }

  // The working copy must exist (the deploy loads it). Puts it on the `main` branch and finds the tip.
  async init() {
    if (!this.hasRepo()) {
      throw new Error(`there is no working copy at ${this.cfg.repoDir}; the deploy-editor workflow loads it`);
    }
    await this.rw.withWrite(async () => {
      const tip = await this.git(this.cfg.repoDir, 'rev-parse', 'HEAD');
      let branch = '';
      try { branch = await this.git(this.cfg.repoDir, 'symbolic-ref', '--short', 'HEAD'); } catch { /* detached */ }
      if (branch !== 'main') await this.git(this.cfg.repoDir, 'checkout', '--quiet', '--force', '-B', 'main', tip);
      this.tipSHA = tip;
    });
  }

  tip() { return this.tipSHA; }

  // The last published commit the working copy was loaded from, or '' when the working copy predates this.
  async upstream() {
    try { return await this.git(this.cfg.repoDir, 'rev-parse', '--verify', '--quiet', UPSTREAM_REF + '^{commit}'); } catch { return ''; }
  }

  // Moves the working copy to a commit made in a work copy (a fast-forward of `main`).
  async advance(sha) {
    await this.rw.withWrite(async () => {
      await this.git(this.cfg.repoDir, 'merge', '--quiet', '--ff-only', sha);
      this.tipSHA = sha;
    });
  }

  // A temporary checkout of sha. Call done() to remove it.
  async workCopy(sha) {
    const tmp = fs.mkdtempSync(path.join(this.cfg.tmpDir, 'amc-work-'));
    const dir = path.join(tmp, 'w');
    try {
      await this.git(this.cfg.repoDir, 'worktree', 'add', '--quiet', '--detach', dir, sha);
    } catch (e) {
      fs.rmSync(tmp, { recursive: true, force: true });
      throw e;
    }
    const done = async () => {
      try { await this.git(this.cfg.repoDir, 'worktree', 'remove', '--force', dir); } catch { /* removed below */ }
      fs.rmSync(tmp, { recursive: true, force: true });
      try { await this.git(this.cfg.repoDir, 'worktree', 'prune'); } catch { /* nothing to prune */ }
    };
    return { dir, done };
  }

  // The paths git sees changed in the work copy (staged or not, new files included).
  async changedFiles(work) {
    const out = await this.gitRaw(work, 'status', '--porcelain', '--no-renames', '--untracked-files=all');
    const files = [];
    for (const l of out.split('\n')) if (l.length > 3) files.push(l.slice(3));
    return files;
  }
}

// The files of one pack that a question or lesson save may touch (spec section 6): its own files and skills.yaml.
function allowedPath(packID, p) {
  if (p === 'skills.yaml') return true;
  return ['.csv', '.json', '.ids', '.lesson.json', '.difficulty.txt'].some((ext) => p === `packs/${packID}/${packID}${ext}`);
}

module.exports = { Repo, OK_SHA, UPSTREAM_REF, allowedPath };
