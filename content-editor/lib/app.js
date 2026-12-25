'use strict';
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { Auth, SESSION_ABSOLUTE, safeEqual, loadCredentials } = require('./auth');
const { Repo } = require('./repo');
const { Semaphore } = require('./locks');
const { EDITABLE_SUBJECTS, PACK_ID_FORM, parseTopics, loadIndex, filterPacks } = require('./packs');
const model = require('./model');
const { structure } = require('./structure');
const { pubList, issue } = require('./checker');
const { validMessage, checkItemsShape, validateItems, save } = require('./save');
const { history, undo } = require('./history');
const { unpublished, publicEdit } = require('./edits');
const { isObj } = require('./items');
const { readLesson, validateLesson, saveLesson } = require('./lesson');

const COOKIE = 'amc_session';
const MAX_BODY = 512 * 1024;
const WEB_DIR = path.join(__dirname, '..', 'web');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};
const API = '/editor/api';

class Service {
  constructor(cfg) {
    this.cfg = cfg;
    this.repo = new Repo(cfg);
    this.auth = new Auth(cfg.authFile);
    this.sem = new Semaphore(2);
    this.idx = null;
    this.idxTip = '';
  }
}

function sendJSON(res, code, v, extra = {}) {
  const body = JSON.stringify(v);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...extra });
  res.end(body);
}
const fail = (res, code, msg, extra) => sendJSON(res, code, { error: msg }, extra);

function readBody(req, limit) {
  return new Promise((resolve) => {
    const chunks = [];
    let n = 0, over = false;
    req.on('data', (d) => {
      if (over) return;
      n += d.length;
      if (n > limit) { over = true; chunks.length = 0; return; }
      chunks.push(d);
    });
    req.on('end', () => resolve({ over, text: Buffer.concat(chunks).toString('utf8') }));
    req.on('error', () => resolve({ over: false, text: '', error: true }));
  });
}

