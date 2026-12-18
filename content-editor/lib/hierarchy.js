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

module.exports = { loadHierarchy };
