// The content map: Subject > Year > Strand > Outcome > Activity, and every change to that structure.
"use strict";
(function () {
  const AMC = window.AMC;
  const { S, h, api, plural, yearName, subjName, link, more, pill, formDialog, confirmBox, note, toast } = AMC;

  async function loadMap() {
    const r = await api("GET", "/map");
    if (r.status === 200 && Array.isArray(r.data.subjects)) { S.map = r.data; return ""; }
    return r.data.error || "Cannot read the content.";
  }
  const subjectData = (id) => S.map.subjects.find((s) => s.id === id) || S.map.subjects[0];
  const yearData = () => subjectData(S.subject).years[S.year];
  const actsOf = (y) => [...y.outcomes.flatMap((o) => o.activities), ...y.loose];
  const newPackId = (subject, year, a) => a.pack || (a.id ? subject + "_" + year + "_" + a.id : null);

  // Sends one structure change. Returns an error text ("" when saved). base: the version the page is looking at.
  async function change(op, params, opts) {
    opts = opts || {};
    const r = await api("POST", "/structure", { base: opts.base || S.map.base, op, params });
    if (r.status === 200) {
      await AMC.refreshUnpublished();
      return { error: "", data: r.data };
    }
    if (r.status === 409) {
      // show the newest version at once, so that trying again works (unsaved work is never replaced)
      if (S.view === "map") await reload();
      else if (S.pack && !AMC.activity.isDirty()) { await AMC.questions.reload(); S.lesson = null; if (S.view === "lesson") await AMC.lesson.open(); AMC.render(); }
      return { error: "Someone else changed this since you opened the page. The newest version is now shown: please try again.", stale: true, data: r.data };
    }
    return { error: AMC.errorText(r), data: r.data };
  }
  async function reload() {
    await loadMap();
    if (S.view === "map") AMC.render();
  }
  async function done(text) {
    await reload();
    if (text) toast(text);
    if (S.openAfter) { const id = S.openAfter; S.openAfter = null; await AMC.nav(AMC.packUrl(id)); }
  }
  // a change with no extra questions to ask
  async function run(op, params, okText) {
    const r = await change(op, params);
    if (r.error) { if (!r.stale) await reload(); note("That did not work", r.error); return false; }
    await done(okText);
    return true;
  }
  const NOT_LIVE = "Saved on the editor. Students see it after the owner publishes.";

  function nameDialog(title, intro, value, okLabel, submit) {
    formDialog(title, intro, [{ key: "name", label: "Name", value: value || "", max: 60 }], okLabel, async (v) => {
      const r = await submit(v.name.trim());
      if (r.error) return r.error;
      await done(NOT_LIVE);
      return "";
    });
  }

  // ---------- strands and outcomes ----------
  const addStrand = () => nameDialog("Add a strand", "A strand is a big area of " + subjName(S.subject) + ", for every year.", "", "Add strand", (name) => change("addStrand", { subject: S.subject, name }));
  const addOutcome = (strand) => nameDialog("Add an outcome", "An outcome is what a student should be able to do in " + yearName(S.year) + ", under “" + strand.name + "”.", "", "Add outcome",
    (name) => change("addOutcome", { subject: S.subject, year: S.year, strand: strand.id, name }));
  function organise() {
    const sub = subjectData(S.subject);
    formDialog("Organise " + yearName(S.year) + " " + subjName(S.subject), "All activities of this year move into one first outcome. Afterwards you can add more outcomes and move activities between them. Nothing changes for students.", [
      { key: "strand", label: "Strand", type: "select", options: sub.strands.map((s) => [s.id, s.name]).concat([["", "A new strand…"]]) },
      { key: "strandName", label: "Name of the new strand", show: (v) => !v.strand },
      { key: "outcomeName", label: "Name of the first outcome" },
    ], "Organise", async (v) => {
      const r = await change("organiseYear", { subject: S.subject, year: S.year, strand: v.strand, strandName: v.strandName.trim(), outcomeName: v.outcomeName.trim() });
      if (r.error) return r.error;
      await done(NOT_LIVE);
      return "";
    });
  }
  const retireAsk = async (title, text, op, params) => { if (await confirmBox(title, text, "Retire", true)) await run(op, params, "Retired. You can bring it back below."); };

  function strandActions(st, i, total) {
    return [
      { label: "Rename strand", run: () => nameDialog("Rename strand", "The strand is renamed for every year. Students do not see strand names.", st.name, "Rename", (name) => change("renameStrand", { id: st.id, name })) },
      { label: "Move strand up", disabled: i === 0, run: () => run("moveStrand", { id: st.id, dir: -1 }) },
      { label: "Move strand down", disabled: i === total - 1, run: () => run("moveStrand", { id: st.id, dir: 1 }) },
      { label: "Retire strand", danger: true, run: () => retireAsk("Retire “" + st.name + "”?", "A strand can only be retired when it has no outcomes left in any year.", "retireStrand", { id: st.id }) },
    ];
  }
  function outcomeActions(oc, i, total) {
    const sub = subjectData(S.subject);
    return [
      { label: "Rename outcome", run: () => nameDialog("Rename outcome", "Students do not see outcome names.", oc.name, "Rename", (name) => change("renameOutcome", { id: oc.id, name })) },
      { label: "Move outcome up", disabled: i === 0, run: () => run("moveOutcome", { id: oc.id, dir: -1 }) },
      { label: "Move outcome down", disabled: i === total - 1, run: () => run("moveOutcome", { id: oc.id, dir: 1 }) },
      { label: "Move to another strand…", disabled: sub.strands.length < 2, run: () => formDialog("Move “" + oc.name + "”", null,
        [{ key: "strand", label: "Strand", type: "select", options: sub.strands.filter((s) => s.id !== oc.strand).map((s) => [s.id, s.name]) }], "Move", async (v) => {
          const r = await change("setOutcomeStrand", { id: oc.id, strand: v.strand });
          if (r.error) return r.error;
          await done(NOT_LIVE);
          return "";
        }) },
      { label: "Retire outcome", danger: true, run: () => retireAsk("Retire “" + oc.name + "”?", "An outcome can only be retired when it has no activities left.", "retireOutcome", { id: oc.id }) },
    ];
  }

  // ---------- activities ----------
  const ref = (a, extra) => ({ ...(a.id ? { activity: a.id } : { subject: S.subject, year: S.year, key: a.key }), ...extra });
  function addActivity(oc) {
    nameDialog("Add an activity", "An activity is one set of questions, under “" + oc.name + "”. Students see this name once you make it live. It starts empty and hidden.", "", "Add activity", async (name) => {
      const r = await change("addActivity", { outcome: oc.id, name });
      if (!r.error) S.openAfter = r.data.newPack;
      return r;
    });
  }
  function renameActivity(a) {
    nameDialog("Rename activity", a.status === "live" ? "Students see the new name once the change is published. Their saved progress is kept." : "Progress and questions are kept.", a.studentName, "Rename",
      (name) => change("renameActivity", ref(a, { name })));
  }
  function goLive(a, after) {
    const min = S.map ? S.map.minQuestions : 20;
    if (a.items < min) { note("Not enough questions yet", "A live activity needs at least " + min + " questions. “" + a.studentName + "” has " + a.items + "."); return; }
    formDialog("Make “" + a.studentName + "” live?", "Students will be able to play these " + a.items + " questions after the owner publishes the change. Please check them first.",
      a.lesson === "hidden" ? [{ key: "showLesson", label: "Show its lesson to students too", type: "check", value: false }] : [], "Make live", async (v) => {
        const r = await change("goLive", { ...after.params, showLesson: v.showLesson === true }, after);
        if (r.error) return r.error;
        await after.done("Now live. Students see it after the owner publishes.");
        return "";
      });
  }
  async function takeOffline(a, after) {
    if (!(await confirmBox("Take “" + a.studentName + "” offline?", "It goes back to a draft. Students lose it after the owner publishes. Its questions are kept. Older copies already inside the apps are not removed.", "Take offline", true))) return;
    const r = await change("takeOffline", after.params, after);
    if (r.error) { note("That did not work", r.error); return; }
    await after.done("Back to draft.");
  }
  async function retireActivity(a, after) {
    const live = a.status === "live" ? "It is live now: students lose it after the owner publishes. " : "";
    if (!(await confirmBox("Retire “" + a.studentName + "”?", live + "Nothing is deleted. You can bring it back later.", "Retire", true))) return false;
    const r = await change("retireActivity", after.params, after);
    if (r.error) { note("That did not work", r.error); return false; }
    await after.done("Retired. You can bring it back from the content page.");
    return true;
  }

  function activityActions(a, oc, i, list) {
    const after = { params: ref(a), done };
    const others = yearData().outcomes.filter((o) => !oc || o.id !== oc.id);
    const loose = !a.id;
    return [
      a.pack || a.id ? { label: "Open", run: () => AMC.nav(AMC.packUrl(newPackId(S.subject, S.year, a))) } : null,
      { label: "Rename", run: () => renameActivity(a) },
      { label: "Move up", disabled: i === 0, run: () => run("moveActivity", ref(a, { dir: -1 })) },
      { label: "Move down", disabled: i === list.length - 1, run: () => run("moveActivity", ref(a, { dir: 1 })) },
      loose ? null : { label: "Move to another outcome…", disabled: !others.length, run: () => formDialog("Move “" + a.studentName + "”", null,
        [{ key: "outcome", label: "Outcome", type: "select", options: others.map((o) => [o.id, o.name]) }], "Move", async (v) => {
          const r = await change("reassignActivity", ref(a, { outcome: v.outcome }));
          if (r.error) return r.error;
          await done(NOT_LIVE);
          return "";
        }) },
      a.status === "draft" ? { label: "Make live…", run: () => goLive(a, after) } : null,
      a.status === "live" && !a.legacy ? { label: "Take offline (back to draft)", run: () => takeOffline(a, after) } : null,
      { label: "Retire activity", danger: true, run: () => retireActivity(a, after) },
    ];
  }

  function activityRow(a, oc, i, list) {
    const id = newPackId(S.subject, S.year, a);
    const d = a.difficulty;
    const name = id && (a.pack || a.id) ? link(AMC.packUrl(id), "aname", a.studentName) : h("span", { class: "aname" }, a.studentName);
    const waiting = id && S.unpub.some((e) => e.pack === id);
    const unsaved = id && (AMC.draftGet("q", id) || AMC.draftGet("l", id));
    return h("li", { class: "act " + a.status, "data-pack": id },
      h("div", { class: "amain" }, name,
        h("div", { class: "ameta" }, pill(a.status),
          a.status === "empty" ? null : h("span", { class: a.items < S.map.minQuestions ? "low" : "" }, plural(a.items, "question") + (a.items < S.map.minQuestions ? " (needs " + S.map.minQuestions + ")" : "")),
          a.status === "empty" ? null : h("span", { class: "diffs" }, d.easy + " easy · " + d.medium + " medium · " + d.hard + " hard"),
          waiting ? h("span", { class: "tag off" }, "Changes not published") : null,
          unsaved ? h("span", { class: "tag off" }, "Unsaved edits") : null,
          a.lesson === "shown" ? h("span", { class: "tag" }, "Lesson") : a.lesson === "hidden" ? h("span", { class: "tag off" }, "Lesson hidden") : null)),
      more(a.studentName, activityActions(a, oc, i, list)));
  }
  const match = (a) => !S.filter || (S.filter === "nolesson" ? a.status !== "empty" && a.lesson === "none" : S.filter === "low" ? a.status !== "empty" && a.items < S.map.minQuestions : a.status === S.filter);
  const actList = (list, oc) => h("ul", { class: "acts-list" }, list.map((a, i) => (match(a) ? activityRow(a, oc, i, list) : null)));

  function outcomeCard(oc, i, total) {
    if (S.filter && !oc.activities.some(match)) return null;
    return h("section", { class: "outcome" },
      h("div", { class: "ohead" }, h("h4", {}, oc.name), more(oc.name, outcomeActions(oc, i, total))),
      oc.activities.length ? actList(oc.activities, oc) : h("p", { class: "empty" }, "No activities yet."),
      S.filter ? null : h("button", { class: "btn small add", type: "button", onclick: () => addActivity(oc) }, "+ Add activity"));
  }

  function strandBlock(sub, st, i, y) {
    const list = y.outcomes.filter((o) => o.strand === st.id);
    if (S.filter && !list.some((o) => o.activities.some(match))) return null;
    return h("section", { class: "strand", "aria-label": st.name },
      h("div", { class: "shead" }, h("h3", {}, st.name), more(st.name, strandActions(st, i, sub.strands.length))),
      list.map((o, k) => outcomeCard(o, k, list.length)),
      S.filter || (!y.organised && y.loose.length) ? null : h("button", { class: "btn small add", type: "button", onclick: () => addOutcome(st) }, "+ Add outcome"));
  }

  function retiredSection() {
    const list = S.map.retired;
    if (!list.length) return null;
    const what = { activity: "Activity", topic: "Activity", outcome: "Outcome", strand: "Strand" };
    const back = (x) => run(x.kind === "outcome" ? "restoreOutcome" : x.kind === "strand" ? "restoreStrand" : "restoreActivity", { id: x.id }, "Brought back.");
    const d = h("details", { class: "retired" }, h("summary", {}, "Retired (" + list.length + ")"),
      h("ul", {}, list.map((x) => h("li", {}, h("span", { class: "rname" }, x.name), h("span", { class: "hint" }, what[x.kind] + (x.context ? " · " + x.context : "")),
        x.restorable ? h("button", { class: "btn small", type: "button", onclick: () => back(x) }, "Bring back") : h("span", { class: "hint" }, "Retired before the editor; ask the owner")))));
    if (S.showRetired) d.open = true;
    d.addEventListener("toggle", () => { S.showRetired = d.open; });
    return d;
  }

  // first-run help, closed by default
  function howTo() {
    const d = h("details", { class: "howto" }, h("summary", {}, "How this works"),
      h("ol", {},
        h("li", {}, "Pick a subject and a year above. Each year is split into strands (big areas), then outcomes (what a student should be able to do), then activities (sets of questions)."),
        h("li", {}, "Press an activity’s name to edit its questions, its lesson and its settings. The ⋯ button renames, moves or retires it."),
        h("li", {}, "Press Save to keep your changes on the editor. A new activity stays a draft until you press “Make live” (it needs " + (S.map.minQuestions || 20) + " questions)."),
        h("li", {}, "Students see nothing new until the owner publishes. History lists what is still waiting and can undo recent changes.")));
    // open on the very first visit, closed after that
    if (S.showHelp === null) {
      try { S.showHelp = !localStorage.getItem("amc.help.seen"); localStorage.setItem("amc.help.seen", "1"); } catch (e) { S.showHelp = false; }
    }
    if (S.showHelp) d.open = true;
    d.addEventListener("toggle", () => { S.showHelp = d.open; });
    return d;
  }

  function view() {
    const sub = subjectData(S.subject);
    const y = yearData();
    const acts = actsOf(y);
    const c = y.counts;
    const go = (subject, year) => AMC.nav("/editor/?subject=" + subject + "&year=" + year);
    const chip = (key, text) => h("button", { class: "stat" + (S.filter === key ? " cur" : ""), type: "button", "aria-pressed": S.filter === key ? "true" : "false", onclick: () => { S.filter = S.filter === key ? "" : key; AMC.render(); } }, text);
    const stats = acts.length ? h("div", { class: "stats", role: "group", "aria-label": "Show only" },
      h("span", { class: "total" }, plural(c.activities, "activity", "activities") + " · " + plural(c.questions, "question")),
      chip("live", c.live + " live"), chip("draft", plural(c.draft, "draft")), chip("empty", c.empty + " with no questions"),
      chip("low", acts.filter((a) => a.status !== "empty" && a.items < S.map.minQuestions).length + " short of " + S.map.minQuestions),
      chip("nolesson", acts.filter((a) => a.status !== "empty" && a.lesson === "none").length + " without a lesson")) : null;
    let body;
    const strands = sub.strands.map((st, i) => strandBlock(sub, st, i, y));
    const looseBlock = y.loose.length ? h("section", { class: "strand loose" },
      h("div", { class: "shead" }, h("h3", {}, "Not yet in a strand")),
      h("p", { class: "hint" }, "These activities are played by students but are not sorted into strands and outcomes."),
      y.organised ? null : h("button", { class: "btn primary", type: "button", onclick: organise }, "Organise into strands"),
      actList(y.loose, null)) : null;
    if (!acts.length && !y.outcomes.length) {
      body = [h("div", { class: "emptybox" }, h("h3", {}, "Nothing for " + yearName(S.year) + " " + subjName(S.subject) + " yet"),
        h("p", {}, sub.strands.length ? "Start with “+ Add outcome” under a strand below, then add activities to it, then write the questions." : "Start by adding a strand.")), strands];
    } else if (!y.organised) body = looseBlock; // strands and outcomes appear once the year is organised
    else body = [strands, looseBlock];
    if (S.filter && !acts.some(match)) body = h("div", { class: "emptybox" }, h("p", {}, "No activity in " + yearName(S.year) + " matches this filter."),
      h("button", { class: "btn", type: "button", onclick: () => { S.filter = ""; AMC.render(); } }, "Show all activities"));
    return h("div", {}, AMC.topbar(), h("main", { class: "wrap" },
      h("nav", { class: "tabs", "aria-label": "Subject" }, S.map.subjects.map((s) => h("button", { class: "tab" + (s.id === sub.id ? " cur" : ""), type: "button", "aria-current": s.id === sub.id ? "page" : null, onclick: () => go(s.id, S.year) }, s.name))),
      h("div", { class: "years", role: "group", "aria-label": "Year" }, sub.years.map((x) => {
        const n = x.counts.activities;
        return h("button", { class: "year" + (x.year === S.year ? " cur" : "") + (n ? "" : " none"), type: "button", "aria-current": x.year === S.year ? "page" : null, onclick: () => go(sub.id, x.year) },
          h("span", { class: "yn" }, x.year === 0 ? "Found." : "Year " + x.year), h("span", { class: "yc" }, n ? x.counts.live + "/" + n + " live" : "empty"));
      })),
      h("div", { class: "head" }, h("h2", {}, yearName(S.year) + " " + subjName(sub.id))),
      howTo(),
      stats, body,
      h("div", { class: "bottombar" }, h("button", { class: "btn small", type: "button", onclick: addStrand }, "+ Add strand")),
      retiredSection()));
  }

  AMC.map = { loadMap, view, change, goLive, takeOffline, retireActivity, renameActivity, newPackId, actsOf };
})();
