'use strict';
const fs = require('node:fs');
const path = require('node:path');

const EDITABLE_SUBJECTS = new Set(['maths', 'english']);
const { loadHierarchy, loadActivities } = require('./hierarchy');
// The hierarchy row of a pack: the table row, or else the activity's entry in hierarchy.yaml (pack topic = activity id).
const hierOf = (tables, acts, id, topic) => tables.get(id) || acts.get(topic) || undefined;
const PACK_ID_FORM = /^[a-z0-9][a-z0-9_]*$/;

// topics.yaml: subject, year, topic: Name, indented by two spaces. -> { subject: { year: [{id, name}] | null } }
function parseTopics(text) {
  const tree = {};
  let subj = '', year = '';
  for (const raw of text.split('\n')) {
    const line = raw.replace(/[\r ]+$/, '');
    const t = line.replace(/^ +/, '');
    if (t === '' || t.startsWith('#')) continue;
    const indent = line.length - t.length;
    const i = t.indexOf(':');
    const k = i < 0 ? t : t.slice(0, i);
    const v = (i < 0 ? '' : t.slice(i + 1)).trim().replace(/^["']+|["']+$/g, '');
    switch (indent) {
      case 0:
        subj = k; tree[subj] = {};
        break;
      case 2:
        year = k.replace(/^["']+|["']+$/g, '');
        if (subj !== '') tree[subj][year] = null;
        break;
      case 4:
        if (subj !== '' && year !== '') (tree[subj][year] ||= []).push({ id: k, name: v });
        break;
    }
  }
  return tree;
}

// Staged packs (not live, read only in the editor): staging/<group>/<id>/. A live pack of the same id wins.
function stagedDir(root, id) {
  if (!PACK_ID_FORM.test(id)) return '';
  let groups;
  try { groups = fs.readdirSync(path.join(root, 'staging'), { withFileTypes: true }); } catch { return ''; }
  for (const g of groups) {
    if (!g.isDirectory()) continue;
    const d = path.join('staging', g.name, id);
    if (fs.existsSync(path.join(root, d, id + '.json'))) return d;
  }
  return '';
}
// Where a pack's files are (relative to root) and whether it is staged. null when there is no such pack.
function packLocation(root, id) {
  if (!PACK_ID_FORM.test(id)) return null;
  if (fs.existsSync(path.join(root, 'packs', id, id + '.json'))) return { dir: path.join('packs', id), staged: false };
  const sd = stagedDir(root, id);
  return sd ? { dir: sd, staged: true } : null;
}

// A built pack read from dir (the clone or a work copy).
function readPackDoc(dir, id) {
  const loc = packLocation(dir, id) || { dir: path.join('packs', id), staged: false };
  const p = JSON.parse(fs.readFileSync(path.join(dir, loc.dir, id + '.json'), 'utf8'));
  const h = hierOf(loadHierarchy(dir), loadActivities(dir), id, p.topic);
  return {
    strand: h?.strand ?? '', outcome: h?.outcome ?? '', activity: h?.activity ?? '',
    id: p.id ?? '', title: p.title ?? '', subject: p.subject ?? '', year: p.year ?? 0, topic: p.topic ?? '',
    version: p.version ?? 0, base: '', staged: loc.staged, lesson: fs.existsSync(path.join(dir, loc.dir, id + '.lesson.json')),
    items: Array.isArray(p.items) ? p.items : [],
  };
}

// The editable packs of the clone at tip. Call it under the read lock.
async function loadIndex(svc, tip) {
  if (svc.idxTip === tip && svc.idx) return svc.idx;
  const root = svc.cfg.repoDir;
  const edited = await lastEdited(svc);
  const hier = loadHierarchy(root), acts = loadActivities(root);
  const out = [];
  const cands = fs.readdirSync(path.join(root, 'packs'), { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => ({ name: d.name, dir: path.join('packs', d.name), staged: false }));
  try {
    for (const g of fs.readdirSync(path.join(root, 'staging'), { withFileTypes: true })) {
      if (!g.isDirectory()) continue;
      for (const d of fs.readdirSync(path.join(root, 'staging', g.name), { withFileTypes: true })) {
        if (d.isDirectory() && !cands.some((c) => c.name === d.name)) cands.push({ name: d.name, dir: path.join('staging', g.name, d.name), staged: true });
      }
    }
  } catch { /* no staging folder */ }
  for (const d of cands) {
    if (!PACK_ID_FORM.test(d.name)) continue;
    let p;
    try { p = JSON.parse(fs.readFileSync(path.join(root, d.dir, d.name + '.json'), 'utf8')); } catch { continue; }
    if (p.id !== d.name || !EDITABLE_SUBJECTS.has(p.subject)) continue;
    out.push({ staged: d.staged,
      id: p.id, title: p.title ?? '', subject: p.subject, year: p.year ?? 0, topic: p.topic ?? '',
      items: Array.isArray(p.items) ? p.items.length : 0, editedAt: edited.get(d.name) || '',
      lesson: fs.existsSync(path.join(root, d.dir, d.name + '.lesson.json')),
      strand: hierOf(hier, acts, d.name, p.topic)?.strand ?? '', outcome: hierOf(hier, acts, d.name, p.topic)?.outcome ?? '', activity: hierOf(hier, acts, d.name, p.topic)?.activity ?? '',
    });
  }
  out.sort((a, b) => {
    if (a.subject !== b.subject) return a.subject > b.subject ? -1 : 1; // maths first
    if (a.year !== b.year) return a.year - b.year;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  svc.idx = out; svc.idxTip = tip;
  return out;
}

// Pack id to the commit time of its last change (one git call for all packs).
async function lastEdited(svc) {
  const res = new Map();
  let out;
  try { out = await svc.repo.git(svc.cfg.repoDir, 'log', '--format=@%cI', '--name-only', '--', 'packs', 'staging'); } catch { return res; }
  let cur = '';
  for (const l of out.split('\n')) {
    if (l.startsWith('@')) { cur = l.slice(1); continue; }
    const parts = l.split('/');
    if (parts.length >= 3 && parts[0] === 'packs' && !res.has(parts[1])) res.set(parts[1], cur);
    else if (parts.length >= 4 && parts[0] === 'staging' && !res.has(parts[2])) res.set(parts[2], cur);
  }
  return res;
}

function filterPacks(all, subject, year, topic, q, strand, outcome) {
  q = (q || '').trim().toLowerCase();
  return all.filter((p) => {
    if (subject && p.subject !== subject) return false;
    if (year) {
      if (!/^[+-]?\d+$/.test(year) || p.year !== parseInt(year, 10)) return false;
    }
    if (topic && p.topic !== topic) return false;
    if (strand && p.strand !== strand) return false; // packs without a strand never match
    if (outcome && p.outcome !== outcome) return false;
    if (q && !p.title.toLowerCase().includes(q)) return false;
    return true;
  });
}

module.exports = { packLocation, EDITABLE_SUBJECTS, PACK_ID_FORM, parseTopics, readPackDoc, loadIndex, filterPacks };
