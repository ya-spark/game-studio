"use strict";
(function () {
  // ---------- helpers ----------
  const API = "/editor/api";
  const $app = document.getElementById("app");
  const L = {
    prompt: 300, explanation: 250,
    mcq: { min: 2, max: 4, opt: 150 },
    series: { min: 3, max: 8, step: 80 },
    pairs: { min: 3, max: 6, side: 60 },
    category: { cmin: 2, cmax: 4, cname: 30, imin: 3, imax: 12, item: 80 },
    word: { min: 3, max: 14, hint: 100, pool: 20 },
    numeric: { unit: 20 },
    cloze: { gmin: 1, gmax: 3, fmin: 1, fmax: 6, form: 20, text: 200 },
  };
  const TYPES = ["mcq", "numeric", "series", "pairs", "category", "word", "cloze"];
  const TYPE_SHORT = { mcq: "Choice", numeric: "Number", series: "Order", pairs: "Pairs", category: "Sort", word: "Word", cloze: "Gaps" };
  const TYPE_NAMES = { mcq: "Multiple choice", numeric: "Number answer", series: "Put in order", pairs: "Match pairs", category: "Sort into groups", word: "Word", cloze: "Fill the gaps" };

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "value") el.value = v;
      else if (k === "checked" || k === "disabled" || k === "selected") el[k] = !!v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k.startsWith("_") ? undefined : v)));
  const cut = (s, n) => { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
  const yearName = (y) => (Number(y) === 0 ? "Foundation" : "Year " + y);
  const subjName = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const aedt = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    return new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(d);
  };
  const aedtDay = (iso) => (iso ? new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)) : "");

  let uidn = 0;
  const uid = () => "u" + ++uidn;

  const S = {
    csrf: "", user: "", view: "login", loc: "", idx: 0, navSeq: 0, listSeq: 0, ignorePops: 0, prompting: false, err: "", restored: null, lesson: null, lval: { state: "idle", errors: [], warnings: [] }, lvalSeq: 0, lvalTimer: null, lopen: null, lraw: null, hpage: 0, hshow: "",
    topics: {}, packs: [], filters: { subject: "", year: "", strand: "", outcome: "", topic: "", q: "" }, allPacks: null,
    pack: null, items: [], orig: [], open: null,
    val: { state: "idle", errors: [], warnings: [] }, valSeq: 0, valTimer: null,
    issuesOpen: false,
  };

  async function api(method, path, body) {
    const opt = { method, headers: {}, credentials: "same-origin" };
    if (method !== "GET") { opt.headers["Content-Type"] = "application/json"; opt.headers["X-CSRF"] = S.csrf; }
    if (body !== undefined || method !== "GET" && method !== "DELETE") opt.body = JSON.stringify(body === undefined ? {} : body);
    if (method === "DELETE") delete opt.headers["Content-Type"];
    let res;
    try { res = await fetch(API + path, opt); } catch (e) { return { status: 0, data: { error: "Cannot reach the server." } }; }
    let data = null;
    if (res.status !== 204) { try { data = await res.json(); } catch (e) { data = null; } }
    if (res.status === 401 && S.view !== "login") { S.view = "login"; S.csrf = ""; render(); }
    return { status: res.status, data: data || {} };
  }

  // ---------- login ----------
  function viewLogin(msg) {
    const err = h("p", { class: "msg hidden", role: "alert" });
    const user = h("input", { name: "user", autocomplete: "username", required: true, autocapitalize: "none" });
    const pw = h("input", { name: "password", type: "password", autocomplete: "current-password", required: true });
    const btn = h("button", { class: "btn primary", type: "submit" }, "Sign in");
    const form = h("form", { class: "card", onsubmit: async (e) => {
      e.preventDefault();
      btn.disabled = true; err.classList.add("hidden");
      const r = await api("POST", "/session", { user: user.value, password: pw.value });
      btn.disabled = false;
      if (r.status === 200) { S.csrf = r.data.csrf; S.user = r.data.user; await start(); return; }
      pw.value = "";
      err.textContent = r.data.error || "That did not work.";
      err.classList.remove("hidden");
    } },
      h("h1", {}, "Content editor"),
      h("p", { class: "sub" }, "Sign in to edit the learning content."),
      h("label", { class: "field" }, "User name", user),
      h("label", { class: "field" }, "Password", pw),
      err, btn);
    if (msg) { err.textContent = msg; err.classList.remove("hidden"); }
    return h("div", { class: "login" }, form);
  }

  // ---------- drafts: unsaved edits are kept in this browser, per user and pack ----------
  // (refresh, closed tab and an expired session do not lose them; cleared on save, discard or "Leave")
  const draftKey = (kind, id) => "amc.draft.v1." + S.user + "." + kind + "." + id;
  function draftGet(kind, id) {
    try { const t = localStorage.getItem(draftKey(kind, id)); const d = t ? JSON.parse(t) : null; return d && typeof d === "object" ? d : null; } catch (e) { return null; }
  }
  function draftPut(kind, id, data) {
    try { localStorage.setItem(draftKey(kind, id), JSON.stringify({ ...data, at: new Date().toISOString() })); } catch (e) { /* storage blocked or full: drafts are a convenience */ }
  }
  function draftDrop(kind, id) { try { localStorage.removeItem(draftKey(kind, id)); } catch (e) { /* nothing */ } }
  let draftTimer = null;
  function draftNow() {
    clearTimeout(draftTimer);
    if (!S.pack || !S.csrf) return;
    if (S.items.length) { if (qDirty()) draftPut("q", S.pack.id, { base: S.pack.base, items: strip(S.items) }); else draftDrop("q", S.pack.id); }
    if (S.lesson && S.lesson.id === S.pack.id) { if (lDirty()) draftPut("l", S.pack.id, { base: S.lesson.base, lesson: strip(S.lesson.cur) }); else draftDrop("l", S.pack.id); }
  }
  const draftSoon = () => { clearTimeout(draftTimer); draftTimer = setTimeout(draftNow, 400); };
  window.addEventListener("pagehide", draftNow);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") draftNow(); });

  // ---------- shell ----------
  function topbar(extra) {
    return h("header", { class: "top" },
      h("h1", {}, h("span", { class: "full" }, "Content editor"), h("span", { class: "short" }, "Editor")),
      extra,
      h("span", { class: "who" }, S.user),
      link("/editor/history", "btn small" + (S.view === "history" ? " cur" : ""), "History"),
      link(listUrl(), "btn small" + (S.view === "list" ? " cur" : ""), "Packs"),
      h("button", { class: "btn small", onclick: signOut }, "Sign out"));
  }
  async function signOut() {
    if (!(await leaveOK())) return;
    await api("DELETE", "/session");
    S.csrf = ""; S.view = "login"; S.pack = null;
    setUrl("/editor/", true); S.loc = "/editor/";
    render();
  }
  // One leave prompt at a time: while one is open a second request counts as "stay".
  // target: the address we are going to. Moving between the tabs of the pack that is open loses nothing.
  async function leaveOK(target) {
    if (!(S.pack && isDirty())) return true;
    if (target) { const m = PACK_PATH.exec(target.split("?")[0]); if (m && m[1] === S.pack.id) return true; }
    if (S.prompting) return false;
    S.prompting = true;
    try {
      const ok = await confirmBox("You have unsaved changes", "Leave and lose them?", "Leave");
      if (ok) { draftDrop("q", S.pack.id); draftDrop("l", S.pack.id); }   // leaving on purpose: the saved copy goes too
      return ok;
    } finally { S.prompting = false; }
  }

  // ---------- routing: every view has its own address under /editor/ (history API; the server serves this page for them)
  //   /editor/                 the pack list (filters in the query: ?subject=&year=&strand=&outcome=&topic=&q=)
  //   /editor/packs/<id>       one pack
  //   /editor/history          the last edits
  // Sign-in does not redirect: it shows at the same address and, once signed in, the same view opens.
  const PACK_PATH = /^\/editor\/packs\/([A-Za-z0-9._-]{1,80})(\/lesson)?\/?$/;
  const stateIdx = () => (history.state && Number.isInteger(history.state.i) ? history.state.i : 0);
  // push or replace an address; every entry carries its position so a cancelled back/forward can be undone with history.go
  function setUrl(url, replace) {
    if (replace) history.replaceState({ i: S.idx }, "", url);
    else history.pushState({ i: ++S.idx }, "", url);
  }
  const here = () => location.pathname + location.search;
  function link(href, cls, text) {
    return h("a", { href, class: cls, onclick: (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); nav(href);
    } }, text);
  }
  function listUrl() {
    const qs = new URLSearchParams();
    for (const k of ["subject", "year", "strand", "outcome", "topic", "q"]) if (S.filters[k] !== "") qs.set(k, S.filters[k]);
    const t = qs.toString();
    return "/editor/" + (t ? "?" + t : "");
  }
  async function nav(url, replace) {
    if (!(await leaveOK(url))) return;
    if (url !== here()) setUrl(url, replace);
    await showRoute();
  }
  // opens the view the address bar names (signed in). A late answer of an earlier call never overwrites a newer view.
  async function showRoute() {
    clearTimeout(S.valTimer); S.valSeq++;
    const seq = ++S.navSeq;
    S.idx = stateIdx();
    const path = location.pathname;
    const m = PACK_PATH.exec(path);
    if (m) {
      S.loc = here();
      const tab = m[2] ? "lesson" : "pack";
      if (S.pack && S.pack.id === m[1] && S.view !== "error" && S.view !== "notfound") { await showTab(tab, seq); return; }
      await openPack(m[1], seq, tab);
      return;
    }
    S.pack = null; S.lesson = null;
    if (path === "/editor/" || path === "/editor") {
      const q = new URLSearchParams(location.search);
      for (const k of ["subject", "year", "strand", "outcome", "topic", "q"]) S.filters[k] = q.get(k) || "";
      S.view = "list"; document.title = "Packs · Content editor";
      await loadPacks();
    } else if (/^\/editor\/history\/?$/.test(path)) {
      const q = new URLSearchParams(location.search);
      S.hshow = q.get("show") === "unpublished" ? "unpublished" : "";
      S.hpage = Math.max(0, Math.min(90, parseInt(q.get("page") || "1", 10) - 1 || 0));
      S.view = "history"; document.title = "History · Content editor";
      await loadHistory();
    } else {
      S.view = "notfound"; document.title = "Not found · Content editor";
    }
    if (seq !== S.navSeq) return;
    S.loc = here();
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener("popstate", async () => {
    if (S.ignorePops > 0) { S.ignorePops--; return; }
    if (!S.csrf) { S.loc = here(); S.idx = stateIdx(); return; }
    if (!(await leaveOK(here()))) {
      const d = S.idx - stateIdx();
      if (d) { S.ignorePops++; history.go(d); }
      return;
    }
    await showRoute();
  });
  function viewNotFound() {
    return h("div", {}, topbar(), h("main", { class: "wrap" }, h("div", { class: "head" }, h("h2", {}, "Page not found")),
      h("p", {}, "There is no such page in the editor. ", link(listUrl(), "", "Go to the packs"), ".")));
  }
  function viewError() {
    return h("div", {}, topbar(), h("main", { class: "wrap" }, h("div", { class: "head" }, h("h2", {}, "Could not open this page")),
      h("p", { class: "msg", role: "alert" }, S.err), h("p", {}, h("button", { class: "btn", onclick: () => nav(here()) }, "Try again"), " ", link(listUrl(), "btn", "Packs"))));
  }

  // ---------- modal ----------
  function modal(content) {
    const prev = document.activeElement;
    const scrim = h("div", { class: "scrim", role: "dialog", "aria-modal": "true" }, h("div", { class: "modal" }, content));
    const close = () => { scrim.remove(); if (prev && prev.focus) prev.focus(); };
    scrim.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    document.body.append(scrim);
    const f = scrim.querySelector("textarea,input,button.primary,button");
    if (f) f.focus();
    return close;
  }
  function confirmBox(title, text, okLabel) {
    return new Promise((resolve) => {
      let close;
      const done = (v) => { close(); resolve(v); };
      close = modal([h("h2", {}, title), h("p", {}, text),
        h("div", { class: "btns" }, h("button", { class: "btn", onclick: () => done(false) }, "Cancel"), h("button", { class: "btn primary", onclick: () => done(true) }, okLabel || "OK"))]);
    });
  }

  // ---------- pack list ----------
  async function loadTopics() {
    const r = await api("GET", "/topics");
    if (r.status === 200) S.topics = r.data;
  }
  async function loadPacks() {
    const f = S.filters;
    const qs = new URLSearchParams();
    for (const k of ["subject", "year", "strand", "outcome", "topic", "q"]) if (f[k] !== "") qs.set(k, f[k]);
    const seq = ++S.listSeq;
    if (!S.allPacks) { const a = await api("GET", "/packs"); if (a.status === 200 && Array.isArray(a.data)) S.allPacks = a.data; }
    const r = await api("GET", "/packs?" + qs);
    if (seq !== S.listSeq) return;
    if (r.status === 200) S.packs = Array.isArray(r.data) ? r.data : [];
  }
  // An activity (one game on one activity) needs at least 20 qualifying questions (FORMAT-CONSTRAINTS section 8).
  const MIN_POOL = 20;
  function countEl(n) {
    return n < MIN_POOL
      ? h("span", { class: "low", title: "Under " + MIN_POOL + " questions: a game needs at least " + MIN_POOL + " qualifying questions to offer this activity" }, n + " items \u00b7 under " + MIN_POOL)
      : h("span", {}, n + " items");
  }
  // Size of an item by FORMAT-CONSTRAINTS: answer size A1 to A4 (section 3), question size Q1 to Q3 (section 4).
  function answerTexts(it) {
    if (it.type === "mcq") return it.options || [];
    if (it.type === "series") return it.steps || [];
    if (it.type === "pairs") return (it.pairs || []).flatMap((x) => [x.left, x.right]);
    if (it.type === "category") return (it.items || []).map((x) => x.text);
    if (it.type === "numeric") return [String(it.answer == null ? "" : it.answer)];
    return [];
  }
  function sizeOf(it) {
    const len = (x) => [...String(x == null ? "" : x)].length;
    const q = len(it.prompt != null ? it.prompt : it.text);
    const a = Math.max(0, ...answerTexts(it).map(len));
    return { A: a <= 5 ? 1 : a <= 12 ? 2 : a <= 30 ? 3 : 4, Q: q <= 40 ? 1 : q <= 150 ? 2 : 3 };
  }
  function topicName(subject, year, topic, fallback) {
    const list = (S.topics[subject] || {})[String(year)] || [];
    const t = list.find((x) => x.id === topic);
    return t ? t.name : (fallback || topic);
  }
  function viewList() {
    const f = S.filters;
    const yearsFor = () => {
      const set = new Set();
      for (const s of Object.keys(S.topics)) if (!f.subject || f.subject === s) for (const y of Object.keys(S.topics[s])) set.add(Number(y));
      return [...set].sort((a, b) => a - b);
    };
    const topicsFor = () => {
      const out = [];
      for (const s of Object.keys(S.topics)) {
        if (f.subject && f.subject !== s) continue;
        for (const y of Object.keys(S.topics[s])) {
          if (f.year !== "" && String(f.year) !== y) continue;
          for (const t of S.topics[s][y]) if (!out.find((o) => o.id === t.id)) out.push(t);
        }
      }
      return out;
    };
    // Strand and Outcome options come from the packs of the chosen Subject and Year (and Strand, for Outcome).
    const scope = (p) => (!f.subject || p.subject === f.subject) && (f.year === "" || String(p.year) === String(f.year));
    const strandsFor = () => [...new Set((S.allPacks || []).filter((p) => scope(p) && p.strand).map((p) => p.strand))].sort();
    const outcomesFor = () => [...new Set((S.allPacks || []).filter((p) => scope(p) && p.outcome && (!f.strand || p.strand === f.strand)).map((p) => p.outcome))].sort();
    const anyFilter = () => ["subject", "year", "strand", "outcome", "topic", "q"].some((k) => f[k] !== "");
    const refresh = async () => { setUrl(listUrl(), true); S.loc = here(); await loadPacks(); if (S.view === "list") render(); };
    const sel = (label, key, opts) => h("label", {}, label,
      h("select", { onchange: (e) => { f[key] = e.target.value; if (key === "subject") { f.year = ""; f.topic = ""; f.strand = ""; f.outcome = ""; } if (key === "year") { f.topic = ""; f.strand = ""; f.outcome = ""; } if (key === "strand") f.outcome = ""; refresh(); } },
        h("option", { value: "" }, "All"), opts.map(([v, t]) => h("option", { value: v, selected: String(f[key]) === String(v) }, t))));
    let timer;
    const q = h("input", { type: "search", value: f.q, placeholder: "Search titles", oninput: (e) => { f.q = e.target.value; clearTimeout(timer); timer = setTimeout(async () => { setUrl(listUrl(), true); S.loc = here(); await loadPacks(); if (S.view !== "list") return; const pos = q.selectionStart; render(); const nq = document.querySelector("#q"); if (nq) { nq.focus(); nq.setSelectionRange(pos, pos); } }, 250); } });
    q.id = "q";
    const rows = S.packs.map((p) => h("tr", { class: "row", tabindex: "0", onclick: (e) => { if (!e.target.closest("a")) nav("/editor/packs/" + encodeURIComponent(p.id)); }, onkeydown: (e) => { if (e.key === "Enter" && e.target === e.currentTarget) nav("/editor/packs/" + encodeURIComponent(p.id)); } },
      h("td", { class: "t" }, link("/editor/packs/" + encodeURIComponent(p.id), "rowlink", p.title), p.staged ? h("span", { class: "tag staged" }, "Staged, not live") : null, p.lesson ? h("span", { class: "tag" }, "lesson") : null),
      h("td", { class: "m" }, subjName(p.subject) + " \u00b7 " + yearName(p.year) + (p.strand ? " \u00b7 " + p.strand + " \u00b7 " + p.outcome : "") + " \u00b7 ", countEl(p.items)),
      h("td", { class: "o" }, subjName(p.subject)),
      h("td", { class: "o" }, yearName(p.year)),
      h("td", { class: "o" }, p.strand || "\u2013"),
      h("td", { class: "o" }, p.outcome || "\u2013"),
      h("td", { class: "o" }, topicName(p.subject, p.year, p.topic, p.activity)),
      h("td", { class: "num o" }, countEl(p.items)),
      h("td", { class: "o" }, aedtDay(p.editedAt))));
    return h("div", {}, topbar(), h("main", { class: "wrap" },
      h("div", { class: "filters" },
        sel("Subject", "subject", Object.keys(S.topics).sort().reverse().map((s) => [s, subjName(s)])),
        sel("Year", "year", yearsFor().map((y) => [y, yearName(y)])),
        sel("Strand", "strand", strandsFor().map((x) => [x, x])),
        sel("Outcome", "outcome", outcomesFor().map((x) => [x, x])),
        sel("Activity", "topic", topicsFor().map((t) => [t.id, t.name])),
        h("label", {}, "Title", q)),
      h("p", { class: "count" }, S.packs.length + " packs ", anyFilter() ? h("button", { class: "btn small", id: "reset", onclick: () => { for (const k of Object.keys(f)) f[k] = ""; refresh(); } }, "Reset filters") : null),
      h("table", { class: "packs" },
        h("thead", {}, h("tr", {}, ["Title", "Subject", "Year", "Strand", "Outcome", "Activity", "Items", "Last edited"].map((x) => h("th", {}, x)))),
        h("tbody", {}, rows.length ? rows : h("tr", {}, h("td", {}, "No packs match.")))),
    ));
  }

  // ---------- pack view ----------
  async function openPack(id, seq, tab) {
    if (seq === undefined) seq = ++S.navSeq;
    const r = await api("GET", "/packs/" + id);
    if (seq !== S.navSeq) return;
    if (r.status === 401) return;
    if (r.status !== 200) {
      S.pack = null; S.lesson = null;
      if (r.status === 404) { S.view = "notfound"; document.title = "Not found · Content editor"; }
      else { S.view = "error"; S.err = r.data.error || "Cannot open that pack."; document.title = "Error · Content editor"; }
      render();
      return;
    }
    if (!S.pack || S.pack.id !== id) S.lesson = null;
    loadDoc(r.data);
    S.view = "pack";
    document.title = r.data.title + " · Content editor";
    if (tab === "lesson") { await showTab("lesson", seq); return; }
    render();
    window.scrollTo(0, 0);
    validateSoon(0);
  }
  // switches between the Questions and the Lesson tab of the open pack; both keep their edits
  async function showTab(tab, seq) {
    if (tab === "lesson") {
      if (!S.pack.lesson) { S.view = "notfound"; document.title = "Not found · Content editor"; render(); return; }
      if (!S.lesson || S.lesson.id !== S.pack.id) {
        const r = await api("GET", "/packs/" + S.pack.id + "/lesson");
        if (seq !== S.navSeq) return;
        if (r.status === 401) return;
        if (r.status !== 200) { S.view = r.status === 404 ? "notfound" : "error"; S.err = r.data.error || "Cannot open the lesson."; render(); return; }
        loadLesson(S.pack.id, r.data);
      }
      S.view = "lesson"; document.title = "Lesson: " + S.pack.title + " · Content editor";
      render(); window.scrollTo(0, 0);
      validateLessonSoon(0);
      return;
    }
    S.view = "pack"; document.title = S.pack.title + " · Content editor";
    render(); window.scrollTo(0, 0);
    if (S.val.state === "idle") validateSoon(0);
  }
  function loadDoc(doc) {
    S.pack = doc;
    S.orig = clone(doc.items);
    S.items = clone(doc.items).map((it) => { it._uid = uid(); return it; });
    S.open = null;
    S.val = { state: "idle", errors: [], warnings: [] };
    S.issuesOpen = false;
    S.restored = null;
    // unsaved edits kept in this browser (refresh, closed tab, expired session)
    const d = draftGet("q", doc.id);
    if (d && Array.isArray(d.items) && d.items.length && d.items.every((x) => x && typeof x === "object" && TYPES.includes(x.type)) && JSON.stringify(d.items) !== JSON.stringify(S.orig)) {
      try {
        const items = clone(d.items).map((it) => { it._uid = uid(); return it; });
        S.items = items;
        S.restored = { at: d.at, stale: d.base !== doc.base };
      } catch (e) { S.items = clone(doc.items).map((it) => { it._uid = uid(); return it; }); S.restored = null; }
    } else if (d) draftDrop("q", doc.id);
  }
  const qDirty = () => JSON.stringify(strip(S.items)) !== JSON.stringify(S.orig);
  const isDirty = () => qDirty() || lDirty();
  const textOf = (it) => (it.type === "word" ? "Word: " + (it.answer || "") : it.type === "cloze" ? it.text || "" : it.prompt || "");

  function rungOf(pos, n) {
    if (n <= 20) return pos <= 6 ? 0 : pos <= 13 ? 1 : 2;
    const a = Math.floor(n / 3), b = Math.floor((2 * n) / 3);
    return pos <= a ? 0 : pos <= b ? 1 : 2;
  }
  function rungMoves() {
    const on = S.orig.length, nn = S.items.length;
    const origPos = new Map(S.orig.map((it, i) => [it.id, i + 1]));
    let moved = 0;
    S.items.forEach((it, i) => {
      if (!it.id) return;
      if (rungOf(origPos.get(it.id), on) !== rungOf(i + 1, nn)) moved++;
    });
    return moved;
  }
  function changedPrompts() {
    const orig = new Map(S.orig.map((it) => [it.id, it]));
    let n = 0;
    for (const it of S.items) {
      const o = it.id && orig.get(it.id);
      if (o && textOf(o) !== textOf(it)) n++;
    }
    return n;
  }
  function itemState(it) {
    if (!it.id) return "new";
    const o = S.orig.find((x) => x.id === it.id);
    return o && JSON.stringify(strip(it)) !== JSON.stringify(o) ? "chg" : "";
  }

  const VAL = () => (S.view === "lesson" ? S.lval : S.val);
  function issuesFor(i) { return S.val.errors.filter((e) => e.item === i + 1).length; }

  function chipsKids() {
    const counts = {};
    S.items.forEach((it) => (counts[it.type] = (counts[it.type] || 0) + 1));
    const dl = AMCDifficulty.lines(S.items);
    const diffs = S.items.some((it) => it.type === "mcq" || it.type === "numeric")
      ? dl.map((x) => h("span", { class: "chip" + (x.short ? " short" : ""), title: "Short answer questions in this difficulty (mcq and numeric at constraint set 1). A game needs at least " + AMCDifficulty.TARGET + " of each." }, x.word + ": " + x.mcq + " mcq, " + x.numeric + " numeric"))
      : [];
    return [h("span", { class: "chip" }, S.items.length + " items"), Object.keys(counts).map((t) => h("span", { class: "chip t-" + t }, TYPE_NAMES[t] + ": " + counts[t])), diffs];
  }
  function bannerKids() {
    const dirty = qDirty();
    const nerr = S.val.errors.length;
    let stateEl;
    if (S.val.state === "checking") stateEl = h("span", { class: "state" }, "Checking\u2026");
    else if (nerr) stateEl = h("span", { class: "state err" }, nerr + (nerr === 1 ? " error" : " errors") + ": fix before saving");
    else if (S.val.state === "idle" && dirty) stateEl = h("span", { class: "state" }, "Not checked yet");
    else stateEl = h("span", { class: "state ok" }, "No errors");
    const moved = rungMoves(), cp = changedPrompts();
    const saveBtn = h("button", { class: "btn primary", id: "save", disabled: !dirty || nerr > 0 || S.val.state === "checking", onclick: openSave }, "Save");
    const discard = h("button", { class: "btn", disabled: !dirty, onclick: async () => { if (await confirmBox("Discard changes?", "Your edits to this pack will be lost.", "Discard")) { S.items = clone(S.orig).map((it) => { it._uid = uid(); return it; }); S.open = null; S.restored = null; draftDrop("q", S.pack.id); validateSoon(0); render(); } } }, "Discard changes");
    const banner = h("div", { class: "banner" },
      dirty ? h("span", { class: "state dirty" }, "Unsaved changes") : h("span", { class: "state" }, "No changes"),
      stateEl, h("span", { class: "grow" }), discard, saveBtn);
    const notes = [];
    if (S.restored && dirty) notes.push(h("p", { class: "msg warn", id: "restored" }, "Restored unsaved edits from " + aedt(S.restored.at) + ". ",
      S.restored.stale ? "The pack was saved by someone since; saving may ask you to reload. " : "",
      h("button", { class: "linkbtn", type: "button", onclick: () => discard.click() }, "Discard them")));
    if (moved) notes.push(h("p", { class: "msg warn" }, moved + (moved === 1 ? " item falls" : " items fall") + " in a different rung of the trail now. Items are cut into rungs by their position, easiest first."));
    if (cp) notes.push(h("p", { class: "msg warn" }, cp + (cp === 1 ? " prompt was" : " prompts were") + " changed. A changed prompt may count as a new item for learners' history."));
    return [banner, notes];
  }
  function packTabs() {
    const p = S.pack;
    if (!p.lesson) return null;
    const base = "/editor/packs/" + encodeURIComponent(p.id);
    return h("nav", { class: "tabs", "aria-label": "Pack parts" },
      link(base, "tab" + (S.view === "pack" ? " cur" : ""), "Questions" + (qDirty() ? " \u2022" : "")),
      link(base + "/lesson", "tab" + (S.view === "lesson" ? " cur" : ""), "Lesson" + (lDirty() ? " \u2022" : "")));
  }
  function viewPack() {
    const p = S.pack;
    const list = h("ol", { class: "items", id: "items" }, S.items.map((it, i) => itemRow(it, i)));
    return h("div", {}, topbar(), h("main", { class: "wrap" },
      h("div", { class: "head" }, h("h2", {}, p.title), h("span", { class: "meta" }, subjName(p.subject) + " \u00b7 " + yearName(p.year) + (p.strand ? " \u00b7 Strand: " + p.strand + " \u00b7 Outcome: " + p.outcome : "") + " \u00b7 Activity: " + topicName(p.subject, p.year, p.topic, p.activity) + " \u00b7 " + p.id + (p.lesson ? " \u00b7 has a lesson" : ""))),
      packTabs(),
      h("div", { class: "chips", id: "chips" }, chipsKids()),
      h("div", { id: "banner-area" }, bannerKids()),
      h("div", { class: "layout" },
        h("div", {}, h("div", { class: "panel" }, list),
          h("div", { class: "bottombar" },
            addMenu(),
            h("button", { class: "btn", onclick: sortByDifficulty }, "Sort by difficulty"))),
        h("aside", { class: "panel issues side", id: "side-issues", "aria-label": "Checker messages" }, issuePanel())),
      h("div", { id: "mob" }, mobileIssues())));
  }

  function issueList(arr, cls) {
    return h("ul", {}, arr.map((e) => h("li", { class: cls }, h("button", { onclick: () => jump(e.item) },
      h("span", { class: "where" }, (e.item ? (S.view === "lesson" ? "Section " : "Item ") + e.item : (S.view === "lesson" ? "Lesson" : "Pack")) + (e.field ? " · " + (e.field === "text" ? "prompt" : e.field) : "")), e.message))));
  }
  function issuePanel() {
    const v = VAL();
    return [h("h3", {}, "Checker"),
      v.state === "checking" ? h("p", { class: "count" }, "Checking…") : null,
      v.errors.length ? issueList(v.errors, "e") : (v.state === "ok" ? h("p", { class: "msg ok" }, "No errors.") : null),
      v.warnings.length ? [h("h3", {}, "Notes (do not block saving)"), issueList(v.warnings, "w")] : null];
  }
  function mobileIssues() {
    const v = VAL(), n = v.errors.length;
    const label = v.state === "checking" ? "Checking…" : n ? n + (n === 1 ? " error" : " errors") : "No errors" + (v.warnings.length ? " · " + v.warnings.length + " notes" : "");
    return h("div", { class: "mobile-issues" },
      S.issuesOpen ? h("div", { class: "sheet" }, issuePanel()) : null,
      h("button", { class: "btn small", style: "width:100%", onclick: () => { S.issuesOpen = !S.issuesOpen; render(); } }, (S.issuesOpen ? "Hide checker: " : "Checker: ") + label));
  }
  function jump(item) {
    if (!item) return;
    if (S.view === "lesson") {
      const sec = S.lesson.cur.sections[item - 1];
      S.lopen = sec ? sec._uid : null; S.issuesOpen = false; render();
      const el = document.querySelector('[data-uid="' + S.lopen + '"]');
      if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); }
      return;
    }
    S.open = S.items[item - 1] ? S.items[item - 1]._uid : null;
    S.issuesOpen = false;
    render();
    const el = document.querySelector('[data-uid="' + S.open + '"]');
    if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); }
  }

  function itemRow(it, i) {
    const isOpen = S.open === it._uid;
    return h("li", { class: "item" + (isOpen ? " open" : ""), "data-uid": it._uid }, lineEl(it, i), isOpen ? itemEditor(it, i) : null);
  }
  function sizeBadge(it) {
    const z = sizeOf(it), wide = z.A === 4 || z.Q === 3;
    return h("span", { class: "size" + (wide ? " wide" : ""), title: "Answer size A" + z.A + ", question size Q" + z.Q + (wide ? ": roomy; only games with a large layout can show it" : "") }, "A" + z.A + " Q" + z.Q + (wide ? " !" : ""));
  }
  function lineEl(it, i) {
    const isOpen = S.open === it._uid;
    const ne = issuesFor(i), st = itemState(it);
    const move = (d) => () => { const j = i + d; if (j < 0 || j >= S.items.length) return; const a = S.items; [a[i], a[j]] = [a[j], a[i]]; changed(true); };
    return (
      h("div", { class: "line" },
        h("span", { class: "no" }, i + 1),
        h("button", { class: "main", "aria-expanded": isOpen, onclick: () => { S.open = isOpen ? null : it._uid; render(); } },
          h("span", { class: "chip t-" + it.type }, h("span", { class: "full" }, TYPE_NAMES[it.type] || it.type), h("span", { class: "short" }, TYPE_SHORT[it.type] || it.type)),
          h("span", { class: "dif", title: "Difficulty" }, AMCDifficulty.word(it.difficulty)),
          sizeBadge(it),
          h("span", { class: "txt" }, cut(textOf(it), 80))),
        ne ? h("span", { class: "badge e" }, ne + (ne === 1 ? " error" : " errors")) : null,
        st === "new" ? h("span", { class: "badge new" }, "new") : st === "chg" ? h("span", { class: "badge chg" }, "edited") : null,
        h("span", { class: "acts" },
          h("button", { class: "btn small icon", "aria-label": "Move item " + (i + 1) + " up", disabled: i === 0, onclick: move(-1) }, "↑"),
          h("button", { class: "btn small icon", "aria-label": "Move item " + (i + 1) + " down", disabled: i === S.items.length - 1, onclick: move(1) }, "↓"),
          h("button", { class: "btn small icon danger", "aria-label": "Remove item " + (i + 1), onclick: async () => { if (await confirmBox("Remove this item?", cut(textOf(it), 120), "Remove")) { S.items.splice(i, 1); if (S.open === it._uid) S.open = null; changed(true); } } }, "×")))
    );
  }

  function addMenu() {
    const sel = h("select", { "aria-label": "Type of the new item", class: "inp", style: "width:auto;display:inline-block;margin:0" }, TYPES.map((t) => h("option", { value: t }, TYPE_NAMES[t])));
    return h("span", { style: "display:inline-flex;gap:6px" }, sel, h("button", { class: "btn", onclick: () => addItem(sel.value) }, "Add item"));
  }
  function blank(type) {
    const b = { type, difficulty: 1, topic: S.pack.topic, explanation: "", _uid: uid() };
    if (type === "mcq") Object.assign(b, { prompt: "", options: ["", ""], correct: 0 });
    if (type === "numeric") Object.assign(b, { prompt: "", answer: "", unit: "", expression: "" });
    if (type === "series") Object.assign(b, { prompt: "", steps: ["", "", ""] });
    if (type === "pairs") Object.assign(b, { prompt: "", pairs: [{ left: "", right: "" }, { left: "", right: "" }, { left: "", right: "" }] });
    if (type === "category") Object.assign(b, { prompt: "", categories: ["", ""], items: [{ text: "", category: "" }, { text: "", category: "" }, { text: "", category: "" }] });
    if (type === "word") Object.assign(b, { answer: "", hint: "", letters: "" });
    if (type === "cloze") Object.assign(b, { text: "", gaps: { 1: [""] } });
    return b;
  }
  function addItem(type) {
    const it = blank(type);
    S.items.push(it);
    S.open = it._uid;
    changed(true);
    const el = document.querySelector('[data-uid="' + it._uid + '"]');
    if (el) el.scrollIntoView({ block: "center" });
  }
  function sortByDifficulty() {
    const a = S.items.map((it, i) => [it, i]);
    a.sort((x, y) => (Number(x[0].difficulty) || 0) - (Number(y[0].difficulty) || 0) || x[1] - y[1]);
    S.items = a.map((x) => x[0]);
    changed(true);
  }

  // item changed: re-render the lines (keep focus when the editor is not rebuilt) and re-check
  function changed(rebuild) {
    draftSoon();
    if (S.view === "lesson") { lessonChanged(rebuild); return; }
    validateSoon(600);
    if (rebuild) { render(); return; }
    softUpdate();
  }
  function softUpdate() {
    // patch what shows state; the open editor is left alone so typing keeps its focus
    if (S.view !== "pack") return;
    const $ = (id) => document.getElementById(id);
    if (!$("chips")) return;
    $("chips").replaceChildren(...chipsKids().flat(Infinity));
    const tabs = document.querySelector("nav.tabs");
    if (tabs) tabs.replaceWith(packTabs());
    $("banner-area").replaceChildren(...bannerKids().flat(Infinity));
    $("side-issues").replaceChildren(...issuePanel().flat(Infinity).filter(Boolean));
    $("mob").replaceChildren(mobileIssues());
    S.items.forEach((it, i) => {
      const li = document.querySelector('[data-uid="' + it._uid + '"]');
      if (!li) return;
      const old = li.querySelector(":scope > .line");
      if (old) old.replaceWith(lineEl(it, i));
      const box = li.querySelector(".ed-errs");
      if (box) box.replaceChildren(...errsFor(i));
    });
  }
  const errsFor = (i) => S.val.errors.filter((e) => e.item === i + 1).map((e) => h("div", {}, e.message));

  // ---------- item editor ----------
  let fid = 0;
  function counter(el, max) {
    const c = h("span", { class: "ctr" });
    const upd = () => { const n = [...el.value].length; c.textContent = n + " of " + max; c.classList.toggle("bad", n > max); };
    el.addEventListener("input", upd); upd();
    return c;
  }
  function txt(it, key, label, max, opts) {
    opts = opts || {};
    const id = "f" + ++fid;
    const el = h(opts.area ? "textarea" : "input", { id, value: it[key] == null ? "" : it[key], oninput: (e) => { it[key] = e.target.value; changed(false); } });
    if (opts.area) el.rows = 3;
    return h("label", { class: "field", for: id }, label, max ? counter(el, max) : null, el, opts.hint ? h("p", { class: "hint" }, opts.hint) : null);
  }
  function listInput(arr, i, max, onchange, extra) {
    const id = "f" + ++fid;
    const el = h("input", { id, class: "inp", value: arr[i], "aria-label": extra || "Entry " + (i + 1), oninput: (e) => { arr[i] = e.target.value; onchange(); } });
    return { el, max };
  }

  function itemEditor(it, idx) {
    const kids = [];
    const diffId = "f" + ++fid;
    kids.push(h("div", { class: "row2" },
      h("label", { class: "field", for: diffId }, "Difficulty (1 easy, 2 medium, 3 hard)",
        h("select", { id: diffId, class: "inp", onchange: (e) => { it.difficulty = Number(e.target.value); changed(true); } }, [1, 2, 3, 4, 5].map((d) => h("option", { value: d, selected: Number(it.difficulty) === d }, d + (AMCDifficulty.word(d)[0] === "D" ? "" : " " + AMCDifficulty.word(d)))))),
      h("div", { class: "field" }, "Type", h("div", { style: "margin-top:10px" }, h("span", { class: "chip t-" + it.type }, TYPE_NAMES[it.type]), h("span", { class: "hint" }, " fixed once made")))));
    const T = it.type;
    if (T !== "word" && T !== "cloze") kids.push(txt(it, "prompt", "Prompt", L.prompt, { area: true }));
    if (T === "mcq") kids.push(mcqEditor(it));
    if (T === "numeric") kids.push(numericEditor(it));
    if (T === "series") kids.push(seriesEditor(it));
    if (T === "pairs") kids.push(pairsEditor(it));
    if (T === "category") kids.push(categoryEditor(it));
    if (T === "word") kids.push(wordEditor(it));
    if (T === "cloze") kids.push(clozeEditor(it));
    kids.push(txt(it, "explanation", "Explanation (shown after answering)", L.explanation, { area: true }));
    kids.push(h("div", { class: "ed-errs msg", role: "status" }, errsFor(idx)));
    return h("div", { class: "editor" }, kids);
  }

  function rowBtns(arr, i, min, rebuild) {
    return [
      h("button", { class: "btn small icon", type: "button", "aria-label": "Move up", disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; rebuild(); } }, "↑"),
      h("button", { class: "btn small icon", type: "button", "aria-label": "Move down", disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; rebuild(); } }, "↓"),
    ];
  }
  const countLine = (n, lo, hi, what) => h("span", { class: "ctr" + (n < lo || n > hi ? " bad" : "") }, n + " of " + hi + " " + what);

  function mcqEditor(it) {
    const multi = Array.isArray(it.correct);
    const rows = it.options.map((o, i) => {
      const id = "f" + ++fid;
      const mark = multi
        ? h("input", { type: "checkbox", "aria-label": "Option " + (i + 1) + " is correct", checked: it.correct.includes(i), onchange: (e) => { it.correct = e.target.checked ? [...it.correct, i].sort() : it.correct.filter((x) => x !== i); changed(false); } })
        : h("input", { type: "radio", name: "c" + it._uid, "aria-label": "Option " + (i + 1) + " is correct", checked: it.correct === i, onchange: () => { it.correct = i; changed(false); } });
      const inp = h("input", { id, class: "inp", value: o, "aria-label": "Option " + (i + 1), oninput: (e) => { it.options[i] = e.target.value; changed(false); } });
      return h("div", { class: "li" }, mark, inp,
        h("button", { class: "btn small icon", type: "button", "aria-label": "Remove option " + (i + 1), disabled: it.options.length <= L.mcq.min, onclick: () => { it.options.splice(i, 1); if (multi) it.correct = it.correct.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)); else if (it.correct === i) it.correct = 0; else if (it.correct > i) it.correct--; changed(true); } }, "×"));
    });
    return h("div", { class: "field" }, "Options (tick the correct one)", countLine(it.options.length, L.mcq.min, L.mcq.max, "options"),
      h("div", { class: "list" }, rows),
      h("button", { class: "btn small addrow", type: "button", disabled: it.options.length >= L.mcq.max, onclick: () => { it.options.push(""); changed(true); } }, "Add option"),
      h("p", { class: "hint" }, "Each option up to " + L.mcq.opt + " characters."));
  }

  function numericEditor(it) {
    const ansId = "f" + ++fid;
    const ans = h("input", { id: ansId, class: "inp", inputmode: "decimal", value: it.answer == null ? "" : it.answer, oninput: (e) => { const v = e.target.value.trim(); it.answer = v !== "" && isFinite(Number(v)) ? Number(v) : v; changed(false); } });
    return h("div", {},
      h("div", { class: "row2" },
        h("label", { class: "field", for: ansId }, "Answer (a number)", ans),
        txt(it, "unit", "Unit (optional)", L.numeric.unit)),
      h("div", { class: "row2" },
        txt(it, "expression", "Working (optional)", 0, { hint: "A sum like 3*2+1. It cannot use **, round() or //." }),
        txt(it, "tolerance", "Tolerance (optional)", 0, { hint: "How far off still counts as right." })));
  }

  function seriesEditor(it) {
    const rebuild = () => changed(true);
    const rows = it.steps.map((s, i) => h("div", { class: "li" },
      h("input", { class: "inp", value: s, "aria-label": "Step " + (i + 1), oninput: (e) => { it.steps[i] = e.target.value; changed(false); } }),
      rowBtns(it.steps, i, L.series.min, rebuild),
      h("button", { class: "btn small icon", type: "button", "aria-label": "Remove step " + (i + 1), disabled: it.steps.length <= L.series.min, onclick: () => { it.steps.splice(i, 1); rebuild(); } }, "×")));
    return h("div", { class: "field" }, "Steps in the right order", countLine(it.steps.length, L.series.min, L.series.max, "steps"),
      h("div", { class: "list" }, rows),
      h("button", { class: "btn small addrow", type: "button", disabled: it.steps.length >= L.series.max, onclick: () => { it.steps.push(""); rebuild(); } }, "Add step"),
      h("p", { class: "hint" }, "Each step up to " + L.series.step + " characters. The order here is the right answer; the game shuffles it."));
  }

  function pairsEditor(it) {
    const rebuild = () => changed(true);
    const rows = it.pairs.map((p, i) => h("div", { class: "li" },
      h("input", { class: "inp", value: p.left, "aria-label": "Left " + (i + 1), oninput: (e) => { p.left = e.target.value; changed(false); } }),
      h("span", {}, "="),
      h("input", { class: "inp", value: p.right, "aria-label": "Right " + (i + 1), oninput: (e) => { p.right = e.target.value; changed(false); } }),
      h("button", { class: "btn small icon", type: "button", "aria-label": "Remove pair " + (i + 1), disabled: it.pairs.length <= L.pairs.min, onclick: () => { it.pairs.splice(i, 1); rebuild(); } }, "×")));
    return h("div", { class: "field" }, "Pairs (left matches right)", countLine(it.pairs.length, L.pairs.min, L.pairs.max, "pairs"),
      h("div", { class: "list" }, rows),
      h("button", { class: "btn small addrow", type: "button", disabled: it.pairs.length >= L.pairs.max, onclick: () => { it.pairs.push({ left: "", right: "" }); rebuild(); } }, "Add pair"),
      h("p", { class: "hint" }, "Each side up to " + L.pairs.side + " characters. Right sides must all differ."));
  }

  function categoryEditor(it) {
    const rebuild = () => changed(true);
    const cats = it.categories.map((c, i) => h("div", { class: "li" },
      h("input", { class: "inp", value: c, "aria-label": "Group " + (i + 1), oninput: (e) => { const old = it.categories[i]; it.categories[i] = e.target.value; it.items.forEach((x) => { if (x.category === old) x.category = e.target.value; }); changed(false); } }),
      h("button", { class: "btn small icon", type: "button", "aria-label": "Remove group " + (i + 1), disabled: it.categories.length <= L.category.cmin, onclick: () => { const old = it.categories[i]; it.categories.splice(i, 1); it.items.forEach((x) => { if (x.category === old) x.category = ""; }); rebuild(); } }, "×")));
    const items = it.items.map((x, i) => h("div", { class: "li" },
      h("input", { class: "inp", value: x.text, "aria-label": "Item " + (i + 1), oninput: (e) => { x.text = e.target.value; changed(false); } }),
      h("select", { class: "inp", "aria-label": "Group of item " + (i + 1), onchange: (e) => { x.category = e.target.value; changed(false); } },
        h("option", { value: "" }, "Choose group"), it.categories.map((c) => h("option", { value: c, selected: x.category === c }, c || "(empty group)"))),
      h("button", { class: "btn small icon", type: "button", "aria-label": "Remove item " + (i + 1), disabled: it.items.length <= L.category.imin, onclick: () => { it.items.splice(i, 1); rebuild(); } }, "×")));
    return h("div", {},
      h("div", { class: "field" }, "Groups", countLine(it.categories.length, L.category.cmin, L.category.cmax, "groups"),
        h("div", { class: "list" }, cats),
        h("button", { class: "btn small addrow", type: "button", disabled: it.categories.length >= L.category.cmax, onclick: () => { it.categories.push(""); rebuild(); } }, "Add group"),
        h("p", { class: "hint" }, "Each name up to " + L.category.cname + " characters.")),
      h("div", { class: "field" }, "Things to sort", countLine(it.items.length, L.category.imin, L.category.imax, "items"),
        h("div", { class: "list" }, items),
        h("button", { class: "btn small addrow", type: "button", disabled: it.items.length >= L.category.imax, onclick: () => { it.items.push({ text: "", category: "" }); rebuild(); } }, "Add item"),
        h("p", { class: "hint" }, "Each up to " + L.category.item + " characters. Do not use an = sign.")));
  }

  function wordEditor(it) {
    return h("div", {},
      h("div", { class: "row2" },
        txt(it, "answer", "Answer (letters only, " + L.word.min + " to " + L.word.max + ")", L.word.max),
        txt(it, "letters", "Letters offered (up to " + L.word.pool + ")", L.word.pool, { hint: "Must hold every letter of the answer." })),
      txt(it, "hint", "Hint", L.word.hint));
  }

  function clozeEditor(it) {
    const used = () => [...new Set([...(it.text || "").matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]))].sort();
    const syncGaps = () => { const u = used(); const g = {}; u.forEach((n) => (g[n] = (it.gaps && it.gaps[n]) || [""])); it.gaps = g; };
    const textId = "f" + ++fid;
    const t = h("textarea", { id: textId, rows: 3, value: it.text || "", oninput: (e) => { it.text = e.target.value; const before = used().join(); syncGaps(); changed(used().join() !== before); } });
    const nodes = [h("label", { class: "field", for: textId }, "Text with gaps", counter(t, L.cloze.text), t, h("p", { class: "hint" }, "Write {{1}}, {{2}} or {{3}} where a word goes missing."))];
    const u = used();
    for (const n of u) {
      const words = (it.gaps && it.gaps[n]) || [];
      const id = "f" + ++fid;
      const inp = h("input", { id, class: "inp", value: words.join(", "), oninput: (e) => { it.gaps[n] = e.target.value.split(",").map((s) => s.trim()).filter((s) => s !== ""); changed(false); } });
      nodes.push(h("label", { class: "field", for: id }, "Accepted words for gap " + n, h("span", { class: "ctr" }, "1 to " + L.cloze.fmax + " words, each up to " + L.cloze.form), inp, h("p", { class: "hint" }, "Separate with commas.")));
    }
    if (!u.length) nodes.push(h("p", { class: "hint" }, "Add a {{1}} to the text to set its accepted words."));
    return h("div", {}, nodes);
  }

  // ---------- validation ----------
  function validateSoon(ms) {
    clearTimeout(S.valTimer);
    if (S.pack && S.pack.staged) return;
    S.val.state = "checking";
    const seq = ++S.valSeq;
    S.valTimer = setTimeout(async () => {
      if (!S.pack) return;
      const r = await api("POST", "/packs/" + S.pack.id + "/validate", { items: strip(S.items) });
      if (seq !== S.valSeq) return;
      if (r.status === 200) S.val = { state: r.data.ok ? "ok" : "bad", errors: r.data.errors || [], warnings: r.data.warnings || [] };
      else if (r.status === 429) { S.val = { state: "idle", errors: [], warnings: [] }; setTimeout(() => validateSoon(0), 5000); return; }
      else S.val = { state: "bad", errors: [{ item: 0, field: "", code: "tool", message: r.data.error || "The check could not run." }], warnings: [] };
      if (S.view === "pack") softUpdate();
    }, ms);
    if (ms > 0) { const b = document.getElementById("save"); if (b) b.disabled = true; }
  }

  // ---------- save ----------
  function diffList() {
    const orig = new Map(S.orig.map((o) => [o.id, o]));
    const keep = new Set(S.items.filter((i) => i.id).map((i) => i.id));
    const out = [];
    S.items.forEach((it, i) => {
      if (!it.id) { out.push(h("li", {}, h("span", { class: "k" }, "Item " + (i + 1) + " added: "), cut(textOf(it), 100))); return; }
      const o = orig.get(it.id);
      const a = strip(it), changes = [];
      for (const k of new Set([...Object.keys(o), ...Object.keys(a)])) {
        if (k === "seq" || k === "id") continue;
        const x = JSON.stringify(o[k]), y = JSON.stringify(a[k]);
        if (x !== y) changes.push(h("div", {}, h("span", { class: "k" }, k + ": "), h("del", {}, cut(show(o[k]), 70)), " → ", h("ins", {}, cut(show(a[k]), 70))));
      }
      if (changes.length) out.push(h("li", {}, h("span", { class: "k" }, "Item " + (i + 1) + " changed"), changes));
    });
    S.orig.forEach((o, i) => { if (!keep.has(o.id)) out.push(h("li", {}, h("span", { class: "k" }, "Item " + (i + 1) + " removed: "), cut(textOf(o), 100))); });
    const oldOrder = S.orig.filter((o) => keep.has(o.id)).map((o) => o.id).join();
    const newOrder = S.items.filter((i) => i.id).map((i) => i.id).join();
    if (oldOrder !== newOrder) out.push(h("li", {}, h("span", { class: "k" }, "Order changed")));
    return out;
  }
  function show(v) { return v == null ? "(none)" : typeof v === "string" ? v : JSON.stringify(v); }

  function openSave() {
    const msg = h("input", { class: "inp", maxlength: 120, placeholder: "What did you change? (3 to 120 characters)", "aria-label": "Commit message" });
    const err = h("p", { class: "msg hidden", role: "alert" });
    const go = h("button", { class: "btn primary", onclick: async () => {
      const m = msg.value.trim();
      if (m.length < 3 || m.length > 120 || /[\r\n]/.test(m)) { err.textContent = "Write a short note of 3 to 120 characters."; err.classList.remove("hidden"); return; }
      go.disabled = true; err.classList.add("hidden");
      const r = await api("PUT", "/packs/" + S.pack.id, { base: S.pack.base, message: m, items: strip(S.items) });
      go.disabled = false;
      if (r.status === 200) { close(); await afterSave(r.data); return; }
      if (r.status === 409) { close(); conflict(r.data); return; }
      if (r.status === 422) { close(); S.val = { state: "bad", errors: r.data.errors || [], warnings: r.data.warnings || [] }; render(); return; }
      err.textContent = r.data.error || "The save failed."; err.classList.remove("hidden");
    } }, "Save");
    const list = diffList();
    const close = modal([h("h2", {}, "Check your work"),
      h("p", {}, "The edit is checked, then saved on the editor server. It goes live on the website when the owner publishes the saved edits. These are the changes:"),
      list.length ? h("ul", { class: "diff" }, list) : h("p", { class: "msg warn" }, "No changes found."),
      h("label", { class: "field" }, "Note for the history", msg), err,
      h("div", { class: "btns" }, h("button", { class: "btn", onclick: () => close() }, "Back"), go)]);
  }
  async function afterSave(d) {
    draftDrop("q", S.pack.id); S.restored = null;
    const fresh = await api("GET", "/packs/" + S.pack.id);
    if (fresh.status === 200) loadDoc(fresh.data);
    render();
    validateSoon(0);
    modal([h("h2", {}, d.noChange ? "No changes to save" : "Saved"),
      d.noChange ? h("p", {}, "The pack is already the same as your edit.") : h("p", {}, "Saved on the editor server. It is not live yet: it goes live when the owner publishes the saved edits (the publish-content-edits workflow)."),
      h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: (e) => e.target.closest(".scrim").remove() }, "OK"))]);
  }
  function conflict(d) {
    const mine = JSON.stringify(strip(S.items), null, 1);
    const ta = h("textarea", { class: "raw", readonly: true }, mine);
    const close = modal([h("h2", {}, "This pack changed. Reload."),
      h("p", {}, "Someone saved this pack after you opened it. Your edits are kept below so you can copy them. Reloading shows the newest version."),
      ta,
      h("div", { class: "btns" },
        h("button", { class: "btn", onclick: () => { ta.select(); document.execCommand && document.execCommand("copy"); } }, "Copy my edits"),
        h("button", { class: "btn primary", onclick: async () => { close(); draftDrop("q", S.pack.id); await openPack(S.pack.id); } }, "Reload their version"))]);
  }

  // ---------- history ----------
  S.hist = []; S.unpub = [];
  const PAGE = 10;
  async function loadHistory() {
    S.histMore = false;
    const u = await api("GET", "/unpublished");
    S.unpub = u.status === 200 && Array.isArray(u.data.edits) ? u.data.edits : [];
    if (S.hshow === "unpublished") { S.hist = []; return; }
    const r = await api("GET", "/history?limit=" + (PAGE + 1) + "&offset=" + S.hpage * PAGE);
    const all = r.status === 200 && Array.isArray(r.data) ? r.data : [];
    S.histMore = all.length > PAGE;
    S.hist = all.slice(0, PAGE);
  }
  const packHref = (e) => "/editor/packs/" + encodeURIComponent(e.pack) + (e.lesson ? "/lesson" : "");
  const packCell = (e) => (e.pack ? [link(packHref(e), "rowlink", e.pack), e.lesson ? h("span", { class: "tag" }, "lesson") : null] : "");
  function histUrl(page, show) {
    const qs = new URLSearchParams();
    if (show) qs.set("show", show);
    if (page > 0) qs.set("page", String(page + 1));
    const t = qs.toString();
    return "/editor/history" + (t ? "?" + t : "");
  }
  function viewHistory() {
    const unpubView = S.hshow === "unpublished";
    const note = S.unpub.length
      ? h("p", { class: "msg warn", id: "unpub-note" }, S.unpub.length + (S.unpub.length === 1 ? " saved edit is" : " saved edits are") + " not published yet. They are on the editor server only, and go live when the owner runs the publish-content-edits workflow in game-studio. ",
        unpubView ? link(histUrl(0), "", "Show all edits") : link(histUrl(0, "unpublished"), "", "Show the unpublished edits"))
      : h("p", { class: "msg ok", id: "unpub-note" }, "Every saved edit is published.", unpubView ? [" ", link(histUrl(0), "", "Show all edits")] : null);
    let table, pager = null;
    if (unpubView) {
      const rows = S.unpub.map((e) => h("tr", {}, h("td", {}, aedt(e.time)), h("td", {}, e.message), h("td", {}, packCell(e)), h("td", {}, e.user), h("td", {}, e.isUndo ? "Undo entry" : "")));
      table = h("table", { class: "hist" }, h("thead", {}, h("tr", {}, ["When", "Note", "Pack", "Who", ""].map((x) => h("th", {}, x)))),
        h("tbody", {}, rows.length ? rows : h("tr", {}, h("td", {}, "Nothing is waiting to be published."))));
    } else {
      const rows = S.hist.map((e, i) => h("tr", {},
        h("td", {}, aedt(e.time)),
        h("td", {}, e.message),
        h("td", {}, packCell(e)), h("td", {}, e.user),
        h("td", { class: e.published ? "pub" : "unpub" }, e.published ? "Published" : "Not published"),
        h("td", {}, e.isUndo ? "Undo entry" : e.undone ? "Undone" : S.hpage * PAGE + i < 10 ? h("button", { class: "btn small", onclick: () => undo(e) }, "Undo") : h("span", { class: "hint" }, "too old to undo"))));
      table = h("table", { class: "hist" }, h("thead", {}, h("tr", {}, ["When", "Note", "Pack", "Who", "Status", ""].map((x) => h("th", {}, x)))),
        h("tbody", {}, rows.length ? rows : h("tr", {}, h("td", {}, "No edits yet."))));
      pager = h("nav", { class: "pager", "aria-label": "Pages of edits" },
        S.hpage > 0 ? link(histUrl(S.hpage - 1), "btn small", "Newer") : h("span", {}),
        h("span", { class: "count" }, "Page " + (S.hpage + 1)),
        S.histMore ? link(histUrl(S.hpage + 1), "btn small", "Older") : h("span", {}));
    }
    return h("div", {}, topbar(), h("main", { class: "wrap" },
      h("div", { class: "head" }, h("h2", {}, unpubView ? "Unpublished edits" : "Edits")),
      note,
      h("p", { class: "count" }, "Times are in Sydney time. Undo adds a new commit that reverses the edit; nothing is erased. Only the 10 newest edits can be undone."),
      table, pager));
  }
  async function undo(e) {
    if (!(await confirmBox("Undo this edit?", "“" + e.message + "” on " + e.pack + ". The pack is checked first; if the undo fails the check it is refused.", "Undo"))) return;
    const r = await api("POST", "/history/" + e.commit + "/undo", {});
    if (r.status === 200) { await loadHistory(); render(); modal([h("h2", {}, "Undone"), h("p", {}, "The undo is saved on the editor server and goes live when the owner publishes."), h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: (ev) => ev.target.closest(".scrim").remove() }, "OK"))]); return; }
    const msg = r.status === 422 && r.data.errors ? r.data.errors.map((x) => x.message).join(" ") : r.data.error || "The undo failed.";
    modal([h("h2", {}, "Could not undo"), h("p", {}, msg), h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: (ev) => ev.target.closest(".scrim").remove() }, "OK"))]);
  }

  // ---------- lesson tab (packs/<id>/<id>.lesson.json; docs/specs/learn-lessons.md) ----------
  const LK = {
    title: [3, 60], summary: [10, 120], heading: [3, 50], para: [20, 320], pmax: 4, step: [5, 200], smin: 2, smax: 6,
    problem: [5, 160], answer: [1, 40], tip: [10, 200], terms: 4, term: [2, 30], meaning: [5, 100], alt: [10, 140], count: [3, 8],
  };
  const DIAGRAMS = ["number_line", "fraction_bar", "grid_array", "shape_dims", "angle", "bar_chart", "ratio_blocks", "fraction_circle", "pie_chart", "dot_plot", "balance", "tile_pattern", "factor_tree", "coord_plane", "coins_notes", "price_compare", "spinner_dice", "probability_bar", "clock_face", "rate_table"];
  const SEC_NAMES = { explain: "Explain", example: "Worked example", tip: "Tip", try: "Try it" };
  function lDirty() {
    const L2 = S.lesson;
    return !!(L2 && S.pack && L2.id === S.pack.id && JSON.stringify(strip(L2.cur)) !== JSON.stringify(L2.orig));
  }
  const lessonShapeOK = (l) => l && typeof l === "object" && !Array.isArray(l) && Array.isArray(l.sections) && l.sections.every((x) => x && typeof x === "object" && SEC_NAMES[x.type]);
  const withUids = (l) => { const c = clone(l); c.sections.forEach((x) => { x._uid = uid(); }); return c; };
  function loadLesson(id, data) {
    S.lesson = { id, base: data.base, orig: clone(data.lesson), cur: withUids(data.lesson), restored: null };
    S.lval = { state: "idle", errors: [], warnings: [] };
    S.lopen = null; S.lraw = null; S.issuesOpen = false;
    const d = draftGet("l", id);
    if (d && lessonShapeOK(d.lesson) && JSON.stringify(d.lesson) !== JSON.stringify(S.lesson.orig)) {
      S.lesson.cur = withUids(d.lesson);
      S.lesson.restored = { at: d.at, stale: d.base !== data.base };
    } else if (d) draftDrop("l", id);
  }
  const hasBadJson = () => S.lesson.cur.sections.some((x) => (x.diagram && x.diagram._bad) || (x.steps || []).some((st) => st.diagram && st.diagram._bad));
  const lerrsFor = (i) => S.lval.errors.filter((e) => e.item === i + 1);
  const secText = (x) => (x.type === "explain" || x.type === "example" ? x.heading || x.problem || "" : x.text || "");

  function lessonChanged(rebuild) {
    validateLessonSoon(600);
    if (rebuild) { render(); return; }
    softUpdateLesson();
  }
  function softUpdateLesson() {
    if (S.view !== "lesson") return;
    const $ = (id) => document.getElementById(id);
    if (!$("banner-area")) return;
    $("banner-area").replaceChildren(...lessonBanner().flat(Infinity));
    $("side-issues").replaceChildren(...issuePanel().flat(Infinity).filter(Boolean));
    $("mob").replaceChildren(mobileIssues());
    const tabs = document.querySelector("nav.tabs");
    if (tabs) tabs.replaceWith(packTabs());
    S.lesson.cur.sections.forEach((sec, i) => {
      const li = document.querySelector('[data-uid="' + sec._uid + '"]');
      if (!li) return;
      const old = li.querySelector(":scope > .line");
      if (old) old.replaceWith(sectionLine(sec, i));
      const box = li.querySelector(".ed-errs");
      if (box) box.replaceChildren(...lerrsFor(i).map((e) => h("div", {}, e.message)));
    });
    const he = $("lesson-errs");
    if (he) he.replaceChildren(...S.lval.errors.filter((e) => !e.item).map((e) => h("div", {}, e.message)));
  }
  function validateLessonSoon(ms) {
    clearTimeout(S.lvalTimer);
    if (!S.lesson || (S.pack && S.pack.staged)) return;
    S.lval.state = "checking";
    const seq = ++S.lvalSeq;
    S.lvalTimer = setTimeout(async () => {
      if (!S.lesson) return;
      if (hasBadJson()) { S.lval = { state: "bad", errors: [{ item: 0, field: "", code: "json", message: "A diagram's data is not valid JSON." }], warnings: [] }; if (S.view === "lesson") softUpdateLesson(); return; }
      const r = await api("POST", "/packs/" + S.lesson.id + "/lesson/validate", { lesson: strip(S.lesson.cur) });
      if (seq !== S.lvalSeq || !S.lesson) return;
      if (r.status === 200) S.lval = { state: r.data.ok ? "ok" : "bad", errors: r.data.errors || [], warnings: r.data.warnings || [] };
      else if (r.status === 429) { S.lval = { state: "idle", errors: [], warnings: [] }; setTimeout(() => validateLessonSoon(0), 5000); return; }
      else S.lval = { state: "bad", errors: [{ item: 0, field: "", code: "tool", message: r.data.error || "The check could not run." }], warnings: [] };
      if (S.view === "lesson") softUpdateLesson();
    }, ms);
    if (ms > 0) { const b = document.getElementById("save"); if (b) b.disabled = true; }
  }

  function lessonBanner() {
    const dirty = lDirty(), v = S.lval, nerr = v.errors.length;
    let stateEl;
    if (v.state === "checking") stateEl = h("span", { class: "state" }, "Checking\u2026");
    else if (nerr) stateEl = h("span", { class: "state err" }, nerr + (nerr === 1 ? " error" : " errors") + ": fix before saving");
    else if (v.state === "idle" && dirty) stateEl = h("span", { class: "state" }, "Not checked yet");
    else stateEl = h("span", { class: "state ok" }, "No errors");
    const saveBtn = h("button", { class: "btn primary", id: "save", disabled: !dirty || nerr > 0 || v.state === "checking" || S.lraw !== null, title: S.lraw !== null ? "Apply or close the JSON first" : null, onclick: openLessonSave }, "Save");
    const discard = h("button", { class: "btn", disabled: !dirty, onclick: async () => {
      if (await confirmBox("Discard changes?", "Your edits to this lesson will be lost.", "Discard")) {
        S.lesson.cur = withUids(S.lesson.orig); S.lesson.restored = null; S.lraw = null; S.lopen = null; draftDrop("l", S.lesson.id); validateLessonSoon(0); render();
      } } }, "Discard changes");
    const notes = [];
    if (S.lesson.restored && dirty) notes.push(h("p", { class: "msg warn", id: "restored" }, "Restored unsaved edits from " + aedt(S.lesson.restored.at) + ". ",
      S.lesson.restored.stale ? "The lesson was saved by someone since; saving may ask you to reload. " : "",
      h("button", { class: "linkbtn", type: "button", onclick: () => discard.click() }, "Discard them")));
    return [h("div", { class: "banner" },
      dirty ? h("span", { class: "state dirty" }, "Unsaved changes") : h("span", { class: "state" }, "No changes"),
      stateEl, h("span", { class: "grow" }), discard, saveBtn), notes];
  }

  function viewLesson() {
    const L2 = S.lesson, c = L2.cur, p = S.pack;
    const body = S.lraw !== null ? rawEditor() : [lessonHeader(), h("ol", { class: "items", id: "items" }, c.sections.map((x, i) => sectionRow(x, i))),
      h("div", { class: "bottombar" }, addSectionMenu(), h("button", { class: "btn", onclick: () => { S.lraw = JSON.stringify(strip(c), null, 2); S.rawErr = ""; render(); } }, "Edit as JSON"))];
    return h("div", {}, topbar(), h("main", { class: "wrap" },
      h("div", { class: "head" }, h("h2", {}, p.title), h("span", { class: "meta" }, "Lesson \u00b7 " + p.id + " \u00b7 version " + (L2.orig.version || 1))),
      packTabs(),
      h("div", { id: "banner-area" }, lessonBanner()),
      h("div", { class: "layout" },
        h("div", {}, h("div", { class: "panel lessonpanel" }, body)),
        h("aside", { class: "panel issues side", id: "side-issues", "aria-label": "Checker messages" }, issuePanel())),
      h("div", { id: "mob" }, mobileIssues())));
  }
  function lessonHeader() {
    const c = S.lesson.cur;
    const minId = "f" + ++fid;
    return h("div", { class: "editor lhead" },
      txt(c, "title", "Lesson title", LK.title[1]),
      txt(c, "summary", "Summary", LK.summary[1], { area: true }),
      h("label", { class: "field", for: minId }, "Reading time (minutes)",
        h("select", { id: minId, class: "inp", onchange: (e) => { c.readMinutes = Number(e.target.value); changed(false); } }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((m) => h("option", { value: m, selected: Number(c.readMinutes) === m }, m)))),
      h("div", { id: "lesson-errs", class: "msg", role: "status" }, S.lval.errors.filter((e) => !e.item).map((e) => h("div", {}, e.message))),
      h("p", { class: "hint" }, "Spelling is Australian English. Write *bold* for key words and {3/4} for a stacked fraction. No web links, no HTML, no people or animals in diagram labels."));
  }
  function rawEditor() {
    const ta = h("textarea", { class: "raw", id: "rawjson", "aria-label": "Lesson as JSON", spellcheck: "false" }, S.lraw);
    const err = h("p", { class: "msg" + (S.rawErr ? "" : " hidden"), role: "alert" }, S.rawErr || "");
    ta.addEventListener("input", () => { S.lraw = ta.value; });
    const apply = () => {
      let v;
      try { v = JSON.parse(S.lraw); } catch (e) { S.rawErr = "Not valid JSON: " + e.message; render(); return; }
      if (!lessonShapeOK(v)) { S.rawErr = "The lesson must be an object with a list of sections (explain, example, tip, try)."; render(); return; }
      S.lesson.cur = withUids(v); S.lraw = null; S.rawErr = ""; S.lopen = null;
      changed(true);
    };
    return h("div", { class: "editor" },
      h("p", { class: "hint" }, "The whole lesson as JSON, for anything the form does not cover. The lesson id, pack and version are set by the server."),
      ta, err,
      h("div", { class: "btns" }, h("button", { class: "btn", onclick: () => { S.lraw = null; S.rawErr = ""; render(); } }, "Close without applying"), h("button", { class: "btn primary", onclick: apply }, "Apply to the form")));
  }

  function sectionRow(sec, i) {
    const isOpen = S.lopen === sec._uid;
    return h("li", { class: "item" + (isOpen ? " open" : ""), "data-uid": sec._uid }, sectionLine(sec, i), isOpen ? sectionEditor(sec, i) : null);
  }
  function sectionLine(sec, i) {
    const a = S.lesson.cur.sections, isOpen = S.lopen === sec._uid;
    const ne = lerrsFor(i).length;
    const move = (d) => () => { const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; changed(true); };
    return h("div", { class: "line" },
      h("span", { class: "no" }, i + 1),
      h("button", { class: "main", "aria-expanded": isOpen, onclick: () => { S.lopen = isOpen ? null : sec._uid; render(); } },
        h("span", { class: "chip t-sec" }, SEC_NAMES[sec.type] || sec.type),
        h("span", { class: "txt" }, cut(secText(sec), 80))),
      ne ? h("span", { class: "badge e" }, ne + (ne === 1 ? " error" : " errors")) : null,
      h("span", { class: "acts" },
        h("button", { class: "btn small icon", "aria-label": "Move section " + (i + 1) + " up", disabled: i === 0, onclick: move(-1) }, "\u2191"),
        h("button", { class: "btn small icon", "aria-label": "Move section " + (i + 1) + " down", disabled: i === a.length - 1, onclick: move(1) }, "\u2193"),
        h("button", { class: "btn small icon danger", "aria-label": "Remove section " + (i + 1), onclick: async () => { if (await confirmBox("Remove this section?", cut(secText(sec), 120), "Remove")) { a.splice(i, 1); if (S.lopen === sec._uid) S.lopen = null; changed(true); } } }, "\u00d7")));
  }
  function addSectionMenu() {
    const c = S.lesson.cur;
    const hasTry = c.sections.some((x) => x.type === "try");
    const types = ["explain", "example", "tip"].concat(hasTry ? [] : ["try"]);
    const sel = h("select", { "aria-label": "Type of the new section", class: "inp", style: "width:auto;display:inline-block;margin:0" }, types.map((t) => h("option", { value: t }, SEC_NAMES[t])));
    return h("span", { style: "display:inline-flex;gap:6px" }, sel, h("button", { class: "btn", onclick: () => {
      const t = sel.value;
      const b = { type: t, _uid: uid() };
      if (t === "explain") Object.assign(b, { heading: "", text: [""] });
      if (t === "example") Object.assign(b, { heading: "", problem: "", steps: [{ text: "" }, { text: "" }], answer: "" });
      if (t === "tip") b.text = "";
      if (t === "try") Object.assign(b, { text: "Ready to try it?", count: 5 });
      const at = t === "try" ? c.sections.length : c.sections.findIndex((x) => x.type === "try");
      c.sections.splice(at < 0 ? c.sections.length : at, 0, b);
      S.lopen = b._uid; changed(true);
      const el = document.querySelector('[data-uid="' + b._uid + '"]');
      if (el) el.scrollIntoView({ block: "center" });
    } }, "Add section"));
  }

  function sectionEditor(sec, idx) {
    const kids = [];
    const T = sec.type;
    if (T === "explain") {
      kids.push(txt(sec, "heading", "Heading", LK.heading[1]));
      kids.push(textList(sec, "text", "Paragraphs", LK.para[1], LK.pmax, "paragraph"));
      kids.push(diagramEditor(sec, "Diagram for this section"));
      kids.push(keyTerms(sec));
    } else if (T === "example") {
      kids.push(txt(sec, "heading", "Heading", LK.heading[1]));
      kids.push(txt(sec, "problem", "Problem", LK.problem[1], { area: true }));
      kids.push(stepsEditor(sec));
      kids.push(txt(sec, "answer", "Answer", LK.answer[1]));
      kids.push(diagramEditor(sec, "Diagram for the problem"));
    } else if (T === "tip") {
      kids.push(txt(sec, "text", "Tip (a common mistake or a check)", LK.tip[1], { area: true }));
    } else if (T === "try") {
      kids.push(txt(sec, "text", "Words on the button page", 0));
      const id = "f" + ++fid;
      kids.push(h("label", { class: "field", for: id }, "How many questions to ask first",
        h("select", { id, class: "inp", onchange: (e) => { sec.count = Number(e.target.value); changed(false); } }, [3, 4, 5, 6, 7, 8].map((n) => h("option", { value: n, selected: Number(sec.count || 5) === n }, n)))));
      kids.push(h("p", { class: "hint" }, "The Try it section is always last. It hands over to the questions."));
    }
    kids.push(h("div", { class: "ed-errs msg", role: "status" }, lerrsFor(idx).map((e) => h("div", {}, e.message))));
    return h("div", { class: "editor" }, kids);
  }

  // a list of text boxes stored in holder[key] (array of strings)
  function textList(holder, key, label, max, maxN, what) {
    const arr = holder[key];
    const rows = arr.map((t, i) => {
      const ta = h("textarea", { rows: 3, class: "inp", "aria-label": label + " " + (i + 1), oninput: (e) => { arr[i] = e.target.value; changed(false); } }, t);
      return h("div", { class: "li col" }, counter(ta, max), ta, h("div", { class: "rowacts" }, rowBtns(arr, i, 1, () => changed(true)),
        h("button", { class: "btn small icon", type: "button", "aria-label": "Remove " + what + " " + (i + 1), disabled: arr.length <= 1, onclick: () => { arr.splice(i, 1); changed(true); } }, "\u00d7")));
    });
    return h("div", { class: "field" }, label, countLine(arr.length, 1, maxN, what + "s"),
      h("div", { class: "list" }, rows),
      h("button", { class: "btn small addrow", type: "button", disabled: arr.length >= maxN, onclick: () => { arr.push(""); changed(true); } }, "Add " + what));
  }
  function stepsEditor(sec) {
    const arr = sec.steps;
    const rows = arr.map((st, i) => {
      const ta = h("textarea", { rows: 2, class: "inp", "aria-label": "Step " + (i + 1), oninput: (e) => { st.text = e.target.value; changed(false); } }, st.text || "");
      return h("div", { class: "li col" }, counter(ta, LK.step[1]), ta, diagramEditor(st, "Diagram for step " + (i + 1)),
        h("div", { class: "rowacts" }, rowBtns(arr, i, LK.smin, () => changed(true)),
          h("button", { class: "btn small icon", type: "button", "aria-label": "Remove step " + (i + 1), disabled: arr.length <= LK.smin, onclick: () => { arr.splice(i, 1); changed(true); } }, "\u00d7")));
    });
    return h("div", { class: "field" }, "Steps", countLine(arr.length, LK.smin, LK.smax, "steps"),
      h("div", { class: "list" }, rows),
      h("button", { class: "btn small addrow", type: "button", disabled: arr.length >= LK.smax, onclick: () => { arr.push({ text: "" }); changed(true); } }, "Add step"));
  }
  function keyTerms(sec) {
    const arr = sec.keyTerms || [];
    const rows = arr.map((k, i) => h("div", { class: "li" },
      h("input", { class: "inp", value: k.term || "", "aria-label": "Key term " + (i + 1), placeholder: "Term", oninput: (e) => { k.term = e.target.value; changed(false); } }),
      h("input", { class: "inp", value: k.meaning || "", "aria-label": "Meaning of term " + (i + 1), placeholder: "Meaning", oninput: (e) => { k.meaning = e.target.value; changed(false); } }),
      h("button", { class: "btn small icon", type: "button", "aria-label": "Remove key term " + (i + 1), onclick: () => { arr.splice(i, 1); if (!arr.length) delete sec.keyTerms; changed(true); } }, "\u00d7")));
    return h("div", { class: "field" }, "Key terms", countLine(arr.length, 0, LK.terms, "terms"),
      h("div", { class: "list" }, rows),
      h("button", { class: "btn small addrow", type: "button", disabled: arr.length >= LK.terms, onclick: () => { (sec.keyTerms ||= []).push({ term: "", meaning: "" }); changed(true); } }, "Add term"),
      h("p", { class: "hint" }, "Term up to " + LK.term[1] + " characters, meaning up to " + LK.meaning[1] + "."));
  }
  // the diagram of a section or step: kind, a text description and the data as JSON (the form for each kind is a later step)
  function diagramEditor(holder, label) {
    const d = holder.diagram;
    if (d) d._bad = false;
    const sum = h("summary", {}, label + ": " + (d ? d.kind : "none"));
    const box = h("details", { class: "diagram" }, sum);
    if (holder._dopen) box.open = true;
    box.addEventListener("toggle", () => { holder._dopen = box.open; });
    const id = "f" + ++fid;
    const sel = h("select", { id, class: "inp", onchange: (e) => {
      const k = e.target.value;
      if (!k) delete holder.diagram;
      else holder.diagram = { kind: k, data: d && d.kind === k ? d.data : {}, alt: d ? d.alt || "" : "" };
      holder._dopen = true;
      changed(true);
    } }, h("option", { value: "" }, "No diagram"), DIAGRAMS.map((k) => h("option", { value: k, selected: !!d && d.kind === k }, k)));
    box.append(h("label", { class: "field", for: id }, "Kind", sel));
    if (d) {
      const alt = h("input", { class: "inp", value: d.alt || "", oninput: (e) => { d.alt = e.target.value; changed(false); } });
      box.append(h("label", { class: "field" }, "What the diagram shows (read out by screen readers)", counter(alt, LK.alt[1]), alt));
      const err = h("p", { class: "msg hidden", role: "alert" }, "Not valid JSON");
      const ta = h("textarea", { class: "raw small", rows: 6, spellcheck: "false", "aria-label": "Diagram data as JSON", oninput: (e) => {
        try { d.data = JSON.parse(e.target.value); d._bad = false; err.classList.add("hidden"); } catch (x) { d._bad = true; err.classList.remove("hidden"); }
        changed(false);
      } }, JSON.stringify(d.data, null, 1));
      box.append(h("label", { class: "field" }, "Data (JSON; the checker says what each kind needs)", ta), err);
    }
    return box;
  }

  // ---------- lesson save ----------
  function lessonDiff() {
    const o = S.lesson.orig, c = strip(S.lesson.cur), out = [];
    for (const k of new Set([...Object.keys(o), ...Object.keys(c)])) {
      if (k === "sections" || k === "id" || k === "pack" || k === "version") continue;
      if (JSON.stringify(o[k]) !== JSON.stringify(c[k])) out.push(h("li", {}, h("span", { class: "k" }, k + ": "), h("del", {}, cut(show(o[k]), 70)), " \u2192 ", h("ins", {}, cut(show(c[k]), 70))));
    }
    const n = Math.max(o.sections.length, c.sections.length);
    for (let i = 0; i < n; i++) {
      const a = o.sections[i], b = c.sections[i];
      if (!a) out.push(h("li", {}, h("span", { class: "k" }, "Section " + (i + 1) + " added: "), cut(secText(b), 80)));
      else if (!b) out.push(h("li", {}, h("span", { class: "k" }, "Section " + (i + 1) + " removed: "), cut(secText(a), 80)));
      else if (JSON.stringify(a) !== JSON.stringify(b)) out.push(h("li", {}, h("span", { class: "k" }, "Section " + (i + 1) + " changed: "), cut(secText(b) || secText(a), 80)));
    }
    return out;
  }
  function openLessonSave() {
    const msg = h("input", { class: "inp", maxlength: 120, placeholder: "What did you change? (3 to 120 characters)", "aria-label": "Commit message" });
    const err = h("p", { class: "msg hidden", role: "alert" });
    const mark = h("input", { type: "checkbox", id: "markupd" });
    const v0 = S.lesson.orig.version || 1;
    const go = h("button", { class: "btn primary", onclick: async () => {
      const m = msg.value.trim();
      if (m.length < 3 || m.length > 120 || /[\r\n]/.test(m)) { err.textContent = "Write a short note of 3 to 120 characters."; err.classList.remove("hidden"); return; }
      go.disabled = true; err.classList.add("hidden");
      const r = await api("PUT", "/packs/" + S.lesson.id + "/lesson", { base: S.lesson.base, message: m, lesson: strip(S.lesson.cur), markUpdated: mark.checked });
      go.disabled = false;
      if (r.status === 200) { close(); await afterLessonSave(r.data, mark.checked); return; }
      if (r.status === 409) { close(); lessonConflict(); return; }
      if (r.status === 422) { close(); S.lval = { state: "bad", errors: r.data.errors || [], warnings: r.data.warnings || [] }; render(); return; }
      err.textContent = r.data.error || "The save failed."; err.classList.remove("hidden");
    } }, "Save");
    const list = lessonDiff();
    const close = modal([h("h2", {}, "Check your work"),
      h("p", {}, "The lesson is checked, then saved on the editor server. It goes live on the website when the owner publishes the saved edits. These are the changes:"),
      list.length ? h("ul", { class: "diff" }, list) : h("p", { class: "msg warn" }, "No changes found."),
      h("label", { class: "check" }, mark, " Mark as updated (shows the dot)"),
      h("p", { class: "hint" }, "Tick this when learners should be told the lesson changed: the version goes from " + v0 + " to " + (v0 + 1) + " and children who read it before see a \u201cLesson updated\u201d dot. Leave it off for small fixes such as spelling."),
      h("label", { class: "field" }, "Note for the history", msg), err,
      h("div", { class: "btns" }, h("button", { class: "btn", onclick: () => close() }, "Back"), go)]);
  }
  async function afterLessonSave(d, marked) {
    const id = S.lesson.id;
    draftDrop("l", id);
    const fresh = await api("GET", "/packs/" + id + "/lesson");
    if (fresh.status === 200) loadLesson(id, fresh.data);
    render(); validateLessonSoon(0);
    modal([h("h2", {}, d.noChange ? "No changes to save" : "Saved"),
      d.noChange ? h("p", {}, "The lesson is already the same as your edit.") : h("p", {}, "Saved on the editor server" + (marked ? " and marked as updated" : "") + ". It is not live yet: it goes live when the owner publishes the saved edits (the publish-content-edits workflow)."),
      h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: (e) => e.target.closest(".scrim").remove() }, "OK"))]);
  }
  function lessonConflict() {
    const ta = h("textarea", { class: "raw", readonly: true }, JSON.stringify(strip(S.lesson.cur), null, 1));
    const close = modal([h("h2", {}, "This lesson changed. Reload."),
      h("p", {}, "Someone saved this lesson after you opened it. Your edits are kept below so you can copy them. Reloading shows the newest version."),
      ta,
      h("div", { class: "btns" },
        h("button", { class: "btn", onclick: () => { ta.select(); document.execCommand && document.execCommand("copy"); } }, "Copy my edits"),
        h("button", { class: "btn primary", onclick: async () => {
          close();
          const id = S.lesson.id; draftDrop("l", id);
          const r = await api("GET", "/packs/" + id + "/lesson");
          if (r.status === 200) { loadLesson(id, r.data); render(); validateLessonSoon(0); }
        } }, "Reload their version"))]);
  }

  // ---------- render ----------
  // A staged pack (not live) is read only: a notice on top, no edit, add, move or save controls.
  function readOnlyStaged() {
    if (!S.pack || !S.pack.staged || (S.view !== "pack" && S.view !== "lesson")) return;
    const wrap = $app.querySelector("main.wrap");
    if (!wrap) return;
    const note = h("p", { class: "msg warn", id: "staged-note", role: "status" }, "Staged, not live. This " + (S.view === "lesson" ? "lesson" : "pack") + " is not in the games yet, so you can read it here but not change it. It goes live when it is registered.");
    const head = wrap.querySelector(".head");
    if (head) head.after(note); else wrap.prepend(note);
    for (const sel of ["#banner-area", ".bottombar", ".acts"]) for (const e of wrap.querySelectorAll(sel)) e.remove();
    for (const e of wrap.querySelectorAll(".panel input, .panel select, .panel textarea")) { e.disabled = true; }
    for (const e of wrap.querySelectorAll(".panel button.btn")) e.remove();
  }
  function render() {
    renderView();
    readOnlyStaged();
  }
  function renderView() {
    $app.replaceChildren(S.view === "login" ? viewLogin() : S.view === "list" ? viewList() : S.view === "pack" ? viewPack() : S.view === "lesson" ? viewLesson() : S.view === "notfound" ? viewNotFound() : S.view === "error" ? viewError() : viewHistory());
  }
  async function start() {
    await loadTopics();
    // Session ran out mid-edit: after signing in again keep the edited items (the server copy would replace them).
    const pm = PACK_PATH.exec(location.pathname);
    if (S.pack && isDirty() && pm && pm[1] === S.pack.id && (!pm[2] || (S.lesson && S.lesson.id === S.pack.id))) {
      S.view = pm[2] ? "lesson" : "pack"; document.title = S.pack.title + " · Content editor";
      render(); if (pm[2]) validateLessonSoon(0); else validateSoon(0);
      return;
    }
    await showRoute();
  }
  window.addEventListener("beforeunload", (e) => { if (S.pack && isDirty()) { e.preventDefault(); e.returnValue = ""; } });
  (async function init() {
    const r = await api("GET", "/session");
    if (r.status === 200) { S.csrf = r.data.csrf; S.user = r.data.user; await start(); }
    else { S.view = "login"; S.idx = stateIdx(); S.loc = here(); document.title = "Sign in · Content editor"; render(); }
  })();
})();
