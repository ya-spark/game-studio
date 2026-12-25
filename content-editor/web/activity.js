// The page of one activity: breadcrumbs, status and the tabs Questions, Lesson and Settings.
"use strict";
(function () {
  const AMC = window.AMC;
  const { S, h, api, link, crumbs, pill, yearName, subjName, plural, confirmBox, note, toast, fid } = AMC;

  // what was typed on the Settings tab is kept in S.sform until it is saved, also when looking at another tab
  const sDirty = () => {
    const p = S.pack, f = S.sform;
    return !!(p && f && f.id === p.id && (f.title !== p.title || f.custom !== p.custom || (f.custom && f.names.some((v, i) => v !== p.rungs[i].name))));
  };
  const contentDirty = () => !!S.pack && (AMC.questions.qDirty() || AMC.lesson.lDirty());
  const isDirty = () => contentDirty() || sDirty();
  const activityName = () => (S.pack.at ? S.pack.at.activity.studentName : S.pack.title);

  function tabs() {
    const p = S.pack;
    const tab = (view, name, label, dirty) => {
      const a = link(AMC.packUrl(p.id, name), "tab" + (S.view === view ? " cur" : ""), label + (dirty ? " (unsaved)" : ""));
      if (S.view === view) a.setAttribute("aria-current", "page");
      return a;
    };
    return h("nav", { class: "tabs", id: "packtabs", "aria-label": "Parts of this activity" },
      tab("pack", "questions", "Questions", AMC.questions.qDirty()),
      tab("lesson", "lesson", "Lesson", AMC.lesson.lDirty()),
      tab("settings", "settings", "Settings", sDirty()));
  }
  function refreshTabs() {
    const t = document.getElementById("packtabs");
    if (t) t.replaceWith(tabs());
  }

  // ---------- actions on the whole activity ----------
  function after() {
    return {
      params: S.pack.at.activity.id ? { activity: S.pack.at.activity.id } : { subject: S.pack.subject, year: S.pack.year, key: S.pack.at.activity.key },
      base: S.pack.base,
      done: async (text) => {
        await AMC.refreshUnpublished();
        await AMC.questions.reload();
        S.lesson = null;
        if (S.view === "lesson") await AMC.lesson.open();
        AMC.render();
        if (S.view === "pack") AMC.questions.validateSoon(0);
        if (text) toast(text);
      },
    };
  }
  const unsaved = (check) => { if (!(check || isDirty)()) return false; note("Save first", "Save or discard your changes before doing this."); return true; };
  async function goLive() {
    if (unsaved()) return;
    await AMC.map.loadMap();
    AMC.map.goLive({ ...S.pack.at.activity, items: S.orig.length }, after());
  }
  async function takeOffline() { if (!unsaved()) await AMC.map.takeOffline(S.pack.at.activity, after()); }
  async function retire() {
    if (unsaved()) return;
    const a = after();
    a.done = async (text) => {
      const url = "/editor/?subject=" + S.pack.subject + "&year=" + S.pack.year;
      S.pack = null; S.lesson = null;
      await AMC.nav(url);
      toast(text);
    };
    await AMC.map.retireActivity(S.pack.at.activity, a);
  }

  function statusBox() {
    const p = S.pack;
    if (!p.at) return h("p", { class: "msg warn" }, "This activity is not on the content map.");
    const live = !p.staged;
    const n = S.orig.length, min = (S.map && S.map.minQuestions) || 20;
    // saved is not the same as published: say which one students have
    const waiting = S.unpub.filter((e) => e.pack === p.id);
    const newlyLive = live && waiting.some((e) => /^Made "/.test(e.message));
    const offline = !live && waiting.some((e) => /^Took "/.test(e.message));
    const head = live
      ? newlyLive ? "Marked live: students get it when the owner publishes" : waiting.length ? "Live, with saved changes students do not see yet" : "Students can play this activity"
      : p.isNew ? "Empty: add the first questions" : offline ? "Taken offline: students still have it until the owner publishes" : "Draft: students cannot see it";
    const sub = live
      ? waiting.length ? plural(waiting.length, "saved change") + " to this activity waiting to be published." : "What you save reaches students after the owner publishes."
      : n < min ? "It needs " + plural(min - n, "more question") + " (at least " + min + ") before it can go live." : "When you have checked the questions, make it live.";
    return h("div", { class: "statusbox " + (live && !waiting.length ? "live" : p.isNew ? "empty" : "draft") },
      h("div", {}, pill(live ? "live" : p.isNew ? "empty" : "draft"), " ",
        h("strong", {}, head),
        h("p", { class: "hint" }, sub)),
      !live && !p.isNew ? h("button", { class: "btn primary", type: "button", disabled: n < min, onclick: goLive }, "Make live…") : null);
  }

  // ---------- settings ----------
  function settings() {
    const p = S.pack, a = p.at && p.at.activity;
    if (!sDirty() || S.sform.id !== p.id) S.sform = { id: p.id, title: p.title, names: p.rungs.map((r) => r.name), custom: p.custom };
    const f = S.sform;
    const err = h("p", { class: "msg hidden", role: "alert" });
    const save = h("button", { class: "btn primary", type: "button", onclick: async () => {
      const params = { pack: p.id };
      if (f.title.trim() !== p.title) params.title = f.title.trim();
      if (f.custom !== p.custom || (f.custom && f.names.some((v, i) => v !== p.rungs[i].name))) params.rungNames = f.custom ? f.names.map((v) => v.trim()) : null;
      if (Object.keys(params).length === 1) { toast("Nothing had changed."); return; }
      if (unsaved(contentDirty)) return;
      save.disabled = true; err.classList.add("hidden");
      const r = await AMC.map.change("setDetails", params, { base: p.base });
      save.disabled = false;
      if (r.error) { err.textContent = r.error; err.classList.remove("hidden"); return; }
      S.sform = null;
      await after().done("Saved.");
    } }, "Save settings");
    const titleId = fid();
    const stepInputs = p.rungs.map((r, i) => {
      const id = fid();
      return h("label", { class: "field", for: id }, "Step " + (i + 1) + " (questions " + r.from + " to " + r.to + ")",
        h("input", { id, class: "inp", value: f.names[i], maxlength: 60, oninput: (e) => { f.names[i] = e.target.value; f.custom = true; refreshTabs(); } }));
    });
    const rename = () => AMC.formDialog("Rename activity", p.staged ? "Progress and questions are kept." : "Students see the new name after the owner publishes. Their saved progress is kept.",
      [{ key: "name", label: "Name", value: activityName(), max: 60 }], "Rename", async (v) => {
        const r = await AMC.map.change("renameActivity", { ...after().params, name: v.name.trim() }, { base: p.base });
        if (r.error) return r.error;
        await after().done("Renamed.");
        return "";
      });
    return h("div", { class: "settings" },
      p.at ? h("section", { class: "card2" }, h("h3", {}, "Activity name"), h("p", {}, activityName()), h("button", { class: "btn", type: "button", onclick: () => { if (!unsaved()) rename(); } }, "Rename…")) : null,
      p.isNew ? h("section", { class: "card2" }, h("p", {}, "More settings appear once the first questions are saved.")) : h("section", { class: "card2" },
        h("h3", {}, "What students read"),
        h("label", { class: "field", for: titleId }, "Title of the question set", h("input", { id: titleId, class: "inp", value: f.title, maxlength: 60, oninput: (e) => { f.title = e.target.value; refreshTabs(); } })),
        h("h4", {}, "Names of the three steps of the trail"),
        h("p", { class: "hint" }, p.custom ? "These names were chosen for this activity." : "These are the general names. Type to give this activity its own."),
        stepInputs,
        p.custom ? AMC.questions.check("Go back to the general names", !f.custom, (on) => { f.custom = !on; refreshTabs(); }) : null,
        err, h("div", { class: "btns" }, save)),
      a ? h("section", { class: "card2" },
        h("h3", {}, "Take away"),
        !p.staged && !a.legacy && a.id ? [h("p", { class: "hint" }, "Take it offline to work on it: it becomes a draft that students cannot see."), h("button", { class: "btn", type: "button", onclick: takeOffline }, "Take offline")] : null,
        h("p", { class: "hint" }, "Retiring removes the activity from the content. Nothing is deleted and it can be brought back."),
        h("button", { class: "btn danger", type: "button", onclick: retire }, "Retire activity…")) : null,
      h("details", { class: "card2 facts" }, h("summary", {}, "Fixed details (cannot be changed)"),
        h("dl", {},
          h("dt", {}, "Price"), h("dd", {}, "Free"),
          h("dt", {}, "Subject and year"), h("dd", {}, subjName(p.subject) + ", " + yearName(p.year)),
          h("dt", {}, "Permanent reference"), h("dd", {}, p.id),
          h("dt", {}, "Version"), h("dd", {}, p.version)),
        h("p", { class: "hint" }, "References are how students' progress is remembered, so they never change. Prices are managed by the owner.")));
  }

  function view() {
    const p = S.pack, at = p.at;
    const map = "/editor/?subject=" + p.subject + "&year=" + p.year;
    const body = S.view === "pack" ? AMC.questions.view() : S.view === "lesson" ? AMC.lesson.view() : settings();
    return h("div", {}, AMC.topbar(), h("main", { class: "wrap" },
      crumbs([["Content", map], [yearName(p.year) + " " + subjName(p.subject), map], at && at.strand ? [at.strand, map] : null, at && at.outcome ? [at.outcome, map] : null, [activityName()]]),
      h("div", { class: "head" }, h("h2", {}, activityName())),
      statusBox(),
      tabs(),
      body));
  }

  AMC.activity = { view, isDirty, refreshTabs, activityName };
})();
