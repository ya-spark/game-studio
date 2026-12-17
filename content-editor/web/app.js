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
    csrf: "", user: "", view: "login", loc: "", idx: 0, navSeq: 0, listSeq: 0, ignorePops: 0, prompting: false, err: "",
    topics: {}, packs: [], filters: { subject: "", year: "", topic: "", q: "" },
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

  // ---------- shell ----------
  function topbar(extra) {
    return h("header", { class: "top" },
      h("h1", {}, "Content editor"),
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
  async function leaveOK() {
    if (!(S.pack && isDirty())) return true;
    if (S.prompting) return false;
    S.prompting = true;
    try { return await confirmBox("You have unsaved changes", "Leave and lose them?", "Leave"); } finally { S.prompting = false; }
  }

  // ---------- routing: every view has its own address under /editor/ (history API; the server serves this page for them)
  //   /editor/                 the pack list (filters in the query: ?subject=&year=&topic=&q=)
  //   /editor/packs/<id>       one pack
  //   /editor/history          the last edits
  // Sign-in does not redirect: it shows at the same address and, once signed in, the same view opens.
  const PACK_PATH = /^\/editor\/packs\/([A-Za-z0-9._-]{1,80})\/?$/;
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
    for (const k of ["subject", "year", "topic", "q"]) if (S.filters[k] !== "") qs.set(k, S.filters[k]);
    const t = qs.toString();
    return "/editor/" + (t ? "?" + t : "");
  }
  async function nav(url, replace) {
    if (!(await leaveOK())) return;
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
    if (m) { S.loc = here(); await openPack(m[1], seq); return; }
    S.pack = null;
    if (path === "/editor/" || path === "/editor") {
      const q = new URLSearchParams(location.search);
      for (const k of ["subject", "year", "topic", "q"]) S.filters[k] = q.get(k) || "";
      S.view = "list"; document.title = "Packs · Content editor";
      await loadPacks();
    } else if (/^\/editor\/history\/?$/.test(path)) {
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
    if (!(await leaveOK())) {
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
    for (const k of ["subject", "year", "topic", "q"]) if (f[k] !== "") qs.set(k, f[k]);
    const seq = ++S.listSeq;
    const r = await api("GET", "/packs?" + qs);
    if (seq !== S.listSeq) return;
    if (r.status === 200) S.packs = Array.isArray(r.data) ? r.data : [];
  }
  function topicName(subject, year, topic) {
    const list = (S.topics[subject] || {})[String(year)] || [];
    const t = list.find((x) => x.id === topic);
    return t ? t.name : topic;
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
    const refresh = async () => { setUrl(listUrl(), true); S.loc = here(); await loadPacks(); if (S.view === "list") render(); };
    const sel = (label, key, opts) => h("label", {}, label,
      h("select", { onchange: (e) => { f[key] = e.target.value; if (key === "subject") { f.year = ""; f.topic = ""; } if (key === "year") f.topic = ""; refresh(); } },
        h("option", { value: "" }, "All"), opts.map(([v, t]) => h("option", { value: v, selected: String(f[key]) === String(v) }, t))));
    let timer;
    const q = h("input", { type: "search", value: f.q, placeholder: "Search titles", oninput: (e) => { f.q = e.target.value; clearTimeout(timer); timer = setTimeout(async () => { setUrl(listUrl(), true); S.loc = here(); await loadPacks(); if (S.view !== "list") return; const pos = q.selectionStart; render(); const nq = document.querySelector("#q"); if (nq) { nq.focus(); nq.setSelectionRange(pos, pos); } }, 250); } });
    q.id = "q";
    const rows = S.packs.map((p) => h("tr", { class: "row", tabindex: "0", onclick: (e) => { if (!e.target.closest("a")) nav("/editor/packs/" + encodeURIComponent(p.id)); }, onkeydown: (e) => { if (e.key === "Enter" && e.target === e.currentTarget) nav("/editor/packs/" + encodeURIComponent(p.id)); } },
      h("td", { class: "t" }, link("/editor/packs/" + encodeURIComponent(p.id), "rowlink", p.title), p.lesson ? h("span", { class: "tag" }, "lesson") : null),
      h("td", { class: "o" }, subjName(p.subject)),
      h("td", { class: "o" }, yearName(p.year)),
      h("td", { class: "o" }, topicName(p.subject, p.year, p.topic)),
      h("td", { class: "num o" }, p.items + " items"),
      h("td", { class: "o" }, aedtDay(p.editedAt))));
    return h("div", {}, topbar(), h("main", { class: "wrap" },
      h("div", { class: "filters" },
        sel("Subject", "subject", Object.keys(S.topics).sort().reverse().map((s) => [s, subjName(s)])),
        sel("Year", "year", yearsFor().map((y) => [y, yearName(y)])),
        sel("Topic", "topic", topicsFor().map((t) => [t.id, t.name])),
        h("label", {}, "Title", q)),
      h("p", { class: "count" }, S.packs.length + " packs"),
      h("table", { class: "packs" },
        h("thead", {}, h("tr", {}, ["Title", "Subject", "Year", "Topic", "Items", "Last edited"].map((x) => h("th", {}, x)))),
        h("tbody", {}, rows.length ? rows : h("tr", {}, h("td", {}, "No packs match.")))),
    ));
  }

  // ---------- pack view ----------
  async function openPack(id, seq) {
    if (seq === undefined) seq = ++S.navSeq;
    const r = await api("GET", "/packs/" + id);
    if (seq !== S.navSeq) return;
    if (r.status === 401) return;
    if (r.status !== 200) {
      S.pack = null;
      if (r.status === 404) { S.view = "notfound"; document.title = "Not found · Content editor"; }
      else { S.view = "error"; S.err = r.data.error || "Cannot open that pack."; document.title = "Error · Content editor"; }
      render();
      return;
    }
    loadDoc(r.data);
    S.view = "pack";
    document.title = r.data.title + " · Content editor";
    render();
    window.scrollTo(0, 0);
    validateSoon(0);
  }
  function loadDoc(doc) {
    S.pack = doc;
    S.orig = clone(doc.items);
    S.items = clone(doc.items).map((it) => { it._uid = uid(); return it; });
    S.open = null;
    S.val = { state: "idle", errors: [], warnings: [] };
    S.issuesOpen = false;
  }
  const isDirty = () => JSON.stringify(strip(S.items)) !== JSON.stringify(S.orig);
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

  function issuesFor(i) { return S.val.errors.filter((e) => e.item === i + 1).length; }

  function chipsKids() {
    const counts = {};
    S.items.forEach((it) => (counts[it.type] = (counts[it.type] || 0) + 1));
    return [h("span", { class: "chip" }, S.items.length + " items"), Object.keys(counts).map((t) => h("span", { class: "chip t-" + t }, TYPE_NAMES[t] + ": " + counts[t]))];
  }
  function bannerKids() {
    const dirty = isDirty();
    const nerr = S.val.errors.length;
    let stateEl;
    if (S.val.state === "checking") stateEl = h("span", { class: "state" }, "Checking\u2026");
    else if (nerr) stateEl = h("span", { class: "state err" }, nerr + (nerr === 1 ? " error" : " errors") + ": fix before saving");
    else if (S.val.state === "idle" && dirty) stateEl = h("span", { class: "state" }, "Not checked yet");
    else stateEl = h("span", { class: "state ok" }, "No errors");
    const moved = rungMoves(), cp = changedPrompts();
    const saveBtn = h("button", { class: "btn primary", id: "save", disabled: !dirty || nerr > 0 || S.val.state === "checking", onclick: openSave }, "Save");
    const discard = h("button", { class: "btn", disabled: !dirty, onclick: async () => { if (await confirmBox("Discard changes?", "Your edits to this pack will be lost.", "Discard")) { S.items = clone(S.orig).map((it) => { it._uid = uid(); return it; }); S.open = null; validateSoon(0); render(); } } }, "Discard changes");
    const banner = h("div", { class: "banner" },
      dirty ? h("span", { class: "state dirty" }, "Unsaved changes") : h("span", { class: "state" }, "No changes"),
      stateEl, h("span", { class: "grow" }), discard, saveBtn);
    const notes = [];
    if (moved) notes.push(h("p", { class: "msg warn" }, moved + (moved === 1 ? " item falls" : " items fall") + " in a different rung of the trail now. Items are cut into rungs by their position, easiest first."));
    if (cp) notes.push(h("p", { class: "msg warn" }, cp + (cp === 1 ? " prompt was" : " prompts were") + " changed. A changed prompt may count as a new item for learners' history."));
    return [banner, notes];
  }
  function viewPack() {
    const p = S.pack;
    const list = h("ol", { class: "items", id: "items" }, S.items.map((it, i) => itemRow(it, i)));
    return h("div", {}, topbar(), h("main", { class: "wrap" },
      h("div", { class: "head" }, h("h2", {}, p.title), h("span", { class: "meta" }, subjName(p.subject) + " \u00b7 " + yearName(p.year) + " \u00b7 " + topicName(p.subject, p.year, p.topic) + " \u00b7 " + p.id + (p.lesson ? " \u00b7 has a lesson" : ""))),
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
      h("span", { class: "where" }, (e.item ? "Item " + e.item : "Pack") + (e.field ? " · " + (e.field === "text" ? "prompt" : e.field) : "")), e.message))));
  }
  function issuePanel() {
    const v = S.val;
    return [h("h3", {}, "Checker"),
      v.state === "checking" ? h("p", { class: "count" }, "Checking…") : null,
      v.errors.length ? issueList(v.errors, "e") : (v.state === "ok" ? h("p", { class: "msg ok" }, "No errors.") : null),
      v.warnings.length ? [h("h3", {}, "Notes (do not block saving)"), issueList(v.warnings, "w")] : null];
  }
  function mobileIssues() {
    const v = S.val, n = v.errors.length;
    const label = v.state === "checking" ? "Checking…" : n ? n + (n === 1 ? " error" : " errors") : "No errors" + (v.warnings.length ? " · " + v.warnings.length + " notes" : "");
    return h("div", { class: "mobile-issues" },
      S.issuesOpen ? h("div", { class: "sheet" }, issuePanel()) : null,
      h("button", { class: "btn small", style: "width:100%", onclick: () => { S.issuesOpen = !S.issuesOpen; render(); } }, (S.issuesOpen ? "Hide checker: " : "Checker: ") + label));
  }
  function jump(item) {
    if (!item) return;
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
  function lineEl(it, i) {
    const isOpen = S.open === it._uid;
    const ne = issuesFor(i), st = itemState(it);
    const move = (d) => () => { const j = i + d; if (j < 0 || j >= S.items.length) return; const a = S.items; [a[i], a[j]] = [a[j], a[i]]; changed(true); };
    return (
      h("div", { class: "line" },
        h("span", { class: "no" }, i + 1),
        h("button", { class: "main", "aria-expanded": isOpen, onclick: () => { S.open = isOpen ? null : it._uid; render(); } },
          h("span", { class: "chip t-" + it.type }, TYPE_NAMES[it.type] || it.type),
          h("span", { class: "dif" }, "D" + (it.difficulty || "?")),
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
      h("label", { class: "field", for: diffId }, "Difficulty (1 to 5)",
        h("select", { id: diffId, class: "inp", onchange: (e) => { it.difficulty = Number(e.target.value); changed(true); } }, [1, 2, 3, 4, 5].map((d) => h("option", { value: d, selected: Number(it.difficulty) === d }, d)))),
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
        h("button", { class: "btn primary", onclick: async () => { close(); await openPack(S.pack.id); } }, "Reload their version"))]);
  }

  // ---------- history ----------
  S.hist = []; S.unpub = [];
  async function loadHistory() {
    const r = await api("GET", "/history");
    S.hist = r.status === 200 && Array.isArray(r.data) ? r.data : [];
    const u = await api("GET", "/unpublished");
    S.unpub = u.status === 200 && Array.isArray(u.data.edits) ? u.data.edits : [];
  }
  function viewHistory() {
    const rows = S.hist.map((e) => h("tr", {},
      h("td", {}, aedt(e.time)),
      h("td", {}, e.message),
      h("td", {}, e.pack), h("td", {}, e.user),
      h("td", { class: e.published ? "pub" : "unpub" }, e.published ? "Published" : "Not published"),
      h("td", {}, e.isUndo ? "Undo entry" : e.undone ? "Undone" : h("button", { class: "btn small", onclick: () => undo(e) }, "Undo"))));
    return h("div", {}, topbar(), h("main", { class: "wrap" },
      h("div", { class: "head" }, h("h2", {}, "Last 10 edits")),
      S.unpub.length
        ? h("p", { class: "msg warn", id: "unpub-note" }, S.unpub.length + (S.unpub.length === 1 ? " saved edit is" : " saved edits are") + " not published yet. They are on the editor server only, and go live when the owner runs the publish-content-edits workflow in game-studio.")
        : h("p", { class: "msg ok", id: "unpub-note" }, "Every saved edit is published."),
      h("p", { class: "count" }, "Times are in Sydney time. Undo adds a new commit that reverses the edit; nothing is erased."),
      h("table", { class: "hist" }, h("thead", {}, h("tr", {}, ["When", "Note", "Pack", "Who", "Status", ""].map((x) => h("th", {}, x)))),
        h("tbody", {}, rows.length ? rows : h("tr", {}, h("td", {}, "No edits yet."))))));
  }
  async function undo(e) {
    if (!(await confirmBox("Undo this edit?", "“" + e.message + "” on " + e.pack + ". The pack is checked first; if the undo fails the check it is refused.", "Undo"))) return;
    const r = await api("POST", "/history/" + e.commit + "/undo", {});
    if (r.status === 200) { await loadHistory(); render(); modal([h("h2", {}, "Undone"), h("p", {}, "The undo is saved on the editor server and goes live when the owner publishes."), h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: (ev) => ev.target.closest(".scrim").remove() }, "OK"))]); return; }
    const msg = r.status === 422 && r.data.errors ? r.data.errors.map((x) => x.message).join(" ") : r.data.error || "The undo failed.";
    modal([h("h2", {}, "Could not undo"), h("p", {}, msg), h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: (ev) => ev.target.closest(".scrim").remove() }, "OK"))]);
  }

  // ---------- render ----------
  function render() {
    $app.replaceChildren(S.view === "login" ? viewLogin() : S.view === "list" ? viewList() : S.view === "pack" ? viewPack() : S.view === "notfound" ? viewNotFound() : S.view === "error" ? viewError() : viewHistory());
  }
  async function start() {
    await loadTopics();
    // Session ran out mid-edit: after signing in again keep the edited items (the server copy would replace them).
    if (S.pack && isDirty() && PACK_PATH.exec(location.pathname) && PACK_PATH.exec(location.pathname)[1] === S.pack.id) {
      S.view = "pack"; document.title = S.pack.title + " · Content editor";
      render(); validateSoon(0);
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
