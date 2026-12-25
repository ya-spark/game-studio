'use strict';
// Reading and editing hierarchy.yaml (Subject, Year, Strand, Outcome, Activity) line by line, so comments and layout are
// kept. It only understands the layout the file has (content-hierarchy.md in game-studio); a line it does not know in one
// of the sections it edits is an error, never silently dropped. scripts/hierarchy_check.py checks every change.
// Curriculum codes and notes are read into the raw block only; nothing here returns them.

const SECTIONS = ['next', 'subjects', 'strands', 'outcomes', 'activities', 'order', 'retired', 'version'];
const q = (s) => JSON.stringify(s); // a YAML double-quoted scalar (names hold no control characters)

function scalar(text) {
  const t = text.trim();
  if (t.startsWith('"')) {
    let i = 1;
    while (i < t.length && t[i] !== '"') i += t[i] === '\\' ? 2 : 1;
    try { return JSON.parse(t.slice(0, i + 1)); } catch { return t.slice(1, i); }
  }
  return t.replace(/\s+#.*$/, '');
}

function flow(text) {
  // {a: b, name: "x, y"} -> object
  const out = {};
  const re = /([a-z_]+):\s*("(?:[^"\\]|\\.)*"|[^,}]*)/g;
  let m;
  while ((m = re.exec(text.slice(text.indexOf('{') + 1, text.lastIndexOf('}'))))) out[m[1]] = scalar(m[2]);
  return out;
}

const ids = (text) => { const m = /\[(.*)\]/.exec(text); return m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : []; };
const flowList = (a) => '[' + a.join(', ') + ']';

function parse(text) {
  const lines = text.split('\n');
  const h = {
    lines, next: {}, nextLine: -1, subjects: {}, strands: new Map(), outcomes: new Map(), acts: new Map(),
    order: {}, retired: new Map(), section: {},
  };
  let sect = '', block = null, subj = null, year = null, group = null;
  const bad = (i) => { throw new Error(`hierarchy.yaml line ${i + 1} is not in the expected form`); };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() === '' || l.trim().startsWith('#')) continue;
    const top = /^([a-z_]+):(.*)$/.exec(l);
    if (top) {
      sect = top[1];
      if (!SECTIONS.includes(sect)) bad(i);
      h.section[sect] = { start: i, end: i + 1 };
      block = null; subj = null; year = null; group = null;
      if (sect === 'next') { h.nextLine = i; h.next = Object.fromEntries(Object.entries(flow(top[2])).map(([k, v]) => [k, Number(v)])); }
      continue;
    }
    if (h.section[sect]) h.section[sect].end = i + 1;
    let m;
    if (sect === 'subjects') {
      if ((m = /^ {2}([a-z]+): (.*)$/.exec(l))) h.subjects[m[1]] = scalar(m[2]); else bad(i);
    } else if (sect === 'strands') {
      if ((m = /^ {2}(str_\d+): (\{.*\})/.exec(l))) { const f = flow(m[2]); h.strands.set(m[1], { id: m[1], line: i, subject: f.subject, name: f.name }); } else bad(i);
    } else if (sect === 'outcomes') {
      if ((m = /^ {2}(out_\d+): (\{.*\})/.exec(l))) { const f = flow(m[2]); h.outcomes.set(m[1], { id: m[1], line: i, name: f.name, strand: f.strand }); } else bad(i);
    } else if (sect === 'activities' || sect === 'retired') {
      const into = sect === 'activities' ? h.acts : h.retired;
      if (sect === 'retired' && (m = /^ {2}((?:str_|out_)\d+|topic_[a-z0-9_]+): (\{.*\})/.exec(l))) { into.set(m[1], { id: m[1], start: i, end: i + 1, fields: flow(m[2]) }); block = null; } else if ((m = /^ {2}(act_\d+):\s*$/.exec(l))) { block = { id: m[1], start: i, end: i + 1, fields: {} }; into.set(m[1], block); } else if (block && (m = /^ {4}([a-z_]+): ?(.*)$/.exec(l))) { block.fields[m[1]] = scalar(m[2]); block.end = i + 1; } else bad(i);
    } else if (sect === 'order') {
      if ((m = /^ {2}([a-z]+):\s*$/.exec(l))) { subj = h.order[m[1]] = { line: i, strands: [], strandsLine: -1, yearsLine: -1, end: i + 1, years: new Map() }; year = null; group = null; continue; }
      if (!subj) bad(i);
      subj.end = i + 1;
      if (/^ {4}strands:/.test(l)) { subj.strands = ids(l); subj.strandsLine = i; } else if (/^ {4}years:/.test(l)) subj.yearsLine = i;
      else if ((m = /^ {6}(\d+):\s*$/.exec(l))) { year = { line: i, end: i + 1, groups: [] }; subj.years.set(Number(m[1]), year); group = null; } else if (year && (m = /^ {6}- outcome: (out_\d+)/.exec(l))) { group = { outcome: m[1], line: i, actLine: -1, activities: [] }; year.groups.push(group); year.end = i + 1; } else if (group && /^ {8}activities:/.test(l)) { group.activities = ids(l); group.actLine = i; year.end = i + 1; } else bad(i);
    } else if (sect !== 'version') bad(i);
  }
  return h;
}

