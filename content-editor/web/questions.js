// The questions of one activity: the list, the form for every type of question, checking and saving.
"use strict";
(function () {
  const AMC = window.AMC;
  const { S, h, api, clone, strip, same, cut, plural, uid, fid, modal, confirmBox, note, toast, aedt, actions, draftDrop, plain, readable, fingerprint } = AMC;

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
  const TYPE_NAMES = { mcq: "Multiple choice", numeric: "Number answer", series: "Put in order", pairs: "Match pairs", category: "Sort into groups", word: "Spell a word", cloze: "Fill the gaps" };
  const FIELD_NAMES = { text: "question", prompt: "question", options: "answers", correct: "correct answer", figure: "picture", skill: "trail step" };

  const textOf = (it) => (it.type === "word" ? "Word: " + (it.answer || "") : it.type === "cloze" ? it.text || "" : it.prompt || "");
  const fresh = (items) => clone(items).map((it) => { it._uid = uid(); return it; });
  const qDirty = () => !!S.pack && !same(strip(S.items), S.orig);
  const hasBadData = () => S.items.some((it) => it.figure && it.figure._bad);

  function loadDoc(doc) {
    S.pack = doc;
    S.orig = clone(doc.items);
    S.items = fresh(doc.items);
    S.open = null;
    S.val = { state: "idle", errors: [], warnings: [] };
    S.issuesOpen = false;
    S.restored = null;
    S.qfilter = { text: "", type: "", difficulty: "", problems: false };
    S.qmark = { base: doc.base, h: fingerprint(doc.items) };
    const d = AMC.draftGet("q", doc.id);
    if (d && Array.isArray(d.items) && d.items.length && d.items.every((x) => x && typeof x === "object" && TYPES.includes(x.type)) && !same(d.items, S.orig)) {
      S.items = fresh(d.items);
      const stale = d.h ? d.h !== S.qmark.h : d.base !== doc.base;
      // somebody saved since these edits were started: keep the old starting point, so the server refuses to overwrite
      if (stale && d.base) { S.pack.base = d.base; S.qmark = { base: d.base, h: d.h }; }
      S.restored = { at: d.at, stale };
    } else if (d) draftDrop("q", doc.id);
  }
  async function reload() {
    const r = await api("GET", "/packs/" + encodeURIComponent(S.pack.id));
    if (r.status === 200) loadDoc(r.data);
    return r.status === 200;
  }

  // Questions are cut into the three steps of the trail by their position (scripts/gen_skills.py makes the same split).
  function rungOf(pos, n) {
    if (n <= 20) return pos <= 6 ? 0 : pos <= 13 ? 1 : 2;
    return pos <= Math.floor(n / 3) ? 0 : pos <= Math.floor((2 * n) / 3) ? 1 : 2;
  }
  function rungMoves() {
    const on = S.orig.length, origPos = new Map(S.orig.map((it, i) => [it.id, i + 1]));
    return S.items.filter((it, i) => it.id && !it.skill && rungOf(origPos.get(it.id), on) !== rungOf(i + 1, S.items.length)).length;
  }
  function itemState(it) {
    if (!it.id) return "new";
    const o = S.orig.find((x) => x.id === it.id);
    return o && !same(strip(it), o) ? "chg" : "";
  }
  const issuesFor = (i) => S.val.errors.filter((e) => e.item === i + 1).length;
  const errsFor = (i) => S.val.errors.filter((e) => e.item === i + 1).map((e) => h("div", {}, (FIELD_NAMES[e.field] ? cap(FIELD_NAMES[e.field]) + ": " : "") + plain(e.message)));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // the boxes the checker complains about get a red edge
  function markFields(li, i) {
    const bad = new Set(S.val.errors.filter((e) => e.item === i + 1).map((e) => (e.field === "correct" ? "options" : e.field)));
    for (const el of li.querySelectorAll("[data-field]")) el.classList.toggle("bad", bad.has(el.getAttribute("data-field")));
  }

  // Size of a question by FORMAT-CONSTRAINTS: answer size A1 to A4, question size Q1 to Q3.
  function answerTexts(it) {
    if (it.type === "mcq") return it.options || [];
    if (it.type === "series") return it.steps || [];
    if (it.type === "pairs") return (it.pairs || []).flatMap((x) => [x.left, x.right]);
    if (it.type === "category") return (it.items || []).map((x) => x.text);
    if (it.type === "numeric") return [String(it.answer == null ? "" : it.answer)];
    return [];
  }
  function sizeBadge(it) {
    const len = (x) => [...String(x == null ? "" : x)].length;
    const q = len(it.prompt != null ? it.prompt : it.text), a = Math.max(0, ...answerTexts(it).map(len));
    if (a <= 30 && q <= 150) return null;
    return h("span", { class: "badge chg size", title: "Long text: only games with a large layout can show this question." }, "Long");
  }

  // ---------- the list ----------
  // what a person can read in a question (not the field names, which would match "answer" or "type" everywhere)
  const words = (v) => (v && typeof v === "object" ? Object.entries(v).filter(([k]) => k !== "type" && k !== "topic" && k !== "kind").map(([, x]) => words(x)).join(" ") : String(v));
  const filtering = () => { const f = S.qfilter; return !!(f.text || f.type || f.difficulty || f.problems); };
  function visible(it, i) {
    const f = S.qfilter;
    if (it._uid === S.open) return true;
    if (f.type && it.type !== f.type) return false;
    if (f.difficulty && String(it.difficulty) !== f.difficulty) return false;
    if (f.problems && !issuesFor(i)) return false;
    return !f.text || words(strip(it)).toLowerCase().includes(f.text.toLowerCase());
  }
  function itemRow(it, i) {
    const li = h("li", { class: "item" + (S.open === it._uid ? " open" : ""), "data-uid": it._uid }, lineEl(it, i), S.open === it._uid ? itemEditor(it, i) : null);
    if (S.open === it._uid) markFields(li, i);
    return li;
  }
  function move(i, d) {
    const j = i + d, a = S.items;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    changed(true);
  }
  async function remove(i) {
    const it = S.items[i];
    if (!(await confirmBox("Delete this question?", "“" + cut(textOf(it) || "Empty question", 120) + "” is removed when you save. You can undo a save from History.", "Delete", true))) return;
    const pack = S.pack.id;
    S.items.splice(i, 1);
    if (S.open === it._uid) S.open = null;
    changed(true);
    toast("Question deleted.", { label: "Undo", run: () => {
      if (!S.pack || S.pack.id !== pack || S.items.some((x) => x._uid === it._uid || (it.id && x.id === it.id))) return;
      S.items.splice(Math.min(i, S.items.length), 0, it);
      S.open = it._uid;
      changed(true);
      scrollTo(it._uid);
    } });
  }
  function duplicate(i) {
    const c = clone(strip(S.items[i]));
    delete c.id; delete c.seq;
    c._uid = uid();
    S.items.splice(i + 1, 0, c);
    S.open = c._uid;
    changed(true);
    scrollTo(c._uid);
  }
  function moveTo(i) {
    AMC.formDialog("Move question " + (i + 1), null, [{ key: "pos", label: "New position (1 to " + S.items.length + ")", value: String(i + 1) }], "Move", async (v) => {
      const p = Number(v.pos);
      if (!Number.isInteger(p) || p < 1 || p > S.items.length) return "Type a number from 1 to " + S.items.length + ".";
      const [it] = S.items.splice(i, 1);
      S.items.splice(p - 1, 0, it);
      changed(true);
      return "";
    });
  }
  const questionActions = (it, i) => [
    { label: "Duplicate", run: () => duplicate(i) },
    { label: "Move up", disabled: i === 0, run: () => move(i, -1) },
    { label: "Move down", disabled: i === S.items.length - 1, run: () => move(i, 1) },
    { label: "Move to position…", run: () => moveTo(i) },
    { label: "Copy to another activity…", run: () => transfer(it, false) },
    { label: "Move to another activity…", run: () => transfer(it, true) },
    { label: "Delete question", danger: true, run: () => remove(i) },
  ];
  function lineEl(it, i) {
    const isOpen = S.open === it._uid, ne = issuesFor(i), st = itemState(it);
    return h("div", { class: "line" },
      h("span", { class: "no" }, i + 1),
      h("button", { class: "main", type: "button", "aria-expanded": isOpen ? "true" : "false", onclick: () => { S.open = isOpen ? null : it._uid; AMC.render(); } },
        h("span", { class: "chip t-" + it.type }, h("span", { class: "full" }, TYPE_NAMES[it.type] || it.type), h("span", { class: "short" }, TYPE_SHORT[it.type] || it.type)),
        h("span", { class: "dif" }, AMCDifficulty.word(it.difficulty)),
        it.figure ? h("span", { class: "tag" }, "picture") : null,
        h("span", { class: "txt" }, cut(textOf(it), 100) || "(empty question)")),
      sizeBadge(it),
      ne ? h("span", { class: "badge e" }, plural(ne, "error")) : null,
      st === "new" ? h("span", { class: "badge new" }, "new") : st === "chg" ? h("span", { class: "badge chg" }, "edited") : null,
      h("span", { class: "acts" }, AMC.more("question " + (i + 1), questionActions(it, i))));
  }
  function scrollTo(u) {
    const el = document.querySelector('[data-uid="' + u + '"]');
    if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); }
  }

  function blank(type) {
    const b = { type, difficulty: 1, topic: S.pack.topic, explanation: "", _uid: uid() };
    if (type === "mcq") Object.assign(b, { prompt: "", options: ["", "", "", ""], correct: null }); // the editor must choose
    if (type === "numeric") Object.assign(b, { prompt: "", answer: "" });
    if (type === "series") Object.assign(b, { prompt: "", steps: ["", "", ""] });
    if (type === "pairs") Object.assign(b, { prompt: "", pairs: [{ left: "", right: "" }, { left: "", right: "" }, { left: "", right: "" }] });
    if (type === "category") Object.assign(b, { prompt: "", categories: ["", ""], items: [{ text: "", category: "" }, { text: "", category: "" }, { text: "", category: "" }] });
    if (type === "word") Object.assign(b, { answer: "", hint: "", letters: "" });
    if (type === "cloze") Object.assign(b, { text: "", gaps: {} });
    return b;
  }
  function addItem(type) {
    const it = blank(type);
    S.items.push(it);
    S.open = it._uid;
    changed(true);
    scrollTo(it._uid);
    const first = document.querySelector(".item.open .editor textarea, .item.open .editor input");
    if (first) first.focus({ preventScroll: true });
  }
  function addBar() {
    const sel = h("select", { "aria-label": "Type of the new question", class: "inp auto" }, TYPES.map((t) => h("option", { value: t }, TYPE_NAMES[t])));
    if (S.items.length) sel.value = S.items[S.items.length - 1].type;
    return h("span", { class: "addbar" }, sel, h("button", { class: "btn primary", type: "button", onclick: () => addItem(sel.value) }, "+ Add question"));
  }
  async function sortByDifficulty() {
    if (!(await confirmBox("Sort by difficulty?", "Questions are put in the order easy, medium, hard. The order decides which step of the trail a question is in.", "Sort"))) return;
    S.items = S.items.map((it, i) => [it, i]).sort((x, y) => (Number(x[0].difficulty) || 0) - (Number(y[0].difficulty) || 0) || x[1] - y[1]).map((x) => x[0]);
    changed(true);
  }

  // ---------- copy or move to another activity (saved questions only) ----------
  async function transfer(it, moving) {
    if (qDirty() || !it.id) { note("Save first", "Save your changes, then " + (moving ? "move" : "copy") + " the question."); return; }
    if (moving && S.items.length === 1) { note("Cannot move it", "An activity cannot be left with no questions. Retire the activity instead."); return; }
    const err = await AMC.map.loadMap();
    if (err) { note("That did not work", err); return; }
    const pick = { subject: S.pack.subject, year: S.pack.year, to: "" };
    const box = h("div", {});
    const msg = h("p", { class: "msg hidden", role: "alert" });
    const go = h("button", { class: "btn primary", type: "button" }, moving ? "Move" : "Copy");
    const draw = () => {
      const sub = S.map.subjects.find((s) => s.id === pick.subject);
      const y = sub.years[pick.year];
      const list = y.outcomes.flatMap((o) => o.activities.map((a) => [a, o.name])).concat(y.loose.map((a) => [a, ""]))
        .map(([a, group]) => [AMC.map.newPackId(sub.id, y.year, a), (group ? group + " › " : "") + a.studentName, a.status])
        .filter(([id, , status]) => id && id !== S.pack.id && status !== "retired");
      if (!list.some((x) => x[0] === pick.to)) pick.to = list.length ? list[0][0] : "";
      go.disabled = !pick.to;
      const sel = (label, value, options, on) => h("label", { class: "field" }, label, h("select", { class: "inp", value, onchange: (e) => on(e.target.value) }, options.map(([v, t]) => h("option", { value: v, selected: String(v) === String(value) }, t))));
      box.replaceChildren(
        sel("Subject", pick.subject, S.map.subjects.map((s) => [s.id, s.name]), (v) => { pick.subject = v; draw(); }),
        sel("Year", pick.year, sub.years.map((x) => [x.year, AMC.yearName(x.year)]), (v) => { pick.year = Number(v); draw(); }),
        list.length ? sel("Activity", pick.to, list.map((x) => [x[0], x[1]]), (v) => { pick.to = v; }) : h("p", { class: "hint" }, "No activities in that year yet."));
    };
    draw();
    const close = modal([h("h2", {}, (moving ? "Move" : "Copy") + " this question"), h("p", {}, "“" + cut(textOf(it), 100) + "”"), box, msg,
      h("div", { class: "btns" }, h("button", { class: "btn", type: "button", onclick: () => close() }, "Cancel"), go)]);
    go.addEventListener("click", async () => {
      go.disabled = true;
      const r = await AMC.map.change("copyItems", { from: S.pack.id, to: pick.to, itemIds: [it.id], move: moving }, { base: S.pack.base });
      go.disabled = false;
      if (r.error) { msg.textContent = r.error; msg.classList.remove("hidden"); return; }
      close();
      await reload();
      AMC.render(); validateSoon(0);
      toast(moving ? "Question moved." : "Question copied.");
    });
  }

  // ---------- chips, banner, side panel ----------
  function chipsKids() {
    const counts = {};
    S.items.forEach((it) => (counts[it.type] = (counts[it.type] || 0) + 1));
    const diffs = S.items.some((it) => it.type === "mcq" || it.type === "numeric")
      ? AMCDifficulty.lines(S.items).map((x) => h("span", { class: "chip" + (x.short ? " short" : ""), title: "Short multiple choice and number questions at this difficulty. A quick game needs at least " + AMCDifficulty.TARGET + " of each." }, x.word + ": " + x.mcq + " choice, " + x.numeric + " number"))
      : [];
    return [h("span", { class: "chip" }, plural(S.items.length, "question")), Object.keys(counts).map((t) => h("span", { class: "chip t-" + t }, TYPE_NAMES[t] + ": " + counts[t])),
      diffs.length ? h("span", { class: "chiplabel" }, "Quick game, short questions (" + AMCDifficulty.TARGET + " of each wanted):") : null, diffs];
  }
  function bannerKids() {
    const dirty = qDirty(), nerr = S.val.errors.length, bad = hasBadData();
    let state;
    if (S.val.state === "checking") state = h("span", { class: "state" }, "Checking…");
    else if (bad) state = h("span", { class: "state err" }, "The picture data cannot be read");
    else if (nerr) state = h("span", { class: "state err" }, plural(nerr, "error") + " to fix before saving");
    else if (S.val.state === "idle") state = h("span", { class: "state" }, dirty ? "Not checked yet" : "");
    else state = h("span", { class: "state ok" }, "No errors");
    const discard = h("button", { class: "btn", type: "button", disabled: !dirty, onclick: async () => {
      if (!(await confirmBox("Discard your changes?", "Your unsaved changes to these questions will be lost.", "Discard", true))) return;
      draftDrop("q", S.pack.id);
      if (S.restored && S.restored.stale) await reload(); // show what is saved now, not what the old edits started from
      else { S.items = fresh(S.orig); S.open = null; S.restored = null; }
      AMC.render(); validateSoon(0);
    } }, "Discard");
    const out = [h("div", { class: "banner" },
      h("span", { class: "state" + (dirty ? " dirty" : "") }, dirty ? "Unsaved changes" : "All saved"),
      state, h("span", { class: "grow" }), discard,
      h("button", { class: "btn primary", type: "button", id: "save", disabled: !dirty || nerr > 0 || bad || S.val.state === "checking", onclick: openSave }, "Save"))];
    if (S.restored && dirty) out.push(h("p", { class: "msg warn", id: "restored" }, "Unsaved changes from " + aedt(S.restored.at) + " were brought back. ",
      S.restored.stale ? "Someone else has saved these questions since, so saving will be refused to protect their work. Copy what you need, then discard these edits. " : "",
      S.restored.stale ? [h("button", { class: "linkbtn", type: "button", onclick: () => AMC.conflictDialog("these questions", myWork(), discardAndReload) }, "Copy my changes"), " · "] : null,
      h("button", { class: "linkbtn", type: "button", onclick: () => discard.click() }, "Discard them")));
    const moved = rungMoves();
    if (moved) out.push(h("p", { class: "msg warn" }, plural(moved, "question") + " will move to a different step of the trail, because steps follow the order of the questions."));
    return out;
  }
  // the questions that differ from what was loaded, as text a person can read and copy
  function myWork() {
    const orig = new Map(S.orig.map((o) => [o.id, o]));
    const changedItems = S.items.map((it, i) => (it.id && same(orig.get(it.id), strip(it)) ? null : "Question " + (i + 1) + " (" + TYPE_NAMES[it.type] + ")\n" + readable({ ...strip(it), type: undefined }, "  "))).filter(Boolean);
    const gone = S.orig.filter((o) => !S.items.some((it) => it.id === o.id)).map((o) => "Deleted or not in your copy: " + textOf(o));
    return changedItems.concat(gone).join("\n\n") || "No changed questions.";
  }
  const discardAndReload = async () => { draftDrop("q", S.pack.id); await reload(); AMC.render(); validateSoon(0); };
  function issuePanel(v, what) {
    const list = (arr, cls) => h("ul", {}, arr.map((e) => h("li", { class: cls }, h("button", { type: "button", onclick: () => jump(e.item) },
      h("span", { class: "where" }, (e.item ? what + " " + e.item : "Whole " + (what === "Section" ? "lesson" : "activity")) + (e.field ? " · " + (FIELD_NAMES[e.field] || e.field) : "")), plain(e.message)))));
    return [h("h3", {}, "Checks"),
      v.state === "checking" ? h("p", { class: "hint" }, "Checking…") : null,
      v.errors.length ? list(v.errors, "e") : v.state === "ok" ? h("p", { class: "msg ok" }, "No errors.") : h("p", { class: "hint" }, "Errors and notes show here."),
      v.warnings.length ? [h("h3", {}, "Notes (you can still save)"), list(v.warnings, "w")] : null];
  }
  function mobileIssues(v, what) {
    const n = v.errors.length;
    const label = v.state === "checking" ? "Checking…" : n ? plural(n, "error") : "No errors" + (v.warnings.length ? " · " + plural(v.warnings.length, "note") : "");
    return h("div", { class: "mobile-issues" },
      S.issuesOpen ? h("div", { class: "sheet" }, issuePanel(v, what)) : null,
      h("button", { class: "btn small wide", type: "button", onclick: () => { S.issuesOpen = !S.issuesOpen; AMC.render(); } }, (S.issuesOpen ? "Hide checks: " : "Checks: ") + label));
  }
  function jump(item) {
    if (!item) return;
    S.issuesOpen = false;
    if (S.view === "lesson") { AMC.lesson.jump(item); return; }
    S.open = S.items[item - 1] ? S.items[item - 1]._uid : null;
    AMC.render();
    scrollTo(S.open);
  }

  // an edit was made: redraw what shows state; the open form is left alone so typing keeps its focus
  function changed(rebuild) {
    AMC.draftSoon();
    if (S.view === "lesson") { AMC.lesson.changed(rebuild); return; }
    validateSoon(600);
    if (rebuild) AMC.render(); else soft();
  }
  function soft() {
    if (S.view !== "pack") return;
    const $ = (id) => document.getElementById(id);
    if (!$("chips")) return;
    $("chips").replaceChildren(...chipsKids().flat(Infinity).filter(Boolean));
    AMC.activity.refreshTabs();
    $("banner-area").replaceChildren(...bannerKids());
    $("side-issues").replaceChildren(...issuePanel(S.val, "Question").flat(Infinity).filter(Boolean));
    $("mob").replaceChildren(mobileIssues(S.val, "Question"));
    const rows = new Map(Array.from(document.querySelectorAll("li.item")).map((li) => [li.getAttribute("data-uid"), li]));
    S.items.forEach((it, i) => {
      const li = rows.get(it._uid);
      if (!li) return;
      const old = li.querySelector(":scope > .line");
      // the line being used from the keyboard is left alone, so it keeps the focus
      if (old && !(document.activeElement && document.activeElement.closest && document.activeElement.closest(".line") === old)) old.replaceWith(lineEl(it, i));
      const box = li.querySelector(".ed-errs");
      if (box) { box.replaceChildren(...errsFor(i)); markFields(li, i); }
    });
  }

  // ---------- form helpers (also used by the lesson) ----------
  function counter(el, max) {
    const c = h("span", { class: "ctr" });
    const upd = () => { const n = [...el.value].length; c.textContent = n + " of " + max; c.classList.toggle("bad", n > max); };
    el.addEventListener("input", upd); upd();
    return c;
  }
  function txt(obj, key, label, max, opts) {
    opts = opts || {};
    const id = fid();
    const el = h(opts.area ? "textarea" : "input", { id, rows: opts.area ? 3 : null, value: obj[key] == null ? "" : obj[key], oninput: (e) => {
      if (opts.optional && e.target.value === "") delete obj[key]; else obj[key] = e.target.value;
      changed(false);
    } });
    return h("label", { class: "field", for: id, "data-field": key }, label, max ? counter(el, max) : null, el, opts.hint ? h("p", { class: "hint" }, opts.hint) : null);
  }
  const check = (label, on, set, hint) => h("div", {}, h("label", { class: "check" }, h("input", { type: "checkbox", checked: on, onchange: (e) => set(e.target.checked) }), label), hint ? h("p", { class: "hint" }, hint) : null);
  const x = (label, disabled, run) => h("button", { class: "btn small icon", type: "button", "aria-label": label, title: label, disabled, onclick: run }, "×");
  const upDown = (arr, i, rebuild) => [
    h("button", { class: "btn small icon", type: "button", "aria-label": "Move up", disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; rebuild(); } }, "↑"),
    h("button", { class: "btn small icon", type: "button", "aria-label": "Move down", disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; rebuild(); } }, "↓"),
  ];
  const countLine = (n, lo, hi, what) => h("span", { class: "ctr" + (n < lo || n > hi ? " bad" : "") }, n + " of " + hi + " " + what);
  const addRow = (label, disabled, run) => h("button", { class: "btn small addrow", type: "button", disabled, onclick: run }, "+ " + label);
  const inp = (value, label, on, extra) => h("input", { class: "inp", value: value == null ? "" : value, "aria-label": label, ...extra, oninput: (e) => on(e.target.value) });

  // A picture drawn from data (a figure on a question, a diagram in a lesson): {kind, data, alt}.
  // holder[key] is the picture; opts.needed offers the "needed to answer" tick.
  function pictureEditor(holder, key, label, opts) {
    opts = opts || {};
    const d = holder[key];
    const kinds = AMCDiagrams.KINDS;
    const id = fid();
    const sel = h("select", { id, class: "inp", onchange: async (e) => {
      const k = e.target.value;
      if (d && d.kind !== k && !same(d.data, AMCDiagrams.SAMPLES[d.kind] || {}) && !(await confirmBox("Change the picture?", "What you filled in for this picture is replaced.", "Change"))) { e.target.value = d.kind; return; }
      if (!k) delete holder[key];
      else holder[key] = { kind: k, data: clone(AMCDiagrams.SAMPLES[k] || {}), alt: d ? d.alt || "" : "" };
      holder._popen = true;
      changed(true);
    } }, h("option", { value: "" }, "No picture"), Object.keys(kinds).map((k) => h("option", { value: k, selected: !!d && d.kind === k }, kinds[k].name)),
    d && !kinds[d.kind] ? h("option", { value: d.kind, selected: true }, d.kind) : null);
    const box = h("details", { class: "picture", "data-field": key }, h("summary", {}, label + ": " + (d ? (kinds[d.kind] ? kinds[d.kind].name : d.kind) : "none")));
    if (holder._popen) box.open = true;
    box.addEventListener("toggle", () => { holder._popen = box.open; });
    box.append(h("label", { class: "field", for: id }, "Kind of picture", sel));
    if (!d) return box;
    if (!d.data || typeof d.data !== "object") d.data = {};
    const alt = inp(d.alt, "Description of the picture", (v) => { d.alt = v; changed(false); });
    box.append(h("label", { class: "field" }, "Describe the picture in words (read out to students who cannot see it)", counter(alt, 140), alt),
      h("p", { class: "hint" }, "The picture starts with example numbers. Change them to yours."),
      AMCDiagrams.form(h, d.kind, d.data, (rebuild) => changed(rebuild)));
    if (opts.needed) box.append(check("The question cannot be answered without the picture", d.needed === true, (on) => { if (on) d.needed = true; else delete d.needed; changed(false); }));
    const err = h("p", { class: "msg" + (d._bad ? "" : " hidden"), role: "alert" }, "This is not valid picture data yet.");
    const ta = h("textarea", { class: "raw", rows: 6, spellcheck: "false", "aria-label": "Raw picture data", oninput: (e) => {
      d._typed = e.target.value;
      try { const v = JSON.parse(e.target.value); if (!v || typeof v !== "object") throw new Error("not an object"); d.data = v; delete d._bad; err.classList.add("hidden"); } catch (x2) { d._bad = true; err.classList.remove("hidden"); }
      changed(false);
    } }, d._bad ? d._typed : JSON.stringify(d.data, null, 1));
    const adv = h("details", { class: "advanced" }, h("summary", {}, "Advanced: edit the raw data"), ta, err,
      h("button", { class: "btn small", type: "button", onclick: () => { delete d._bad; changed(true); } }, "Show it in the form again"));
    box.append(adv);
    return box;
  }

  // ---------- the form for one question ----------
  function itemEditor(it, idx) {
    const T = it.type, kids = [];
    const diffId = fid(), skillId = fid();
    const steps = S.pack.rungs || [];
    kids.push(h("div", { class: "row2" },
      h("label", { class: "field", for: diffId, "data-field": "difficulty" }, "Difficulty",
        h("select", { id: diffId, class: "inp", onchange: (e) => { it.difficulty = Number(e.target.value); changed(true); } }, [1, 2, 3, 4, 5].filter((d) => d <= 3 || Number(it.difficulty) === d).map((d) => h("option", { value: d, selected: Number(it.difficulty) === d }, d <= 3 ? AMCDifficulty.word(d) : "level " + d)))),
      h("label", { class: "field", for: skillId, "data-field": "skill" }, "Step of the trail",
        h("select", { id: skillId, class: "inp", onchange: (e) => { if (e.target.value) it.skill = e.target.value; else delete it.skill; changed(false); } },
          h("option", { value: "" }, "By its position in the list"), steps.map((r) => h("option", { value: r.id, selected: it.skill === r.id }, r.name)),
          it.skill && !steps.some((r) => r.id === it.skill) ? h("option", { value: it.skill, selected: true }, it.skill) : null))));
    if (T !== "word" && T !== "cloze") kids.push(txt(it, "prompt", "Question", L.prompt, { area: true }));
    kids.push({ mcq: mcqForm, numeric: numericForm, series: seriesForm, pairs: pairsForm, category: categoryForm, word: wordForm, cloze: clozeForm }[T](it));
    kids.push(txt(it, "explanation", "Explanation (shown after answering)", L.explanation, { area: true }));
    kids.push(pictureEditor(it, "figure", "Picture", { needed: true }));
    kids.push(check("Students may use a calculator", it.calculator === true, (on) => { if (on) it.calculator = true; else delete it.calculator; changed(false); }));
    for (const [key, label] of [["image", "Picture file"], ["audio", "Sound file"]]) {
      if (it[key]) kids.push(h("p", { class: "hint" }, label + ": " + it[key] + " ", h("button", { class: "btn small", type: "button", onclick: () => { delete it[key]; if (key === "image") delete it.image_alt; changed(true); } }, "Remove")));
    }
    if (it.image) kids.push(txt(it, "image_alt", "Description of the picture file", 140));
    kids.unshift(h("div", { class: "ed-errs msg", role: "status" }, errsFor(idx)));
    return h("div", { class: "editor" }, kids);
  }

  function mcqForm(it) {
    const multi = Array.isArray(it.correct);
    const rows = it.options.map((o, i) => {
      const mark = multi
        ? h("input", { type: "checkbox", "aria-label": "Answer " + (i + 1) + " is correct", checked: it.correct.includes(i), onchange: (e) => { it.correct = e.target.checked ? [...it.correct, i].sort() : it.correct.filter((v) => v !== i); changed(false); } })
        : h("input", { type: "radio", name: "c" + it._uid, "aria-label": "Answer " + (i + 1) + " is correct", checked: it.correct === i, onchange: () => { it.correct = i; changed(false); } });
      return h("div", { class: "li" }, mark, inp(o, "Answer " + (i + 1), (v) => { it.options[i] = v; changed(false); }),
        x("Remove answer " + (i + 1), it.options.length <= L.mcq.min, () => { it.options.splice(i, 1); if (multi) it.correct = it.correct.filter((v) => v !== i).map((v) => (v > i ? v - 1 : v)); else if (it.correct === i) it.correct = null; else if (it.correct > i) it.correct--; changed(true); }));
    });
    return h("div", {},
      h("div", { class: "field", "data-field": "options" }, "Answers (mark the correct one)", countLine(it.options.length, L.mcq.min, L.mcq.max, "answers"),
        h("div", { class: "list" }, rows),
        addRow("Add answer", it.options.length >= L.mcq.max, () => { it.options.push(""); changed(true); })),
      check("More than one answer is correct", multi, (on) => { it.correct = on ? (typeof it.correct === "number" ? [it.correct] : []) : (it.correct[0] ?? null); changed(true); }),
      txt(it, "expression", "Working (optional)", 0, { optional: true, hint: "A sum such as 3*2+1 that gives the correct answer. It is checked." }));
  }
  function numericForm(it) {
    const id = fid();
    return h("div", {},
      h("div", { class: "row2" },
        h("label", { class: "field", for: id, "data-field": "answer" }, "Correct answer (a number)", h("input", { id, class: "inp", inputmode: "decimal", value: it.answer == null ? "" : it.answer, oninput: (e) => { const v = e.target.value.trim(); it.answer = v !== "" && isFinite(Number(v)) ? Number(v) : v; changed(false); } })),
        txt(it, "unit", "Unit (optional)", L.numeric.unit, { optional: true })),
      h("div", { class: "row2" },
        txt(it, "expression", "Working (optional)", 0, { optional: true, hint: "A sum such as 3*2+1. It is checked." }),
        txt(it, "tolerance", "Allowed difference (optional)", 0, { optional: true, hint: "How far off still counts as right." })));
  }
  function seriesForm(it) {
    const rebuild = () => changed(true);
    const rows = it.steps.map((s, i) => h("div", { class: "li" }, h("span", { class: "no" }, i + 1), inp(s, "Step " + (i + 1), (v) => { it.steps[i] = v; changed(false); }), upDown(it.steps, i, rebuild),
      x("Remove step " + (i + 1), it.steps.length <= L.series.min, () => { it.steps.splice(i, 1); rebuild(); })));
    return h("div", { class: "field", "data-field": "steps" }, "Steps in the right order (the game shuffles them)", countLine(it.steps.length, L.series.min, L.series.max, "steps"),
      h("div", { class: "list" }, rows), addRow("Add step", it.steps.length >= L.series.max, () => { it.steps.push(""); rebuild(); }));
  }
  function pairsForm(it) {
    const rebuild = () => changed(true);
    const rows = it.pairs.map((p, i) => h("div", { class: "li" }, inp(p.left, "Left " + (i + 1), (v) => { p.left = v; changed(false); }), h("span", {}, "→"), inp(p.right, "Right " + (i + 1), (v) => { p.right = v; changed(false); }),
      x("Remove pair " + (i + 1), it.pairs.length <= L.pairs.min, () => { it.pairs.splice(i, 1); rebuild(); })));
    return h("div", { class: "field", "data-field": "pairs" }, "Pairs (each left matches its right)", countLine(it.pairs.length, L.pairs.min, L.pairs.max, "pairs"),
      h("div", { class: "list" }, rows), addRow("Add pair", it.pairs.length >= L.pairs.max, () => { it.pairs.push({ left: "", right: "" }); rebuild(); }));
  }
  function categoryForm(it) {
    const rebuild = () => changed(true);
    const selects = [];
    // which group each thing is in, by place: two groups may share a name for a moment while one is being typed
    it.items.forEach((y) => { y._g = y.category ? it.categories.indexOf(y.category) : -1; });
    const groupOptions = (cur) => [h("option", { value: "" }, "Choose a group"), it.categories.map((c) => h("option", { value: c, selected: cur === c }, c || "(unnamed group)"))].flat(Infinity);
    const cats = it.categories.map((c, i) => h("div", { class: "li" },
      inp(c, "Group " + (i + 1), (v) => { it.categories[i] = v; it.items.forEach((y) => { if (y._g === i) y.category = v; }); selects.forEach(([sel, y]) => sel.replaceChildren(...groupOptions(y.category))); changed(false); }),
      x("Remove group " + (i + 1), it.categories.length <= L.category.cmin, () => { it.categories.splice(i, 1); it.items.forEach((y) => { if (y._g === i) y.category = ""; }); rebuild(); })));
    const things = it.items.map((y, i) => {
      const sel = h("select", { class: "inp", "aria-label": "Group of thing " + (i + 1), onchange: (e) => { y.category = e.target.value; y._g = y.category ? it.categories.indexOf(y.category) : -1; changed(false); } }, groupOptions(y.category));
      selects.push([sel, y]);
      return h("div", { class: "li" }, inp(y.text, "Thing " + (i + 1), (v) => { y.text = v; changed(false); }), sel,
        x("Remove thing " + (i + 1), it.items.length <= L.category.imin, () => { it.items.splice(i, 1); rebuild(); }));
    });
    return h("div", {},
      h("div", { class: "field", "data-field": "categories" }, "Groups", countLine(it.categories.length, L.category.cmin, L.category.cmax, "groups"), h("div", { class: "list" }, cats),
        addRow("Add group", it.categories.length >= L.category.cmax, () => { it.categories.push(""); rebuild(); })),
      h("div", { class: "field", "data-field": "items" }, "Things to sort", countLine(it.items.length, L.category.imin, L.category.imax, "things"), h("div", { class: "list" }, things),
        addRow("Add thing", it.items.length >= L.category.imax, () => { it.items.push({ text: "", category: "" }); rebuild(); }), h("p", { class: "hint" }, "Do not use an = sign.")));
  }
  function wordForm(it) {
    return h("div", {},
      h("div", { class: "row2" },
        txt(it, "answer", "Word to spell (letters only)", L.word.max),
        txt(it, "letters", "Letters offered", L.word.pool, { hint: "Must hold every letter of the word." })),
      txt(it, "hint", "Clue", L.word.hint));
  }
  function clozeForm(it) {
    const used = () => [...new Set([...(it.text || "").matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]))].sort();
    const sync = () => {
      // words of a gap that is away for a moment (a bracket deleted and typed again) are kept and put back
      const keep = it._kept || (it._kept = { gaps: {}, choices: {} });
      Object.assign(keep.gaps, it.gaps); Object.assign(keep.choices, it.choices);
      const g = {}; used().forEach((n) => (g[n] = keep.gaps[n] || [""])); it.gaps = g;
      if (it.choices) { const c = {}; used().forEach((n) => (c[n] = keep.choices[n] || ["", ""])); it.choices = c; }
    };
    const id = fid();
    const t = h("textarea", { id, class: "gaptext", rows: 3, value: it.text || "", oninput: (e) => {
      it.text = e.target.value;
      if (used().join() === drawn) { changed(false); return; }
      // a gap appeared or went: its boxes are redrawn, and the cursor goes back where it was
      const at = e.target.selectionStart;
      sync(); changed(true);
      const el = document.querySelector(".item.open textarea.gaptext");
      if (el) { el.focus(); el.setSelectionRange(at, at); }
    } });
    const drawn = used().join(); // the gaps that have a box on screen now
    const words = (s) => s.split(",").map((v) => v.trim()).filter((v) => v !== "");
    const nodes = [h("label", { class: "field", for: id, "data-field": "text" }, "Sentence with gaps", counter(t, L.cloze.text), t, h("p", { class: "hint" }, "Write {{1}}, {{2}} or {{3}} where a word is missing."))];
    for (const n of used()) {
      nodes.push(h("label", { class: "field", "data-field": "gaps" }, "Words accepted in gap " + n, inp(((it.gaps && it.gaps[n]) || []).join(", "), "Words accepted in gap " + n, (v) => { it.gaps[n] = words(v); changed(false); }), h("p", { class: "hint" }, "Separate with commas. Up to " + L.cloze.fmax + " words.")));
      if (it.choices) nodes.push(h("label", { class: "field", "data-field": "choices" }, "Drop-down choices for gap " + n, inp((it.choices[n] || []).join(", "), "Drop-down choices for gap " + n, (v) => { it.choices[n] = words(v); changed(false); }), h("p", { class: "hint" }, "2 to 4 words, including the first accepted word.")));
    }
    nodes.push(check("Students choose from a drop-down list instead of typing", !!it.choices, (on) => { if (on) { it.choices = {}; used().forEach((n) => (it.choices[n] = [...((it.gaps && it.gaps[n]) || []).slice(0, 1), ""])); } else delete it.choices; changed(true); }));
    return h("div", {}, nodes);
  }

  // ---------- checking ----------
  function validateSoon(ms) {
    clearTimeout(S.valTimer);
    if (!S.pack) return;
    const seq = ++S.valSeq;
    if (!S.items.length) { S.val = { state: "idle", errors: [], warnings: [] }; if (S.view === "pack") soft(); return; }
    S.val.state = "checking";
    S.valTimer = setTimeout(async () => {
      if (!S.pack) return;
      const r = await api("POST", "/packs/" + encodeURIComponent(S.pack.id) + "/validate", { items: strip(S.items) });
      if (seq !== S.valSeq) return;
      if (r.status === 200) S.val = { state: r.data.ok ? "ok" : "bad", errors: r.data.errors || [], warnings: r.data.warnings || [] };
      else if (r.status === 429) { S.val = { state: "idle", errors: [], warnings: [] }; setTimeout(() => validateSoon(0), 5000); return; }
      else S.val = { state: "bad", errors: [{ item: 0, field: "", code: "tool", message: AMC.errorText(r) }], warnings: [] };
      if (S.view === "pack") soft();
    }, ms);
    if (ms > 0) { const b = document.getElementById("save"); if (b) b.disabled = true; }
  }

  // ---------- saving ----------
  const LABELS = { prompt: "question", text: "sentence", options: "answers", correct: "correct answer", explanation: "explanation", difficulty: "difficulty", figure: "picture", skill: "trail step", steps: "steps", pairs: "pairs", categories: "groups", items: "things", answer: "answer", hint: "clue", letters: "letters", gaps: "accepted words", choices: "drop-down choices", calculator: "calculator", unit: "unit", tolerance: "allowed difference", expression: "working" };
  const show = (v) => (v == null ? "(none)" : typeof v === "string" ? v : Array.isArray(v) && v.every((x2) => typeof x2 !== "object") ? v.join(", ") : JSON.stringify(v));
  function diffList() {
    const orig = new Map(S.orig.map((o) => [o.id, o]));
    const keep = new Set(S.items.filter((i) => i.id).map((i) => i.id));
    const out = [];
    S.items.forEach((it, i) => {
      if (!it.id) { out.push(h("li", {}, h("span", { class: "k" }, "Question " + (i + 1) + " added: "), cut(textOf(it), 100))); return; }
      const o = orig.get(it.id), a = strip(it), lines = [];
      for (const k of new Set([...Object.keys(o), ...Object.keys(a)])) {
        if (k === "seq" || k === "id" || same(o[k], a[k])) continue;
        const shown = (v) => (k === "correct" && v != null ? "answer " + [].concat(v).map((n) => n + 1).join(", ") : k === "figure" ? (v ? "a picture" : "(none)") : show(v));
        lines.push(h("div", {}, h("span", { class: "k" }, (LABELS[k] || k) + ": "), h("del", {}, cut(shown(o[k]), 70)), " → ", h("ins", {}, cut(shown(a[k]), 70))));
      }
      if (lines.length) out.push(h("li", {}, h("span", { class: "k" }, "Question " + (i + 1) + " changed"), lines));
    });
    S.orig.forEach((o, i) => { if (!keep.has(o.id)) out.push(h("li", {}, h("span", { class: "k" }, "Question " + (i + 1) + " deleted: "), cut(textOf(o), 100))); });
    if (S.orig.filter((o) => keep.has(o.id)).map((o) => o.id).join() !== S.items.filter((i) => i.id).map((i) => i.id).join()) out.push(h("li", {}, h("span", { class: "k" }, "The order changed")));
    return out;
  }
  function openSave() {
    const list = diffList();
    const isNew = S.pack.isNew;
    AMC.saveDialog({
      intro: isNew ? "The activity is saved as a draft. Students cannot see it until you make it live." : "Your changes are checked and saved. Students see them after the owner publishes.",
      list,
      send: (message) => api("PUT", "/packs/" + encodeURIComponent(S.pack.id), { base: S.pack.base, message, items: strip(S.items) }),
      suggested: isNew ? "Added the first questions" : "Updated " + S.pack.title,
      done: async (d) => {
        draftDrop("q", S.pack.id); S.restored = null;
        // stay where the editor was: same search and the same question open
        const filter = { ...S.qfilter }, at = S.items.findIndex((x) => x._uid === S.open);
        const openId = at >= 0 ? S.items[at].id : null;
        await AMC.refreshUnpublished();
        await reload();
        S.qfilter = filter;
        const again = at >= 0 ? S.items.find((x) => openId && x.id === openId) || S.items[at] : null;
        S.open = again ? again._uid : null;
        AMC.render(); validateSoon(0);
        if (again) scrollTo(again._uid);
        toast(d.noChange ? "Nothing had changed." : isNew ? "Saved as a draft." : "Saved. Students see it after the owner publishes.");
      },
      invalid: (d) => { S.val = { state: "bad", errors: d.errors || [], warnings: d.warnings || [] }; S.issuesOpen = true; AMC.render(); toast("Not saved. Fix the errors shown first."); },
      conflict: () => AMC.conflictDialog("these questions", myWork(), discardAndReload),
    });
  }

  // ---------- the tab ----------
  function toolbar() {
    const f = S.qfilter;
    const redraw = () => { const l = document.getElementById("items"); if (l) l.replaceChildren(...listKids()); };
    const sel = (label, key, options) => h("select", { class: "inp auto", "aria-label": label, onchange: (e) => { f[key] = e.target.value; redraw(); } }, options.map(([v, t]) => h("option", { value: v, selected: f[key] === v }, t)));
    return h("div", { class: "toolbar" },
      h("input", { class: "inp grow", type: "search", placeholder: "Find in these questions", "aria-label": "Find in these questions", value: f.text, oninput: (e) => { f.text = e.target.value; redraw(); } }),
      sel("Type", "type", [["", "All types"]].concat(TYPES.map((t) => [t, TYPE_NAMES[t]]))),
      sel("Difficulty", "difficulty", [["", "All difficulties"], ["1", "Easy"], ["2", "Medium"], ["3", "Hard"]]),
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: f.problems, onchange: (e) => { f.problems = e.target.checked; redraw(); } }), "Only with errors"));
  }
  function listKids() {
    const rows = S.items.map((it, i) => (visible(it, i) ? itemRow(it, i) : null)).filter(Boolean);
    if (filtering() && S.items.length) {
      const clear = () => { S.qfilter = { text: "", type: "", difficulty: "", problems: false }; AMC.render(); };
      rows.unshift(h("li", { class: "empty shown" }, rows.length ? "Showing " + rows.length + " of " + S.items.length + ". " : "No question matches. ", h("button", { class: "linkbtn", type: "button", onclick: clear }, "Show all")));
    }
    return rows;
  }
  function view() {
    const empty = !S.items.length;
    return [
      empty ? h("div", { class: "emptybox" }, h("h3", {}, "No questions yet"), h("p", {}, "Choose a type of question and add the first one. Then press Save."), addBar()) : null,
      empty ? null : h("div", { class: "chips", id: "chips" }, chipsKids()),
      h("div", { id: "banner-area" }, bannerKids()),
      h("div", { class: "layout" },
        h("div", {},
          S.items.length > 5 || filtering() ? toolbar() : null,
          S.items.length > 10 ? h("div", { class: "bottombar topadd" }, addBar()) : null,
          empty ? null : h("div", { class: "panel" }, h("ol", { class: "items", id: "items" }, listKids())),
          empty ? null : h("div", { class: "bottombar" }, addBar(), h("button", { class: "btn", type: "button", onclick: sortByDifficulty }, "Sort by difficulty"))),
        h("aside", { class: "panel issues side", id: "side-issues", "aria-label": "Checks" }, issuePanel(S.val, "Question"))),
      h("div", { id: "mob" }, mobileIssues(S.val, "Question"))];
  }

  AMC.questions = {
    view, loadDoc, reload, validateSoon, changed, qDirty, textOf, txt, check, counter, countLine, addRow, upDown, x, inp,
    pictureEditor, issuePanel, mobileIssues, TYPE_NAMES, markFields,
  };
})();