function parseCookies(h) {
  const out = {};
  for (const part of (h || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function outcome(res, o) {
  if (o.status === 200) {
    return sendJSON(res, 200, { commit: o.commit ?? '', noChange: !!o.noChange, warnings: pubList(o.warnings), activity: o.activity, newPack: o.newPack });
  }
  if (o.status === 422) return sendJSON(res, 422, { errors: pubList(o.errors), warnings: pubList(o.warnings) });
  if (o.status === 409) return sendJSON(res, 409, { error: o.message, theirs: o.theirs ?? null });
  return fail(res, o.status, o.message);
}

function createApp(cfg) {
  const svc = new Service(cfg);
  const { repo, auth } = svc;

  const clientIP = (req) => {
    if (cfg.trustXFF) {
      const x = req.headers['x-forwarded-for'];
      if (x) { const parts = String(x).split(','); return parts[parts.length - 1].trim(); } // the entry the proxy added
    }
    return req.socket.remoteAddress || '';
  };

  // State-changing requests must come from the one allowed origin, and be JSON.
  const originOK = (req) => {
    if (!safeEqual(req.headers.origin || '', cfg.origin)) return false;
    if (req.method === 'DELETE') return true;
    return String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() === 'application/json';
  };

  const setCookie = (res, val, maxAge) => {
    res.setHeader('Set-Cookie', `${COOKIE}=${val}; Path=/editor; Max-Age=${maxAge}; HttpOnly${cfg.insecure ? '' : '; Secure'}; SameSite=Strict`);
  };

  // Reads and parses a JSON body into an object. Sends the error and returns undefined when it cannot.
  const jsonBody = async (req, res) => {
    const b = await readBody(req, MAX_BODY);
    if (b.over) { res.setHeader('Connection', 'close'); fail(res, 413, 'That is too big (512 KB at most).'); return undefined; }
    if (b.error) { fail(res, 400, 'Could not read the request.'); return undefined; }
    let v;
    try { v = JSON.parse(b.text); } catch { v = undefined; }
    if (!isObj(v)) { fail(res, 400, 'The request is not valid JSON.'); return undefined; }
    return v;
  };

  const draftBody = async (req, res) => {
    const v = await jsonBody(req, res);
    if (!v) return undefined;
    const items = v.items === undefined || v.items === null ? [] : v.items;
    if (!Array.isArray(items) || !items.every(isObj)) { fail(res, 400, 'The request is not valid JSON.'); return undefined; }
    return { base: typeof v.base === 'string' ? v.base : '', message: typeof v.message === 'string' ? v.message : '', items };
  };

  // A pack that exists (live or draft), or an activity of the map that has no questions yet.
  const knownPack = async (id) => {
    if (!PACK_ID_FORM.test(id)) return false;
    return repo.rw.withRead(async () => {
      try { return model.packDoc(cfg.repoDir, id) !== null; } catch { return false; }
    });
  };

  // guard checks the session for every API call, and Origin and CSRF for those that change something.
  const guard = (mutating, h) => async (req, res, params, url) => {
    if (mutating && !originOK(req)) return fail(res, 403, 'Request refused.');
    const id = parseCookies(req.headers.cookie)[COOKIE];
    if (!id) return fail(res, 401, 'Sign in first.');
    const { s, limited } = auth.get(id, true);
    if (!s) return fail(res, 401, 'Sign in first.');
    if (limited) return sendJSON(res, 429, { error: 'Too many requests. Wait a moment.', retryAfterSec: 30 }, { 'Retry-After': '30' });
    if (mutating && !safeEqual(req.headers['x-csrf'] || '', s.csrf)) return fail(res, 403, 'Request refused.');
    return h(req, res, s, params, url);
  };

  const handleLogin = async (req, res) => {
    if (!originOK(req)) return fail(res, 403, 'Request refused.');
    const ip = clientIP(req);
    const [ok, wait] = auth.loginAllowed(ip);
    if (!ok) {
      return sendJSON(res, 429, { error: `Try again in ${Math.floor((wait + 59) / 60)} minutes.`, retryAfterSec: wait }, { 'Retry-After': String(wait) });
    }
    const b = await readBody(req, 4096);
    let raw;
    try { raw = b.over ? undefined : JSON.parse(b.text); } catch { raw = undefined; }
    if (!isObj(raw) || Object.values(raw).some((x) => typeof x !== 'string')) return fail(res, 400, 'The request is not valid JSON.');
    await new Promise((r) => setTimeout(r, cfg.loginDelayMs));
    const sess = await auth.login(ip, raw.user || '', raw.password || '');
    if (!sess) return fail(res, 401, 'That did not work. Check the user name and password.');
    setCookie(res, sess.id, Math.floor(SESSION_ABSOLUTE / 1000));
    return sendJSON(res, 200, { csrf: sess.csrf, user: sess.user });
  };

  const routes = [
    ['POST', '/session', (req, res) => handleLogin(req, res)],
    ['GET', '/session', guard(false, (req, res, s) => sendJSON(res, 200, { csrf: s.csrf, user: s.user }))],
    ['DELETE', '/session', guard(true, (req, res, s) => { auth.logout(s.id); setCookie(res, '', 0); res.writeHead(204); res.end(); })],
    ['GET', '/topics', guard(false, async (req, res) => {
      let text;
      try { text = await repo.rw.withRead(async () => fs.readFileSync(path.join(cfg.repoDir, 'topics.yaml'), 'utf8')); } catch { return fail(res, 500, 'Cannot read the topics.'); }
      const out = {};
      for (const [k, v] of Object.entries(parseTopics(text))) if (EDITABLE_SUBJECTS.has(k)) out[k] = v;
      return sendJSON(res, 200, out);
    })],
    ['GET', '/packs', guard(false, async (req, res, s, p, url) => {
      let all;
      try { all = await repo.rw.withRead(() => loadIndex(svc, repo.tipSHA)); } catch { return fail(res, 500, 'Cannot list the packs.'); }
      const q = url.searchParams;
      return sendJSON(res, 200, filterPacks(all, q.get('subject'), q.get('year'), q.get('topic'), q.get('q'), q.get('strand'), q.get('outcome')));
    })],
    ['GET', '/packs/:id', guard(false, async (req, res, s, p) => {
      if (!(await knownPack(p.id))) return fail(res, 404, 'There is no such activity.');
      let d;
      try { d = await repo.rw.withRead(async () => { const x = model.packDoc(cfg.repoDir, p.id); x.base = repo.tipSHA; return x; }); } catch { return fail(res, 500, 'Cannot read this activity.'); }
      return sendJSON(res, 200, d);
    })],
    ['POST', '/packs/:id/validate', guard(true, async (req, res, s, p) => {
      if (!(await knownPack(p.id))) return fail(res, 404, 'There is no such activity.');
      const b = await draftBody(req, res);
      if (!b) return undefined;
      const shape = checkItemsShape(b.items);
      if (shape) return sendJSON(res, 200, { ok: false, errors: [pubList([issue('schema', shape)])[0]], warnings: [] });
      let r;
      try { r = await validateItems(svc, p.id, b.items); } catch (e) { return fail(res, 500, 'The checker could not run: ' + e.message); }
      return sendJSON(res, 200, { ok: r.errors.length === 0, errors: pubList(r.errors), warnings: pubList(r.warnings), otherErrors: r.otherErrors.length });
    })],
    ['PUT', '/packs/:id', guard(true, async (req, res, s, p) => {
      if (!(await knownPack(p.id))) return fail(res, 404, 'There is no such activity.');
      const b = await draftBody(req, res);
      if (!b) return undefined;
      if (!validMessage(b.message)) {
        return sendJSON(res, 422, { errors: pubList([issue('message', 'The note needs 3 to 120 characters on one line.', { field: 'message' })]), warnings: [] });
      }
      return outcome(res, await save(svc, s.user, p.id, b.base, b.message, b.items));
    })],
    ['GET', '/packs/:id/lesson', guard(false, async (req, res, s, p) => {
      if (!(await knownPack(p.id))) return fail(res, 404, 'There is no such activity.');
      let d;
      try { d = await repo.rw.withRead(async () => ({ lesson: readLesson(cfg.repoDir, p.id), base: repo.tipSHA })); } catch { return fail(res, 500, 'Cannot read the lesson.'); }
      if (!d.lesson) return sendJSON(res, 404, { error: 'This activity has no lesson.', base: d.base });
      return sendJSON(res, 200, d);
    })],
    ['POST', '/packs/:id/lesson/validate', guard(true, async (req, res, s, p) => {
      if (!(await knownPack(p.id))) return fail(res, 404, 'There is no such activity.');
      const v = await jsonBody(req, res);
      if (!v) return undefined;
      let r;
      try { r = await validateLesson(svc, p.id, v.lesson, v.markUpdated === true); } catch (e) { return fail(res, 500, 'The checker could not run: ' + e.message); }
      return sendJSON(res, 200, { ok: r.errors.length === 0, errors: pubList(r.errors), warnings: pubList(r.warnings) });
    })],
    ['PUT', '/packs/:id/lesson', guard(true, async (req, res, s, p) => {
      if (!(await knownPack(p.id))) return fail(res, 404, 'There is no such activity.');
      const v = await jsonBody(req, res);
      if (!v) return undefined;
      const message = typeof v.message === 'string' ? v.message : '';
      if (!validMessage(message)) {
        return sendJSON(res, 422, { errors: pubList([issue('message', 'The note needs 3 to 120 characters on one line.', { field: 'message' })]), warnings: [] });
      }
      return outcome(res, await saveLesson(svc, s.user, p.id, typeof v.base === 'string' ? v.base : '', message, v.lesson, v.markUpdated === true));
    })],
    ['GET', '/map', guard(false, async (req, res) => {
      try {
        const d = await repo.rw.withRead(async () => ({ ...model.buildMap(cfg.repoDir), base: repo.tipSHA }));
        return sendJSON(res, 200, d);
      } catch (e) { process.stderr.write(`amc: map: ${e.message}\n`); return fail(res, 500, 'Cannot read the content map.'); }
    })],
    ['GET', '/search', guard(false, async (req, res, s, p, url) => {
      const q = url.searchParams;
      try {
        return sendJSON(res, 200, await repo.rw.withRead(async () => model.search(cfg.repoDir, (q.get('q') || '').slice(0, 100), { subject: q.get('subject') || '', year: q.get('year') ?? '' })));
      } catch { return fail(res, 500, 'Cannot search.'); }
    })],
    ['POST', '/structure', guard(true, async (req, res, s) => {
      const v = await jsonBody(req, res);
      if (!v) return undefined;
      if (typeof v.op !== 'string' || typeof v.base !== 'string' || !v.base) return fail(res, 400, 'The request is not complete.');
      return outcome(res, await structure(svc, s.user, v.base, v.op, isObj(v.params) ? v.params : {}));
    })],
    ['GET', '/history', guard(false, async (req, res, s, p, url) => {
      const num = (k, d, max) => { const n = parseInt(url.searchParams.get(k) || '', 10); return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : d; };
      const limit = Math.max(1, num('limit', 10, 51)), offset = num('offset', 0, 900);
      try { return sendJSON(res, 200, await history(svc, limit, offset)); } catch { return fail(res, 500, 'Cannot read the history.'); }
    })],
    ['GET', '/unpublished', guard(false, async (req, res) => {
      try {
        const list = await unpublished(repo);
        return sendJSON(res, 200, { count: list.length, edits: list.reverse().map(publicEdit) });
      } catch { return fail(res, 500, 'Cannot read the unpublished edits.'); }
    })],
    ['POST', '/history/:commit/undo', guard(true, async (req, res, s, p) => {
      const b = await readBody(req, MAX_BODY); // the body is not used; it is read so the connection stays clean
      void b;
      return outcome(res, await undo(svc, s.user, p.commit));
    })],
  ].map(([method, pattern, fn]) => ({ method, parts: (API + pattern).split('/'), fn }));

  function matchRoute(method, pathname) {
    const segs = pathname.split('/');
    let pathHit = false;
    for (const r of routes) {
      if (r.parts.length !== segs.length) continue;
      const params = {};
      let ok = true;
      for (let i = 0; i < segs.length; i++) {
        if (r.parts[i].startsWith(':')) { if (segs[i] === '') { ok = false; break; } params[r.parts[i].slice(1)] = segs[i]; } else if (r.parts[i] !== segs[i]) { ok = false; break; }
      }
      if (!ok) continue;
      pathHit = true;
      if (r.method === method) return { route: r, params };
    }
    return { pathHit };
  }

  function serveShell(req, res) {
    const file = path.join(WEB_DIR, 'index.html');
    const st = fs.statSync(file);
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
    return undefined;
  }

  function serveStatic(req, res, pathname) {
    let rel = pathname.slice('/editor/'.length);
    if (rel === '') rel = 'index.html';
    let file;
    try { file = path.resolve(WEB_DIR, decodeURIComponent(rel)); } catch { res.writeHead(400); return res.end(); }
    if (!file.startsWith(WEB_DIR + path.sep)) { res.writeHead(404); return res.end('404 page not found\n'); }
    let st;
    try { st = fs.statSync(file); if (st.isDirectory()) { file = path.join(file, 'index.html'); st = fs.statSync(file); } } catch {
      // A deep address of the app (/editor/packs/<id>, /editor/history): the same app shell, which routes in the browser.
      // Paths that name a file (with an extension) stay a plain 404.
      if (!path.extname(rel)) return serveShell(req, res);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404 page not found\n'); }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
    return undefined;
  }

  const server = http.createServer(async (req, res) => {
    const hd = {
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    };
    for (const [k, v] of Object.entries(hd)) res.setHeader(k, v);
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { res.writeHead(400); return res.end(); }
    const pathname = url.pathname;
    try {
      if (pathname.startsWith(API + '/')) {
        res.setHeader('Cache-Control', 'no-store');
        const m = matchRoute(req.method, pathname);
        if (m.route) return await m.route.fn(req, res, m.params, url);
        if (m.pathHit) return fail(res, 405, 'Method not allowed.');
        return fail(res, 404, 'Not found.');
      }
      if (pathname === '/editor' && (req.method === 'GET' || req.method === 'HEAD')) {
        res.writeHead(301, { Location: '/editor/' }); return res.end();
      }
      if (pathname.startsWith('/editor/') && (req.method === 'GET' || req.method === 'HEAD')) return serveStatic(req, res, pathname);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 page not found\n');
    } catch (e) {
      process.stderr.write(`amc: internal error: ${e && e.message}\n`);
      if (!res.headersSent) fail(res, 500, 'Something went wrong.');
      else res.end();
      return undefined;
    }
  });
  server.headersTimeout = 10000;
  server.requestTimeout = 30000;
  server.keepAliveTimeout = 60000;

  return { server, svc };
}

// Start-up checks for serve(): the working copy and the sign-in file. Returns an error text or null.
async function prepareServe(svc) {
  const cfg = svc.cfg;
  try { await svc.repo.init(); } catch (e) { return e.message; }
  try { loadCredentials(cfg.authFile); } catch (e) {
    return `sign-in is not set up (${e.message}); run \`node server.js hash-password\` and put the line in ${cfg.authFile}`;
  }
  return null;
}

module.exports = { createApp, prepareServe, Service };