// ---------- edits. Each takes the file text and returns the new text. ----------
const join = (h) => h.lines.join('\n');
const need = (v, what) => { if (!v) throw new Error('there is no such ' + what); return v; };

// The next free id of a level, and the text with the counter raised.
function takeId(text, level) {
  const h = parse(text);
  const n = h.next[level];
  if (!Number.isInteger(n)) throw new Error('hierarchy.yaml has no counter for ' + level);
  const pre = { strand: 'str_', outcome: 'out_', activity: 'act_' }[level];
  const id = pre + String(n).padStart(level === 'strand' ? 3 : 4, '0');
  h.lines[h.nextLine] = h.lines[h.nextLine].replace(new RegExp(`(${level}: )\\d+`), `$1${n + 1}`);
  return { text: join(h), id };
}
// Raises the counters to at least `floor` ({strand, outcome, activity}), so an undo never frees a used id.
function raiseNext(text, floor) {
  const h = parse(text);
  for (const [k, v] of Object.entries(floor)) {
    if (v > (h.next[k] || 0)) h.lines[h.nextLine] = h.lines[h.nextLine].replace(new RegExp(`(${k}: )\\d+`), `$1${v}`);
  }
  return join(h);
}

// Inserts lines at the end of a top-level section (creating the section at the end of the file).
function appendTo(h, sect, add) {
  const s = h.section[sect];
  if (s) { h.lines.splice(s.end, 0, ...add); return; }
  let at = h.lines.length;
  while (at > 0 && h.lines[at - 1] === '') at--;
  h.lines.splice(at, h.lines.length - at, sect + ':', ...add, '');
}

const strandLine = (id, s) => `  ${id}: {subject: ${s.subject}, name: ${q(s.name)}}`;
const outcomeLine = (id, o) => `  ${id}: {name: ${q(o.name)}, strand: ${o.strand}}`;

