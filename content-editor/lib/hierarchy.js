'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Strand and Outcome per activity, read from the hierarchy tables in game-content/docs/hierarchy/year-*.md
// (owner, 19 Dec 2026: Subject, Year, Strand, Outcome, Activity). Read only; the editor shows them to the owner and
// never writes them. A missing folder or an odd row gives no entry, so the editor works without the tables.
// Table columns: Subject | Year | Strand | Outcome | Activity | Activity id | Pack | Items | Official codes.
// The official-codes column is private and is never read into the result.
function loadHierarchy(root) {
  const out = new Map(); // pack id -> { strand, outcome, activity }
  const dir = path.join(root, 'docs', 'hierarchy');
  let files;
  try { files = fs.readdirSync(dir).filter((f) => /^year-\d+\.md$/.test(f)).sort(); } catch { return out; }
  for (const f of files) {
    let text;
    try { text = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { continue; }
    // The columns are found by the header row (Year 7 has a leading Order column; Year 8 does not), so a new column never
    // shifts what is read. Without a header row the old fixed layout (Subject | Year | Strand | Outcome | Activity | Activity id | Pack) is used.
    let col = { strand: 2, outcome: 3, activity: 4, pack: 6 };
    for (const line of text.split('\n')) {
      if (!line.startsWith('|')) continue;
      const c = line.split('|').slice(1, -1).map((x) => x.trim());
      if (c.includes('Strand') && c.includes('Outcome') && c.includes('Pack')) {
        col = { strand: c.indexOf('Strand'), outcome: c.indexOf('Outcome'), activity: c.findIndex((x) => x.startsWith('Activity (')), pack: c.indexOf('Pack') };
        continue;
      }
      if (c.length <= col.pack) continue;
      const pack = c[col.pack].replace(/`/g, '');
      const strand = c[col.strand], outcome = c[col.outcome];
      if (!/^[a-z0-9][a-z0-9_]*$/.test(pack) || !strand || !outcome) continue;
      out.set(pack, { strand, outcome, activity: c[col.activity] || '' });
    }
  }
  return out;
}

// Fallback for packs the tables do not name yet (a staged pack whose row still says "none"): hierarchy.yaml gives, for each
// activity id (the pack's `topic`), its name, its outcome and that outcome's strand. Read only; codes and notes are never read.
function loadActivities(root) {
  const out = new Map(); // act_0001 -> { strand, outcome, activity }
  let text;
  try { text = fs.readFileSync(path.join(root, 'hierarchy.yaml'), 'utf8'); } catch { return out; }
  const strands = {}, outcomes = {}, names = {}, outOf = {};
  let sect = '', act = '', curOut = '';
  for (const line of text.split('\n')) {
    if (/^[a-z]/.test(line)) { sect = line.split(':')[0]; act = ''; continue; }
    let m;
    if (sect === 'strands' && (m = /^ {2}(str_\d+): \{subject: \w+, name: "([^"]*)"/.exec(line))) strands[m[1]] = m[2];
    else if (sect === 'outcomes' && (m = /^ {2}(out_\d+): \{name: "([^"]*)", strand: (str_\d+)/.exec(line))) outcomes[m[1]] = { name: m[2], strand: m[3] };
    else if (sect === 'activities') {
      if ((m = /^ {2}(act_\d+):\s*$/.exec(line))) act = m[1];
      else if (act && (m = /^ {4}name: "([^"]*)"/.exec(line))) names[act] = m[1];
    } else if (sect === 'order') {
      if ((m = /- outcome: (out_\d+)/.exec(line))) curOut = m[1];
      else if (curOut && (m = /activities: \[([^\]]*)\]/.exec(line))) { for (const a of m[1].split(',')) outOf[a.trim()] = curOut; }
    }
  }
  for (const [a, o] of Object.entries(outOf)) {
    const oc = outcomes[o];
    if (oc && names[a]) out.set(a, { strand: strands[oc.strand] || '', outcome: oc.name, activity: names[a] });
  }
  return out;
}

module.exports = { loadHierarchy, loadActivities };
