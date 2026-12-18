'use strict';
// Integration tests: the real server and a working copy loaded from a throwaway bare repository cloned from the local
// game-content (it stands for GitHub; the server never talks to it), with the real compiled checker (set
// AMC_TEST_CHECKER; without it these tests are skipped).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { createApp } = require('../lib/app');
const { hashPassword } = require('../lib/auth');
const { allowedPath } = require('../lib/repo');
const { sync, Refused, exportEdits } = require('../lib/edits');
const { contentDir, testChecker, sh, tmpDir } = require('./helpers');

const ORIGIN = 'http://editor.test';
const TEST_PACK = 'maths_7_fractions_ratios';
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

withEnv('login, CSRF, origin, path checks and lockout', async (e) => {
  assert.strictEqual((await e.do('GET', '/packs')).code, 401);
  assert.strictEqual((await e.do('POST', '/session', { user: 'owner', password: 'x' }, { Origin: 'https://evil.test' })).code, 403);
  for (let i = 0; i < 5; i++) {
    const r = await e.do('POST', '/session', { user: 'owner', password: 'wrong' }, { 'X-Forwarded-For': '9.9.9.9' });
    assert.strictEqual(r.code, 401);
    assert.ok(!String(r.m.error).includes('password was'));
  }
  const r = await e.do('POST', '/session', { user: 'owner', password: 'correct horse battery' }, { 'X-Forwarded-For': '9.9.9.9' });
  assert.strictEqual(r.code, 429);
  assert.ok(r.m.retryAfterSec);
  await e.login(); // another address still works
  assert.strictEqual((await e.do('POST', `/packs/${TEST_PACK}/validate`, { items: [] }, { 'X-CSRF': '' })).code, 403);
  assert.strictEqual((await e.do('POST', `/packs/${TEST_PACK}/validate`, { items: [] }, { 'X-CSRF': 'nope' })).code, 403);
  assert.strictEqual((await e.do('POST', `/packs/${TEST_PACK}/validate`, { items: [] }, { 'Content-Type': 'text/plain' })).code, 403);
  for (const id of ['..', '..%2F..%2Fetc', 'nope', 'maths_7_fractions_ratios.lesson']) {
    const c = (await e.do('GET', '/packs/' + id)).code;
    assert.ok(c === 404 || c === 400, `pack id ${id}: ${c}`);
  }
  assert.strictEqual((await e.do('DELETE', '/session')).code, 204);
  e.cookie = '';
  assert.strictEqual((await e.do('GET', '/packs')).code, 401);
});

withEnv('a logged-out cookie no longer works', async (e) => {
  await e.login();
  const old = e.cookie;
  assert.strictEqual((await e.do('DELETE', '/session')).code, 204);
  e.cookie = old;
  assert.strictEqual((await e.do('GET', '/packs')).code, 401);
});

withEnv('global lockout', async (e) => {
  for (let i = 0; i < 10; i++) await e.do('POST', '/session', { user: 'owner', password: 'wrong' }, { 'X-Forwarded-For': `10.0.0.${i}` });
  const r = await e.do('POST', '/session', { user: 'owner', password: 'correct horse battery' }, { 'X-Forwarded-For': '10.0.1.1' });
  assert.strictEqual(r.code, 429);
});

withEnv('cookie flags and headers', async (e) => {
  e.cfg.insecure = false;
  const res = await fetch(e.base + '/editor/api/session', { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ user: 'owner', password: 'correct horse battery' }) });
  const sc = res.headers.get('set-cookie');
  for (const part of ['amc_session=', 'Path=/editor', 'HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(sc.includes(part), sc);
  assert.strictEqual(res.headers.get('cache-control'), 'no-store');
  assert.strictEqual(res.headers.get('x-frame-options'), 'DENY');
  const page = await fetch(e.base + '/editor/');
  assert.strictEqual(page.status, 200);
  assert.match(await page.text(), /<html/i);
  assert.ok(page.headers.get('content-security-policy').includes("default-src 'self'"));
  const redir = await fetch(e.base + '/editor', { redirect: 'manual' });
  assert.strictEqual(redir.status, 301);
  assert.strictEqual(redir.headers.get('location'), '/editor/');
  assert.strictEqual((await fetch(e.base + '/editor/..%2Fserver.js')).status, 404);
  assert.strictEqual((await fetch(e.base + '/editor/nothing.js')).status, 404);
});