function addStrand(text, subject, name) {
  const t = takeId(text, 'strand');
  let h = parse(t.text);
  const o = need(h.order[subject], 'subject');
  h.lines[o.strandsLine] = '    strands: ' + flowList([...o.strands, t.id]);
  appendTo(h, 'strands', [strandLine(t.id, { subject, name })]);
  return { text: join(h), id: t.id };
}
function addOutcome(text, subject, year, strand, name) {
  const t = takeId(text, 'outcome');
  let h = parse(t.text);
  if (need(h.strands.get(strand), 'strand').subject !== subject) throw new Error('that strand is for another subject');
  appendTo(h, 'outcomes', [outcomeLine(t.id, { name, strand })]);
  h = parse(join(h));
  const o = need(h.order[subject], 'subject');
  const entry = [`      - outcome: ${t.id}   # ${name}`, '        activities: []'];
  const y = o.years.get(year);
  if (y) h.lines.splice(y.end, 0, ...entry);
  else {
    const later = [...o.years.entries()].filter(([n]) => n > year).sort((a, b) => a[0] - b[0])[0];
    let at = later ? later[1].line : o.end;
    if (o.yearsLine < 0) { h.lines.splice(o.end, 0, '    years:', `      ${year}:`, ...entry); return { text: join(h), id: t.id }; }
    h.lines.splice(at, 0, `      ${year}:`, ...entry);
  }
  return { text: join(h), id: t.id };
}

// where an activity or an outcome sits: { subject, year, group }
function placeOfActivity(h, id) {
  for (const [subject, o] of Object.entries(h.order)) for (const [year, y] of o.years) for (const group of y.groups) if (group.activities.includes(id)) return { subject, year, group, yearBlock: y };
  return null;
}
function placeOfOutcome(h, id) {
  for (const [subject, o] of Object.entries(h.order)) for (const [year, y] of o.years) { const i = y.groups.findIndex((g) => g.outcome === id); if (i >= 0) return { subject, year, index: i, group: y.groups[i], yearBlock: y }; }
  return null;
}
const setGroup = (h, group, list) => { h.lines[group.actLine] = '        activities: ' + flowList(list); };

const actBlock = (id, f) => [`  ${id}:`,
  `    name: ${q(f.name)}`,
  `    pack: ${f.pack || 'null'}`,
  `    status: ${q(f.status)}`,
  `    items: ${q(f.items || '0')}`,
  ...(f.legacy_key ? ['    legacy: true', `    legacy_key: ${f.legacy_key}`] : [])];

// fields: {name, pack, status, items, legacy_key}. A new activity takes the next id; `id` given: that id (from takeId).
function addActivity(text, outcome, fields, givenId) {
  let t = { text, id: givenId };
  if (!givenId) t = takeId(text, 'activity');
  let h = parse(t.text);
  const p = need(placeOfOutcome(h, outcome), 'outcome');
  setGroup(h, p.group, [...p.group.activities, t.id]);
  appendTo(h, 'activities', actBlock(t.id, fields));
  return { text: join(h), id: t.id };
}

// Sets one field of an activity (adds the line when missing). value: a string, or null for `null`.
function setActivityField(text, id, key, value) {
  const h = parse(text);
  const a = need(h.acts.get(id), 'activity');
  const bare = value === null ? 'null' : key === 'pack' ? value : q(value);
  const re = new RegExp(`^    ${key}:`);
  for (let i = a.start + 1; i < a.end; i++) if (re.test(h.lines[i])) { h.lines[i] = `    ${key}: ${bare}`; return join(h); }
  h.lines.splice(a.end, 0, `    ${key}: ${bare}`);
  return join(h);
}

function renameStrand(text, id, name) {
  const h = parse(text); const s = need(h.strands.get(id), 'strand');
  h.lines[s.line] = strandLine(id, { ...s, name });
  return join(h);
}
function renameOutcome(text, id, name) {
  const h = parse(text); const o = need(h.outcomes.get(id), 'outcome');
  h.lines[o.line] = outcomeLine(id, { ...o, name });
  const p = placeOfOutcome(h, id);
  if (p) h.lines[p.group.line] = `      - outcome: ${id}   # ${name}`;
  return join(h);
}
function setOutcomeStrand(text, id, strand) {
  const h = parse(text); const o = need(h.outcomes.get(id), 'outcome'); const s = need(h.strands.get(strand), 'strand');
  const p = need(placeOfOutcome(h, id), 'outcome');
  if (s.subject !== p.subject) throw new Error('that strand is for another subject');
  h.lines[o.line] = outcomeLine(id, { ...o, strand });
  return join(h);
}

