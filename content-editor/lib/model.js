'use strict';
// The content map: everything an editor can see, read from a checkout. Nothing here writes. Curriculum codes and notes
// in hierarchy.yaml are never returned.
const fs = require('node:fs');
const path = require('node:path');
const hier = require('./hier');
const topics = require('./topics');
const { allPacks, findPack } = require('./paths');

const SUBJECTS = ['maths', 'english'];
const YEARS = Array.from({ length: 13 }, (_, i) => i);
const MIN_QUESTIONS = 20;
const read = (root, f, dflt = '') => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return dflt; } };
const where = (subject, year) => `${Number(year) === 0 ? 'Foundation' : 'Year ' + year} ${subject.charAt(0).toUpperCase() + subject.slice(1)}`;
const json = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

function readHier(root) {
  const t = read(root, 'hierarchy.yaml');
  return hier.parse(t || 'version: 1\n');
}

function lessonState(root, dir, id) {
  const l = json(path.join(root, dir, id + '.lesson.json'));
  return l ? (l.hidden === true ? 'hidden' : 'shown') : 'none';
}
function packInfo(root, p) {
  const d = json(path.join(root, p.dir, p.id + '.json'));
  if (!d || !Array.isArray(d.items)) return null;
  const by = { easy: 0, medium: 0, hard: 0 };
  for (const it of d.items) { const k = { 1: 'easy', 2: 'medium', 3: 'hard' }[it.difficulty]; if (k) by[k]++; }
  return {
    id: p.id, dir: p.dir, where: p.where, subject: d.subject, year: d.year, topic: d.topic, title: d.title ?? '',
    items: d.items.length, difficulty: by, lesson: lessonState(root, p.dir, p.id),
  };
}

const keyOf = (id, f) => (f.legacy && f.legacy_key ? f.legacy_key : id);

function activityEntry({ id, key, name, shown, pack, info, legacy }) {
  return {
    id, key, name, studentName: shown ?? name, legacy: !!legacy,
    pack: info?.id ?? pack ?? null,
    status: info ? (info.where === 'live' ? 'live' : info.where === 'draft' ? 'draft' : 'retired') : 'empty',
    items: info?.items ?? 0, difficulty: info?.difficulty ?? { easy: 0, medium: 0, hard: 0 },
    lesson: info?.lesson ?? 'none', title: info?.title ?? '',
  };
}

// {subjects: [{id, name, strands, years: [{year, organised, outcomes, loose, counts}]}], retired: [...]}
function buildMap(root) {
  const h = readHier(root);
  const tt = read(root, 'topics.yaml');
  const blocks = topics.scan(tt.split('\n')).blocks;
  const packs = new Map();
  for (const p of allPacks(root)) { const i = packInfo(root, p); if (i) packs.set(p.id, i); }
  const used = new Set();
  const subjects = SUBJECTS.map((subject) => {
    const o = h.order[subject];
    const strands = (o?.strands ?? []).map((id) => ({ id, name: h.strands.get(id)?.name ?? id }));
    const years = YEARS.map((year) => {
      const shown = new Map((blocks.get(subject + '/' + year)?.entries ?? []).map((e) => [e.key, e.name]));
      const keys = new Set();
      const groups = o?.years.get(year)?.groups ?? [];
      const outcomes = groups.map((g) => {
        const oc = h.outcomes.get(g.outcome);
        return {
          id: g.outcome, name: oc?.name ?? g.outcome, strand: oc?.strand ?? '',
          activities: g.activities.map((aid) => {
            const f = h.acts.get(aid)?.fields ?? {};
            const key = keyOf(aid, f);
            keys.add(key);
            if (f.staged_pack) used.add(f.staged_pack);
            if (f.pack && f.pack !== 'null') used.add(f.pack);
            const info = packs.get(f.pack);
            return activityEntry({ id: aid, key, name: f.name, shown: shown.get(key), pack: f.pack === 'null' ? null : f.pack, info, legacy: f.legacy });
          }),
        };
      });
      // activities players have that no strand or outcome holds yet (years not organised)
      const loose = [];
      for (const [key, name] of shown) {
        if (keys.has(key)) continue;
        const id = `${subject}_${year}_${key}`;
        used.add(id);
        loose.push(activityEntry({ id: null, key, name, shown: name, pack: id, info: packs.get(id), legacy: true }));
      }
      for (const info of packs.values()) {
        if (info.subject !== subject || info.year !== year || used.has(info.id)) continue;
        used.add(info.id);
        loose.push(activityEntry({ id: null, key: info.topic, name: info.title, pack: info.id, info, legacy: true }));
      }
      const all = [...outcomes.flatMap((x) => x.activities), ...loose];
      return {
        year, organised: groups.length > 0, outcomes, loose,
        counts: { activities: all.length, live: all.filter((a) => a.status === 'live').length, draft: all.filter((a) => a.status === 'draft').length, empty: all.filter((a) => a.status === 'empty').length, questions: all.reduce((n, a) => n + a.items, 0) },
      };
    });
    return { id: subject, name: subject.charAt(0).toUpperCase() + subject.slice(1), strands, years };
  });
  return { subjects, retired: retiredList(root, h), minQuestions: MIN_QUESTIONS };
}