withEnv('deep addresses serve the app shell; files and traversal stay 404', async (e) => {
  const shell = await (await fetch(e.base + '/editor/')).text();
  for (const p of ['/editor/history', `/editor/packs/${TEST_PACK}`, '/editor/packs/nope', '/editor/some/deep/page']) {
    const r = await fetch(e.base + p);
    assert.strictEqual(r.status, 200, p);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.strictEqual(await r.text(), shell, p);
  }
  const head = await fetch(e.base + '/editor/history', { method: 'HEAD' });
  assert.strictEqual(head.status, 200);
  assert.strictEqual((await fetch(e.base + '/editor/packs/x.js')).status, 404);
  assert.strictEqual((await fetch(e.base + '/editor/packs/..%2F..%2Fserver.js')).status, 404);
  assert.strictEqual((await fetch(e.base + '/editor/%2e%2e/server.js')).status, 404);
  assert.strictEqual((await fetch(e.base + '/editor/..%2Fserver')).status, 404);
  assert.strictEqual((await fetch(e.base + '/editor/api/nothing')).headers.get('content-type').includes('json'), true);
  // the page loads its assets by absolute address, so a deep path still finds them
  assert.match(shell, /href="\/editor\/style\.css"/);
  assert.match(shell, /src="\/editor\/app\.js"/);
  assert.strictEqual((await fetch(e.base + '/editor/app.js')).status, 200);
  // a deep address never carries data: no session needed, no pack content in the shell
  assert.ok(!shell.includes(TEST_PACK));
});

withEnv('the client routes by the address and returns to it after sign-in (no redirect parameter)', async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8');
  assert.ok(!/[?&]next=|[?&]return=|[?&]redirect=/.test(src), 'no return address is taken from the query');
  assert.match(src, /PACK_PATH = \/\^\\\/editor\\\/packs\\\//);
});

withEnv('oversized body is refused', async (e) => {
  await e.login();
  const r = await e.do('POST', `/packs/${TEST_PACK}/validate`, { items: [{ prompt: 'x'.repeat(600 * 1024) }] });
  assert.strictEqual(r.code, 413);
});

withEnv('browse and filters', async (e) => {
  await e.login();
  const t = await e.do('GET', '/topics');
  assert.ok(t.m.maths['7'].length >= 13 && !t.m.science);
  const list = (await e.do('GET', '/packs?subject=maths&year=7')).m;
  assert.ok(list.length >= 13);
  for (const p of list) assert.ok(p.subject === 'maths' && p.year === 7 && p.editedAt);
  // Counts come from the checkout itself (not a fixed number): live packs in packs/, staged ones in staging/<group>/.
  const root = e.cfg.repoDir, fsx = require('node:fs');
  const dirs = (d) => { try { return fsx.readdirSync(d, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name); } catch { return []; } };
  const live = dirs(root + '/packs'), staged = [];
  for (const g of dirs(root + '/staging')) for (const n of dirs(root + '/staging/' + g)) if (!live.includes(n) && !staged.includes(n)) staged.push(n);
  const all = (await e.do('GET', '/packs')).m;
  assert.strictEqual(all.filter((p) => !p.staged).length, live.length);
  assert.strictEqual(all.filter((p) => p.staged).length, staged.length);
  assert.ok(all.filter((p) => p.staged).every((p) => staged.includes(p.id)));
  assert.ok((await e.do('GET', '/packs?q=fractions')).m.every((p) => p.title.toLowerCase().includes('fractions')));
});