function swap(a, i, dir) {
  const j = i + dir;
  if (i < 0 || j < 0 || j >= a.length) throw new Error('it cannot move further that way');
  const b = a.slice(); [b[i], b[j]] = [b[j], b[i]];
  return b;
}
function moveStrand(text, id, dir) {
  const h = parse(text); const s = need(h.strands.get(id), 'strand'); const o = h.order[s.subject];
  h.lines[o.strandsLine] = '    strands: ' + flowList(swap(o.strands, o.strands.indexOf(id), dir));
  return join(h);
}
// Swaps an outcome with its neighbour in the year (dir -1 or 1), within the same strand (the map groups by strand).
function moveOutcome(text, id, dir) {
  const h = parse(text); const p = need(placeOfOutcome(h, id), 'outcome');
  const strand = h.outcomes.get(id).strand;
  const gs = p.yearBlock.groups;
  let j = p.index + dir;
  while (j >= 0 && j < gs.length && h.outcomes.get(gs[j].outcome).strand !== strand) j += dir;
  if (j < 0 || j >= gs.length) throw new Error('it cannot move further that way');
  const [a, b] = p.index < j ? [p.index, j] : [j, p.index];
  const chunk = (g) => h.lines.slice(g.line, g.actLine + 1);
  const A = chunk(gs[a]), B = chunk(gs[b]);
  h.lines.splice(gs[b].line, B.length, ...A);
  h.lines.splice(gs[a].line, A.length, ...B);
  return join(h);
}
function moveActivity(text, id, dir) {
  const h = parse(text); const p = need(placeOfActivity(h, id), 'activity');
  setGroup(h, p.group, swap(p.group.activities, p.group.activities.indexOf(id), dir));
  return join(h);
}
function reassignActivity(text, id, outcome) {
  let h = parse(text);
  const from = need(placeOfActivity(h, id), 'activity'), to = need(placeOfOutcome(h, outcome), 'outcome');
  if (from.subject !== to.subject || from.year !== to.year) throw new Error('an activity can only move within its subject and year');
  if (from.group.outcome === outcome) return text;
  setGroup(h, from.group, from.group.activities.filter((x) => x !== id));
  setGroup(h, to.group, [...to.group.activities, id]);
  return join(h);
}

