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
w('index.html', '<meta name="robots" content="noindex">under development');
w('go/index.html', '<meta name="google-adsense-account" content="ca-pub-1">landing');
w('ads.txt', 'google.com, pub-1');
w('lessons/maths-year-7/place-value/index.html', 'a lesson');
w('privacy/index.html', 'privacy page');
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

const zlib = require('zlib');
const big = JSON.stringify({ q: Array.from({ length: 2000 }, (_, i) => `question number ${i} about fractions`) });
w('_b/y0/assets/pack.json', big);
w('_b/y0/main.wasm', Buffer.alloc(5000, 7).toString('latin1'));
w('_b/y0/tiny.json', '{}');
w('_b/y0/pic.png', big);
w('_b/y0/pre.json', big);
fs.writeFileSync(path.join(root, '_b/y0/pre.json.br'), zlib.brotliCompressSync(Buffer.from('PRE')));
const port = 17000 + Math.floor(Math.random() * 2000);
const srv = spawn('node', [path.join(__dirname, 'serve-static.cjs')], { env: { ...process.env, SERVE_PATH: root, SERVE_PORT: String(port), SERVE_CACHE: '1' } });
const get = (p, headers = {}) => new Promise((res, rej) => {
  http.get({ port, path: p, headers }, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: b })); }).on('error', rej);
});
const getBuf = (p, headers = {}) => new Promise((res, rej) => {
  http.get({ port, path: p, headers }, (r) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: Buffer.concat(c) })); }).on('error', rej);
});
const build = async (p, year) => /name="amc-build" content="([a-z0-9]+)"/.exec((await get(p, year === undefined ? {} : { cookie: `amc_year=${year}` })).body)?.[1];

