// Search across all content, and the history of changes with undo.
"use strict";
(function () {
  const AMC = window.AMC;
  const { S, h, api, link, plural, yearName, subjName, aedt, confirmBox, note, toast } = AMC;
  const PAGE = 10;

  // ---------- search ----------
  const searchUrl = () => {
    const qs = new URLSearchParams();
    for (const k of ["q", "subject", "year"]) if (S.search[k] !== "") qs.set(k, S.search[k]);
    const t = qs.toString();
    return "/editor/search" + (t ? "?" + t : "");
  };
  let seq = 0, timer = null;
  async function runSearch() {
    const mine = ++seq;
    if (S.search.q.trim().length < 2) { S.search.data = null; return; }
    const qs = new URLSearchParams({ q: S.search.q, subject: S.search.subject, year: S.search.year });
    const r = await api("GET", "/search?" + qs);
    if (mine !== seq) return;
    S.search.data = r.status === 200 ? r.data : { results: [], total: 0, error: AMC.errorText(r) };
  }
  async function loadSearch() {
    const q = new URLSearchParams(location.search);
    for (const k of ["q", "subject", "year"]) S.search[k] = q.get(k) || "";
    await runSearch();
  }
  const KIND = { activity: "Activity", question: "Question", lesson: "Lesson" };
  function results() {
    const d = S.search.data;
    if (!d) return [h("p", { class: "hint" }, "Type at least two letters to search activity names, questions and lessons.")];
    if (d.error) return [h("p", { class: "msg", role: "alert" }, d.error)];
    if (!d.results.length) return [h("div", { class: "emptybox" }, h("h3", {}, "Nothing found"), h("p", {}, "Try fewer or different words, or choose all years."))];
    return [h("p", { class: "count" }, d.total > d.results.length ? "Showing " + d.results.length + " of " + d.total + " matches. Add a word to narrow it down." : plural(d.total, "match", "matches")),
      h("ul", { class: "results" }, d.results.map((r) => {
        const id = r.pack || (r.activityId ? r.subject + "_" + r.year + "_" + r.activityId : null);
        const where = subjName(r.subject) + " · " + yearName(r.year) + " · " + r.activity + (r.kind === "question" ? " · question " + r.n : "");
        const body = [h("span", { class: "chip" }, KIND[r.kind]), h("span", { class: "rtext" }, r.text), h("span", { class: "hint" }, where)];
        return h("li", {}, id ? link(AMC.packUrl(id, r.kind === "lesson" ? "lesson" : "questions") + (r.kind === "question" ? "?item=" + encodeURIComponent(r.itemId) : ""), "result", body) : h("span", { class: "result" }, body));
      }))];
  }
  function searchView() {
    const s = S.search;
    const redraw = () => { const el = document.getElementById("results"); if (el) el.replaceChildren(...results()); };
    const again = async () => { AMC.setUrl(searchUrl(), true); await runSearch(); redraw(); };
    const input = h("input", { class: "inp grow", type: "search", id: "q", value: s.q, placeholder: "Search for a word or a number", "aria-label": "Search all content", oninput: (e) => { s.q = e.target.value; clearTimeout(timer); timer = setTimeout(again, 300); } });
    const sel = (label, key, options) => h("select", { class: "inp auto", "aria-label": label, onchange: (e) => { s[key] = e.target.value; again(); } }, options.map(([v, t]) => h("option", { value: v, selected: s[key] === String(v) }, t)));
    return h("div", {}, AMC.topbar(), h("main", { class: "wrap" },
      h("div", { class: "head" }, h("h2", {}, "Search")),
      h("div", { class: "toolbar" }, input,
        sel("Subject", "subject", [["", "All subjects"], ["maths", "Maths"], ["english", "English"]]),
        sel("Year", "year", [["", "All years"]].concat(Array.from({ length: 13 }, (_, i) => [i, yearName(i)])))),
      h("div", { id: "results", "aria-live": "polite" }, results())));
  }

  // ---------- history ----------
  async function loadHistory() {
    const q = new URLSearchParams(location.search);
    S.hshow = q.get("show") === "unpublished" ? "unpublished" : "";
    S.hpage = Math.max(0, Math.min(90, parseInt(q.get("page") || "1", 10) - 1 || 0));
    S.histMore = false;
    await AMC.refreshUnpublished();
    S.herr = "";
    if (S.hshow === "unpublished") { S.hist = []; return; }
    const r = await api("GET", "/history?limit=" + (PAGE + 1) + "&offset=" + S.hpage * PAGE);
    const all = r.status === 200 && Array.isArray(r.data) ? r.data : [];
    if (r.status !== 200 && r.status !== 401) S.herr = AMC.errorText(r);
    S.histMore = all.length > PAGE;
    S.hist = all.slice(0, PAGE);
  }
  function histUrl(page, show) {
    const qs = new URLSearchParams();
    if (show) qs.set("show", show);
    if (page > 0) qs.set("page", String(page + 1));
    const t = qs.toString();
    return "/editor/history" + (t ? "?" + t : "");
  }
  const open = (e) => (e.pack ? link(AMC.packUrl(e.pack, e.lesson ? "lesson" : "questions"), "btn small", "Open") : null);
  async function undo(e) {
    if (!(await confirmBox("Undo this change?", "“" + e.message + "” is reversed. It is checked first, and refused if something else now depends on it.", "Undo"))) return;
    const r = await api("POST", "/history/" + e.commit + "/undo", {});
    if (r.status === 200) { await loadHistory(); AMC.render(); toast("Undone. Students see it after the owner publishes."); return; }
    note("Could not undo", AMC.errorText(r));
  }
  function historyView() {
    const only = S.hshow === "unpublished";
    const banner = S.unpubCount
      ? h("p", { class: "msg warn", id: "unpub-note" }, plural(S.unpubCount, "change is", "changes are") + " waiting. They are saved here, and students see them after the owner publishes. ",
        only ? link(histUrl(0), "", "Show all changes") : link(histUrl(0, "unpublished"), "", "Show only the waiting ones"))
      : h("p", { class: "msg ok", id: "unpub-note" }, "Every change is published. ", only ? link(histUrl(0), "", "Show all changes") : null);
    const list = only ? S.unpub : S.hist;
    const rows = list.map((e, i) => h("li", { class: "change" },
      h("div", { class: "cmain" }, h("span", { class: "cmsg" }, e.message), h("span", { class: "hint" }, aedt(e.time) + " · " + e.user)),
      only ? null : h("span", { class: "pill " + (e.published ? "live" : "draft") }, e.published ? "Published" : "Waiting"),
      h("span", { class: "cacts" }, open(e),
        only ? null : e.isUndo ? h("span", { class: "hint" }, "An undo") : e.undone ? h("span", { class: "hint" }, "Undone") : S.hpage * PAGE + i < 10 ? h("button", { class: "btn small", type: "button", onclick: () => undo(e) }, "Undo") : h("span", { class: "hint" }, "Too old to undo"))));
    const pager = only ? null : h("nav", { class: "pager", "aria-label": "Older and newer changes" },
      S.hpage > 0 ? link(histUrl(S.hpage - 1), "btn small", "Newer") : h("span", {}),
      h("span", { class: "count" }, "Page " + (S.hpage + 1)),
      S.histMore ? link(histUrl(S.hpage + 1), "btn small", "Older") : h("span", {}));
    return h("div", {}, AMC.topbar(), h("main", { class: "wrap" },
      h("div", { class: "head" }, h("h2", {}, "History")),
      banner,
      h("p", { class: "hint" }, "Times are Sydney time. Nothing is ever erased: undoing adds a change that reverses an earlier one. The 10 newest changes can be undone."),
      S.herr ? h("p", { class: "msg", role: "alert" }, S.herr) : rows.length ? h("ul", { class: "changes" }, rows) : h("div", { class: "emptybox" }, h("h3", {}, only ? "Nothing is waiting" : "No changes yet"), h("p", {}, "Saved changes show here.")),
      pager));
  }

  AMC.pages = { loadSearch, searchView, loadHistory, historyView };
})();
