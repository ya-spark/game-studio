'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const { promisify } = require('node:util');

const pbkdf2 = promisify(crypto.pbkdf2);
const PBKDF2_ITERATIONS = 600000;

const SESSION_IDLE = 2 * 3600 * 1000;
const SESSION_ABSOLUTE = 12 * 3600 * 1000;
const API_PER_MINUTE = 60;
const IP_FAIL_LIMIT = 5;
const FAIL_WINDOW = 15 * 60 * 1000;
const GLOBAL_FAIL_LIMIT = 10;
const LOCK_FOR = 15 * 60 * 1000;

const b64 = (buf) => buf.toString('base64').replace(/=+$/, '');
const B64RE = /^[A-Za-z0-9+/]+$/;

// "pbkdf2-sha256$iterations$salt$hash" (base64, no padding). Same format as the earlier Go program.
async function hashPassword(pw, iter = PBKDF2_ITERATIONS) {
  const salt = crypto.randomBytes(16);
  const h = await pbkdf2(pw, salt, iter, 32, 'sha256');
  return `pbkdf2-sha256$${iter}$${b64(salt)}$${b64(h)}`;
}

async function checkPassword(stored, pw) {
  const p = stored.split('$');
  if (p.length !== 4 || p[0] !== 'pbkdf2-sha256') return false;
  if (!/^\d+$/.test(p[1])) return false;
  const iter = parseInt(p[1], 10);
  if (iter < 1000 || iter > 5000000) return false;
  if (!B64RE.test(p[2]) || !B64RE.test(p[3])) return false;
  const salt = Buffer.from(p[2], 'base64');
  const want = Buffer.from(p[3], 'base64');
  if (want.length === 0) return false;
  const got = await pbkdf2(pw, salt, iter, want.length, 'sha256');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function loadCredentials(path) {
  const text = fs.readFileSync(path, 'utf8');
  for (let l of text.split('\n')) {
    l = l.trim();
    if (l === '' || l.startsWith('#')) continue;
    const i = l.indexOf(':');
    if (i > 0) return { user: l.slice(0, i), hash: l.slice(i + 1) };
  }
  throw new Error('no user:hash line in ' + path);
}

const randToken = (n) => crypto.randomBytes(n).toString('base64url');

const DUMMY_HASH = 'pbkdf2-sha256$600000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

// Auth holds the credentials, the sessions and the login limits, all in memory.
class Auth {
  constructor(credPath, now = () => Date.now()) {
    this.credPath = credPath;
    this.sessions = new Map();
    this.ipFails = new Map();
    this.consec = 0;
    this.lockedTo = 0;
    this.now = now;
  }

  // Whether a login attempt from ip may be checked, else seconds to wait.
  loginAllowed(ip) {
    const now = this.now();
    if (now < this.lockedTo) return [false, Math.floor((this.lockedTo - now) / 1000) + 1];
    const fails = this.recent(ip, now);
    if (fails.length >= IP_FAIL_LIMIT) return [false, Math.floor((fails[0] + FAIL_WINDOW - now) / 1000) + 1];
    return [true, 0];
  }

  recent(ip, now) {
    const keep = (this.ipFails.get(ip) || []).filter((t) => now - t < FAIL_WINDOW);
    if (keep.length === 0) this.ipFails.delete(ip); else this.ipFails.set(ip, keep);
    return keep;
  }

  // Checks the pair. It does the same work whether the user or the password is wrong.
  async login(ip, user, pw) {
    let cred = { user: '', hash: '' };
    let ok = true;
    try { cred = loadCredentials(this.credPath); } catch { ok = false; }
    const userOK = ok && safeEqual(user, cred.user);
    const passOK = await checkPassword(cred.hash || DUMMY_HASH, pw);
    const now = this.now();
    if (!(userOK && passOK)) {
      const list = this.recent(ip, now);
      list.push(now);
      this.ipFails.set(ip, list);
      this.consec++;
      if (this.consec >= GLOBAL_FAIL_LIMIT) { this.lockedTo = now + LOCK_FOR; this.consec = 0; }
      return null;
    }
    this.consec = 0;
    this.ipFails.delete(ip);
    const s = { id: randToken(32), user: cred.user, csrf: randToken(24), created: now, last: now, hits: [] };
    this.sessions.set(s.id, s);
    return s;
  }

  // The live session for id, applying the idle and absolute timeouts and the API rate.
  // limited is true when the session sent more than 60 requests in the last minute.
  get(id, count) {
    const s = this.sessions.get(id);
    if (!s) return { s: null, limited: false };
    const now = this.now();
    if (now - s.last > SESSION_IDLE || now - s.created > SESSION_ABSOLUTE) {
      this.sessions.delete(id);
      return { s: null, limited: false };
    }
    s.last = now;
    if (count) {
      const keep = s.hits.filter((t) => now - t < 60000);
      if (keep.length >= API_PER_MINUTE) { s.hits = keep; return { s, limited: true }; }
      keep.push(now);
      s.hits = keep;
    }
    return { s, limited: false };
  }

  logout(id) { this.sessions.delete(id); }
}

module.exports = { PBKDF2_ITERATIONS, SESSION_ABSOLUTE, hashPassword, checkPassword, safeEqual, loadCredentials, Auth };