function retiredList(root, h) {
  const out = [];
  const known = new Set();
  for (const [id, r] of h.retired) {
    const f = r.fields;
    if (id.startsWith('act_')) {
      const p = [...h.outcomes.entries()].find(([oid]) => oid === f.was_outcome)?.[1];
      if (f.pack && f.pack !== 'null') known.add(f.pack);
      out.push({ kind: 'activity', id, name: f.name, context: p ? p.name : '', restorable: true });
    } else if (id.startsWith('out_')) out.push({ kind: 'outcome', id, name: f.name, context: where(f.subject, f.year), restorable: true });
    else if (id.startsWith('str_')) out.push({ kind: 'strand', id, name: f.name, context: f.subject === 'english' ? 'English' : 'Maths', restorable: true });
    else { known.add(id.slice(6)); out.push({ kind: 'topic', id: id.slice(6), name: f.name, context: where(f.subject, f.year), restorable: true }); }
  }
  for (const p of allPacks(root, true)) {
    if (p.where !== 'retired' || known.has(p.id)) continue;
    const i = packInfo(root, p);
    if (i) out.push({ kind: 'topic', id: p.id, name: i.title, context: where(i.subject, i.year), restorable: false });
  }
  return out;
}

// Where an activity or pack sits, for breadcrumbs: {subject, year, strand, outcome, activity (entry)}
function locate(map, { activity, pack }) {
  for (const s of map.subjects) {
    for (const y of s.years) {
      const hit = (a) => (activity ? a.id === activity : a.pack === pack);
      for (const oc of y.outcomes) {
        const a = oc.activities.find(hit);
        if (a) return { subject: s.id, year: y.year, strand: s.strands.find((x) => x.id === oc.strand)?.name ?? '', strandId: oc.strand, outcome: oc.name, outcomeId: oc.id, activity: a };
      }
      const a = y.loose.find(hit);
      if (a) return { subject: s.id, year: y.year, strand: '', strandId: '', outcome: '', outcomeId: '', activity: a };
    }
  }
  return null;
}

// The three rungs of the trail for a pack of n questions (the same split scripts/gen_skills.py makes).
function rungs(root, subject, year, topic, n) {
  const names = topics.rungNames(read(root, 'skill_names.yaml'), `${subject}/${year}/${topic}`);
  const count = n || 20;
  const [a, b] = [Math.floor(count / 3), Math.floor((2 * count) / 3)];
  const r = count <= 20 ? [[1, 6], [7, 13], [14, 20]] : [[1, a], [a + 1, b], [b + 1, count]];
  const dflt = ['Getting started', 'Building up', 'Stretch'];
  return { custom: !!names, rungs: r.map(([from, to], i) => ({ id: `${topic}_${i + 1}`, name: names?.[i] ?? dflt[i], from, to })) };
}