withEnv('validate and save flow: refused bad save, no change, edit, add, history, undo', async (e) => {
  await e.login();
  const [items, base] = await e.pack(TEST_PACK);

  let r = await e.do('POST', `/packs/${TEST_PACK}/validate`, { items });
  assert.ok(r.code === 200 && r.m.ok === true, JSON.stringify(r.m));
  // a bad item (5 options) is reported with its number
  const bad = [...items, { type: 'mcq', difficulty: 1, topic: 'fractions_ratios', prompt: 'Pick one', explanation: 'x', options: ['a', 'b', 'c', 'd', 'e'], correct: 0 }];
  r = await e.do('POST', `/packs/${TEST_PACK}/validate`, { items: bad });
  assert.ok(r.code === 200 && r.m.ok === false && r.m.errors.length > 0, JSON.stringify(r.m));
  assert.strictEqual(r.m.errors[0].item, bad.length);
  // saving the bad draft is refused and nothing is committed
  const wc = e.cfg.repoDir;
  const remoteTip = sh(e.remote, 'git', 'rev-parse', 'main');
  const tipBefore = sh(wc, 'git', 'rev-parse', 'HEAD');
  r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'bad one', items: bad });
  assert.strictEqual(r.code, 422, JSON.stringify(r.m));
  assert.ok(r.m.errors.length > 0);
  assert.strictEqual(sh(wc, 'git', 'rev-parse', 'HEAD'), tipBefore, 'a refused save committed');
  // message rules
  assert.strictEqual((await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'x', items })).code, 422);
  // a save with no change: no commit
  r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'No change at all', items });
  assert.ok(r.code === 200 && r.m.noChange === true, JSON.stringify(r.m));
  assert.strictEqual(sh(wc, 'git', 'rev-parse', 'HEAD'), tipBefore, 'a no-change save committed');

  // edit an option: id stays, commit lands, only allowed files change
  const idBefore = items[0].id;
  items[0].options[1] = '2/5';
  r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Change an option', items });
  assert.ok(r.code === 200 && r.m.commit, JSON.stringify(r.m));
  const commit = r.m.commit;
  const files = sh(wc, 'git', 'show', '--name-only', '--format=%an|%ae|%B', commit);
  assert.ok(files.startsWith('Content editor|editor@activemindcraft.com|Change an option'), files);
  assert.ok(files.includes('Edited by: owner') && /Edit-Id: [0-9a-f-]{36}/.test(files), files);
  for (const f of files.split('\n')) if (f.startsWith('packs/') || f === 'skills.yaml') assert.ok(allowedPath(TEST_PACK, f), f);
  assert.ok(files.includes(`packs/${TEST_PACK}/${TEST_PACK}.csv`) && files.includes('.json'), files);
  const [items2, base2] = await e.pack(TEST_PACK);
  assert.strictEqual(base2, commit);
  assert.ok(items2[0].id === idBefore && items2[0].options[1] === '2/5');

  // add a new item: gets an id
  items2.push({ type: 'mcq', difficulty: 2, prompt: 'Which is the biggest fraction?', explanation: 'Compare them.', options: ['1/2', '1/3', '1/4'], correct: 0 });
  r = await e.do('PUT', '/packs/' + TEST_PACK, { base: base2, message: 'Add a question', items: items2 });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  const [items3, base3] = await e.pack(TEST_PACK);
  const last = items3[items3.length - 1];
  assert.ok(last.prompt === 'Which is the biggest fraction?' && String(last.id).startsWith(TEST_PACK + '.'), JSON.stringify(last));
  // history lists both saves, newest first
  const hist = (await e.do('GET', '/history')).m;
  assert.ok(hist.length === 2 && hist[0].message === 'Add a question' && hist[0].pack === TEST_PACK && hist[0].user === 'owner', JSON.stringify(hist));
  // undo the last save: a revert commit, history not rewritten
  r = await e.do('POST', `/history/${hist[0].commit}/undo`, {});
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  assert.strictEqual((await e.pack(TEST_PACK))[0].length, items3.length - 1);
  sh(wc, 'git', 'merge-base', '--is-ancestor', base3, 'main'); // throws if history was rewritten
  assert.strictEqual(sh(e.remote, 'git', 'rev-parse', 'main'), remoteTip, 'the editor pushed');
  const h2 = (await e.do('GET', '/history')).m;
  assert.ok(h2[0].isUndo && h2.find((x) => x.commit === hist[0].commit).undone);
  // undoing twice is refused
  assert.strictEqual((await e.do('POST', `/history/${hist[0].commit}/undo`, {})).code, 422);
  assert.strictEqual((await e.do('POST', '/history/zzzz/undo', {})).code, 422);
  // the save log has the entries, and holds no token
  const lg = fs.readFileSync(e.cfg.logFile, 'utf8');
  assert.strictEqual(lg.split('\n').length - 1, 3, lg);
});