// ---------- retire and bring back. A retired entry moves to the `retired:` section; its id is never used again. ----------
function retireActivity(text, id) {
  let h = parse(text);
  const p = need(placeOfActivity(h, id), 'activity');
  const a = need(h.acts.get(id), 'activity');
  setGroup(h, p.group, p.group.activities.filter((x) => x !== id));
  const block = h.lines.slice(a.start, a.end);
  h.lines.splice(a.start, a.end - a.start);
  h = parse(join(h));
  appendTo(h, 'retired', [...block, `    was_outcome: ${p.group.outcome}`, `    was_index: ${p.group.activities.indexOf(id)}`]);
  return join(h);
}
function restoreActivity(text, id, outcome) {
  let h = parse(text);
  const r = need(h.retired.get(id), 'retired activity');
  const target = outcome || r.fields.was_outcome;
  const p = placeOfOutcome(h, target);
  if (!p) throw new Error('its outcome is retired too: bring the outcome back first');
  const block = h.lines.slice(r.start, r.end).filter((l) => !/^ {4}was_[a-z]+:/.test(l));
  h.lines.splice(r.start, r.end - r.start);
  h = parse(join(h));
  h = dropEmptyRetired(h);
  // back where it was: the block before the next higher id, the id at its old place in the outcome's list
  const after = [...h.acts.values()].filter((x) => x.id > id).sort((x, y) => x.start - y.start)[0];
  if (after) h.lines.splice(after.start, 0, ...block); else appendTo(h, 'activities', block);
  h = parse(join(h));
  const g = placeOfOutcome(h, target).group;
  const list = g.activities.slice();
  const at = Number(r.fields.was_index);
  list.splice(target === r.fields.was_outcome && Number.isInteger(at) && at >= 0 && at <= list.length ? at : list.length, 0, id);
  setGroup(h, g, list);
  return join(h);
}
function dropEmptyRetired(h) {
  const h2 = parse(join(h));
  if (h2.section.retired && h2.retired.size === 0) h2.lines.splice(h2.section.retired.start, 1);
  return h2;
}
function retireOutcome(text, id) {
  let h = parse(text);
  const p = need(placeOfOutcome(h, id), 'outcome');
  if (p.group.activities.length) throw new Error('this outcome still has activities: move or retire them first');
  const o = h.outcomes.get(id);
  const only = p.yearBlock.groups.length === 1;
  if (only) h.lines.splice(p.yearBlock.line, p.group.actLine + 1 - p.yearBlock.line);
  else h.lines.splice(p.group.line, p.group.actLine + 1 - p.group.line);
  h = parse(join(h));
  h.lines.splice(h.outcomes.get(id).line, 1);
  h = parse(join(h));
  appendTo(h, 'retired', [`  ${id}: {name: ${q(o.name)}, strand: ${o.strand}, subject: ${p.subject}, year: ${p.year}}`]);
  return join(h);
}
function restoreOutcome(text, id) {
  let h = parse(text);
  const r = need(h.retired.get(id), 'retired outcome');
  const f = r.fields;
  if (!h.strands.has(f.strand)) throw new Error('its strand is retired too: bring the strand back first');
  h.lines.splice(r.start, 1);
  h = dropEmptyRetired(h);
  appendTo(h, 'outcomes', [outcomeLine(id, { name: f.name, strand: f.strand })]);
  h = parse(join(h));
  const o = h.order[f.subject], year = Number(f.year);
  const entry = [`      - outcome: ${id}   # ${f.name}`, '        activities: []'];
  const y = o.years.get(year);
  if (y) h.lines.splice(y.end, 0, ...entry);
  else {
    const later = [...o.years.entries()].filter(([n]) => n > year).sort((a, b) => a[0] - b[0])[0];
    h.lines.splice(later ? later[1].line : o.end, 0, `      ${year}:`, ...entry);
  }
  return join(h);
}
function retireStrand(text, id) {
  let h = parse(text);
  const s = need(h.strands.get(id), 'strand');
  if ([...h.outcomes.values()].some((o) => o.strand === id)) throw new Error('this strand still has outcomes: retire or move them first');
  const o = h.order[s.subject];
  h.lines[o.strandsLine] = '    strands: ' + flowList(o.strands.filter((x) => x !== id));
  h.lines.splice(s.line, 1);
  h = parse(join(h));
  appendTo(h, 'retired', [`  ${id}: {subject: ${s.subject}, name: ${q(s.name)}}`]);
  return join(h);
}
function restoreStrand(text, id) {
  let h = parse(text);
  const r = need(h.retired.get(id), 'retired strand');
  const f = r.fields;
  h.lines.splice(r.start, 1);
  h = dropEmptyRetired(h);
  const o = h.order[f.subject];
  h.lines[o.strandsLine] = '    strands: ' + flowList([...o.strands, id]);
  appendTo(h, 'strands', [strandLine(id, { subject: f.subject, name: f.name })]);
  return join(h);
}

module.exports = {
  parse, takeId, raiseNext, addStrand, addOutcome, addActivity, setActivityField, renameStrand, renameOutcome, setOutcomeStrand,
  moveStrand, moveOutcome, moveActivity, reassignActivity, retireActivity, restoreActivity, retireOutcome, restoreOutcome,
  retireStrand, restoreStrand, placeOfActivity, placeOfOutcome,
};
