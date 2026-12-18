// Difficulty words and per-difficulty counts for the editor (owner, 19 Dec 2026: 'difficulty', not 'level'; easy, medium, hard).
// The item field `difficulty` stays a whole number (1 easy, 2 medium, 3 hard; 4 and 5 are kept for older packs).
// Works in the browser (window.AMCDifficulty) and in node (module.exports) so the tests can load it.
(function (root) {
  'use strict';
  var WORDS = { 1: 'easy', 2: 'medium', 3: 'hard' };
  var TARGET = 20; // a game offers a difficulty when it has at least this many mcq and numeric questions at constraint set 1

  function word(n) { n = Number(n); return WORDS[n] || (n ? 'D' + n : '?'); }

  // Constraint set 1 (FORMAT-CONSTRAINTS section 7): mcq options of 5 characters or fewer, numeric a whole number 0 to 999,
  // and the question 150 characters or fewer.
  function isCS1(it) {
    var q = String(it.prompt || '').length;
    if (q > 150) return false;
    if (it.type === 'mcq') return (it.options || []).every(function (o) { return String(o).length <= 5; });
    if (it.type === 'numeric') { var a = Number(it.answer); return Number.isInteger(a) && a >= 0 && a <= 999; }
    return false;
  }

  // { mcq: {1: n, 2: n, 3: n}, numeric: {...} } for the items at constraint set 1.
  function counts(items) {
    var out = { mcq: { 1: 0, 2: 0, 3: 0 }, numeric: { 1: 0, 2: 0, 3: 0 } };
    (items || []).forEach(function (it) {
      var d = Number(it.difficulty);
      if ((it.type === 'mcq' || it.type === 'numeric') && out[it.type][d] !== undefined && isCS1(it)) out[it.type][d]++;
    });
    return out;
  }

  // Text for the count line, for example "easy: 20 mcq, 20 numeric".
  function lines(items) {
    var c = counts(items);
    return [1, 2, 3].map(function (d) {
      return { d: d, word: word(d), mcq: c.mcq[d], numeric: c.numeric[d], short: c.mcq[d] < TARGET || c.numeric[d] < TARGET };
    });
  }

  var api = { word: word, isCS1: isCS1, counts: counts, lines: lines, TARGET: TARGET };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AMCDifficulty = api;
})(typeof window !== 'undefined' ? window : this);
