'use strict';

/**
 * games-web (W8, owner 2026-12-16): when SERVE_PATH holds routes.json (written by games-web/scripts/make_catalog.py) the
 * site is organised by GAME, not by build. The public address is /<game>/ (/memory-match/, /sudoku/, /learn/); the builds are
 * internal folders _b/<id>/ that no player sees. A game address answers with the index.html of the right build (the learning
 * games by the visitor's year in the cookie amc_year, the puzzle games by their fixed build), with the page's title, social
 * tags and canonical link set for that game and a small script that keeps the cookie in step with the saved year. The old
 * build addresses (/scout/ ...) answer a tiny redirect page that maps the old hash route to the new address. Without
 * routes.json the plain layout below (SERVE_PATH/<game>/) is served as before.
 *
 * The root / is the landing page and games-web/scripts/site_pages.py also writes /lessons/, /about/ and the other readable
 * pages (owner, 24 Dec 2026). The games list is SERVE_PATH/go/index.html, served at /go/ as a plain folder. Every "all games" link (404 page, old-address redirect page) points at /go/.
 *
 * Serves the Flutter web builds: SERVE_PATH/<game>/ per game, plus an index page listing them, all under
 * the URL prefix SERVE_BASE (e.g. /appgames, so a game is at /appgames/wingy/). Caddy forwards the prefix unchanged.
 * Flutter web uses hash URLs, so no SPA rewrite is needed; unknown paths are 404.
 * No auth here: the login is enforced by Caddy (basic_auth on the route in cloud-deploy apps.json).
 * Listens on SERVE_HOST (default 127.0.0.1, so Caddy is the only way in; the container sets 0.0.0.0 and
 * publishes the port on 127.0.0.1 only).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = process.env.SERVE_PATH;
const port = Number(process.env.SERVE_PORT);
if (!root) throw new Error('SERVE_PATH is not set');
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('SERVE_PORT must be an integer 1-65535');
}
const base = (process.env.SERVE_BASE || '').replace(/\/+$/, '');
const rootAbs = path.resolve(root);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

// ---------------------------------------------------------------------------------------------------------------
// Compression (owner 2026-12-19): brotli and gzip for text-like files, chosen by Accept-Encoding. A precompressed
// <file>.br / <file>.gz next to the file is served as is; otherwise the file is compressed on first use and kept in a
// size-capped memory cache. A response that already carries Content-Encoding is never compressed again, so Caddy's
// own `encode` leaves it alone. Range requests are answered with the whole identity body, as before.
// ---------------------------------------------------------------------------------------------------------------
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.wasm', '.txt', '.xml', '.ttf', '.otf']);
const MIN_COMPRESS = 1024;
const CACHE_CAP = Number(process.env.SERVE_COMPRESS_CACHE_MB || 256) * 1024 * 1024;
const zcache = new Map(); // key -> Promise<Buffer>; insertion order = age
let zbytes = 0;

// Best encoding the client accepts ('br', 'gzip' or null), honouring q=0.
function pickEncoding(req) {
  const h = String(req.headers['accept-encoding'] || '').toLowerCase();
  if (!h) return null;
  const q = {};
  for (const part of h.split(',')) {
    const [name, ...params] = part.trim().split(';');
    let v = 1;
    for (const p of params) { const m = /^\s*q\s*=\s*([\d.]+)/.exec(p); if (m) v = Number(m[1]); }
    q[name.trim()] = v;
  }
  const ok = (n) => (q[n] !== undefined ? q[n] > 0 : (q['*'] || 0) > 0);
  if (ok('br')) return 'br';
  if (ok('gzip') || ok('x-gzip')) return 'gzip';
  return null;
}

function compressBuf(buf, enc, fast) {
  return new Promise((resolve, reject) => {
    const cb = (e, out) => (e ? reject(e) : resolve(out));
    if (enc === 'br') {
      zlib.brotliCompress(buf, { params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: fast ? 4 : (buf.length > (1 << 20) ? 6 : 11),
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }, cb);
    } else {
      zlib.gzip(buf, { level: fast ? 5 : 9 }, cb);
    }
  });
}

// Cached compressed bytes of a static file; one computation is shared by concurrent requests.
function cachedCompressed(file, st, enc) {
  const key = `${enc}|${file}|${st.size}|${Math.floor(st.mtimeMs)}`;
  let p = zcache.get(key);
  if (p) return p;
  p = fs.promises.readFile(file).then((b) => compressBuf(b, enc, false));
  zcache.set(key, p);
  p.then((out) => {
    zbytes += out.length;
    for (const [k, v] of zcache) { // evict oldest until under the cap (never the entry just added)
      if (zbytes <= CACHE_CAP || k === key) break;
      zcache.delete(k);
      v.then((o) => { zbytes -= o.length; }, () => {});
    }
  }, () => zcache.delete(key));
  return p;
}

function addVary(h, v) {
  const cur = h.Vary ? String(h.Vary) : '';
  if (!cur.toLowerCase().split(/\s*,\s*/).includes(v.toLowerCase())) h.Vary = cur ? `${cur}, ${v}` : v;
}