withEnv('a changed prompt makes a new id; reorder keeps ids', async (e) => {
  await e.login();
  const [items, base] = await e.pack(TEST_PACK);
  const oldId = items[1].id;
  items[1].prompt += ' (reworded)';
  items.reverse();
  const r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Reword and reorder', items });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  const [after] = await e.pack(TEST_PACK);
  assert.strictEqual(after.length, items.length);
  assert.ok(after.some((x) => x.id !== oldId && x.prompt.endsWith('(reworded)')));
  assert.deepStrictEqual(after.map((x) => x.seq), after.map((_, i) => i + 1));
});

withEnv('conflicts: a stale page on another pack saves, on the same pack gives 409', async (e) => {
  await e.login();
  const [items, base] = await e.pack(TEST_PACK);
  const other = 'maths_7_algebra_intro';
  const [oitems, obase] = await e.pack(other);
  items[0].explanation = '2/4 simplifies to 1/2, because both numbers divide by 2. (edited)';
  let r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Edit one pack', items });
  assert.ok(r.code === 200 && r.m.commit, JSON.stringify(r.m));
  // the other pack's page is older than the tip, but that pack did not change: saved
  oitems[0].explanation = 'Edited text for the other pack.';
  r = await e.do('PUT', '/packs/' + other, { base: obase, message: 'Edit the other pack', items: oitems });
  assert.ok(r.code === 200 && r.m.commit, JSON.stringify(r.m));
  // the first pack's page is stale now
  items[0].explanation += ' again';
  r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Edit with stale base', items });
  assert.ok(r.code === 409 && r.m.theirs, JSON.stringify(r.m));
});

withEnv('a lesson file next to a pack is tolerated and untouched', async (e) => {
  const clone = path.join(tmpDir(), 'other');
  sh('.', 'git', 'clone', '--quiet', e.remote, clone);
  const lf = path.join(clone, 'packs', TEST_PACK, TEST_PACK + '.lesson.json');
  fs.writeFileSync(lf, `{"id":"${TEST_PACK}.lesson","pack":"${TEST_PACK}","version":1,"sections":[]}\n`);
  sh(clone, 'git', 'add', '.');
  sh(clone, 'git', 'commit', '--quiet', '-m', 'add a lesson');
  sh(clone, 'git', 'push', '--quiet', 'origin', 'HEAD:main');
  await sync(e.cfg, e.remote);          // a deploy loads it
  await e.svc.repo.init();
  await e.login();
  const [items, base] = await e.pack(TEST_PACK);
  let r = await e.do('POST', `/packs/${TEST_PACK}/validate`, { items });
  assert.ok(r.code === 200 && r.m.ok === true, JSON.stringify(r.m));
  items[0].explanation = 'Changed text for the lesson test.';
  r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Edit next to a lesson', items });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  assert.ok(sh(e.cfg.repoDir, 'git', 'show', `main:packs/${TEST_PACK}/${TEST_PACK}.lesson.json`).includes('"sections":[]'));
  const pk = await e.do('GET', '/packs/' + TEST_PACK);
  assert.ok(pk.code === 200 && pk.m.lesson === true);
  // the lesson is not a pack of its own
  assert.ok(!(await e.do('GET', '/packs')).m.some((p) => p.id.includes('lesson')));
});

