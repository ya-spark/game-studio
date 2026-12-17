'use strict';
// CSV reading and writing the way the Dart tool does it: RFC 4180 quoting, CRLF or LF, optional BOM.
// Rows keep every cell (including empty trailing ones) so a file can be written back byte for byte.

function parseCSV(input) {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows = [];
  let row = [];
  let cell = '';
  let inQ = false;
  let any = false;
  const endCell = () => { row.push(cell); cell = ''; };
  const endRow = () => { endCell(); rows.push(row); row = []; any = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else { inQ = false; }
      } else {
        cell += c;
      }
      continue;
    }
    switch (c) {
      case '"': inQ = true; any = true; break;
      case ',': endCell(); any = true; break;
      case '\r': if (text[i + 1] === '\n') i++; endRow(); break;
      case '\n': endRow(); break;
      default: cell += c; any = true;
    }
  }
  if (inQ) throw new Error('CSV ends inside a quoted cell');
  if (any || cell.length > 0) endRow();
  return rows;
}

function csvQuote(c) {
  return /[,"\r\n]/.test(c) ? '"' + c.replaceAll('"', '""') + '"' : c;
}

// Rows with the file's own line ending; a final line ending when finalNL.
function writeCSV(rows, crlf, finalNL) {
  const eol = crlf ? '\r\n' : '\n';
  let out = '';
  rows.forEach((r, i) => {
    out += r.map(csvQuote).join(',');
    if (i < rows.length - 1 || finalNL) out += eol;
  });
  return out;
}

// A pack's CSV split into the part kept as it is (the #meta rows and the header) and the item rows.
class PackCSV {
  constructor() {
    this.head = [];     // rows up to and including the header row
    this.header = null;
    this.items = [];    // one row per item, in order
    this.crlf = false;
    this.finalNL = false;
    this.meta = new Map();
  }
  rows() { return this.head.concat(this.items); }
  text() { return writeCSV(this.rows(), this.crlf, this.finalNL); }
  col(name) { return this.header.indexOf(name); }
}

function readPackCSV(text) {
  const rows = parseCSV(text);
  const p = new PackCSV();
  p.crlf = text.includes('\r\n');
  p.finalNL = text.endsWith('\n');
  for (const r of rows) {
    const blank = r.every((c) => c.trim() === '');
    const first = r.length > 0 ? r[0].trim() : '';
    if (p.header === null) {
      p.head.push(r);
      if (blank) continue;
      if (first === '#meta') {
        if (r.length > 2) p.meta.set(r[1].trim(), r[2].trim());
        continue;
      }
      if (first.startsWith('#')) continue;
      if (first !== 'type') throw new Error(`expected the header row starting with "type", got ${JSON.stringify(first)}`);
      p.header = r.map((h) => h.trim());
      continue;
    }
    if (blank || first.startsWith('#')) continue;
    p.items.push(r);
  }
  if (p.header === null) throw new Error('no header row');
  return p;
}

module.exports = { parseCSV, csvQuote, writeCSV, PackCSV, readPackCSV };
