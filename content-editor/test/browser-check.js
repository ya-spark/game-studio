'use strict';
// Browser checks (not part of `node --test`): drives the real UI in Playwright Chromium against a local server on a
// throwaway bare repo. Usage: NODE_PATH=$(npm root -g) AMC_TEST_CHECKER=... node test/browser-check.js [shotsDir]
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { chromium } = require('playwright');
const { createApp } = require('../lib/app');
const { hashPassword } = require('../lib/auth');
const { sync } = require('../lib/edits');
const { contentDir, testChecker, sh, tmpDir } = require('./helpers');

const PACK = 'maths_7_fractions_ratios';
(async () => {
  const shots = process.argv[2] || null;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const dir = tmpDir();
  const remote = path.join(dir, 'remote.git');
  sh(dir, 'git', 'clone', '--quiet', '--bare', contentDir(), remote);
  sh(remote, 'git', 'branch', '-f', 'main', 'HEAD');
  const authFile = path.join(dir, 'auth');
  fs.writeFileSync(authFile, 'owner:' + (await hashPassword('correct horse battery', 2000)) + '\n', { mode: 0o600 });
  const cfg = { listen: '127.0.0.1:0', repoDir: path.join(dir, 'state', 'repo'), authFile, checker: testChecker(), python: 'python3',
    logFile: path.join(dir, 'edits.log'), publishedFile: path.join(dir, 'state', 'published-ids'), origin: 'http://127.0.0.1:0', tmpDir: dir, insecure: true, trustXFF: false, loginDelayMs: 0 };
  await sync(cfg, remote);
  const { server, svc } = createApp(cfg);
  await svc.repo.init();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  cfg.origin = base;
  const browser = await chromium.launch();
  const out = [];
  const ok = (m) => { out.push('ok  ' + m); };
  try {
    for (const [name, vp] of [['phone', { width: 390, height: 844 }], ['laptop', { width: 1280, height: 720 }]]) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message));
      const path_ = () => new URL(page.url()).pathname + new URL(page.url()).search;
      const shot = (n) => shots && page.screenshot({ path: path.join(shots, `${name}-${n}.png`) });
      const noScrollX = async (what) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' horizontal scroll on ' + what);

      // signed-out deep link: sign-in shows at that address, then the same view opens
      await page.goto(`${base}/editor/packs/${PACK}`);
      await page.waitForSelector('input[name=user]');
      assert.strictEqual(path_(), `/editor/packs/${PACK}`);
      await shot('1-signin');
      await page.fill('input[name=user]', 'owner'); await page.fill('input[name=password]', 'correct horse battery');
      await page.click('button[type=submit]');
      await page.waitForSelector('ol.items');
      assert.strictEqual(path_(), `/editor/packs/${PACK}`);
      ok(name + ': signed-out deep link returns to the pack after sign-in');
      await shot('2-pack'); await noScrollX('pack');

      // refresh keeps the pack; document title names it
      await page.reload(); await page.waitForSelector('ol.items');
      assert.strictEqual(path_(), `/editor/packs/${PACK}`);
      assert.match(await page.title(), /Content editor/);
      ok(name + ': refresh keeps the pack');

      // links update the address; back/forward work
      await page.click('header.top a:has-text("History")'); await page.waitForSelector('table.hist');
      assert.strictEqual(path_(), '/editor/history'); await shot('3-history'); await noScrollX('history');
      await page.click('header.top a:has-text("Packs")'); await page.waitForSelector('table.packs');
      assert.strictEqual(path_(), '/editor/');
      await page.selectOption('.filters select >> nth=0', 'maths'); await page.waitForTimeout(400);
      assert.strictEqual(path_(), '/editor/?subject=maths');
      await shot('4-list'); await noScrollX('list');
      await page.reload(); await page.waitForSelector('table.packs');
      assert.strictEqual(await page.inputValue('.filters select >> nth=0'), 'maths');
      ok(name + ': list filters live in the address and survive refresh');
      await page.click(`table.packs a.rowlink >> nth=0`); await page.waitForSelector('ol.items');
      assert.match(path_(), /^\/editor\/packs\//);
      await page.goBack(); await page.waitForSelector('table.packs');
      assert.strictEqual(path_(), '/editor/?subject=maths');
      await page.goForward(); await page.waitForSelector('ol.items');
      assert.match(path_(), /^\/editor\/packs\//);
      ok(name + ': links, back and forward');

      // unsaved change: leaving asks first; staying keeps the address
      await page.click('ol.items li.item >> nth=0 >> button.main');
      await page.fill('.editor textarea >> nth=0', 'changed prompt for the test');
      await page.click('header.top a:has-text("History")');
      await page.waitForSelector('.scrim');
      await shot('5-unsaved');
      await page.click('.scrim button:has-text("Cancel")');
      assert.match(path_(), /^\/editor\/packs\//);
      await page.goBack(); await page.waitForSelector('.scrim');
      await page.click('.scrim button:has-text("Cancel")');
      assert.match(path_(), /^\/editor\/packs\//, 'back cancelled keeps the pack address');
      await page.goBack(); await page.waitForSelector('.scrim');
      await page.click('.scrim button:has-text("Leave")'); await page.waitForSelector('table.packs');
      assert.match(path_(), /^\/editor\/(\?.*)?$/);
      ok(name + ': unsaved-change warning on link and on back');

      // Packs link keeps the last list filters; /editor/history/ (trailing slash) opens History
      await page.goto(`${base}/editor/?subject=maths`); await page.waitForSelector('table.packs');
      await page.click('table.packs a.rowlink >> nth=0'); await page.waitForSelector('ol.items');
      assert.strictEqual(await page.getAttribute('header.top a:has-text("Packs")', 'href'), '/editor/?subject=maths');
      await page.click('header.top a:has-text("Packs")'); await page.waitForSelector('table.packs');
      assert.strictEqual(path_(), '/editor/?subject=maths');
      await page.goto(`${base}/editor/history/`); await page.waitForSelector('table.hist');
      ok(name + ': Packs link keeps filters; trailing-slash history works');

      // cancelling the leave prompt on back adds no history entries
      await page.goto(`${base}/editor/?subject=maths`); await page.waitForSelector('table.packs');
      await page.click('table.packs a.rowlink >> nth=0'); await page.waitForSelector('ol.items');
      await page.click('ol.items li.item >> nth=0 >> button.main');
      await page.fill('.editor textarea >> nth=0', 'edit to keep');
      const hl = await page.evaluate(() => history.length);
      const here0 = path_();
      for (let k = 0; k < 2; k++) { await page.goBack(); await page.waitForSelector('.scrim'); await page.click('.scrim button:has-text("Cancel")'); await page.waitForTimeout(200); }
      assert.strictEqual(path_(), here0);
      assert.strictEqual(await page.evaluate(() => history.length), hl);
      // forward must still be empty: a further forward does nothing, back still leaves after Leave
      await page.goBack(); await page.waitForSelector('.scrim'); await page.click('.scrim button:has-text("Leave")'); await page.waitForSelector('table.packs');
      assert.strictEqual(path_(), '/editor/?subject=maths');
      ok(name + ': cancelled back adds no entries');

      // session expires mid-edit: after signing in again the edited items are kept
      await page.click('table.packs a.rowlink >> nth=0'); await page.waitForSelector('ol.items');
      const packPath = path_();
      await page.click('ol.items li.item >> nth=0 >> button.main');
      await page.fill('.editor textarea >> nth=0', 'edit survives expiry');
      await page.waitForTimeout(900); // let the check finish
      await ctx.clearCookies();
      await page.fill('.editor textarea >> nth=0', 'edit survives expiry 2'); // the next check gets 401
      await page.waitForSelector('input[name=user]');
      assert.strictEqual(path_(), packPath);
      await page.fill('input[name=user]', 'owner'); await page.fill('input[name=password]', 'correct horse battery');
      await page.click('button[type=submit]'); await page.waitForSelector('ol.items');
      assert.match(await page.textContent('ol.items li.item >> nth=0'), /edit survives expiry 2/);
      assert.match(await page.textContent('.banner'), /Unsaved changes/);
      await page.click('button:has-text("Discard changes")'); await page.click('.scrim button:has-text("Discard")');
      ok(name + ': edits survive session expiry and sign-in');

      // a late answer of an earlier navigation does not overwrite the current view
      await page.route('**/editor/api/packs/*', async (route) => { if (route.request().method() === 'GET') await new Promise((r) => setTimeout(r, 1200)); await route.continue(); });
      await page.click('header.top a:has-text("History")');
      await page.waitForSelector('table.hist');
      await page.evaluate(() => { history.back(); });   // back to the pack (slow answer)
      await page.waitForTimeout(150);
      await page.click('header.top a:has-text("History")');
      await page.waitForTimeout(1800);
      assert.strictEqual(path_(), '/editor/history');
      assert.ok(await page.isVisible('table.hist'), 'history still shown after the late pack answer');
      await page.unroute('**/editor/api/packs/*');
      ok(name + ': late response cannot overwrite the current view');

      // unknown pack and unknown page
      await page.goto(`${base}/editor/packs/nope`); await page.waitForSelector('h2');
      assert.match(await page.textContent('h2'), /not found/i);
      await page.goto(`${base}/editor/zzz`); await page.waitForSelector('h2');
      assert.match(await page.textContent('h2'), /not found/i);
      await shot('6-notfound');
      ok(name + ': unknown pack and page show Not found');

      // a return address is never taken from the query
      await page.goto(`${base}/editor/?next=https://evil.example/`);
      await page.waitForSelector('table.packs');
      assert.ok(page.url().startsWith(base));
      // sign out lands on /editor/ with sign-in
      await page.click('header.top button:has-text("Sign out")'); await page.waitForSelector('input[name=user]');
      assert.strictEqual(path_(), '/editor/');
      assert.deepStrictEqual(errs, []);
      await ctx.close();
    }
    console.log(out.join('\n'));
  } finally { await browser.close(); server.closeAllConnections(); server.close(); }
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
