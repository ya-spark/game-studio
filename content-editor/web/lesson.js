// The lesson of an activity: create, edit every section and picture, hide or show, retire.
"use strict";
(function () {
  const AMC = window.AMC;
  const { S, h, api, clone, strip, same, cut, plural, uid, fid, confirmBox, toast, aedt, draftDrop, plain, readable, fingerprint } = AMC;

  const LK = { title: [3, 60], summary: [10, 120], heading: [3, 50], para: [20, 320], pmax: 4, step: [5, 200], smin: 2, smax: 6, problem: [5, 160], answer: [1, 40], tip: [10, 200], terms: 4, term: [2, 30], meaning: [5, 100] };
  const SEC_NAMES = { explain: "Explanation", example: "Worked example", tip: "Tip", try: "Try it" };
  const Q = () => AMC.questions;

  const shapeOK = (l) => !!l && typeof l === "object" && !Array.isArray(l) && Array.isArray(l.sections) && l.sections.every((x) => x && typeof x === "object" && SEC_NAMES[x.type]);
  const withUids = (l) => { const c = clone(l); c.sections.forEach((x) => { x._uid = uid(); }); return c; };
  const rawChanged = () => S.lraw !== null && !!S.lesson && !!S.lesson.cur && S.lraw !== JSON.stringify(strip(S.lesson.cur), null, 2);
  const lDirty = () => !!(S.lesson && S.pack && S.lesson.id === S.pack.id && S.lesson.cur && (rawChanged() || !S.lesson.orig || !same(strip(S.lesson.cur), S.lesson.orig)));
  const hasBadData = () => !!S.lesson && !!S.lesson.cur && S.lesson.cur.sections.some((x) => (x.diagram && x.diagram._bad) || (x.steps || []).some((st) => st.diagram && st.diagram._bad));
  const secText = (x) => (x.type === "explain" || x.type === "example" ? x.heading || x.problem || "" : x.text || "");
  const errsFor = (i) => S.lval.errors.filter((e) => e.item === i + 1).map((e) => h("div", {}, plain(e.message)));

  // data: {lesson, base}; lesson null when the activity has none yet
  function load(id, data) {
    S.lesson = { id, base: data.base, mark: { base: data.base, h: fingerprint(data.lesson) }, orig: data.lesson ? clone(data.lesson) : null, cur: data.lesson ? withUids(data.lesson) : null, restored: null };
    S.lval = { state: "idle", errors: [], warnings: [] };
    S.lopen = null; S.lraw = null; S.rawErr = ""; S.issuesOpen = false;
    const d = AMC.draftGet("l", id);
    if (d && shapeOK(d.lesson) && !(S.lesson.orig && same(d.lesson, S.lesson.orig))) {
      S.lesson.cur = withUids(d.lesson);
      const stale = d.h ? d.h !== S.lesson.mark.h : d.base !== data.base;
      // as for questions: keep the old starting point, so the server refuses to overwrite a newer lesson
      if (stale && d.base) { S.lesson.base = d.base; S.lesson.mark = { base: d.base, h: d.h }; }
      S.lesson.restored = { at: d.at, stale };
    } else if (d) draftDrop("l", id);
  }
  // fetches the lesson of the open activity; returns an error text
  async function open() {
    const id = S.pack.id;
    const r = await api("GET", "/packs/" + encodeURIComponent(id) + "/lesson");
    if (r.status === 200) load(id, r.data);
    else if (r.status === 404 && r.data.base) load(id, { lesson: null, base: r.data.base });
    else return AMC.errorText(r);
    return "";
  }

  function create() {
    S.lesson.cur = withUids({
      title: cut(S.pack.title, LK.title[1]), summary: "", readMinutes: 3,
      sections: [{ type: "explain", heading: "", text: [""] }, { type: "example", heading: "", problem: "", steps: [{ text: "" }, { text: "" }], answer: "" }, { type: "try", text: "Ready to try it?", count: 5 }],
    });
    S.lopen = S.lesson.cur.sections[0]._uid;
    changed(true);
  }

  function changed(rebuild) {
    AMC.draftSoon();
    validateSoon(600);
    if (rebuild) { AMC.render(); return; }
    soft();
  }
  function soft() {
    if (S.view !== "lesson") return;
    const $ = (id) => document.getElementById(id);
    if (!$("banner-area") || !S.lesson.cur) return;
    $("banner-area").replaceChildren(...banner());
    $("side-issues").replaceChildren(...Q().issuePanel(S.lval, "Section").flat(Infinity).filter(Boolean));
    $("mob").replaceChildren(Q().mobileIssues(S.lval, "Section"));
    AMC.activity.refreshTabs();
    S.lesson.cur.sections.forEach((sec, i) => {
      const li = document.querySelector('[data-uid="' + sec._uid + '"]');
      if (!li) return;
      const old = li.querySelector(":scope > .line");
      if (old) old.replaceWith(sectionLine(sec, i));
      const box = li.querySelector(".ed-errs");
      if (box) box.replaceChildren(...errsFor(i));
    });
    const he = $("lesson-errs");
    if (he) he.replaceChildren(...S.lval.errors.filter((e) => !e.item).map((e) => h("div", {}, plain(e.message))));
  }
  function validateSoon(ms) {
    clearTimeout(S.lvalTimer);
    if (!S.lesson || !S.lesson.cur) return;
    S.lval.state = "checking";
    const seq = ++S.lvalSeq;
    S.lvalTimer = setTimeout(async () => {
      if (!S.lesson || !S.lesson.cur) return;
      if (hasBadData()) { S.lval = { state: "bad", errors: [{ item: 0, field: "", code: "json", message: "The raw data of a picture cannot be read." }], warnings: [] }; soft(); return; }
      const r = await api("POST", "/packs/" + encodeURIComponent(S.lesson.id) + "/lesson/validate", { lesson: strip(S.lesson.cur) });
      if (seq !== S.lvalSeq || !S.lesson) return;
      if (r.status === 200) S.lval = { state: r.data.ok ? "ok" : "bad", errors: r.data.errors || [], warnings: r.data.warnings || [] };
      else if (r.status === 429) { S.lval = { state: "idle", errors: [], warnings: [] }; setTimeout(() => validateSoon(0), 5000); return; }
      else S.lval = { state: "bad", errors: [{ item: 0, field: "", code: "tool", message: AMC.errorText(r) }], warnings: [] };
      soft();
    }, ms);
    if (ms > 0) { const b = document.getElementById("save"); if (b) b.disabled = true; }
  }

  function banner() {
    const dirty = lDirty(), v = S.lval, nerr = v.errors.length;
    let state;
    if (v.state === "checking") state = h("span", { class: "state" }, "Checking…");
    else if (nerr) state = h("span", { class: "state err" }, plural(nerr, "error") + " to fix before saving");
    else if (v.state === "idle") state = h("span", { class: "state" }, dirty ? "Not checked yet" : "");
    else state = h("span", { class: "state ok" }, "No errors");
    const discard = h("button", { class: "btn", type: "button", disabled: !dirty, onclick: async () => {
      if (!(await confirmBox("Discard your changes?", "Your unsaved changes to this lesson will be lost.", "Discard", true))) return;
      draftDrop("l", S.lesson.id);
      if (S.lesson.restored && S.lesson.restored.stale) await open();
      else { S.lesson.cur = S.lesson.orig ? withUids(S.lesson.orig) : null; S.lesson.restored = null; S.lraw = null; S.lopen = null; }
      validateSoon(0); AMC.render();
    } }, "Discard");
    const out = [h("div", { class: "banner" },
      h("span", { class: "state" + (dirty ? " dirty" : "") }, dirty ? "Unsaved changes" : "All saved"), state, h("span", { class: "grow" }), discard,
      h("button", { class: "btn primary", type: "button", id: "save", disabled: !dirty || nerr > 0 || v.state === "checking" || S.lraw !== null, title: S.lraw !== null ? "Apply or close the raw data first" : null, onclick: openSave }, "Save"))];
    if (S.lesson.restored && dirty) out.push(h("p", { class: "msg warn", id: "restored" }, "Unsaved changes from " + aedt(S.lesson.restored.at) + " were brought back. ",
      S.lesson.restored.stale ? "Someone else has saved this lesson since, so saving will be refused to protect their work. " : "",
      S.lesson.restored.stale ? [h("button", { class: "linkbtn", type: "button", onclick: () => AMC.conflictDialog("this lesson", readable(strip(S.lesson.cur)), discardAndReload) }, "Copy my work"), " · "] : null, h("button", { class: "linkbtn", type: "button", onclick: () => discard.click() }, "Discard them")));
    return out;
  }

  const discardAndReload = async () => { draftDrop("l", S.pack.id); await open(); AMC.render(); validateSoon(0); };

  // ---------- show, hide, retire ----------
  const isHidden = () => S.lesson.cur.hidden === true;
  function visibility() {
    const c = S.lesson.cur, draft = S.pack.staged;
    return h("div", { class: "statusbox " + (isHidden() || draft ? "draft" : "live") },
      h("div", {}, h("strong", {}, isHidden() ? "Students cannot see this lesson" : draft ? "Students cannot see this lesson yet: the activity is a draft" : "Students can see this lesson"),
        h("p", { class: "hint" }, isHidden() ? "Turn this on when the lesson is ready. It takes effect after you save and the owner publishes." : draft ? "It will show once the activity is live." : "Turn this off to take the lesson away from students without losing it. Changes reach students after the owner publishes.")),
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: !isHidden(), onchange: (e) => { if (e.target.checked) delete c.hidden; else c.hidden = true; changed(true); } }), "Show to students"));
  }
  // Loads the saved lesson again. Unsaved questions are never replaced by reloading the activity.
  async function afterChange() {
    await AMC.refreshUnpublished();
    if (!Q().qDirty()) await Q().reload();
    await open();
  }
  async function retire() {
    if (lDirty()) { AMC.note("Save first", "Save or discard your changes to the lesson, then retire it."); return; }
    if (!(await confirmBox("Retire this lesson?", "The lesson is removed from this activity. Nothing is deleted: you can undo this from History.", "Retire lesson", true))) return;
    const r = await AMC.map.change("removeLesson", { pack: S.pack.id }, { base: S.lesson.base });
    if (r.error) { AMC.note("That did not work", r.error); return; }
    draftDrop("l", S.pack.id);
    await afterChange();
    AMC.render();
    toast("The lesson was retired.");
  }

  function view() {
    if (S.pack.isNew) return h("div", { class: "emptybox" }, h("h3", {}, "Add questions first"), h("p", {}, "A lesson can be written once this activity has saved questions."), AMC.link(AMC.packUrl(S.pack.id), "btn primary", "Go to the questions"));
    if (!S.lesson.cur) return h("div", { class: "emptybox" }, h("h3", {}, "No lesson yet"), h("p", {}, "A lesson teaches the idea before the questions: explanations, a worked example, a tip and a “Try it” button. A new lesson stays hidden from students until you turn it on."), h("button", { class: "btn primary", type: "button", onclick: create }, "Create lesson"));
    const c = S.lesson.cur;
    const body = S.lraw !== null ? rawEditor() : [header(), h("ol", { class: "items", id: "items" }, c.sections.map((x, i) => sectionRow(x, i))),
      h("div", { class: "bottombar inpanel" }, addSection())];
    return [
      h("div", { id: "banner-area" }, banner()),
      visibility(),
      h("div", { class: "layout" },
        h("div", {}, h("div", { class: "panel lessonpanel" }, body),
          h("div", { class: "bottombar" },
            S.lraw === null ? h("button", { class: "btn small", type: "button", onclick: () => { S.lraw = JSON.stringify(strip(c), null, 2); S.rawErr = ""; AMC.render(); } }, "Advanced: edit the raw text") : null,
            S.lesson.orig ? h("button", { class: "btn small danger", type: "button", onclick: retire }, "Retire lesson") : null)),
        h("aside", { class: "panel issues side", id: "side-issues", "aria-label": "Checks" }, Q().issuePanel(S.lval, "Section"))),
      h("div", { id: "mob" }, Q().mobileIssues(S.lval, "Section"))];
  }
  function header() {
    const c = S.lesson.cur, id = fid();
    return h("div", { class: "editor lhead" },
      Q().txt(c, "title", "Lesson title", LK.title[1]),
      Q().txt(c, "summary", "Summary (one or two sentences)", LK.summary[1], { area: true }),
      h("label", { class: "field", for: id }, "Reading time (minutes)",
        h("select", { id, class: "inp", onchange: (e) => { c.readMinutes = Number(e.target.value); changed(false); } }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((m) => h("option", { value: m, selected: Number(c.readMinutes) === m }, m)))),
      h("div", { id: "lesson-errs", class: "msg", role: "status" }, S.lval.errors.filter((e) => !e.item).map((e) => h("div", {}, plain(e.message)))),
      h("p", { class: "hint" }, "Australian English. Write *bold* for key words and {3/4} for a stacked fraction. No web links. The maths in a lesson is not checked for you, so read it carefully."));
  }
  function rawEditor() {
    const ta = h("textarea", { class: "raw", id: "rawjson", "aria-label": "The lesson as raw text", spellcheck: "false", value: S.lraw });
    ta.addEventListener("input", () => { S.lraw = ta.value; AMC.activity.refreshTabs(); });
    const apply = () => {
      let v;
      try { v = JSON.parse(S.lraw); } catch (e) { S.rawErr = "This cannot be read: " + e.message; AMC.render(); return; }
      if (!shapeOK(v)) { S.rawErr = "The lesson needs a list of sections of the kinds explain, example, tip and try."; AMC.render(); return; }
      S.lesson.cur = withUids(v); S.lraw = null; S.rawErr = ""; S.lopen = null;
      changed(true);
    };
    return h("div", { class: "editor" },
      h("p", { class: "hint" }, "The whole lesson as raw data, for anything the form does not cover. You normally do not need this."),
      ta, h("p", { class: "msg" + (S.rawErr ? "" : " hidden"), role: "alert" }, S.rawErr || ""),
      h("div", { class: "btns" }, h("button", { class: "btn", type: "button", onclick: async () => {
        if (rawChanged() && !(await confirmBox("Close without applying?", "What you typed in the raw text is thrown away.", "Throw away", true))) return;
        S.lraw = null; S.rawErr = ""; AMC.render();
      } }, "Close without applying"), h("button", { class: "btn primary", type: "button", onclick: apply }, "Apply to the form")));
  }

  function sectionRow(sec, i) {
    return h("li", { class: "item" + (S.lopen === sec._uid ? " open" : ""), "data-uid": sec._uid }, sectionLine(sec, i), S.lopen === sec._uid ? sectionForm(sec, i) : null);
  }
  function sectionLine(sec, i) {
    const a = S.lesson.cur.sections, isOpen = S.lopen === sec._uid;
    const ne = errsFor(i).length;
    const move = (d) => () => { const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; changed(true); };
    return h("div", { class: "line" },
      h("span", { class: "no" }, i + 1),
      h("button", { class: "main", type: "button", "aria-expanded": isOpen ? "true" : "false", onclick: () => { S.lopen = isOpen ? null : sec._uid; AMC.render(); } },
        h("span", { class: "chip t-sec" }, SEC_NAMES[sec.type] || sec.type), h("span", { class: "txt" }, cut(secText(sec), 100) || "(empty)")),
      ne ? h("span", { class: "badge e" }, plural(ne, "error")) : null,
      h("span", { class: "acts" }, AMC.more("section " + (i + 1), [
        { label: "Move up", disabled: i === 0, run: move(-1) },
        { label: "Move down", disabled: i === a.length - 1, run: move(1) },
        { label: "Delete section", danger: true, run: async () => { if (await confirmBox("Delete this section?", cut(secText(sec), 120) || "Empty section", "Delete", true)) { a.splice(i, 1); if (S.lopen === sec._uid) S.lopen = null; changed(true); } } },
      ])));
  }
  function addSection() {
    const c = S.lesson.cur;
    const types = ["explain", "example", "tip"].concat(c.sections.some((x) => x.type === "try") ? [] : ["try"]);
    const sel = h("select", { "aria-label": "Type of the new section", class: "inp auto" }, types.map((t) => h("option", { value: t }, SEC_NAMES[t])));
    return h("span", { class: "addbar" }, sel, h("button", { class: "btn", type: "button", onclick: () => {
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
    } }, "+ Add section"));
  }

  function sectionForm(sec, idx) {
    const kids = [], q = Q(), T = sec.type;
    if (T === "explain") {
      kids.push(q.txt(sec, "heading", "Heading", LK.heading[1]));
      kids.push(paragraphs(sec));
      kids.push(q.pictureEditor(sec, "diagram", "Picture for this section"));
      kids.push(keyTerms(sec));
    } else if (T === "example") {
      kids.push(q.txt(sec, "heading", "Heading", LK.heading[1]));
      kids.push(q.txt(sec, "problem", "The problem", LK.problem[1], { area: true }));
      kids.push(steps(sec));
      kids.push(q.txt(sec, "answer", "Answer", LK.answer[1]));
      kids.push(q.pictureEditor(sec, "diagram", "Picture for the problem"));
    } else if (T === "tip") kids.push(q.txt(sec, "text", "Tip (a common mistake, or a way to check)", LK.tip[1], { area: true }));
    else if (T === "try") {
      kids.push(q.txt(sec, "text", "Words on the button page", 0));
      const id = fid();
      kids.push(h("label", { class: "field", for: id }, "How many questions to ask first",
        h("select", { id, class: "inp", onchange: (e) => { sec.count = Number(e.target.value); changed(false); } }, [3, 4, 5, 6, 7, 8].map((n) => h("option", { value: n, selected: Number(sec.count || 5) === n }, n)))));
      kids.push(h("p", { class: "hint" }, "“Try it” is always the last section. It leads to the questions."));
    }
    kids.unshift(h("div", { class: "ed-errs msg", role: "status" }, errsFor(idx)));
    return h("div", { class: "editor" }, kids);
  }
  function paragraphs(sec) {
    const q = Q(), arr = Array.isArray(sec.text) ? sec.text : (sec.text = [""]);
    const rows = arr.map((t, i) => {
      const ta = h("textarea", { rows: 3, class: "inp", "aria-label": "Paragraph " + (i + 1), value: t, oninput: (e) => { arr[i] = e.target.value; changed(false); } });
      return h("div", { class: "li col" }, q.counter(ta, LK.para[1]), ta, h("div", { class: "rowacts" }, q.upDown(arr, i, () => changed(true)), q.x("Remove paragraph " + (i + 1), arr.length <= 1, () => { arr.splice(i, 1); changed(true); })));
    });
    return h("div", { class: "field" }, "Paragraphs", q.countLine(arr.length, 1, LK.pmax, "paragraphs"), h("div", { class: "list" }, rows),
      q.addRow("Add paragraph", arr.length >= LK.pmax, () => { arr.push(""); changed(true); }));
  }
  function steps(sec) {
    const q = Q(), arr = Array.isArray(sec.steps) ? sec.steps : (sec.steps = []);
    const rows = arr.map((st, i) => {
      const ta = h("textarea", { rows: 2, class: "inp", "aria-label": "Step " + (i + 1), value: st.text || "", oninput: (e) => { st.text = e.target.value; changed(false); } });
      return h("div", { class: "li col" }, q.counter(ta, LK.step[1]), ta, q.pictureEditor(st, "diagram", "Picture for step " + (i + 1)),
        h("div", { class: "rowacts" }, q.upDown(arr, i, () => changed(true)), q.x("Remove step " + (i + 1), arr.length <= LK.smin, () => { arr.splice(i, 1); changed(true); })));
    });
    return h("div", { class: "field" }, "Steps", q.countLine(arr.length, LK.smin, LK.smax, "steps"), h("div", { class: "list" }, rows),
      q.addRow("Add step", arr.length >= LK.smax, () => { arr.push({ text: "" }); changed(true); }));
  }
  function keyTerms(sec) {
    const q = Q(), arr = sec.keyTerms || [];
    const rows = arr.map((k, i) => h("div", { class: "li" },
      q.inp(k.term, "Key word " + (i + 1), (v) => { k.term = v; changed(false); }, { placeholder: "Word" }),
      q.inp(k.meaning, "Meaning of key word " + (i + 1), (v) => { k.meaning = v; changed(false); }, { placeholder: "Meaning" }),
      q.x("Remove key word " + (i + 1), false, () => { arr.splice(i, 1); if (!arr.length) delete sec.keyTerms; changed(true); })));
    return h("div", { class: "field" }, "Key words", q.countLine(arr.length, 0, LK.terms, "words"), h("div", { class: "list" }, rows),
      q.addRow("Add key word", arr.length >= LK.terms, () => { (sec.keyTerms ||= []).push({ term: "", meaning: "" }); changed(true); }));
  }

  // ---------- saving ----------
  const show = (v) => (v == null ? "(none)" : typeof v === "string" ? v : JSON.stringify(v));
  function diffList() {
    const o = S.lesson.orig, c = strip(S.lesson.cur), out = [];
    if (!o) return [h("li", {}, h("span", { class: "k" }, "A new lesson: "), c.title, " (" + plural(c.sections.length, "section") + ")")];
    const names = { title: "title", summary: "summary", readMinutes: "reading time" };
    for (const k of new Set([...Object.keys(o), ...Object.keys(c)])) {
      if (k === "sections" || k === "id" || k === "pack" || k === "version" || same(o[k], c[k])) continue;
      if (k === "hidden") out.push(h("li", {}, c.hidden ? "The lesson is hidden from students" : "The lesson is shown to students"));
      else out.push(h("li", {}, h("span", { class: "k" }, (names[k] || k) + ": "), h("del", {}, cut(show(o[k]), 70)), " → ", h("ins", {}, cut(show(c[k]), 70))));
    }
    for (let i = 0; i < Math.max(o.sections.length, c.sections.length); i++) {
      const a = o.sections[i], b = c.sections[i];
      if (!a) out.push(h("li", {}, h("span", { class: "k" }, "Section " + (i + 1) + " added: "), cut(secText(b), 80)));
      else if (!b) out.push(h("li", {}, h("span", { class: "k" }, "Section " + (i + 1) + " deleted: "), cut(secText(a), 80)));
      else if (!same(a, b)) out.push(h("li", {}, h("span", { class: "k" }, "Section " + (i + 1) + " changed: "), cut(secText(b) || secText(a), 80)));
    }
    return out;
  }
  function openSave() {
    const orig = S.lesson.orig;
    const mark = h("input", { type: "checkbox" });
    const extra = orig ? h("div", {}, h("label", { class: "check" }, mark, "Tell students this lesson changed"),
      h("p", { class: "hint" }, "Students who read it before see a “Lesson updated” dot. Leave it off for small fixes such as spelling.")) : null;
    AMC.saveDialog({
      intro: orig ? "The lesson is checked and saved. Students see changes after the owner publishes." : "The lesson is saved hidden. Turn on “Show to students” when it is ready.",
      list: diffList(), extra,
      suggested: (orig ? "Updated the lesson of " : "Added a lesson to ") + S.pack.title,
      send: (message) => api("PUT", "/packs/" + encodeURIComponent(S.lesson.id) + "/lesson", { base: S.lesson.base, message, lesson: strip(S.lesson.cur), markUpdated: mark.checked }),
      done: async (d) => {
        draftDrop("l", S.pack.id);
        const at = S.lesson.cur.sections.findIndex((x) => x._uid === S.lopen);
        await afterChange();
        const again = at >= 0 && S.lesson.cur ? S.lesson.cur.sections[at] : null;
        S.lopen = again ? again._uid : null;
        AMC.render(); validateSoon(0);
        toast(d.noChange ? "Nothing had changed." : "Lesson saved. Students see it after the owner publishes.");
      },
      invalid: (d) => { S.lval = { state: "bad", errors: d.errors || [], warnings: d.warnings || [] }; S.issuesOpen = true; AMC.render(); toast("Not saved. Fix the errors shown first."); },
      conflict: () => AMC.conflictDialog("this lesson", readable(strip(S.lesson.cur)), discardAndReload),
    });
  }

  function jump(item) {
    const sec = S.lesson.cur.sections[item - 1];
    S.lopen = sec ? sec._uid : null; AMC.render();
    const el = document.querySelector('[data-uid="' + S.lopen + '"]');
    if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); }
  }

  AMC.lesson = { open, load, view, changed, validateSoon, lDirty, jump, create };
})();
