// A very small stand-in for the browser, enough to run the page's scripts in node: build elements, find them, click,
// type and submit. It draws nothing; it is there so every view and button is run against the real server in tests.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const WEB = path.join(__dirname, '..', 'web');

class Text {
  constructor(t) { this.nodeType = 3; this.data = String(t); this.parent = null; }
  get textContent() { return this.data; }
}
class El {
  constructor(tag, doc) {
    Object.assign(this, { nodeType: 1, tagName: tag.toLowerCase(), doc, parent: null, childNodes: [], attrs: {}, listeners: {}, className: '', checked: false, disabled: false, selected: false, open: false });
  }
  get classList() {
    const set = () => new Set(this.className.split(/\s+/).filter(Boolean));
    const put = (s) => { this.className = [...s].join(' '); };
    return {
      add: (c) => put(set().add(c)), remove: (c) => { const s = set(); s.delete(c); put(s); }, contains: (c) => set().has(c),
      toggle: (c, on) => { const s = set(); const v = on === undefined ? !s.has(c) : on; if (v) s.add(c); else s.delete(c); put(s); },
    };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') this.className = String(v); if (k === 'open') this.open = true; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  get value() {
    if (this._value !== undefined) return this._value;
    if (this.tagName === 'select') { const o = this.all('option'); const s = o.find((x) => x.selected) || o[0]; return s ? s.value : ''; }
    if (this.tagName === 'option') return this.attrs.value ?? this.textContent;
    if (this.tagName === 'textarea') return this.textContent;
    return this.attrs.value ?? '';
  }
  set value(v) { this._value = String(v); }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.childNodes = []; this.append(v); }
  get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
  append(...kids) {
    for (let k of kids) {
      if (typeof k !== 'object') k = new Text(k);
      if (k.parent) k.remove.call(k);
      k.parent = this; this.childNodes.push(k);
    }
  }
  replaceChildren(...kids) {
    for (const c of this.childNodes) c.parent = null;
    this.childNodes = [];
    for (const k of kids) if (k === null || k === undefined || k === false) throw new Error('replaceChildren was given ' + k);
    this.append(...kids);
  }
  replaceWith(n) { const p = this.parent; if (!p) return; const i = p.childNodes.indexOf(this); p.childNodes[i] = n; n.parent = p; this.parent = null; }
  remove() { const p = this.parent; if (!p) return; p.childNodes = p.childNodes.filter((c) => c !== this); this.parent = null; }
  focus() {}
  select() {}
  scrollIntoView() {}
  setSelectionRange() {}
  all(sel) { return this.querySelectorAll(sel); }
  descendants() { const out = []; const walk = (e) => { for (const c of e.childNodes) if (c.nodeType === 1) { out.push(c); walk(c); } }; walk(this); return out; }
  matchesSimple(s) {
    const m = /^([a-z0-9]*)((?:[.#][\w-]+|\[[\w-]+(?:="[^"]*")?\])*)$/i.exec(s);
    if (!m) throw new Error('selector not supported: ' + s);
    if (m[1] && this.tagName !== m[1].toLowerCase()) return false;
    for (const part of m[2].match(/[.#][\w-]+|\[[^\]]+\]/g) || []) {
      if (part[0] === '.') { if (!this.classList.contains(part.slice(1))) return false; }
      else if (part[0] === '#') { if (this.attrs.id !== part.slice(1)) return false; }
      else { const a = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(part); if (!(a[1] in this.attrs) || (a[2] !== undefined && this.attrs[a[1]] !== a[2])) return false; }
    }
    return true;
  }
  matches(sel) {
    return sel.split(',').some((s) => {
      const parts = s.trim().replace(/^:scope\s*>\s*/, '').split(/\s+/);
      if (!this.matchesSimple(parts[parts.length - 1])) return false;
      let e = this.parent;
      for (let i = parts.length - 2; i >= 0; i--) { while (e && !e.matchesSimple(parts[i])) e = e.parent; if (!e) return false; e = e.parent; }
      return true;
    });
  }
  querySelectorAll(sel) {
    if (sel.startsWith(':scope >')) return this.children.filter((c) => c.matches(sel));
    return this.descendants().filter((c) => c.matches(sel));
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { let e = this; while (e && !e.matches(sel)) e = e.parent; return e; }
  async dispatch(type, extra = {}) {
    const ev = { type, target: this, currentTarget: this, button: 0, key: '', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
    // a handler may wait for a dialog that only the next step of the test answers, so it is not waited for without end
    for (const f of this.listeners[type] || []) {
      const run = Promise.resolve(f(ev));
      run.catch((e) => this.doc.errors.push(e));
      await Promise.race([run, new Promise((r) => setTimeout(r, 200))]);
    }
  }
  async click() {
    if (this.disabled) throw new Error('clicked a disabled ' + this.tagName + ': ' + this.textContent);
    if (this.tagName === 'input' && this.attrs.type === 'checkbox') { this.checked = !this.checked; return this.dispatch('change'); }
    await this.dispatch('click');
    if (this.tagName === 'button' && (this.attrs.type || 'submit') === 'submit') { const form = this.closest('form'); if (form) await form.dispatch('submit'); }
    return undefined;
  }
  async type(v) { this.value = v; await this.dispatch('input'); }
  async choose(v) { this.value = v; await this.dispatch('change'); }
}

// Runs the page. base: the server's address; origin: what the server expects in Origin.
function makePage({ base, origin, url = '/editor/' }) {
  const doc = { listeners: {}, visibilityState: 'visible', title: '', errors: [] };
  doc.body = new El('body', doc);
  const app = new El('div', doc);
  app.setAttribute('id', 'app');
  doc.body.append(app);
  Object.assign(doc, {
    createElement: (t) => new El(t, doc), createTextNode: (t) => new Text(t),
    getElementById: (id) => doc.body.querySelector('#' + id),
    querySelector: (s) => doc.body.querySelector(s), querySelectorAll: (s) => doc.body.querySelectorAll(s),
    addEventListener: (t, f) => { (doc.listeners[t] ||= []).push(f); },
  });
  const location = {};
  const setLoc = (u) => { const x = new URL(u, 'http://page'); location.pathname = x.pathname; location.search = x.search; };
  setLoc(url);
  const history = { state: null, pushState(s, t, u) { this.state = s; setLoc(u); }, replaceState(s, t, u) { this.state = s; setLoc(u); }, go() {} };
  const store = new Map();
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const timers = new Set();
  const page = { doc, app, location, store, cookie: '', pending: 0, requests: [] };
  const fetchIn = async (p, opt = {}) => {
    const headers = { ...opt.headers };
    if (opt.method !== 'GET') headers.Origin = origin;
    if (page.cookie) headers.Cookie = page.cookie;
    page.pending++;
    try {
      const res = await fetch(base + p, { method: opt.method, headers, body: opt.body });
      const sc = res.headers.get('set-cookie');
      if (sc && sc.startsWith('amc_session=') && !sc.startsWith('amc_session=;')) page.cookie = sc.split(';')[0];
      page.requests.push(`${opt.method} ${p} ${res.status}`);
      const text = await res.text();
      return { status: res.status, json: async () => JSON.parse(text) };
    } finally { page.pending--; }
  };
  const win = {
    document: doc, location, history, localStorage, fetch: fetchIn, URL, URLSearchParams, Intl, console,
    setTimeout: (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); return t; },
    clearTimeout: (t) => { clearTimeout(t); timers.delete(t); },
    addEventListener() {}, scrollTo() {},
  };
  win.window = win; win.self = win;
  vm.createContext(win);
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  for (const m of html.matchAll(/<script src="\/editor\/([\w.-]+)"><\/script>/g)) vm.runInContext(fs.readFileSync(path.join(WEB, m[1]), 'utf8'), win, { filename: m[1] });
  Object.assign(page, {
    win, AMC: win.AMC, errors: doc.errors,
    close: () => { for (const t of timers) clearTimeout(t); timers.clear(); },
    text: () => doc.body.textContent,
    $$: (s) => doc.body.querySelectorAll(s),
    // the first element of a kind holding this text
    find(sel, text) {
      const hit = doc.body.querySelectorAll(sel).filter((e) => (text instanceof RegExp ? text.test(e.textContent) : e.textContent === text));
      if (!hit.length) throw new Error(`no ${sel} with "${text}". Page: ${doc.body.textContent.slice(0, 1500)}`);
      return hit[hit.length - 1];
    },
    // the input inside the label that starts with this text
    field(label) {
      const l = doc.body.querySelectorAll('label').filter((e) => e.textContent.startsWith(label)).pop();
      if (!l) throw new Error('no field ' + label);
      return l.querySelector('input,select,textarea') || doc.getElementById(l.attrs.for);
    },
    async waitFor(fn, what = 'condition', ms = 60000) {
      const end = Date.now() + ms;
      for (;;) {
        if (fn()) return;
        if (Date.now() > end) throw new Error('timed out waiting for ' + what + '. Page: ' + doc.body.textContent.slice(0, 2000));
        await new Promise((r) => setTimeout(r, 20));
      }
    },
  });
  return page;
}

module.exports = { makePage, El };