(async () => {
  let r0;
  await new Promise((r) => setTimeout(r, 600));
  try {
    // year -> build for a game held by two bands and one held by three
    assert.strictEqual(await build('/shooter/'), 'y0', 'no cookie: first band');
    for (const [y, b] of [[0, 'y0'], [6, 'y0'], [7, 'y7'], [10, 'y7'], [11, 'y11'], [12, 'y11']]) assert.strictEqual(await build('/shooter/', y), b, `shooter ${y}`);
    assert.strictEqual(await build('/memory-match/', 12), 'y7', 'nearest band that holds the game');
    assert.strictEqual(await build('/learn/', 11), 'y11');
    assert.strictEqual(await build('/sudoku/', 3), 'p1');
    assert.strictEqual(await build('/shooter/', 99), 'y0', 'a bad cookie is ignored');
    // the logo is the icon of the pages the server writes itself
    for (const p of ['/no-such-page', '/scout/']) assert.ok(/rel="icon"[^>]*href="\/_site\/art\/icon\/icon\.svg"/.test((await get(p)).body), `icon on ${p}`);
    const g = await get('/memory-match/', { cookie: 'amc_year=8' });
    assert.ok(/<title>Memory match \| Active Mind Craft<\/title>/.test(g.body));
    assert.ok(/og:title" content="Memory match \| Active Mind Craft"/.test(g.body));
    assert.ok(g.body.includes('<link rel="canonical" href="https://activemindcraft.com/memory-match/">'));
    assert.ok(g.body.includes('google-adsense-account'), 'adsense meta');
    assert.ok(!/noindex/.test(g.body) && g.body.includes('index, follow'));
    assert.ok(!/Scout|Craft Scout/.test(g.body.replace('Active Mind Craft', '')), 'no app name left');
    assert.strictEqual(g.headers.vary, 'Cookie, Accept-Encoding');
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
    assert.strictEqual((await get('/lessons/maths-year-7/place-value/')).body, 'a lesson');
    assert.strictEqual((await get('/privacy/')).body, 'privacy page');
    assert.strictEqual((await get('/privacy')).headers.location, '/privacy/');
    assert.ok((await get('/')).body.includes('under development'), 'root: the placeholder');
    assert.strictEqual((await get('/go/')).body.includes('landing'), true, 'games list at /go/');
    r0 = await get('/go'); assert.strictEqual(r0.status, 301); assert.strictEqual(r0.headers.location, '/go/');
    assert.strictEqual((await get('/go?show=dev')).headers.location, '/go/?show=dev', 'the slash redirect keeps the query');
    assert.strictEqual((await get('/sudoku?show=dev')).headers.location, '/sudoku/?show=dev');
    assert.ok((await get('/nope/')).body.includes('href="/go/"'), '404 links to the games list');
    assert.ok(o.body.includes("to='/go/'") && o.body.includes('href="/go/"'), 'redirect page falls back to /go/');
    assert.strictEqual((await get('/ranger/', { 'user-agent': 'Googlebot/2.1' })).headers.location, '/go/');
    // caching: a file with its version in the address is kept; the same file without it, and the page itself, are not
    const cc = async (p) => (await get(p)).headers['cache-control'];
    w('_b/y0/canvaskit-0123456789ab/canvaskit.wasm', 'x'); w('_b/y0/main.dart.js', 'x');
    assert.strictEqual(await cc('/_b/y0/main.dart.js?v=0123456789abcdef'), 'public, max-age=31536000, immutable');
    assert.strictEqual(await cc('/_b/y0/canvaskit-0123456789ab/canvaskit.wasm'), 'public, max-age=31536000, immutable');
    assert.strictEqual(await cc('/_b/y0/main.dart.js'), 'no-cache');
    assert.strictEqual(await cc('/_b/y0/main.dart.js?v=1'), 'no-cache');
    assert.strictEqual(await cc('/_b/y0/assets/pack.json'), 'public, max-age=300');
    assert.strictEqual((await get('/_b/y0/gone.js?v=0123456789abcdef')).headers['cache-control'], 'no-cache', 'a missing file is not kept');
    // compression
    const p = '/_b/y0/assets/pack.json';
    let r = await getBuf(p, { 'accept-encoding': 'gzip, deflate, br' });
    assert.strictEqual(r.headers['content-encoding'], 'br'); assert.ok(/Accept-Encoding/.test(r.headers.vary));
    assert.strictEqual(zlib.brotliDecompressSync(r.body).toString(), big); assert.ok(r.body.length < big.length / 5);
    assert.strictEqual(Number(r.headers['content-length']), r.body.length);
    assert.strictEqual(r.headers['content-type'], 'application/json');
    const etBr = r.headers.etag;
    r = await getBuf(p, { 'accept-encoding': 'gzip' });
    assert.strictEqual(r.headers['content-encoding'], 'gzip'); assert.strictEqual(zlib.gunzipSync(r.body).toString(), big);
    assert.notStrictEqual(r.headers.etag, etBr, 'etag differs per encoding');
    r = await getBuf(p, { 'accept-encoding': 'br;q=0, gzip;q=0.5' });
    assert.strictEqual(r.headers['content-encoding'], 'gzip', 'q=0 refuses br');
    r = await getBuf(p);
    assert.strictEqual(r.headers['content-encoding'], undefined); assert.strictEqual(r.body.toString(), big); assert.ok(/Accept-Encoding/.test(r.headers.vary));
    r = await getBuf(p, { 'accept-encoding': 'identity' }); assert.strictEqual(r.headers['content-encoding'], undefined);
    r = await getBuf(p, { 'accept-encoding': 'br', 'if-none-match': etBr });
    assert.strictEqual(r.status, 304, '304 for the encoded etag');
    r = await getBuf(p, { 'accept-encoding': 'br', range: 'bytes=0-9' });
    assert.strictEqual(r.headers['content-encoding'], undefined); assert.strictEqual(r.body.toString(), big, 'range: identity body');
    r = await getBuf('/_b/y0/main.wasm', { 'accept-encoding': 'br' }); assert.strictEqual(r.headers['content-encoding'], 'br');
    assert.strictEqual(zlib.brotliDecompressSync(r.body).length, 5000);
    r = await getBuf('/_b/y0/tiny.json', { 'accept-encoding': 'br' }); assert.strictEqual(r.headers['content-encoding'], undefined, 'too small');
    r = await getBuf('/_b/y0/pic.png', { 'accept-encoding': 'br' }); assert.strictEqual(r.headers['content-encoding'], undefined, 'png not compressed');
    r = await getBuf('/_b/y0/pre.json', { 'accept-encoding': 'br' });
    assert.strictEqual(r.headers['content-encoding'], 'br'); assert.strictEqual(zlib.brotliDecompressSync(r.body).toString(), 'PRE', 'precompressed .br served');
    r = await getBuf('/memory-match/', { 'accept-encoding': 'gzip', cookie: 'amc_year=8' });
    assert.strictEqual(r.headers['content-encoding'], 'gzip'); assert.ok(zlib.gunzipSync(r.body).toString().includes('amc-build'), 'game page gzip');
    r = await getBuf('/go/', { 'accept-encoding': 'gzip' }); assert.ok(r.body.toString().includes('landing'));
    console.log('serve-static.test.cjs: all passed');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { srv.kill(); fs.rmSync(root, { recursive: true, force: true }); }
})();
