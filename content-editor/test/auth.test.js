'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { hashPassword, checkPassword, Auth } = require('../lib/auth');
const { validMessage } = require('../lib/save');
const { allowedPath } = require('../lib/repo');
const { tmpDir } = require('./helpers');

test('password hash and check', async () => {
  const h = await hashPassword('a long enough password', 2000);
  assert.match(h, /^pbkdf2-sha256\$2000\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/);
  assert.ok(await checkPassword(h, 'a long enough password'));
  assert.ok(!(await checkPassword(h, 'another one')));
  assert.ok(!(await checkPassword('junk', 'x')));
  assert.ok(!(await checkPassword('pbkdf2-sha256$10$AAAA$AAAA', 'x'))); // too few rounds
});

test('a hash made by the earlier Go program still checks', async () => {
  const h = 'pbkdf2-sha256$2000$MDEyMzQ1Njc4OWFiY2RlZg$sZcA61vDw9UDPlNYbkT522J5vovsK19/bOeMm/V7ye0';
  assert.ok(await checkPassword(h, 'go made this pw'));
  assert.ok(!(await checkPassword(h, 'go made this pw!')));
});

test('hash-password reads stdin, prints only the line, never the password', async () => {
  const pw = 'correct horse battery staple';
  const r = spawnSync('node', [path.join(__dirname, '..', 'server.js'), 'hash-password'], { input: `owner\n${pw}\n${pw}\n`, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /^owner:pbkdf2-sha256\$600000\$[^$]+\$[^$]+\n$/);
  assert.ok(!r.stdout.includes(pw) && !r.stderr.includes(pw));
  const h = r.stdout.trim().slice('owner:'.length);
  assert.ok(await checkPassword(h, pw));
  // refused: short, mismatch
  let s = spawnSync('node', [path.join(__dirname, '..', 'server.js'), 'hash-password'], { input: 'owner\nshort\nshort\n', encoding: 'utf8' });
  assert.notStrictEqual(s.status, 0); assert.match(s.stderr, /at least 9/);
  s = spawnSync('node', [path.join(__dirname, '..', 'server.js'), 'hash-password'], { input: `owner\n${pw}\n${pw}x\n`, encoding: 'utf8' });
  assert.notStrictEqual(s.status, 0); assert.match(s.stderr, /differ/);
  // to a file: mode 0600
  const f = path.join(tmpDir(), 'auth');
  s = spawnSync('node', [path.join(__dirname, '..', 'server.js'), 'hash-password', f], { input: `owner\n${pw}\n`, encoding: 'utf8' });
  assert.strictEqual(s.status, 0, s.stderr);
  assert.strictEqual(fs.statSync(f).mode & 0o777, 0o600);
  assert.ok(!s.stdout.includes('pbkdf2'));
});

test('lockout per address, then global; timeouts', async () => {
  const dir = tmpDir();
  const f = path.join(dir, 'auth');
  fs.writeFileSync(f, 'owner:' + (await hashPassword('right password here', 2000)) + '\n');
  let t = 1_000_000;
  const a = new Auth(f, () => t);
  for (let i = 0; i < 5; i++) assert.strictEqual(await a.login('1.1.1.1', 'owner', 'wrong'), null);
  let [ok, wait] = a.loginAllowed('1.1.1.1');
  assert.ok(!ok && wait > 800);
  assert.ok(a.loginAllowed('2.2.2.2')[0]);
  t += 15 * 60 * 1000 + 1;
  assert.ok(a.loginAllowed('1.1.1.1')[0]);
  const s = await a.login('1.1.1.1', 'owner', 'right password here');
  assert.ok(s && s.csrf && s.id);
  // idle and absolute timeouts, and the rate limit
  assert.ok(a.get(s.id, true).s);
  t += 2 * 3600 * 1000 + 1;
  assert.strictEqual(a.get(s.id, true).s, null);
  for (let i = 0; i < 10; i++) await a.login(`10.0.0.${i}`, 'owner', 'wrong');
  [ok] = a.loginAllowed('10.0.1.1');
  assert.ok(!ok);
  t += 15 * 60 * 1000 + 1;
  const s2 = await a.login('3.3.3.3', 'owner', 'right password here');
  let limited = false;
  for (let i = 0; i < 61; i++) limited = a.get(s2.id, true).limited;
  assert.ok(limited);
});

test('message form', () => {
  const cases = new Map([['ok!', true], ['ab', false], ['line\nbreak', false], [' pad', false], ['x'.repeat(121), false], ['x'.repeat(120), true], ['😀'.repeat(120), true], [5, false]]);
  for (const [m, ok] of cases) assert.strictEqual(validMessage(m), ok, String(m).slice(0, 10));
});

test('allow list', () => {
  const want = {
    'skills.yaml': true, 'packs/a/a.csv': true, 'packs/a/a.json': true, 'packs/a/a.ids': true,
    'packs/a/a.lesson.json': true, 'packs/b/a.lesson.json': false, 'packs/a/b.lesson.json': false, 'packs/a/a.lesson.json.bak': false, 'packs/b/a.csv': false, 'topics.yaml': false, 'factory.lock': false,
    'editor/server.js': false, 'packs/a/assets/x.png': false, '../x': false, 'catalogue.json': false,
  };
  for (const [p, ok] of Object.entries(want)) assert.strictEqual(allowedPath('a', p), ok, p);
});
