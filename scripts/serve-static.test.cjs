'use strict';
// Router test for scripts/serve-static.cjs (W8). Run: node scripts/serve-static.test.cjs
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'router-'));
const w = (f, t) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), t); };
const page = (id) => `<!DOCTYPE html><html><head><base href="/_b/${id}/"><title>Craft Scout Games</title><meta name="robots" content="noindex, nofollow">` +
  `<meta property="og:title" content="Craft Scout Games"><meta name="description" content="x"></head><body>${id}</body></html>`;
for (const id of ['y0', 'y7', 'y11', 'p1']) { w(`_b/${id}/index.html`, page(id)); w(`_b/${id}/build-info.json`, `{"slug":"${id}"}`); }
w('index.html', '<meta name="google-adsense-account" content="ca-pub-1">landing');
w('ads.txt', 'google.com, pub-1');
w('routes.json', JSON.stringify({
  builds: { y0: { minYear: 0, maxYear: 6 }, y7: { minYear: 7, maxYear: 10 }, y11: { minYear: 11, maxYear: 12 }, p1: {} },
  legacy: { scout: 'y0', ranger: 'y7', champion: 'y11', ember: 'p1' }, renamed: { true_false: 'judge_bot' },
  games: {
    'memory-match': { kind: 'craft', title: 'Memory match', gameId: 'memory_match', route: '/play/memory_match', builds: ['y0', 'y7'] },
    shooter: { kind: 'craft', title: 'Shooter', gameId: 'shooter', route: '/play/shooter', builds: ['y0', 'y7', 'y11'] },
    learn: { kind: 'learn', title: 'Learn', gameId: 'quick_quiz', route: '/learn', builds: ['y0', 'y7', 'y11'] },
    sudoku: { kind: 'mind', title: 'Sudoku', gameId: 'sudoku', route: '/game/sudoku', builds: ['p1'] },
  },
}));

const port = 17000 + Math.floor(Math.random() * 2000);
const srv = spawn('node', [path.join(__dirname, 'serve-static.cjs')], { env: { ...process.env, SERVE_PATH: root, SERVE_PORT: String(port) } });
const get = (p, headers = {}) => new Promise((res, rej) => {
  http.get({ port, path: p, headers }, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: b })); }).on('error', rej);
});
const build = async (p, year) => /name="amc-build" content="([a-z0-9]+)"/.exec((await get(p, year === undefined ? {} : { cookie: `amc_year=${year}` })).body)?.[1];

(async () => {
  await new Promise((r) => setTimeout(r, 600));
  try {
    // year -> build for a game held by two bands and one held by three
    assert.strictEqual(await build('/shooter/'), 'y0', 'no cookie: first band');
    for (const [y, b] of [[0, 'y0'], [6, 'y0'], [7, 'y7'], [10, 'y7'], [11, 'y11'], [12, 'y11']]) assert.strictEqual(await build('/shooter/', y), b, `shooter ${y}`);
    assert.strictEqual(await build('/memory-match/', 12), 'y7', 'nearest band that holds the game');
    assert.strictEqual(await build('/learn/', 11), 'y11');
    assert.strictEqual(await build('/sudoku/', 3), 'p1');
    assert.strictEqual(await build('/shooter/', 99), 'y0', 'a bad cookie is ignored');
    const g = await get('/memory-match/', { cookie: 'amc_year=8' });
    assert.ok(/<title>Memory match \| Active Mind Craft<\/title>/.test(g.body));
    assert.ok(/og:title" content="Memory match \| Active Mind Craft"/.test(g.body));
    assert.ok(g.body.includes('<link rel="canonical" href="https://activemindcraft.com/memory-match/">'));
    assert.ok(g.body.includes('google-adsense-account'), 'adsense meta');
    assert.ok(!/noindex/.test(g.body) && g.body.includes('index, follow'));
    assert.ok(!/Scout|Craft Scout/.test(g.body.replace('Active Mind Craft', '')), 'no app name left');
    assert.strictEqual(g.headers.vary, 'Cookie');
    assert.ok(/private/.test(g.headers['cache-control']));
    assert.ok(g.body.includes('"route":"/play/memory_match"'));
    // redirects and old addresses
    assert.strictEqual((await get('/memory-match')).status, 301);
    assert.strictEqual((await get('/scout')).status, 301);
    const o = await get('/scout/');
    assert.strictEqual(o.status, 200); assert.ok(/location\.replace/.test(o.body)); assert.ok(!/scout|Scout/.test(o.body), 'redirect page has no app name');
    assert.strictEqual((await get('/ranger/', { 'user-agent': 'Googlebot/2.1' })).status, 301);
    assert.strictEqual((await get('/games/champion/')).status, 200);
    assert.strictEqual((await get('/scout/flutter_service_worker.js')).body.includes('unregister'), true);
    assert.strictEqual((await get('/ranger/build-info.json')).body, '{"slug":"y7"}');
    assert.strictEqual((await get('/scout/main.dart.js')).status, 404);
    // files and the rest
    assert.strictEqual((await get('/ads.txt')).body, 'google.com, pub-1');
    assert.strictEqual((await get('/_b/y0/build-info.json')).body, '{"slug":"y0"}');
    assert.strictEqual((await get('/nope/')).status, 404);
    assert.strictEqual((await get('/')).body.includes('landing'), true);
    console.log('serve-static.test.cjs: all passed');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { srv.kill(); fs.rmSync(root, { recursive: true, force: true }); }
})();
