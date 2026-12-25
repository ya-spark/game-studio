// Sign in, addresses, save dialogs and drawing the page. Loaded last: the other files put their parts on window.AMC.
"use strict";
(function () {
  const AMC = window.AMC;
  const { S, h, api, clone, strip, cut, stateIdx, setUrl, here, link, confirmBox, modal, $app } = AMC;

  // ---------- login ----------
  function viewLogin() {
    const err = h("p", { class: "msg hidden", role: "alert" });
    const user = h("input", { name: "user", autocomplete: "username", required: true, autocapitalize: "none" });
    const pw = h("input", { name: "password", type: "password", autocomplete: "current-password", required: true });
    const btn = h("button", { class: "btn primary", type: "submit" }, "Sign in");
    const form = h("form", { class: "card", onsubmit: async (e) => {
      e.preventDefault();
      btn.disabled = true; err.classList.add("hidden");
      const r = await api("POST", "/session", { user: user.value, password: pw.value });
      btn.disabled = false;
      if (r.status === 200) { S.csrf = r.data.csrf; S.user = r.data.user; S.expired = false; await start(); return; }
      pw.value = "";
      err.textContent = r.data.error || "That did not work.";
      err.classList.remove("hidden");
    } },
      h("h1", {}, "Content editor"),
      h("p", { class: "sub" }, "Sign in to edit the learning content."),
      S.expired ? h("p", { class: "msg warn" }, "You were signed out after a while. Sign in again: unsaved work is kept.") : null,
      h("label", { class: "field" }, "User name", user),
      h("label", { class: "field" }, "Password", pw),
      err, btn);
    return h("div", { class: "login" }, form);
  }

  // ---------- unsaved work ----------
  let draftTimer = null;
  function draftNow() {
    clearTimeout(draftTimer);
    if (!S.pack || !S.csrf) return;
    // base and h say what the work started from, so that a later save never silently replaces somebody else's change
    if (S.items.length && AMC.questions.qDirty()) AMC.draftPut("q", S.pack.id, { ...S.qmark, items: strip(S.items) }); else AMC.draftDrop("q", S.pack.id);
    if (S.lesson && S.lesson.id === S.pack.id) { if (AMC.lesson.lDirty() && S.lesson.cur) AMC.draftPut("l", S.pack.id, { ...S.lesson.mark, lesson: strip(S.lesson.cur) }); else AMC.draftDrop("l", S.pack.id); }
  }
  AMC.draftNow = draftNow;
  AMC.draftSoon = () => { clearTimeout(draftTimer); draftTimer = setTimeout(draftNow, 400); };
  window.addEventListener("pagehide", draftNow);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") draftNow(); });
  window.addEventListener("beforeunload", (e) => { if (S.pack && AMC.activity.isDirty()) { e.preventDefault(); e.returnValue = ""; } });

  // One leave prompt at a time: while one is open a second request counts as "stay".
  // Moving between the tabs of the open activity loses nothing.
  async function leaveOK(target) {
    if (!(S.pack && AMC.activity.isDirty())) return true;
    if (target) { const m = PACK_PATH.exec(target.split("?")[0]); if (m && m[1] === S.pack.id) return true; }
    if (S.prompting) return false;
    S.prompting = true;
    try {
      const ok = await confirmBox("You have unsaved changes", "Leave this page and lose them?", "Leave", true);
      if (ok) { clearTimeout(draftTimer); AMC.draftDrop("q", S.pack.id); AMC.draftDrop("l", S.pack.id); S.pack = null; S.lesson = null; S.sform = null; }
      return ok;
    } finally { S.prompting = false; }
  }
  async function signOut() {
    if (!(await leaveOK())) return;
    await api("DELETE", "/session");
    S.expired = false;
    S.csrf = ""; S.view = "login"; S.pack = null; S.lesson = null; S.map = null;
    setUrl("/editor/", true);
    render();
  }

  // ---------- save and conflict dialogs ----------
  // o: intro, list (of changes), extra, suggested, send(message), done(data), invalid(data), conflict()
  AMC.saveDialog = (o) => {
    const msg = h("input", { class: "inp", maxlength: 120, value: cut(o.suggested || "", 120), "aria-label": "Short note about this change" });
    const err = h("p", { class: "msg hidden", role: "alert" });
    let close;
    const back = h("button", { class: "btn", type: "button", onclick: () => close() }, "Back");
    const go = h("button", { class: "btn primary", type: "submit" }, "Save");
    const form = h("form", { onsubmit: async (e) => {
      e.preventDefault();
      const m = msg.value.trim();
      if (m.length < 3 || m.length > 120) { err.textContent = "Write a short note of 3 to 120 characters."; err.classList.remove("hidden"); return; }
      go.disabled = true; back.disabled = true; err.classList.add("hidden");
      close.scrim._busy = true; // nothing can be typed while it saves, so nothing typed gets lost
      go.textContent = "Saving…";
      const r = await o.send(m);
      go.disabled = false; back.disabled = false; close.scrim._busy = false; go.textContent = "Save";
      if (r.status === 401) return;
      if (r.status === 200) { close(); await o.done(r.data); return; }
      if (r.status === 409) { close(); o.conflict(); return; }
      if (r.status === 422) { close(); o.invalid(r.data); return; }
      err.textContent = AMC.errorText(r); err.classList.remove("hidden");
    } },
      o.list.length ? h("ul", { class: "diff" }, o.list) : h("p", { class: "msg warn" }, "No changes found."),
      o.extra,
      h("label", { class: "field" }, "Note for the history", msg), err,
      h("div", { class: "btns" }, back, go));
    close = modal([h("h2", {}, "Save your changes"), h("p", {}, o.intro), form], { wide: true });
  };
  AMC.conflictDialog = (what, mine, reload) => {
    const ta = h("textarea", { class: "raw", readonly: true, value: mine, "aria-label": "Your work as text" });
    let close;
    const copy = () => {
      ta.select();
      if (window.navigator && window.navigator.clipboard) window.navigator.clipboard.writeText(mine).catch(() => {});
      else if (document.execCommand) document.execCommand("copy");
      AMC.toast("Copied.");
    };
    close = modal([h("h2", {}, "Someone else saved first"),
      h("p", {}, "Another person changed " + what + " after you started. Saving now would replace their work, so nothing was saved. Copy your work below, load the newest version, then make your changes again."),
      ta,
      h("div", { class: "btns" },
        h("button", { class: "btn", type: "button", onclick: () => close() }, "Not now"),
        h("button", { class: "btn", type: "button", onclick: copy }, "Copy my work"),
        h("button", { class: "btn primary bad", type: "button", onclick: async () => { close(); await reload(); } }, "Load the newest version"))], { wide: true });
  };

  // ---------- addresses ----------
  //   /editor/?subject=maths&year=7            the content map
  //   /editor/packs/<id>[/lesson|/settings]    one activity
  //   /editor/search?q=   and   /editor/history
  // Sign-in does not redirect: it shows at the same address and, once signed in, the same view opens.
  const PACK_PATH = /^\/editor\/packs\/([A-Za-z0-9._-]{1,80})(\/lesson|\/settings)?\/?$/;
  async function nav(url, replace) {
    if (!(await leaveOK(url.split("?")[0]))) return;
    if (url !== here()) setUrl(url, replace);
    await showRoute();
  }
  const fail = (title, text) => { S.view = "error"; S.errTitle = title; S.err = text; document.title = title + " · Content editor"; };
  // opens the view the address bar names. A late answer of an earlier call never overwrites a newer view.
  async function showRoute() {
    const leaving = S.pack && S.pack.id;
    clearTimeout(S.valTimer); S.valSeq++; clearTimeout(S.lvalTimer); S.lvalSeq++;
    const seq = ++S.navSeq;
    S.idx = stateIdx();
    const path = location.pathname;
    const query = new URLSearchParams(location.search);
    const m = PACK_PATH.exec(path);
    if (m) {
      const tab = m[2] === "/lesson" ? "lesson" : m[2] === "/settings" ? "settings" : "pack";
      if (!(S.pack && S.pack.id === m[1])) {
        const r = await api("GET", "/packs/" + m[1]);
        if (seq !== S.navSeq || r.status === 401) return;
        S.lesson = null; S.pack = null;
        if (r.status === 200) AMC.questions.loadDoc(r.data);
        else fail(r.status === 404 ? "Page not found" : "Could not open this page", r.status === 404 ? "There is no such activity. It may have been retired." : AMC.errorText(r));
      }
      if (S.pack) {
        await AMC.refreshUnpublished(); // the status of the activity depends on what still waits to be published
        if (seq !== S.navSeq) return;
        if (tab === "lesson" && !S.pack.isNew && !(S.lesson && S.lesson.id === S.pack.id)) {
          const err = await AMC.lesson.open();
          if (seq !== S.navSeq) return;
          if (err) { S.lesson = null; fail("Could not open this page", err); render(); return; }
        }
        S.view = tab;
        document.title = AMC.activity.activityName() + " · Content editor";
        S.subject = S.pack.subject; S.year = S.pack.year;
        const want = query.get("item");
        if (want && tab === "pack") { const it = S.items.find((x) => x.id === want); if (it) S.open = it._uid; }
      }
    } else if (path === "/editor/" || path === "/editor") {
      S.pack = null; S.lesson = null;
      if (leaving) S.lastPack = leaving;
      const subject = query.get("subject"), year = query.get("year");
      if (subject === "maths" || subject === "english") S.subject = subject;
      if (year !== null && /^(\d|1[0-2])$/.test(year)) S.year = Number(year);
      const err = await AMC.map.loadMap();
      await AMC.refreshUnpublished();
      if (seq !== S.navSeq) return;
      if (err) fail("Could not open this page", err);
      else { S.view = "map"; document.title = "Content · Content editor"; }
    } else if (/^\/editor\/search\/?$/.test(path)) {
      S.pack = null; S.lesson = null;
      await AMC.pages.loadSearch();
      if (seq !== S.navSeq) return;
      S.view = "search"; document.title = "Search · Content editor";
    } else if (/^\/editor\/history\/?$/.test(path)) {
      S.pack = null; S.lesson = null;
      await AMC.pages.loadHistory();
      if (seq !== S.navSeq) return;
      S.view = "history"; document.title = "History · Content editor";
    } else fail("Page not found", "There is no such page in the editor.");
    const moved = S.shown !== path;
    S.shown = path;
    render();
    if (S.view === "pack") { AMC.questions.validateSoon(0); const open = S.open && document.querySelector('[data-uid="' + S.open + '"]'); if (open) { open.scrollIntoView({ block: "center" }); return; } }
    if (S.view === "lesson") AMC.lesson.validateSoon(0);
    if (moved) window.scrollTo(0, 0);
    if (S.view === "search" && moved && !S.search.q) { const q = document.getElementById("q"); if (q) q.focus(); }
    if (S.view === "map" && S.lastPack) { // back from an activity: show it again instead of the top of a long list
      const row = document.querySelector('[data-pack="' + S.lastPack + '"]');
      S.lastPack = null;
      if (row) { row.scrollIntoView({ block: "center" }); row.classList.add("flash"); }
    }
  }
  window.addEventListener("popstate", async () => {
    if (S.ignorePops > 0) { S.ignorePops--; return; }
    if (!S.csrf) { S.idx = stateIdx(); return; }
    if (!(await leaveOK(location.pathname))) {
      const d = S.idx - stateIdx();
      if (d) { S.ignorePops++; history.go(d); }
      return;
    }
    Array.from(document.querySelectorAll(".scrim")).forEach((el) => el._dismiss()); // a dialog belongs to the page that was left
    await showRoute();
  });

  function viewError() {
    return h("div", {}, AMC.topbar(), h("main", { class: "wrap" }, h("div", { class: "head" }, h("h2", {}, S.errTitle)),
      h("p", { class: "msg", role: "alert" }, S.err), h("p", {}, h("button", { class: "btn", type: "button", onclick: () => nav(here()) }, "Try again"), " ", link(AMC.mapUrl(), "btn", "Go to the content"))));
  }
  // Redrawing the page replaces every element: remember which one had the keyboard focus and give it back.
  const nameOfEl = (el) => el.getAttribute("aria-label") || el.textContent.slice(0, 60);
  const within = (uidv) => (uidv ? document.querySelector('[data-uid="' + uidv + '"]') : $app);
  function focusMark() {
    const el = document.activeElement;
    if (!el || !el.closest || el === document.body || el.closest(".scrim")) return null;
    const li = el.closest("[data-uid]"), uidv = li ? li.getAttribute("data-uid") : null, tag = el.tagName.toLowerCase(), box = within(uidv);
    if (!box) return null;
    const name = nameOfEl(el);
    return { uidv, tag, name, n: Array.from(box.querySelectorAll(tag)).filter((x) => nameOfEl(x) === name).indexOf(el) };
  }
  function refocus(m) {
    const box = m && within(m.uidv);
    if (!box) return;
    const same = Array.from(box.querySelectorAll(m.tag)).filter((x) => nameOfEl(x) === m.name);
    const el = same[m.n] || same[0] || (m.uidv ? box.querySelector("button.main") : null);
    if (el) el.focus({ preventScroll: true });
  }
  function render() {
    const v = S.view;
    const mark = focusMark();
    $app.replaceChildren(v === "login" ? viewLogin() : v === "map" ? AMC.map.view() : v === "pack" || v === "lesson" || v === "settings" ? AMC.activity.view() : v === "search" ? AMC.pages.searchView() : v === "history" ? AMC.pages.historyView() : viewError());
    refocus(mark);
    // on a phone the years scroll sideways: keep the chosen one in view
    const years = v === "map" && document.querySelector(".years"), cur = years && years.querySelector(".year.cur");
    if (cur && cur.offsetLeft !== undefined) years.scrollLeft = cur.offsetLeft - years.offsetLeft - (years.clientWidth - cur.offsetWidth) / 2;
  }
  // Ctrl+S (Cmd+S) saves
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || String(e.key).toLowerCase() !== "s") return;
    e.preventDefault();
    const b = document.getElementById("save");
    if (b && !b.disabled && !document.querySelector(".scrim")) b.click();
  });
  Object.assign(AMC, { render, nav, signOut });

  async function start() {
    await AMC.refreshUnpublished();
    // Session ran out mid-edit: after signing in again keep the edited work (the saved copy would replace it).
    const pm = PACK_PATH.exec(location.pathname);
    if (S.pack && AMC.activity.isDirty() && pm && pm[1] === S.pack.id) {
      S.view = pm[2] === "/lesson" && S.lesson ? "lesson" : "pack";
      render();
      if (S.view === "lesson") AMC.lesson.validateSoon(0); else AMC.questions.validateSoon(0);
      return;
    }
    await showRoute();
  }
  AMC.ready = (async function init() {
    const r = await api("GET", "/session");
    if (r.status === 200) { S.csrf = r.data.csrf; S.user = r.data.user; await start(); }
    else { S.view = "login"; S.idx = stateIdx(); document.title = "Sign in · Content editor"; render(); }
  })();
})();