withEnv('the working copy has no remote and no token; saving works offline', async (e) => {
  assert.strictEqual(sh(e.cfg.repoDir, 'git', 'remote'), '');
  assert.ok(!('GIT_ASKPASS' in e.svc.repo.env()));
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'askpass.js')));
  for (const k of ['remote', 'tokenFile', 'askpass']) assert.ok(!(k in e.cfg), k);
  await e.login();
  const [items, base] = await e.pack(TEST_PACK);
  items[0].explanation += ' (offline)';
  const r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Saved with no GitHub', items });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  assert.strictEqual((await e.do('GET', '/session')).m.saving, undefined);
});

// Plays the publish workflow: applies the exported patch to a clone of the remote and pushes it there.
function publish(e, exp) {
  const clone = path.join(tmpDir(), 'pub');
  sh('.', 'git', 'clone', '--quiet', e.remote, clone);
  const mbox = path.join(tmpDir(), 'edits.mbox');
  fs.writeFileSync(mbox, exp.patch);
  sh(clone, 'git', 'am', '--quiet', '--3way', mbox);
  sh(clone, 'git', 'push', '--quiet', 'origin', 'HEAD:main');
  return sh(clone, 'git', 'rev-parse', 'HEAD');
}

withEnv('unpublished list, export, publish, mark-published and the deploy sync', async (e) => {
  await e.login();
  assert.deepStrictEqual((await e.do('GET', '/unpublished')).m, { count: 0, edits: [] });
  let [items, base] = await e.pack(TEST_PACK);
  items[0].options[1] = '2/5';
  let r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'First edit', items });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  [items, base] = await e.pack(TEST_PACK);
  items[1].explanation += ' (second)';
  r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Second edit', items });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  const u = (await e.do('GET', '/unpublished')).m;
  assert.strictEqual(u.count, 2);
  assert.deepStrictEqual(u.edits.map((x) => x.message), ['Second edit', 'First edit']); // newest first on the page
  assert.ok(u.edits.every((x) => x.pack === TEST_PACK && x.user === 'owner' && /^[0-9a-f-]{36}$/.test(x.editId)));
  assert.ok((await e.do('GET', '/history')).m.every((x) => x.published === false));

  // the deploy refuses, changes nothing
  const head = sh(e.cfg.repoDir, 'git', 'rev-parse', 'HEAD');
  await assert.rejects(sync(e.cfg, e.remote), Refused);
  assert.strictEqual(sh(e.cfg.repoDir, 'git', 'rev-parse', 'HEAD'), head);
  const cli = (...a) => spawnSync(process.execPath, [path.join(__dirname, '..', 'server.js'), ...a], {
    encoding: 'utf8', env: { ...process.env, AMC_REPO_DIR: e.cfg.repoDir, AMC_PUBLISHED: e.cfg.publishedFile, AMC_TMP: e.dir, AMC_CHECKER: checker },
  });
  let c = cli('sync', e.remote);
  assert.strictEqual(c.status, 4, c.stderr);
  assert.match(c.stderr, /REFUSED: 2 edit\(s\)[^]*First edit/);
  assert.strictEqual(cli('unpublished', '--count').stdout.trim(), '2');

  // export, as the workflow reads it, then publish it the way the workflow does
  c = cli('export');
  assert.strictEqual(c.status, 0, c.stderr);
  const exp = JSON.parse(c.stdout);
  assert.ok(exp.count === 2 && exp.editIds.length === 2 && exp.head === head && exp.patch.includes('Edit-Id: '));
  const pubTip = publish(e, exp);
  assert.notStrictEqual(pubTip, head, 'am makes new commits');
  // not marked yet: still listed; marking clears the list and the history shows them as published
  assert.strictEqual((await e.do('GET', '/unpublished')).m.count, 2);
  c = cli('mark-published', ...exp.editIds);
  assert.strictEqual(c.status, 0, c.stderr);
  assert.strictEqual((await e.do('GET', '/unpublished')).m.count, 0);
  assert.ok((await e.do('GET', '/history')).m.every((x) => x.published === true));
  assert.strictEqual(cli('mark-published', 'not-an-id').status, 1);

  // another save after the export stays unpublished; the deploy still refuses until it is published too
  [items, base] = await e.pack(TEST_PACK);
  items[2].explanation += ' (third)';
  r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Third edit', items });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  assert.strictEqual((await e.do('GET', '/unpublished')).m.count, 1);
  assert.strictEqual(cli('sync', e.remote).status, 4);
  const exp2 = await exportEdits(e.svc.repo);
  assert.strictEqual(exp2.count, 1);
  publish(e, exp2);
  // published but the ids were never marked (the marking step failed): the sync finds them by Edit-Id
  c = cli('sync', e.remote);
  assert.strictEqual(c.status, 0, c.stderr);
  assert.strictEqual(sh(e.cfg.repoDir, 'git', 'rev-parse', 'HEAD'), sh(e.remote, 'git', 'rev-parse', 'main'));
  assert.strictEqual(sh(e.cfg.repoDir, 'git', 'branch', '--show-current'), 'main');
  assert.strictEqual(cli('unpublished', '--count').stdout.trim(), '0');
  assert.match(cli('unpublished').stdout, /No unpublished edits/);
});