// The editor's view of one pack, also for an activity that has no questions yet (pack not built).
function packDoc(root, id) {
  const loc = findPack(root, id);
  const map = buildMap(root);
  const at = locate(map, { pack: id }) ?? (() => {
    const m = /^([a-z]+)_(\d+)_(act_\d+)$/.exec(id);
    const x = m && locate(map, { activity: m[3] });
    return x && x.subject === m[1] && x.year === Number(m[2]) && x.activity.status === 'empty' ? x : null;
  })();
  if (!loc) {
    if (!at || at.activity.status !== 'empty') return null;
    const { subject, year, activity } = at;
    return {
      id, title: activity.name, subject, year, topic: activity.key, version: 1, items: [], staged: true, isNew: true, lesson: false,
      at, ...rungs(root, subject, year, activity.key, 0), strandName: at.strand, outcomeName: at.outcome,
    };
  }
  const p = json(path.join(root, loc.dir, id + '.json'));
  const items = Array.isArray(p.items) ? p.items : [];
  return {
    id: p.id, title: p.title ?? '', subject: p.subject, year: p.year, topic: p.topic, version: p.version ?? 1, items,
    staged: loc.where === 'draft', isNew: false, lesson: fs.existsSync(path.join(root, loc.dir, id + '.lesson.json')),
    at, ...rungs(root, p.subject, p.year, p.topic, items.length),
  };
}

const flat = (v) => (Array.isArray(v) ? v.map(flat).join(' ') : v && typeof v === 'object' ? Object.values(v).map(flat).join(' ') : String(v ?? ''));
const snippet = (text, q) => { const i = text.toLowerCase().indexOf(q); const s = Math.max(0, i - 40); return (s ? '…' : '') + text.slice(s, s + 120) + (s + 120 < text.length ? '…' : ''); };

// Search over activity names, questions and lessons. Returns at most `limit` results and the total.
function search(root, query, filter = {}, limit = 100) {
  const q = String(query || '').trim().toLowerCase();
  const out = [];
  let total = 0;
  if (q.length < 2) return { results: [], total: 0 };
  const map = buildMap(root);
  const push = (r) => { total++; if (out.length < limit) out.push(r); };
  for (const s of map.subjects) {
    if (filter.subject && filter.subject !== s.id) continue;
    for (const y of s.years) {
      if (filter.year !== undefined && filter.year !== '' && Number(filter.year) !== y.year) continue;
      const acts = [...y.outcomes.flatMap((o) => o.activities), ...y.loose];
      for (const a of acts) {
        const base = { subject: s.id, year: y.year, pack: a.pack, activity: a.name, activityId: a.id };
        if (`${a.name} ${a.studentName} ${a.title}`.toLowerCase().includes(q)) push({ ...base, kind: 'activity', text: a.name });
        const loc = a.status !== 'empty' && a.pack ? findPack(root, a.pack) : null;
        if (!loc) continue;
        const d = json(path.join(root, loc.dir, a.pack + '.json'));
        (d?.items ?? []).forEach((it, i) => {
          const { id, seq, topic, type, difficulty, figure, ...rest } = it;
          const text = flat(rest) + ' ' + flat(figure?.alt ?? '');
          if (text.toLowerCase().includes(q) || id === q) push({ ...base, kind: 'question', n: i + 1, itemId: id, text: snippet(text, q) });
        });
        const l = json(path.join(root, loc.dir, a.pack + '.lesson.json'));
        if (l) {
          const text = flat([l.title, l.summary, l.sections]);
          if (text.toLowerCase().includes(q)) push({ ...base, kind: 'lesson', text: snippet(text, q) });
        }
      }
    }
  }
  return { results: out, total };
}

module.exports = { SUBJECTS, MIN_QUESTIONS, buildMap, packDoc, locate, search, rungs, readHier, keyOf };
