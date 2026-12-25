'use strict';
// Line editing of topics.yaml (subject > year > topic key: name) and skill_names.yaml (rung names). Comments, order and
// layout of everything not edited stay as they are.

// A display name players see. The web build reads topics.yaml with simple line code, so no quotes, backslashes or "#".
function nameProblem(name, studentSeen) {
  if (typeof name !== 'string' || name.trim() !== name || name.length < 2 || name.length > 60) return 'a name needs 2 to 60 characters, without spaces at either end';
  if (/[\x00-\x1f\x7f]/.test(name)) return 'a name is one line of text';
  if (studentSeen ? /["\\#|]/.test(name) : /["\\|]/.test(name)) return 'a name cannot hold " \\ # or |';
  return null;
}

const yamlName = (n) => (/[:]|^[-?!&*'%@`\[\]{}>,]|^[\d.+]+$|^(true|false|null|yes|no|on|off|~)$/i.test(n) ? JSON.stringify(n) : n);
const unquote = (v) => {
  const t = v.trim();
  if (t.startsWith('"') && t.endsWith('"')) { try { return JSON.parse(t); } catch { return t.slice(1, -1); } }
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'");
  return t.replace(/\s+#.*$/, '');
};

// -> Map "subject/year" -> { line, end, entries: [{key, name, line}] }, plus subject line ranges
function scan(lines) {
  const blocks = new Map(), subjects = new Map();
  let subj = null, block = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() === '' || l.trim().startsWith('#')) continue;
    let m;
    if ((m = /^([a-z]+):\s*$/.exec(l))) { subj = { name: m[1], line: i, end: i + 1 }; subjects.set(m[1], subj); block = null; continue; }
    if (!subj) continue;
    subj.end = i + 1;
    if ((m = /^ {2}["']?(\d+)["']?:\s*(\{\s*\})?\s*$/.exec(l))) { block = { year: Number(m[1]), line: i, end: i + 1, entries: [] }; blocks.set(subj.name + '/' + block.year, block); } else if (block && (m = /^ {4}([a-z0-9_]+):\s*(.*)$/.exec(l))) { block.entries.push({ key: m[1], name: unquote(m[2]), line: i }); block.end = i + 1; }
  }
  return { blocks, subjects };
}

function entries(text, subject, year) {
  return scan(text.split('\n')).blocks.get(subject + '/' + year)?.entries ?? [];
}

// Adds key to the year, before `before` (a key) when given, else last.
function addTopic(text, subject, year, key, name, before) {
  const lines = text.split('\n');
  const { blocks, subjects } = scan(lines);
  const line = `    ${key}: ${yamlName(name)}`;
  const b = blocks.get(subject + '/' + year);
  if (b) {
    if (b.entries.some((e) => e.key === key)) throw new Error('that activity is already listed');
    const at = b.entries.find((e) => e.key === before);
    lines.splice(at ? at.line : b.end, 0, line);
  } else {
    const s = subjects.get(subject);
    if (!s) throw new Error('topics.yaml has no subject ' + subject);
    const later = [...blocks.entries()].filter(([k, v]) => k.startsWith(subject + '/') && v.year > year).map(([, v]) => v).sort((x, y) => x.year - y.year)[0];
    lines.splice(later ? later.line : s.end, 0, `  ${year}:`, line);
  }
  return lines.join('\n');
}

function findEntry(lines, subject, year, key) {
  const b = scan(lines).blocks.get(subject + '/' + year);
  const e = b?.entries.find((x) => x.key === key);
  if (!e) throw new Error('that activity is not listed in topics.yaml');
  return { b, e };
}
function renameTopic(text, subject, year, key, name) {
  const lines = text.split('\n');
  const { e } = findEntry(lines, subject, year, key);
  lines[e.line] = `    ${key}: ${yamlName(name)}`;
  return lines.join('\n');
}
function removeTopic(text, subject, year, key) {
  const lines = text.split('\n');
  const { b, e } = findEntry(lines, subject, year, key);
  if (b.entries.length === 1) lines.splice(b.line, e.line + 1 - b.line); // the year would be left empty
  else lines.splice(e.line, 1);
  return lines.join('\n');
}
// Puts the lines of `keys` in that order, using only the positions those keys already hold.
function reorderTopics(text, subject, year, keys) {
  const lines = text.split('\n');
  const b = scan(lines).blocks.get(subject + '/' + year);
  if (!b) return text;
  const present = keys.filter((k) => b.entries.some((e) => e.key === k));
  const slots = b.entries.filter((e) => present.includes(e.key)).map((e) => e.line);
  const moved = present.map((k) => lines[b.entries.find((e) => e.key === k).line]);
  slots.forEach((at, i) => { lines[at] = moved[i]; });
  return lines.join('\n');
}

// ---------- skill_names.yaml: `subject/year/topic: ["a", "b", "c"]` ----------
const rungRe = (key) => new RegExp(`^${key.replace(/[/]/g, '\\/')}:`);
function rungNames(text, key) {
  const l = text.split('\n').find((x) => rungRe(key).test(x));
  if (!l) return null;
  try { const v = JSON.parse(l.slice(l.indexOf(':') + 1).trim()); return Array.isArray(v) && v.length === 3 ? v : null; } catch { return null; }
}
const EDITOR_HEAD = '# ---- Added in the editor ----';
// names: three strings, or null to go back to the general names.
function setRungNames(text, key, names) {
  const lines = text.split('\n');
  const i = lines.findIndex((x) => rungRe(key).test(x));
  const line = names ? `${key}: [${names.map((n) => JSON.stringify(n)).join(', ')}]` : null;
  if (i >= 0) { if (line) lines[i] = line; else lines.splice(i, 1); return lines.join('\n'); }
  if (!line) return text;
  let at = lines.length;
  while (at > 0 && lines[at - 1] === '') at--;
  lines.splice(at, 0, ...(lines.includes(EDITOR_HEAD) ? [line] : ['', EDITOR_HEAD, line]));
  return lines.join('\n');
}

module.exports = { nameProblem, entries, addTopic, renameTopic, removeTopic, reorderTopics, rungNames, setRungNames, scan };