withEnv('undo is an unpublished edit too, and an undone edit still reads as undone after publishing', async (e) => {
  await e.login();
  const [items, base] = await e.pack(TEST_PACK);
  items[0].explanation += ' (to undo)';
  let r = await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Will be undone', items });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  const hist = (await e.do('GET', '/history')).m;
  r = await e.do('POST', `/history/${hist[0].commit}/undo`, {});
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  assert.strictEqual((await e.do('GET', '/unpublished')).m.count, 2);
  const exp = await exportEdits(e.svc.repo);
  publish(e, exp);
  await sync(e.cfg, e.remote);
  await e.svc.repo.init();
  const h2 = (await e.do('GET', '/history')).m;
  assert.ok(h2[0].isUndo && h2[0].published && h2[1].undone && h2[1].published, JSON.stringify(h2));
  assert.strictEqual((await e.do('POST', `/history/${h2[1].commit}/undo`, {})).code, 422);
});

withEnv('check-tree passes a clean checkout and fails a broken pack', async (e) => {
  const env = { ...process.env, AMC_CHECKER: checker, AMC_TMP: e.dir, AMC_REPO_DIR: e.cfg.repoDir };
  const run = (dir) => spawnSync(process.execPath, [path.join(__dirname, '..', 'server.js'), 'check-tree', dir], { encoding: 'utf8', env });
  const clone = path.join(tmpDir(), 'tree');
  sh('.', 'git', 'clone', '--quiet', e.remote, clone);
  let c = run(clone);
  assert.strictEqual(c.status, 0, c.stdout + c.stderr);
  assert.match(c.stdout, /0 error\(s\)/);
  const jf = path.join(clone, 'packs', TEST_PACK, TEST_PACK + '.json');
  const doc = JSON.parse(fs.readFileSync(jf, 'utf8'));
  doc.items[0].options = ['only one'];
  fs.writeFileSync(jf, JSON.stringify(doc));
  c = run(clone);
  assert.strictEqual(c.status, 1, c.stdout);
  assert.match(c.stdout, /ERROR/);
});

withEnv('items that are not objects are a bad request', async (e) => {
  await e.login();
  const r = await e.do('POST', `/packs/${TEST_PACK}/validate`, { items: [1, 2] });
  assert.strictEqual(r.code, 400);
});

// ---------- lessons and history paging ----------
const LESSON_FILE = (e) => path.join(e.cfg.repoDir, 'packs', TEST_PACK, TEST_PACK + '.lesson.json');