// Dynamic text (the game page): compress per request with a fast setting. Replaces res.writeHead(...).end(body).
function sendText(req, res, status, h, body) {
  let buf = Buffer.from(body);
  const headers = { ...h };
  addVary(headers, 'Accept-Encoding');
  const enc = buf.length >= MIN_COMPRESS && req.method !== 'HEAD' ? pickEncoding(req) : null;
  if (!enc) { res.writeHead(status, { ...headers, 'Content-Length': buf.length }).end(buf); return; }
  compressBuf(buf, enc, true).then((out) => {
    res.writeHead(status, { ...headers, 'Content-Encoding': enc, 'Content-Length': out.length }).end(out);
  }, () => res.writeHead(status, { ...headers, 'Content-Length': buf.length }).end(buf));
}

// Static file with ETag/304 and compression. [h] already holds Content-Type, ETag and Cache-Control.
function sendFile(req, res, file, st, h) {
  const ext = path.extname(file);
  const compressible = COMPRESSIBLE.has(ext) && st.size >= MIN_COMPRESS;
  if (COMPRESSIBLE.has(ext)) addVary(h, 'Accept-Encoding');
  const enc = compressible && !req.headers.range ? pickEncoding(req) : null;
  const baseTag = h.ETag;
  const inm = req.headers['if-none-match'];
  const matches = (tag) => inm && inm.split(',').some((t) => t.trim() === tag || t.trim() === tag.replace(/^W\//, ''));
  const finish = (tag, send) => {
    h.ETag = tag;
    if (matches(tag)) { res.writeHead(304, h).end(); return; }
    send();
  };
  if (!enc) {
    finish(baseTag, () => {
      res.writeHead(200, { ...h, 'Content-Length': st.size });
      if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
    });
    return;
  }
  const tag = baseTag.replace(/"$/, `-${enc}"`);
  const pre = file + (enc === 'br' ? '.br' : '.gz');
  let pst = null;
  try { pst = fs.statSync(pre); if (!pst.isFile() || pst.mtimeMs + 2000 < st.mtimeMs) pst = null; } catch { pst = null; }
  if (pst) {
    finish(tag, () => {
      res.writeHead(200, { ...h, 'Content-Encoding': enc, 'Content-Length': pst.size });
      if (req.method === 'HEAD') res.end(); else fs.createReadStream(pre).pipe(res);
    });
    return;
  }
  if (matches(tag)) { h.ETag = tag; res.writeHead(304, h).end(); return; }
  cachedCompressed(file, st, enc).then((out) => {
    h.ETag = tag;
    res.writeHead(200, { ...h, 'Content-Encoding': enc, 'Content-Length': out.length });
    if (req.method === 'HEAD') res.end(); else res.end(out);
  }, () => {
    h.ETag = baseTag;
    res.writeHead(200, { ...h, 'Content-Length': st.size });
    fs.createReadStream(file).pipe(res);
  });
}

// The Active Mind Craft logo as the icon of the pages written here (the other pages carry the same links themselves).
const ICON_LINKS = `<link rel="icon" href="${base}/favicon.ico" sizes="16x16 32x32 48x48">` +
  `<link rel="icon" type="image/svg+xml" href="${base}/_site/art/icon/icon.svg">` +
  `<link rel="apple-touch-icon" href="${base}/_site/art/icon/apple-touch-icon.png">`;

function indexPage() {
  // Only reached while the site has no landing page (nothing deployed yet): never lists build folders.
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `${ICON_LINKS}<title>Active Mind Craft</title><h1>Active Mind Craft</h1><p>The games are being set up. Please come back soon.</p>`;
}

// Styled page for unknown addresses: the logo, a short sentence and a way home (B-20 point 7).
function notFound(res, headers) {
  const body = `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="robots" content="noindex">${ICON_LINKS}<title>Page not found | Active Mind Craft</title><style>` +
    `*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;` +
    `background:#101820;color:#eef2ff;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}` +
    `main{max-width:420px}img{display:block;margin:0 auto 24px;width:min(220px,56vw,30vh);height:auto}h1{margin:0 0 8px;font-size:1.6rem}` +
    `p{margin:0 0 24px;color:#b9c3dd}a{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 32px;` +
    `border-radius:999px;background:#ffc24d;color:#101820;font-weight:800;font-size:1.1rem;text-decoration:none}` +
    `a:focus-visible{outline:3px solid #fff;outline-offset:3px}</style></head><body><main>` +
    `<img src="${base}/_site/art/brand/logo-vertical-dark.svg" alt="Active Mind Craft" width="220" height="220">` +
    `<h1>We could not find that page</h1><p>It may have moved, or the address has a typing mistake.</p>` +
    `<a href="${base}/go/">All games</a></main></body></html>`;
  res.writeHead(404, { ...headers, 'Content-Type': MIME['.html'] }).end(body);
}

function resolveFile(urlPath) {
  let rel;
  try { rel = decodeURIComponent((urlPath || '/').split('?')[0]).replace(/^\/+/, ''); } catch { return null; }
  const file = path.resolve(rootAbs, rel);
  const r = path.relative(rootAbs, file);
  if (r.startsWith('..') || path.isAbsolute(r)) return null;
  try {
    const st = fs.statSync(file);
    if (st.isFile()) return file;
    if (st.isDirectory()) {
      const idx = path.join(file, 'index.html');
      if (fs.existsSync(idx)) return idx;
    }
  } catch { /* miss */ }
  return null;
}


// ---------------------------------------------------------------------------------------------------------------
// W8 router: one address per game, builds internal (see the header). Active only when routes.json is present.
// ---------------------------------------------------------------------------------------------------------------
let ROUTES = null;
try { ROUTES = JSON.parse(fs.readFileSync(path.join(rootAbs, 'routes.json'), 'utf8')); } catch { /* old layout */ }
const BRAND = 'Active Mind Craft';
const ORIGIN = process.env.SITE_ORIGIN || 'https://activemindcraft.com';
// The AdSense account meta of the games list (/go/, else an older root landing page), copied into every game page.
let ADSENSE_META = '';
for (const f of ['go/index.html', 'index.html']) {
  try {
    const m = /<meta[^>]+name=["']google-adsense-account["'][^>]*>/i.exec(fs.readFileSync(path.join(rootAbs, f), 'utf8'));
    if (m) { ADSENSE_META = m[0]; break; }
  } catch { /* no such page */ }
}

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const buildDir = (id) => path.join(rootAbs, '_b', id);
const buildHas = (id) => /^[a-z0-9]+$/.test(String(id)) && fs.existsSync(path.join(buildDir(id), 'index.html'));

function cookieYear(req) {
  const m = /(?:^|;\s*)amc_year=(\d{1,2})(?:;|$)/.exec(req.headers.cookie || '');
  const y = m ? Number(m[1]) : null;
  return y !== null && y >= 0 && y <= 12 ? y : null;
}

// The build for a year among [ids]: the band that holds it, else the nearest band; no year = the lowest band.
function pickBuild(ids, year) {
  const bands = ids.map((id) => ({ id, lo: ROUTES.builds[id]?.minYear ?? 0, hi: ROUTES.builds[id]?.maxYear ?? 12 }));
  if (!bands.length) return null;
  bands.sort((a, b) => a.lo - b.lo);
  if (year === null) return bands[0].id;
  let best = bands[0], bd = 1e9;
  for (const b of bands) {
    const d = year < b.lo ? b.lo - year : (year > b.hi ? year - b.hi : 0);
    if (d < bd) { bd = d; best = b; }
  }
  return best.id;
}

function gameBuild(entry, year) {
  const live = entry.builds.filter(buildHas);
  if (!live.length) return null;
  return entry.kind === 'mind' ? live[0] : pickBuild(live, year);
}

// Runs in the page before the app starts. Mirrors the saved year into the cookie the server reads, opens the game
// when the address has no route, and reloads once when the year moves to another band (another build).
const CLIENT = `(function(){
  var C=__CFG__,KEY='amc.state';
  function stored(){try{var s=JSON.parse(localStorage.getItem(KEY));var y=s&&s.year;if(typeof y==='number'&&y>=0&&y<=12&&y%1===0)return y;}catch(e){}return null;}
  function hashYear(){var h=location.hash,m=/^#\\/play\\/[^\\/]+\\/[^\\/]+\\/(\\d{1,2})(?:\\/|$)/.exec(h)||/^#\\/learn\\/[^\\/]+\\/(\\d{1,2})(?:\\/|$)/.exec(h);return m?+m[1]:null;}
  function pick(y){var b=C.bands;if(b.length<2)return C.build;var best=b[0],bd=1e9;if(y===null)return best.id;
    b.forEach(function(x){var d=y<x.lo?x.lo-y:(y>x.hi?y-x.hi:0);if(d<bd){bd=d;best=x;}});return best.id;}
  function cookie(y){try{document.cookie='amc_year='+y+'; Path=/; Max-Age=31536000; SameSite=Lax';}catch(e){}}
  function reload(want){try{var v=(sessionStorage.getItem('amcRl')||'').split('@');if(v[0]===want&&Date.now()-(+v[1]||0)<10000)return;sessionStorage.setItem('amcRl',want+'@'+Date.now());}catch(e){return;}location.reload();}
  function sync(saved){var y=saved?stored():(hashYear()!==null?hashYear():stored());if(y===null)return;cookie(y);var want=pick(y);if(want!==C.build){if(saved){try{var h=location.hash.replace(/^(#\\/play\\/[^\\/]+)\\/.*$/,'$1').replace(/^(#\\/learn)\\/.*$/,'$1');history.replaceState(null,'',location.pathname+location.search+h);}catch(e){}}reload(want);}}
  try{if(C.route&&(!location.hash||location.hash==='#'||location.hash==='#/'))history.replaceState(null,'',location.pathname+location.search+'#'+C.route);}catch(e){}
  try{Object.defineProperty(document,'title',{configurable:true,get:function(){return Object.getOwnPropertyDescriptor(Document.prototype,'title').get.call(document);},set:function(){}});}catch(e){}
  try{sync(false);}catch(e){}
  try{var set=Storage.prototype.setItem;Storage.prototype.setItem=function(k){var r=set.apply(this,arguments);
    if(k===KEY&&this===window.localStorage)setTimeout(function(){try{sync(true);}catch(e){}},0);return r;};}catch(e){}
})();`;

function gameHtml(addr, entry, build, req) {
  let html = fs.readFileSync(path.join(buildDir(build), 'index.html'), 'utf8');
  const title = entry.kind === 'learn' ? 'Learn: quick quiz' : entry.title;
  const desc = entry.kind === 'mind' ? `Play ${entry.title}, a calm puzzle game, free in your browser.`
    : entry.kind === 'learn' ? 'Quick quiz questions in maths and English for Foundation to Year 12, free in your browser.'
      : `Play ${entry.title}, a maths and English learning game for Foundation to Year 12, free in your browser.`;
  const full = `${title} | ${BRAND}`;
  const url = `${ORIGIN}/${addr}/`;
  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${esc(full)}</title>`)
    .replace(/(<meta\s+name=["']description["']\s+content=")[^"]*(")/i, `$1${esc(desc)}$2`)
    .replace(/(<meta\s+property=["']og:title["']\s+content=")[^"]*(")/i, `$1${esc(full)}$2`)
    .replace(/(<meta\s+property=["']og:description["']\s+content=")[^"]*(")/i, `$1${esc(desc)}$2`)
    .replace(/(<meta\s+name=["']twitter:title["']\s+content=")[^"]*(")/i, `$1${esc(full)}$2`)
    .replace(/(<meta\s+name=["']twitter:description["']\s+content=")[^"]*(")/i, `$1${esc(desc)}$2`)
    .replace(/(<meta\s+name=["']apple-mobile-web-app-title["']\s+content=")[^"]*(")/i, `$1${esc(BRAND)}$2`)
    .replace(/<meta\s+name=["']robots["'][^>]*>\s*/i, '');
  const bands = entry.builds.filter(buildHas).map((id) => ({ id, lo: ROUTES.builds[id]?.minYear ?? 0, hi: ROUTES.builds[id]?.maxYear ?? 12 }))
    .sort((a, b) => a.lo - b.lo);
  const cfg = { build, bands: entry.kind === 'mind' ? [] : bands, route: entry.route };
  const head = `<meta name="robots" content="index, follow"><link rel="canonical" href="${url}">` +
    `<meta property="og:url" content="${url}"><meta name="amc-build" content="${esc(build)}">${ADSENSE_META}` +
    `<script src="${base}/_site/ads.js" defer></script>` +
    `<script>${CLIENT.replace('__CFG__', JSON.stringify(cfg))}</script>`;
  // For a visitor or a crawler without JavaScript: what the page is, and where the readable pages are.
  const about = `<noscript><h1>${esc(title)}</h1><p>${esc(desc)}</p><p><a href="${base}/how-to-play/">How to play</a> · ` +
    `<a href="${base}/lessons/">Lessons</a> · <a href="${base}/about/">About</a> · <a href="${base}/privacy/">Privacy</a></p></noscript>`;
  html = html.replace(/<body[^>]*>/i, (m) => m + about);
  const at = /<base\s[^>]*>/i.exec(html);
  if (at) return html.slice(0, at.index + at[0].length) + head + html.slice(at.index + at[0].length);
  return html.replace(/<head[^>]*>/i, (m) => m + head);
}

const BOT = /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|preview/i;
const KILL_SW = "self.addEventListener('install',function(){self.skipWaiting();});" +
  "self.addEventListener('activate',function(e){e.waitUntil(self.registration.unregister().then(function(){return self.clients.matchAll();})" +
  ".then(function(cs){cs.forEach(function(c){try{c.navigate(c.url);}catch(x){}});}));});";

function redirectPage() {
  const byId = {};
  for (const [addr, g] of Object.entries(ROUTES.games)) if (g.kind !== 'learn') byId[g.gameId] = { a: addr, r: g.route };
  const cfg = JSON.stringify({ ids: byId, renamed: ROUTES.renamed || {} });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="robots" content="noindex"><link rel="canonical" href="${ORIGIN}/go/">${ICON_LINKS}<title>${BRAND}</title></head><body>` +
    `<noscript><p><a href="/go/">Go to the games</a></p></noscript><script>(function(){var C=${cfg};var h=location.hash||'',to='/go/';` +
    `var m=/^#\\/(play|game)\\/([^\\/?]+)(.*)$/.exec(h),q=/^#\\/(learn|quiz)(\\/.*)?$/.exec(h);` +
    `if(m){var id=C.renamed[m[2]]||m[2];if(id==='quick_quiz')to='/learn/#/learn'+m[3];else if(C.ids[id])to='/'+C.ids[id].a+'/#'+C.ids[id].r+m[3];}` +
    `else if(q){to='/learn/#/learn'+(q[2]||'');}location.replace(to);})();</script></body></html>`;
}

// The query of a request (`?show=dev`), kept when an address only gets its trailing slash.
function query(req) {
  const i = (req.url || '').indexOf('?');
  return i < 0 ? '' : req.url.slice(i);
}

// Returns true when the request was answered. [pathname] is the path below SERVE_BASE.
function route(req, res, pathname, headers) {
  const m = /^(?:\/games)?\/([^/]+)(\/.*)?$/.exec(pathname);
  if (!m) return false;
  const seg = m[1], rest = m[2] || '';
  const asLegacy = pathname.startsWith('/games/') || ROUTES.legacy[seg];
  const oldId = ROUTES.legacy[seg];
  if (oldId && asLegacy) {
    if (rest === '') { res.writeHead(301, { ...headers, Location: base + pathname + '/' }).end(); return true; }
    if (rest === '/' || rest === '/index.html') {
      if (BOT.test(req.headers['user-agent'] || '')) { res.writeHead(301, { ...headers, Location: base + '/go/' }).end(); return true; }
      res.writeHead(200, { ...headers, 'Content-Type': MIME['.html'], 'X-Robots-Tag': 'noindex' }).end(redirectPage());
      return true;
    }
    if (rest === '/flutter_service_worker.js') {
      res.writeHead(200, { ...headers, 'Content-Type': MIME['.js'] }).end(KILL_SW);
      return true;
    }
    if (['/build-info.json', '/minigames.json', '/version.json'].includes(rest)) {
      const f = path.join(buildDir(oldId), rest.slice(1));
      if (fs.existsSync(f)) {
        res.writeHead(200, { ...headers, 'Content-Type': MIME['.json'] });
        fs.createReadStream(f).pipe(res);
        return true;
      }
    }
    notFound(res, headers);
    return true;
  }
  const entry = ROUTES.games[seg];
  if (!entry || pathname.startsWith('/games/')) return false;
  if (rest === '' || rest === '/index.html') { res.writeHead(301, { ...headers, Location: base + '/' + seg + '/' + query(req) }).end(); return true; }
  if (rest !== '/') return false;
  const b = gameBuild(entry, cookieYear(req));
  if (!b) { notFound(res, headers); return true; }
  const body = gameHtml(seg, entry, b, req);
  sendText(req, res, 200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'private, no-cache', Vary: 'Cookie' }, body);
  return true;
}

http.createServer((req, res) => {
  const headers = { 'Cache-Control': 'no-cache' }; // public site: no noindex (owner yes, 2026-11-22, for AdSense)
  const full = (req.url || '/').split('?')[0];
  if (base && full === base) {
    res.writeHead(301, { ...headers, Location: base + '/' }).end();
    return;
  }
  if (base && !full.startsWith(base + '/')) {
    notFound(res, headers);
    return;
  }
  const pathname = base ? full.slice(base.length) : full;
  if (pathname === '/') {
    // The page deployed at the root (games-web: the landing page; the games list is at /go/) wins over the plain page.
    const landing = path.join(rootAbs, 'index.html');
    if (fs.existsSync(landing)) {
      try { sendText(req, res, 200, { ...headers, 'Content-Type': MIME['.html'] }, fs.readFileSync(landing)); return; } catch { /* fall through */ }
    }
    res.writeHead(200, { ...headers, 'Content-Type': MIME['.html'] }).end(indexPage());
    return;
  }
  if (ROUTES && route(req, res, pathname, headers)) return;
  // <base>/<game> without a trailing slash: redirect so relative asset URLs (base href) resolve.
  if (/^\/[^/]+$/.test(pathname) && resolveFile(pathname)?.endsWith('index.html')) {
    res.writeHead(301, { ...headers, Location: base + pathname + '/' + query(req) }).end();
    return;
  }
  let file = resolveFile(pathname);
  if (!file && /^\/[^/.]+$/.test(pathname)) file = resolveFile(pathname + '.html'); // /trail -> /trail.html
  if (!file) {
    notFound(res, headers);
    return;
  }
  // ETag from size and mtime: a repeat visit revalidates with a 304 instead of downloading the whole bundle again.
  const st = fs.statSync(file);
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const h = { ...headers, ETag: etag, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' };
  // SERVE_CACHE=1 (the public games-web container): content packs and the CanvasKit files may be reused for a while,
  // so a page can fetch them in parallel ahead of the app and the app's one-by-one reads then come from the browser cache.
  if (process.env.SERVE_CACHE === '1' && /\/(assets|canvaskit)\//.test(pathname)) {
    h['Cache-Control'] = 'public, max-age=300';
  }
  // Files whose address changes with their content (games-web/scripts/fast_start.py: `?v=<hash>`, and the engine in
  // canvaskit-<hash>/): the browser keeps them, so the next game does not ask for them again.
  if (process.env.SERVE_CACHE === '1' && pathname.startsWith('/_b/') &&
      (/^\?v=[0-9a-f]{16}$/.test(query(req)) || /^\/_b\/[^/]+\/canvaskit-[0-9a-f]{12}\//.test(pathname))) {
    h['Cache-Control'] = 'public, max-age=31536000, immutable';
  }
  sendFile(req, res, file, st, h);
}).listen(port, process.env.SERVE_HOST || '127.0.0.1');
