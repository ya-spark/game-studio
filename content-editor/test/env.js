'use strict';
// The test server: the real app on a working copy loaded from a throwaway bare repository cloned from the local
// game-content (it stands for GitHub), with the real compiled checker (AMC_TEST_CHECKER).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('../lib/app');
const { hashPassword } = require('../lib/auth');
const { sync } = require('../lib/edits');
const { contentDir, testChecker, sh, tmpDir } = require('./helpers');

const ORIGIN = 'http://editor.test';
const checker = testChecker();
const root = contentDir();
const opts = { skip: !checker ? 'no compiled checker (set AMC_TEST_CHECKER)' : !root ? 'no game-content checkout' : false };

class Env {
  static async make() {
    const dir = tmpDir();
    const remote = path.join(dir, 'remote.git');
    sh(dir, 'git', 'clone', '--quiet', '--bare', root, remote);
    sh(remote, 'git', 'branch', '-f', 'main', 'HEAD'); // CI checks game-content out at a commit, with no branch
    const authFile = path.join(dir, 'auth');
    fs.writeFileSync(authFile, 'owner:' + (await hashPassword('correct horse battery', 2000)) + '\n', { mode: 0o600 });
    const cfg = {
      listen: '127.0.0.1:0', repoDir: path.join(dir, 'state', 'repo'), authFile,
      checker, python: 'python3', logFile: path.join(dir, 'edits.log'), publishedFile: path.join(dir, 'state', 'published-ids'),
      origin: ORIGIN, tmpDir: dir, insecure: true, trustXFF: true, loginDelayMs: 0,
    };
    await sync(cfg, remote);   // what the deploy does: load the published content into the working copy
    const { server, svc } = createApp(cfg);
    await svc.repo.init();
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const e = new Env();
    Object.assign(e, { dir, remote, cfg, server, svc, base: `http://127.0.0.1:${server.address().port}`, cookie: '', csrf: '' });
    return e;
  }

  close() { this.server.closeAllConnections(); this.server.close(); }

  async do(method, p, body, hdr = {}) {
    const headers = {};
    if (method !== 'GET') {
      headers.Origin = ORIGIN;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (this.csrf) headers['X-CSRF'] = this.csrf;
    }
    if (this.cookie) headers.Cookie = this.cookie;
    for (const [k, v] of Object.entries(hdr)) { if (v === '') delete headers[k]; else headers[k] = v; }
    const res = await fetch(this.base + '/editor/api' + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc && sc.startsWith('amc_session=') && !sc.startsWith('amc_session=;')) this.cookie = sc.split(';')[0];
    let m = null;
    try { m = await res.json(); } catch { /* no body */ }
    return { code: res.status, m, headers: res.headers };
  }

  async login() {
    const r = await this.do('POST', '/session', { user: 'owner', password: 'correct horse battery' });
    assert.strictEqual(r.code, 200, JSON.stringify(r.m));
    this.csrf = r.m.csrf;
  }

  async pack(id) {
    const r = await this.do('GET', '/packs/' + id);
    assert.strictEqual(r.code, 200, JSON.stringify(r.m));
    return [r.m.items, r.m.base];
  }
}

const withEnv = (name, fn) => test(name, opts, async () => {
  const e = await Env.make();
  try { await fn(e); } finally { e.close(); }
});

// Plays the publish workflow: applies the exported patch to a clone of the remote and pushes it there.
function publish(e, exp) {
  const clone = path.join(tmpDir(), 'pub');
  sh('.', 'git', 'clone', '--quiet', e.remote, clone);
  const mbox = path.join(tmpDir(), 'edits.mbox');
  fs.writeFileSync(mbox, exp.patch);
  sh(clone, 'git', 'am', '--quiet', '--3way', mbox);
  sh(clone, 'git', 'push', '--quiet', 'origin', 'HEAD:main');
  return clone;
}

module.exports = { Env, withEnv, publish, opts, checker, root, ORIGIN };