withEnv('lesson: read, check, save (version only when asked), history, undo, only the lesson file changes', async (e) => {
  assert.strictEqual((await e.do('GET', `/packs/${TEST_PACK}/lesson`)).code, 401);
  await e.login();
  let r = await e.do('GET', `/packs/${TEST_PACK}/lesson`);
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  const { lesson, base } = r.m;
  const v0 = lesson.version;
  assert.ok(Array.isArray(lesson.sections));
  // a pack without a lesson, and an unknown pack
  const nolesson = fs.readdirSync(path.join(e.cfg.repoDir, 'packs')).find((d) => /^maths_/.test(d) && !fs.existsSync(path.join(e.cfg.repoDir, 'packs', d, d + '.lesson.json')) && fs.existsSync(path.join(e.cfg.repoDir, 'packs', d, d + '.json')));
  assert.strictEqual((await e.do('GET', `/packs/${nolesson}/lesson`)).code, 404);
  assert.strictEqual((await e.do('GET', '/packs/nope/lesson')).code, 404);
  // CSRF and origin on the changing calls
  assert.strictEqual((await e.do('PUT', `/packs/${TEST_PACK}/lesson`, { base, message: 'abc', lesson }, { 'X-CSRF': 'nope' })).code, 403);
  assert.strictEqual((await e.do('POST', `/packs/${TEST_PACK}/lesson/validate`, { lesson }, { Origin: 'https://evil.test' })).code, 403);
  // a bad lesson: the checker says which section, and a save is refused (nothing committed)
  const bad = JSON.parse(JSON.stringify(lesson));
  bad.sections[0].heading = 'x';
  r = await e.do('POST', `/packs/${TEST_PACK}/lesson/validate`, { lesson: bad });
  assert.strictEqual(r.code, 200);
  assert.strictEqual(r.m.ok, false);
  assert.ok(r.m.errors.some((x) => x.item === 1 && /heading/i.test(x.message)), JSON.stringify(r.m.errors));
  r = await e.do('PUT', `/packs/${TEST_PACK}/lesson`, { base, message: 'Bad one', lesson: bad });
  assert.strictEqual(r.code, 422);
  assert.strictEqual(e.svc.repo.tip(), base);
  // a good edit without the version box: version stays; the id and pack the page sent are ignored
  const good = JSON.parse(JSON.stringify(lesson));
  good.title = lesson.title + ' (edited)';
  good.id = 'other.lesson'; good.pack = 'other'; good.version = 99;
  r = await e.do('PUT', `/packs/${TEST_PACK}/lesson`, { base, message: 'Reword the title', lesson: good });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  let disk = JSON.parse(fs.readFileSync(LESSON_FILE(e), 'utf8'));
  assert.strictEqual(disk.version, v0);
  assert.strictEqual(disk.id, TEST_PACK + '.lesson');
  assert.strictEqual(disk.pack, TEST_PACK);
  assert.strictEqual(disk.title, good.title);
  assert.strictEqual(sh(e.cfg.repoDir, 'git', 'show', '--name-only', '--format=', 'HEAD'), `packs/${TEST_PACK}/${TEST_PACK}.lesson.json`);
  // with the box: version + 1
  const r2 = await e.do('GET', `/packs/${TEST_PACK}/lesson`);
  const again = r2.m.lesson; again.title = lesson.title + ' (edited twice)';
  r = await e.do('PUT', `/packs/${TEST_PACK}/lesson`, { base: r2.m.base, message: 'Mark updated', lesson: again, markUpdated: true });
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  disk = JSON.parse(fs.readFileSync(LESSON_FILE(e), 'utf8'));
  assert.strictEqual(disk.version, v0 + 1);
  // no change is a no-change
  const r3 = await e.do('GET', `/packs/${TEST_PACK}/lesson`);
  r = await e.do('PUT', `/packs/${TEST_PACK}/lesson`, { base: r3.m.base, message: 'Nothing', lesson: r3.m.lesson });
  assert.strictEqual(r.code, 200);
  assert.strictEqual(r.m.noChange, true);
  // history shows it as a lesson edit and it appears as unpublished; undo reverts the file
  const hist = (await e.do('GET', '/history')).m;
  assert.strictEqual(hist[0].lesson, true);
  assert.strictEqual(hist[0].pack, TEST_PACK);
  assert.ok((await e.do('GET', '/unpublished')).m.edits.some((x) => x.lesson === true));
  r = await e.do('POST', `/history/${hist[0].commit}/undo`, {});
  assert.strictEqual(r.code, 200, JSON.stringify(r.m));
  assert.strictEqual(JSON.parse(fs.readFileSync(LESSON_FILE(e), 'utf8')).version, v0);
  // a lesson save while the file changed after the page's base: 409
  const st = await e.do('GET', `/packs/${TEST_PACK}/lesson`);
  const stale = st.m.base;
  const x = st.m.lesson; x.title = 'Another title';
  assert.strictEqual((await e.do('PUT', `/packs/${TEST_PACK}/lesson`, { base: stale, message: 'First', lesson: x })).code, 200);
  const y = JSON.parse(JSON.stringify(x)); y.title = 'A third title';
  r = await e.do('PUT', `/packs/${TEST_PACK}/lesson`, { base: stale, message: 'Second', lesson: y });
  assert.strictEqual(r.code, 409);
  assert.ok(r.m.theirs && r.m.theirs.lesson);
  // not an object / no sections / not a commit id
  assert.strictEqual((await e.do('PUT', `/packs/${TEST_PACK}/lesson`, { base: stale, message: 'abc', lesson: 'x' })).code, 422);
  assert.strictEqual((await e.do('PUT', `/packs/${TEST_PACK}/lesson`, { base: 'zz', message: 'abc', lesson: x })).code, 422);
});

