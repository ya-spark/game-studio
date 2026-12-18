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
    for (const line of text.split('\n')) {
      if (!line.startsWith('|')) continue;
      const c = line.split('|').slice(1, -1).map((x) => x.trim());
      if (c.length < 7) continue;
      const pack = c[6].replace(/`/g, '');
      if (!/^[a-z0-9][a-z0-9_]*$/.test(pack) || !c[2] || !c[3]) continue;
      out.set(pack, { strand: c[2], outcome: c[3], activity: c[4] });
    }
  }
  return out;
}

module.exports = { loadHierarchy };
