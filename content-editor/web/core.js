// Shared pieces of the page: state, the server, building elements, dialogs, addresses and unsaved-work copies.
"use strict";
var AMC = window.AMC || (window.AMC = {});
(function () {
  const API = "/editor/api";
  const $app = document.getElementById("app");

  const S = AMC.S = {
    csrf: "", user: "", view: "login", err: "", idx: 0, navSeq: 0, ignorePops: 0, prompting: false,
    map: null, subject: "maths", year: 7, filter: "", showRetired: false,
    pack: null, items: [], orig: [], qmark: null, expired: false, lastPack: null, open: null, selected: null, qfilter: { text: "", type: "", difficulty: "", problems: false },
    val: { state: "idle", errors: [], warnings: [] }, valSeq: 0, valTimer: null, issuesOpen: false, restored: null,
    sform: null, lesson: null, lval: { state: "idle", errors: [], warnings: [] }, lvalSeq: 0, lvalTimer: null, lopen: null, lraw: null, rawErr: "",
    hist: [], herr: "", showHelp: null, unpub: [], unpubCount: 0, hpage: 0, hshow: "", histMore: false, search: { q: "", subject: "", year: "", data: null },
  };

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
    if (tag === "textarea" && attrs && attrs.value != null) el.value = attrs.value;
    if (tag === "select" && attrs && attrs.value != null) el.value = attrs.value;
    return el;
  }

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k.startsWith("_") ? undefined : v)));
  // the same content, whatever order the fields are in
  const same = (a, b) => {
    if (a === b) return true;
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]));
    if (a && b && typeof a === "object" && typeof b === "object") { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => same(a[x], b[x])); }
    return false;
  };
  const cut = (s, n) => { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
  const yearName = (y) => (Number(y) === 0 ? "Foundation" : "Year " + y);
  const subjName = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const aedt = (iso) => (iso ? new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(iso)) : "");
  let uidn = 0;
  const uid = () => "u" + ++uidn;
  let fidn = 0;
  const fid = () => "f" + ++fidn;

  async function api(method, path, body, again) {
    const opt = { method, headers: {}, credentials: "same-origin" };
    if (method !== "GET") opt.headers["X-CSRF"] = S.csrf;
    if (method !== "GET" && method !== "DELETE") { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body === undefined ? {} : body); }
    let res;
    try { res = await fetch(API + path, opt); } catch (e) { return { status: 0, data: { error: "Cannot reach the server. Check your connection and try again." } }; }
    let data = null;
    if (res.status !== 204) { try { data = await res.json(); } catch (e) { data = null; } }
    // signed in again in another tab: this tab's security token is old. Fetch the new one and try once more.
    if (res.status === 403 && method !== "GET" && !again && S.csrf) {
      const s = await api("GET", "/session");
      if (s.status === 200) { S.csrf = s.data.csrf; return api(method, path, body, true); }
    }
    if (res.status === 401 && S.view !== "login") {
      if (AMC.draftNow) AMC.draftNow(); // keep the last few letters typed
      S.view = "login"; S.csrf = ""; S.expired = true;
      for (const el of Array.from(document.querySelectorAll(".scrim"))) el._dismiss(); // a dialog would cover the sign-in
      AMC.render();
    }
    return { status: res.status, data: data || {} };
  }

  // The checker speaks in its own words; say the common things the way the screen does.
  const PLAIN = [
    [/^every item needs an "explanation"$/, "Write an explanation."],
    [/^"prompt" is missing$/, "Write the question."],
    [/^"text" is empty$/, "A box is empty. Fill it in or remove it."],
    [/^"category" is empty$/, "Choose a group for every thing."],
    [/^"options" needs at least 2 entries$/, "Fill in at least 2 answers."],
    [/^"categories" needs at least 2 entries$/, "Name at least 2 groups."],
    [/^correct index \d+ is outside the options$/, "Mark which answer is correct."],
    [/^"correct" must be .*/, "Mark which answer is correct."],
    [/^pack has (\d+) items; aim for (\d+) to (\d+)$/, "This activity has $1 questions. Usually there are $2 to $3."],
    [/"options"/g, "answers"], [/"prompt"/g, "question"], [/"correct"/g, "correct answer"], [/"categories"/g, "groups"], [/"gaps"/g, "accepted words"],
    [/\bitems\b/g, "questions"], [/\bitem\b/g, "question"], [/\bpack\b/g, "activity"],
  ];
  const plain = (m) => PLAIN.reduce((s, [re, to]) => s.replace(re, to), String(m == null ? "" : m));
  const errorText = (r) => (r.data.errors && r.data.errors.length ? r.data.errors.slice(0, 5).map((e) => plain(e.message)).join(" ")
    : r.status >= 500 ? "Something went wrong on the editor server and nothing was changed. Please try again. If it happens again, send the owner this: " + (r.data.error || "error " + r.status)
      : r.data.error || "That did not work.");

  // Anything as readable text, so work can be copied out by a person (not as raw data).
  const WORDS = { prompt: "Question", text: "Text", options: "Answers", correct: "Correct answer", explanation: "Explanation", keyTerms: "Key words", sections: "Sections", categories: "Groups", items: "Things", readMinutes: "Reading time" };
  function readable(v, pad) {
    pad = pad || "";
    if (Array.isArray(v)) return v.map((x, i) => (x && typeof x === "object" ? pad + (i + 1) + ".\n" + readable(x, pad + "  ") : pad + (i + 1) + ". " + x)).join("\n");
    if (v && typeof v === "object") {
      return Object.entries(v).filter(([k, x]) => x !== undefined && k[0] !== "_" && !["id", "seq", "topic", "pack", "version", "lang"].includes(k)).map(([k, x]) => {
        const name = WORDS[k] || k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, " ");
        const val = k === "correct" ? [].concat(x).map((n) => (typeof n === "number" ? "answer " + (n + 1) : "not marked")).join(", ") : x;
        return val && typeof val === "object" ? pad + name + ":\n" + readable(val, pad + "  ") : pad + name + ": " + val;
      }).join("\n");
    }
    return pad + v;
  }
  // a short fingerprint, to tell whether what a kept copy started from is still what is saved
  function fingerprint(v) {
    const s = JSON.stringify(v === undefined ? null : v);
    let n = 5381;
    for (let i = 0; i < s.length; i++) n = ((n * 33) ^ s.charCodeAt(i)) >>> 0;
    return s.length + "." + n;
  }

  async function refreshUnpublished() {
    const r = await api("GET", "/unpublished");
    if (r.status === 200 && Array.isArray(r.data.edits)) { S.unpub = r.data.edits; S.unpubCount = r.data.count; }
    const el = document.getElementById("pending");
    if (el) el.replaceChildren(...pendingKids());
  }
  const pendingKids = () => (S.unpubCount ? [link("/editor/history?show=unpublished", "pending", plural(S.unpubCount, "change") + " waiting to be published")] : []);

  // ---------- dialogs ----------
  function modal(content, opts) {
    const prev = document.activeElement;
    const box = h("div", { class: "modal" + (opts && opts.wide ? " wide" : "") }, content);
    const scrim = h("div", { class: "scrim", role: "dialog", "aria-modal": "true" }, box);
    const title = box.querySelector("h2");
    if (title) { const id = fid(); title.setAttribute("id", id); scrim.setAttribute("aria-labelledby", id); }
    const close = () => { scrim.remove(); if (prev && prev.focus) prev.focus(); };
    close.scrim = scrim;
    scrim._dismiss = () => { close(); if (opts && opts.onEscape) opts.onEscape(); };
    document.body.append(scrim);
    const f = scrim.querySelector("textarea,input,select,button.primary,button");
    if (f) f.focus();
    return close;
  }
  // Escape closes the top dialog and Tab stays inside it, wherever the focus is.
  document.addEventListener("keydown", (e) => {
    const open = Array.from(document.querySelectorAll(".scrim"));
    const top = open[open.length - 1];
    if (!top) return;
    if (e.key === "Escape") { e.preventDefault(); if (!top._busy) top._dismiss(); return; }
    if (e.key !== "Tab") return;
    const all = Array.from(top.querySelectorAll("a, button, input, select, textarea, summary")).filter((el) => !el.disabled && !el.closest(".hidden"));
    if (!all.length) return;
    const first = all[0], last = all[all.length - 1], at = all.indexOf(document.activeElement);
    if (at < 0 || (e.shiftKey && at === 0) || (!e.shiftKey && at === all.length - 1)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  });
  function confirmBox(title, text, okLabel, danger) {
    return new Promise((resolve) => {
      let close;
      const done = (v) => { close(); resolve(v); };
      close = modal([h("h2", {}, title), h("p", {}, text),
        h("div", { class: "btns" }, h("button", { class: "btn", onclick: () => done(false) }, "Cancel"), h("button", { class: "btn primary" + (danger ? " bad" : ""), onclick: () => done(true) }, okLabel || "OK"))], { onEscape: () => resolve(false) });
    });
  }
  function note(title, text) {
    let close;
    close = modal([h("h2", {}, title), h("p", {}, text), h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: () => close() }, "OK"))]);
  }
  function toast(text, action) {
    const old = document.querySelector(".toast");
    if (old) old.remove();
    const t = h("div", { class: "toast", role: "status" }, text, action ? h("button", { class: "linkbtn", type: "button", onclick: () => { t.remove(); action.run(); } }, action.label) : null);
    document.body.append(t);
    setTimeout(() => t.remove(), action ? 10000 : 6000);
  }
  // A small form in a dialog. fields: {key, label, type: "text"|"select"|"check", options: [[value, label]], value, hint, show(values)}
  // submit(values) returns an error text to show (the dialog stays) or nothing.
  function formDialog(title, intro, fields, okLabel, submit) {
    const values = {};
    const err = h("p", { class: "msg hidden", role: "alert" });
    const rows = fields.map((f) => {
      values[f.key] = f.value !== undefined ? f.value : f.type === "check" ? false : f.type === "select" ? f.options[0][0] : "";
      const id = fid();
      let el;
      if (f.type === "select") el = h("select", { id, class: "inp", value: values[f.key], onchange: (e) => { values[f.key] = e.target.value; sync(); } }, f.options.map(([v, t]) => h("option", { value: v, selected: v === values[f.key] }, t)));
      else if (f.type === "check") el = h("input", { id, type: "checkbox", checked: values[f.key], onchange: (e) => { values[f.key] = e.target.checked; } });
      else el = h("input", { id, class: "inp", value: values[f.key], maxlength: f.max || 100, oninput: (e) => { values[f.key] = e.target.value; } });
      const row = f.type === "check" ? h("label", { class: "check", for: id }, el, f.label) : h("label", { class: "field", for: id }, f.label, el, f.hint ? h("span", { class: "hint" }, f.hint) : null);
      row._show = f.show;
      return row;
    });
    const sync = () => rows.forEach((r) => { if (r._show) r.classList.toggle("hidden", !r._show(values)); });
    sync();
    let close;
    const go = h("button", { class: "btn primary", type: "submit" }, okLabel);
    const form = h("form", { onsubmit: async (e) => {
      e.preventDefault();
      go.disabled = true; err.classList.add("hidden");
      const problem = await submit(values);
      go.disabled = false;
      if (problem) { err.textContent = problem; err.classList.remove("hidden"); return; }
      close();
    } }, rows, err, h("div", { class: "btns" }, h("button", { class: "btn", type: "button", onclick: () => close() }, "Cancel"), go));
    close = modal([h("h2", {}, title), intro ? h("p", {}, intro) : null, form]);
  }
  // A list of actions for one thing: [{label, run, danger, disabled}]
  function actions(title, list) {
    let close;
    close = modal([h("h2", {}, title), h("div", { class: "actionlist" }, list.filter(Boolean).map((a) => h("button", { class: "btn wide" + (a.danger ? " danger" : ""), type: "button", disabled: a.disabled, onclick: () => { close(); a.run(); } }, a.label))),
      h("div", { class: "btns" }, h("button", { class: "btn", onclick: () => close() }, "Close"))]);
  }
  const more = (title, list) => h("button", { class: "btn small icon more", type: "button", "aria-label": "Actions for " + title, title: "Actions", onclick: () => actions(title, list) }, "⋯");

  // ---------- unsaved work is kept in this browser, per user and activity ----------
  const draftKey = (kind, id) => "amc.draft.v1." + S.user + "." + kind + "." + id;
  function draftGet(kind, id) {
    try { const t = localStorage.getItem(draftKey(kind, id)); const d = t ? JSON.parse(t) : null; return d && typeof d === "object" ? d : null; } catch (e) { return null; }
  }
  function draftPut(kind, id, data) {
    try { localStorage.setItem(draftKey(kind, id), JSON.stringify({ ...data, at: new Date().toISOString() })); } catch (e) { /* storage blocked or full: a convenience only */ }
  }
  function draftDrop(kind, id) { try { localStorage.removeItem(draftKey(kind, id)); } catch (e) { /* nothing */ } }

  // ---------- addresses: every view has its own under /editor/ (history API) ----------
  const stateIdx = () => (history.state && Number.isInteger(history.state.i) ? history.state.i : 0);
  function setUrl(url, replace) {
    if (replace) history.replaceState({ i: S.idx }, "", url);
    else history.pushState({ i: ++S.idx }, "", url);
  }
  const here = () => location.pathname + location.search;
  function link(href, cls, ...text) {
    return h("a", { href, class: cls, onclick: (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); AMC.nav(href);
    } }, text);
  }
  const mapUrl = () => "/editor/?subject=" + S.subject + "&year=" + S.year;
  const packUrl = (id, tab) => "/editor/packs/" + encodeURIComponent(id) + (tab && tab !== "questions" ? "/" + tab : "");

  function navLink(href, text, current) {
    const a = link(href, "btn small" + (current ? " cur" : ""), text);
    if (current) a.setAttribute("aria-current", "page");
    return a;
  }
  function topbar() {
    return h("header", { class: "top" },
      h("h1", {}, link(mapUrl(), "home", h("span", { class: "full" }, "Content editor"), h("span", { class: "short" }, "Editor"))),
      h("span", { id: "pending" }, pendingKids()),
      h("nav", { class: "topnav", "aria-label": "Main" },
        navLink(mapUrl(), "Content", S.view === "map"),
        navLink("/editor/search", "Search", S.view === "search"),
        navLink("/editor/history", "History", S.view === "history"),
        h("button", { class: "btn small", onclick: () => AMC.signOut(), title: S.user ? "Signed in as " + S.user : null }, "Sign out")));
  }
  const crumbs = (list) => h("nav", { class: "crumbs", "aria-label": "Where you are" }, h("ol", {}, list.filter(Boolean).map(([text, href]) => h("li", {}, href ? link(href, "", text) : h("span", { "aria-current": "page" }, text)))));

  const STATUS = { live: ["Live", "Students can play it"], draft: ["Draft", "Saved, but students cannot see it"], empty: ["No questions yet", "Add questions to start"] };
  const pill = (status) => h("span", { class: "pill " + status, title: STATUS[status] ? STATUS[status][1] : null }, STATUS[status] ? STATUS[status][0] : status);

  Object.assign(AMC, {
    $app, h, clone, strip, same, cut, plural, yearName, subjName, aedt, uid, fid, api, errorText, plain, readable, fingerprint, refreshUnpublished,
    modal, confirmBox, note, toast, formDialog, actions, more, draftGet, draftPut, draftDrop, stateIdx, setUrl, here, link, mapUrl, packUrl, topbar, crumbs, pill,
  });
})();