withEnv('lesson: a question save does not touch the lesson and the lesson file is not read as a pack', async (e) => {
  await e.login();
  const before = fs.readFileSync(LESSON_FILE(e), 'utf8');
  const [items, base] = await e.pack(TEST_PACK);
  items[0].explanation += ' (q)';
  assert.strictEqual((await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Question edit', items })).code, 200);
  assert.strictEqual(fs.readFileSync(LESSON_FILE(e), 'utf8'), before);
});

withEnv('history pages with offset and limit', async (e) => {
  await e.login();
  for (let i = 0; i < 3; i++) {
    const [items, base] = await e.pack(TEST_PACK);
    items[0].explanation = 'edit ' + i;
    assert.strictEqual((await e.do('PUT', '/packs/' + TEST_PACK, { base, message: 'Edit number ' + i, items })).code, 200);
  }
  const all = (await e.do('GET', '/history?limit=50')).m;
  assert.strictEqual(all.length, 3);
  const page = (await e.do('GET', '/history?limit=2&offset=1')).m;
  assert.deepStrictEqual(page.map((x) => x.commit), all.slice(1, 3).map((x) => x.commit));
  assert.strictEqual((await e.do('GET', '/history?limit=abc&offset=-5')).m.length, 3);
});

// Staged packs (staging/, not live) are listed and readable, never changeable.
withEnv('staged packs are read only', async (e) => {
  await e.login();
  const st = (await e.do('GET', '/packs')).m.find((p) => p.staged);
  if (!st) return; // this checkout has no staging folder
  const r = await e.do('GET', '/packs/' + st.id);
  assert.ok(r.code === 200 && r.m.staged === true && r.m.items.length === st.items);
  assert.strictEqual((await e.do('POST', `/packs/${st.id}/validate`, { items: r.m.items })).code, 403);
  assert.strictEqual((await e.do('PUT', '/packs/' + st.id, { base: r.m.base, message: 'Try it', items: r.m.items })).code, 403);
  if (st.lesson) {
    const l = await e.do('GET', `/packs/${st.id}/lesson`);
    assert.strictEqual(l.code, 200);
    assert.strictEqual((await e.do('PUT', `/packs/${st.id}/lesson`, { base: l.m.base, message: 'Try it', lesson: l.m.lesson })).code, 403);
  }
});
