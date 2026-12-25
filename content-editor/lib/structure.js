'use strict';
// Changes to the content map: strands, outcomes, activities, going live, retiring, lesson removal and copying
// questions. Each operation edits a temporary copy; lib/change.js then checks it and commits it. Ids are never reused,
// nothing is deleted: retired things move to retired/ and the `retired:` part of hierarchy.yaml, and History can undo.
const fs = require('node:fs');
const path = require('node:path');
const hier = require('./hier');
const topics = require('./topics');
const model = require('./model');
const { findPack } = require('./paths');
const { change } = require('./change');
const { py } = require('./verify');
const { buildPack, writeQuestions, setMeta, reject, readText, writeText } = require('./writepack');

const exists = (w, f) => fs.existsSync(path.join(w, f));
const yn = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const yearName = (y) => (Number(y) === 0 ? 'Foundation' : 'Year ' + y);
const where = (subject, year) => `${yearName(year)} ${yn(subject)}`;

const edit = (w, rel, fn) => { const t = readText(w, rel); const n = fn(t); if (n !== t) writeText(w, rel, n); return n; };
const H = (w, fn) => edit(w, 'hierarchy.yaml', fn);
const T = (w, fn) => edit(w, 'topics.yaml', fn);
const parsed = (w) => hier.parse(readText(w, 'hierarchy.yaml'));

function str(p, k) { const v = p[k]; if (typeof v !== 'string' || !v) reject(`${k} is missing`); return v; }
function subjectOf(p) { const s = str(p, 'subject'); if (!model.SUBJECTS.includes(s)) reject('unknown subject'); return s; }
function yearOf(p) { const y = Number(p.year); if (p.year === '' || !Number.isInteger(y) || y < 0 || y > 12) reject('the year is Foundation (0) to 12'); return y; }
function dirOf(p) { if (p.dir !== -1 && p.dir !== 1) reject('direction is up or down'); return p.dir; }
function nameOf(p, k = 'name', seen = false) { const n = typeof p[k] === 'string' ? p[k].trim().replace(/\s+/g, ' ') : ''; const bad = topics.nameProblem(n, seen); if (bad) reject(bad); return n; }

// moves a pack folder (nothing inside is renamed)
function movePack(w, from, to) {
  if (exists(w, to)) reject('there is already a folder ' + to);
  if (exists(w, path.join(from, 'assets'))) reject('this activity has pictures or sound files; moving it has to be done outside the editor');
  fs.mkdirSync(path.join(w, path.dirname(to)), { recursive: true });
  fs.renameSync(path.join(w, from), path.join(w, to));
}
const packMeta = (w, dir, id) => { const d = JSON.parse(readText(w, path.join(dir, id + '.json'))); return { subject: d.subject, year: d.year, topic: d.topic, title: d.title, items: d.items.length }; };

async function setTitle(cfg, w, id, title) {
  const loc = findPack(w, id);
  setMeta(w, loc.dir, id, 'title', title);
  const m = packMeta(w, loc.dir, id);
  await buildPack(cfg, w, loc.dir, id, m, loc.where === 'draft');
}

// {activity: 'act_0001'} or {subject, year, key} (an activity of a year that is not organised yet)
function target(w, p) {
  const map = model.buildMap(w);
  if (p.activity) {
    const at = model.locate(map, { activity: str(p, 'activity') });
    if (!at) reject('there is no such activity');
    return at;
  }
  const subject = subjectOf(p), year = yearOf(p), key = str(p, 'key');
  const a = map.subjects.find((s) => s.id === subject).years[year].loose.find((x) => x.key === key);
  if (!a) reject('there is no such activity');
  return { subject, year, activity: a };
}

// the keys of the activities of some outcomes, in map order
const keysOf = (h, outcomes) => outcomes.flatMap((oid) => hier.placeOfOutcome(h, oid)?.group.activities ?? []).map((id) => model.keyOf(id, h.acts.get(id).fields));
const keysInYear = (h, subject, year, outcomes) => {
  const gs = h.order[subject]?.years.get(year)?.groups ?? [];
  return keysOf(h, gs.map((g) => g.outcome).filter((o) => outcomes.includes(o)));
};

// puts `key` into topics.yaml just before the next activity of the map that is already listed
function listTopic(w, h, subject, year, actId, key, name) {
  const all = (h.order[subject]?.years.get(year)?.groups ?? []).flatMap((g) => g.activities).map((id) => model.keyOf(id, h.acts.get(id).fields));
  const listed = new Set(topics.entries(readText(w, 'topics.yaml'), subject, year).map((e) => e.key));
  const after = all.slice(all.indexOf(key) + 1).find((k) => listed.has(k));
  T(w, (t) => topics.addTopic(t, subject, year, key, name, after));
}

const ops = {
  addStrand(cfg, w, p) {
    const subject = subjectOf(p), name = nameOf(p);
    H(w, (t) => hier.addStrand(t, subject, name).text);
    return { message: `Added strand "${name}" to ${yn(subject)}` };
  },
  renameStrand(cfg, w, p) {
    const id = str(p, 'id'), name = nameOf(p);
    const old = parsed(w).strands.get(id)?.name;
    H(w, (t) => hier.renameStrand(t, id, name));
    return { message: `Renamed strand "${old}" to "${name}"` };
  },
  moveStrand(cfg, w, p) {
    const id = str(p, 'id'), dir = dirOf(p);
    H(w, (t) => hier.moveStrand(t, id, dir));
    return { message: `Moved strand "${parsed(w).strands.get(id).name}" ${dir < 0 ? 'up' : 'down'}` };
  },
  retireStrand(cfg, w, p) {
    const id = str(p, 'id'), name = parsed(w).strands.get(id)?.name;
    H(w, (t) => hier.retireStrand(t, id));
    return { message: `Retired strand "${name}"` };
  },
  restoreStrand(cfg, w, p) {
    const id = str(p, 'id');
    H(w, (t) => hier.restoreStrand(t, id));
    return { message: `Brought back strand "${parsed(w).strands.get(id).name}"` };
  },

  addOutcome(cfg, w, p) {
    const subject = subjectOf(p), year = yearOf(p), name = nameOf(p), strand = str(p, 'strand');
    const h = parsed(w);
    if (!h.order[subject]?.years.get(year) && topics.entries(readText(w, 'topics.yaml'), subject, year).length) reject('organise this year first: it already has activities that need a place');
    H(w, (t) => hier.addOutcome(t, subject, year, strand, name).text);
    return { message: `Added outcome "${name}" to ${where(subject, year)}` };
  },
  renameOutcome(cfg, w, p) {
    const id = str(p, 'id'), name = nameOf(p);
    const old = parsed(w).outcomes.get(id)?.name;
    H(w, (t) => hier.renameOutcome(t, id, name));
    return { message: `Renamed outcome "${old}" to "${name}"` };
  },
  setOutcomeStrand(cfg, w, p) {
    const id = str(p, 'id'), strand = str(p, 'strand');
    H(w, (t) => hier.setOutcomeStrand(t, id, strand));
    const h = parsed(w);
    return { message: `Moved outcome "${h.outcomes.get(id).name}" to strand "${h.strands.get(strand).name}"` };
  },
  moveOutcome(cfg, w, p) {
    const id = str(p, 'id'), dir = dirOf(p);
    const before = parsed(w);
    const at = hier.placeOfOutcome(before, id);
    if (!at) reject('there is no such outcome');
    const order = (h) => h.order[at.subject].years.get(at.year).groups.map((g) => g.outcome);
    const was = order(before);
    H(w, (t) => hier.moveOutcome(t, id, dir));
    const h = parsed(w);
    const now = order(h);
    const moved = now.filter((o, i) => was[i] !== o);
    T(w, (t) => topics.reorderTopics(t, at.subject, at.year, keysInYear(h, at.subject, at.year, moved)));
    return { message: `Moved outcome "${h.outcomes.get(id).name}" ${dir < 0 ? 'up' : 'down'}` };
  },
  retireOutcome(cfg, w, p) {
    const id = str(p, 'id'), name = parsed(w).outcomes.get(id)?.name;
    H(w, (t) => hier.retireOutcome(t, id));
    return { message: `Retired outcome "${name}"` };
  },
  restoreOutcome(cfg, w, p) {
    const id = str(p, 'id'), r = parsed(w).retired.get(id);
    if (!r) reject('there is no such retired outcome');
    if (!parsed(w).order[r.fields.subject]?.years.get(Number(r.fields.year)) && topics.entries(readText(w, 'topics.yaml'), r.fields.subject, Number(r.fields.year)).length) reject('organise that year first');
    H(w, (t) => hier.restoreOutcome(t, id));
    return { message: `Brought back outcome "${r.fields.name}"` };
  },

  // The first strand and outcome of a year that already has activities: they all move into the new outcome.
  organiseYear(cfg, w, p) {
    const subject = subjectOf(p), year = yearOf(p), name = nameOf(p, 'outcomeName');
    let h = parsed(w);
    if (h.order[subject]?.years.get(year)) reject('this year is already organised');
    let strand = p.strand;
    if (!strand) {
      const r = hier.addStrand(readText(w, 'hierarchy.yaml'), subject, nameOf(p, 'strandName'));
      writeText(w, 'hierarchy.yaml', r.text); strand = r.id;
    }
    const out = hier.addOutcome(readText(w, 'hierarchy.yaml'), subject, year, strand, name);
    writeText(w, 'hierarchy.yaml', out.text);
    for (const e of topics.entries(readText(w, 'topics.yaml'), subject, year)) {
      const pack = `${subject}_${year}_${e.key}`;
      const loc = findPack(w, pack);
      if (!loc || loc.where !== 'live') reject(`the activity "${e.name}" has no question set; it cannot be organised here`);
      H(w, (t) => hier.addActivity(t, out.id, { name: e.name.replace(/["\\|]/g, "'"), pack, status: 'built', items: String(packMeta(w, loc.dir, pack).items), legacy_key: e.key }).text);
    }
    return { message: `Organised ${where(subject, year)}: added outcome "${name}"` };
  },

  addActivity(cfg, w, p) {
    const outcome = str(p, 'outcome'), name = nameOf(p, 'name', true);
    const at = hier.placeOfOutcome(parsed(w), outcome);
    if (!at) reject('there is no such outcome');
    let id;
    H(w, (t) => { const r = hier.addActivity(t, outcome, { name, pack: null, status: 'not built' }); id = r.id; return r.text; });
    return { message: `Added activity "${name}" to ${where(at.subject, at.year)}`, data: { activity: id, newPack: `${at.subject}_${at.year}_${id}` } };
  },
  async renameActivity(cfg, w, p) {
    const at = target(w, p), a = at.activity, name = nameOf(p, 'name', true);
    const listed = topics.entries(readText(w, 'topics.yaml'), at.subject, at.year).some((e) => e.key === a.key);
    if (a.id) H(w, (t) => hier.setActivityField(t, a.id, 'name', name));
    if (listed) T(w, (t) => topics.renameTopic(t, at.subject, at.year, a.key, name));
    // the title of the question set follows, when it was the same as the old name
    if (a.status !== 'empty' && (a.title === a.name || a.title === a.studentName)) await setTitle(cfg, w, a.pack, name);
    return { message: `Renamed "${a.studentName}" to "${name}" (${where(at.subject, at.year)})`, pack: a.status !== 'empty' ? a.pack : '' };
  },
  moveActivity(cfg, w, p) {
    const at = target(w, p), a = at.activity, dir = dirOf(p);
    if (a.id) {
      const group = hier.placeOfActivity(parsed(w), a.id).group;
      H(w, (t) => hier.moveActivity(t, a.id, dir));
      const h = parsed(w);
      T(w, (t) => topics.reorderTopics(t, at.subject, at.year, keysOf(h, [group.outcome])));
    } else {
      const keys = topics.entries(readText(w, 'topics.yaml'), at.subject, at.year).map((e) => e.key);
      const i = keys.indexOf(a.key), j = i + dir;
      if (i < 0 || j < 0 || j >= keys.length) reject('it cannot move further that way');
      [keys[i], keys[j]] = [keys[j], keys[i]];
      T(w, (t) => topics.reorderTopics(t, at.subject, at.year, keys));
    }
    return { message: `Moved "${a.studentName}" ${dir < 0 ? 'up' : 'down'} (${where(at.subject, at.year)})` };
  },
  reassignActivity(cfg, w, p) {
    const at = target(w, p), a = at.activity, outcome = str(p, 'outcome');
    if (!a.id) reject('organise this year first');
    H(w, (t) => hier.reassignActivity(t, a.id, outcome));
    const h = parsed(w);
    T(w, (t) => topics.reorderTopics(t, at.subject, at.year, keysInYear(h, at.subject, at.year, [at.outcomeId, outcome])));
    return { message: `Moved "${a.studentName}" to outcome "${h.outcomes.get(outcome).name}"` };
  },

  async goLive(cfg, w, p) {
    const at = target(w, p), a = at.activity;
    if (a.status !== 'draft') reject('only a draft can be made live');
    if (a.items < model.MIN_QUESTIONS) reject(`a live activity needs at least ${model.MIN_QUESTIONS} questions; this one has ${a.items}`);
    const loc = findPack(w, a.pack);
    const dir = path.join('packs', a.pack);
    movePack(w, loc.dir, dir);
    setMeta(w, dir, a.pack, 'status', null);
    const h = parsed(w);
    listTopic(w, h, at.subject, at.year, a.id, a.key, a.studentName);
    await buildPack(cfg, w, dir, a.pack, packMeta(w, dir, a.pack), false);
    if (a.id) H(w, (t) => hier.setActivityField(t, a.id, 'status', 'built'));
    const lesson = path.join(dir, a.pack + '.lesson.json');
    if (p.showLesson === true && exists(w, lesson)) {
      const l = JSON.parse(readText(w, lesson));
      if (l.hidden) { delete l.hidden; writeText(w, lesson, JSON.stringify(l, null, 2) + '\n'); }
    }
    return { message: `Made "${a.studentName}" live (${where(at.subject, at.year)})`, pack: a.pack };
  },
  async takeOffline(cfg, w, p) {
    const at = target(w, p), a = at.activity;
    if (a.status !== 'live') reject('only a live activity can be taken offline');
    if (a.legacy || !a.id) reject('this is one of the original activities: it can be retired, but not turned back into a draft');
    const dir = path.join('staging', 'y' + at.year, a.pack);
    movePack(w, path.join('packs', a.pack), dir);
    setMeta(w, dir, a.pack, 'status', 'draft');
    T(w, (t) => topics.removeTopic(t, at.subject, at.year, a.key));
    await buildPack(cfg, w, dir, a.pack, packMeta(w, dir, a.pack), true);
    H(w, (t) => hier.setActivityField(t, a.id, 'status', 'staged'));
    return { message: `Took "${a.studentName}" offline (${where(at.subject, at.year)})`, pack: a.pack };
  },
  retireActivity(cfg, w, p) {
    const at = target(w, p), a = at.activity;
    const live = a.status === 'live';
    if (a.status !== 'empty') movePack(w, findPack(w, a.pack).dir, path.join('retired', 'y' + at.year, a.pack));
    const listed = topics.entries(readText(w, 'topics.yaml'), at.subject, at.year).some((e) => e.key === a.key);
    if (listed) T(w, (t) => topics.removeTopic(t, at.subject, at.year, a.key));
    if (a.id) {
      H(w, (t) => hier.retireActivity(t, a.id));
      H(w, (t) => {
        const r = hier.parse(t).retired.get(a.id);
        const lines = t.split('\n');
        lines.splice(r.end, 0, `    was_shown: ${JSON.stringify(a.studentName)}`, `    was_live: ${JSON.stringify(live ? 'yes' : 'no')}`);
        return lines.join('\n');
      });
    } else {
      H(w, (t) => {
        const lines = t.replace(/\n*$/, '\n').split('\n');
        lines.pop();
        if (!/^retired:/m.test(t)) lines.push('retired:');
        lines.push(`  topic_${a.pack}: {name: ${JSON.stringify(a.studentName)}, subject: ${at.subject}, year: ${at.year}, key: ${a.key}}`);
        return lines.join('\n') + '\n';
      });
    }
    return { message: `Retired activity "${a.studentName}" (${where(at.subject, at.year)})` };
  },
  async restoreActivity(cfg, w, p) {
    const id = str(p, 'id');
    const h = parsed(w);
    const r = h.retired.get(id) ?? h.retired.get('topic_' + id);
    if (!r) reject('this one was not retired here and cannot be brought back from the editor');
    const f = r.fields;
    if (!id.startsWith('act_')) {
      const subject = f.subject, year = Number(f.year);
      if (h.order[subject]?.years.get(year)) reject('that year is organised now; add the activity from the content map instead');
      const from = findPack(w, id, true);
      if (from?.where !== 'retired') reject('its questions are not in the retired folder');
      movePack(w, from.dir, path.join('packs', id));
      T(w, (t) => topics.addTopic(t, subject, year, f.key, f.name));
      H(w, (t) => { const x = hier.parse(t); const lines = x.lines.slice(); lines.splice(x.retired.get('topic_' + id).start, 1); if (x.retired.size === 1) lines.splice(x.section.retired.start, 1); return lines.join('\n'); });
      return { message: `Brought back activity "${f.name}" (${where(subject, year)})`, pack: id };
    }
    const at = hier.placeOfOutcome(h, f.was_outcome);
    if (!at) reject('its outcome is retired: bring the outcome back first');
    const live = f.was_live === 'yes';
    const pack = f.pack && f.pack !== 'null' ? f.pack : null;
    H(w, (t) => hier.restoreActivity(t, id));
    if (pack) {
      const from = findPack(w, pack, true);
      if (from?.where !== 'retired') reject('its questions are not in the retired folder');
      const dir = live ? path.join('packs', pack) : path.join('staging', 'y' + at.year, pack);
      movePack(w, from.dir, dir);
      if (live) {
        const h2 = parsed(w);
        listTopic(w, h2, at.subject, at.year, id, model.keyOf(id, h2.acts.get(id).fields), f.was_shown || f.name);
      }
    }
    return { message: `Brought back activity "${f.name}" (${where(at.subject, at.year)})`, pack: pack ?? '' };
  },

  // title (shown in the games) and the names of the three trail steps
  async setDetails(cfg, w, p) {
    const id = str(p, 'pack');
    const loc = findPack(w, id);
    if (!loc) reject('add questions first');
    const m = packMeta(w, loc.dir, id);
    const done = [];
    if (p.title !== undefined) {
      const title = nameOf(p, 'title', true);
      if (title !== m.title) { await setTitle(cfg, w, id, title); done.push('title'); }
    }
    if (p.rungNames !== undefined) {
      let names = p.rungNames;
      if (names !== null) {
        if (!Array.isArray(names) || names.length !== 3) reject('give all three step names, or none');
        names = names.map((n) => nameOf({ name: n }, 'name', true));
      }
      const key = `${m.subject}/${m.year}/${m.topic}`;
      const before = readText(w, 'skill_names.yaml');
      edit(w, 'skill_names.yaml', (t) => topics.setRungNames(t, key, names));
      if (readText(w, 'skill_names.yaml') !== before) {
        done.push('step names');
        if (loc.where === 'live') {
          const r = await py(cfg, w, 'gen_skills.py');
          if (r.code !== 0) throw new Error('gen_skills.py failed');
        }
      }
    }
    return { message: `Changed the ${done.join(' and ') || 'details'} of "${m.title}"`, pack: id };
  },

  removeLesson(cfg, w, p) {
    const id = str(p, 'pack');
    const loc = findPack(w, id);
    const rel = loc && path.join(loc.dir, id + '.lesson.json');
    if (!rel || !exists(w, rel)) reject('there is no lesson here');
    const to = path.join('retired', 'lessons', id + '.lesson.json');
    fs.mkdirSync(path.join(w, path.dirname(to)), { recursive: true });
    fs.renameSync(path.join(w, rel), path.join(w, to));
    return { message: `Retired the lesson of "${packMeta(w, loc.dir, id).title}"`, pack: id };
  },

  // Copies (or moves) questions into another activity. Copies get new ids there; a moved question's old id is retired.
  async copyItems(cfg, w, p) {
    const from = str(p, 'from'), to = str(p, 'to');
    const ids = Array.isArray(p.itemIds) ? p.itemIds : [];
    if (from === to || !ids.length) reject('choose questions and another activity');
    const src = model.packDoc(w, from), dst = model.packDoc(w, to);
    if (!src || !dst) reject('there is no such activity');
    const chosen = src.items.filter((it) => ids.includes(it.id));
    if (chosen.length !== ids.length) reject('some of those questions are no longer there');
    const copies = chosen.map((it) => { const { id, seq, skill, ...rest } = it; return { ...rest, topic: dst.topic }; });
    await writeQuestions(cfg, w, to, [...dst.items, ...copies]);
    if (p.move === true) {
      const rest = src.items.filter((it) => !ids.includes(it.id));
      if (!rest.length) reject('an activity cannot be left with no questions: retire it instead');
      await writeQuestions(cfg, w, from, rest);
    }
    return { message: `${p.move === true ? 'Moved' : 'Copied'} ${ids.length} question(s) from "${src.title}" to "${dst.title}"`, pack: to };
  },
};

function structure(svc, user, base, op, params) {
  if (!Object.hasOwn(ops, op)) return { status: 422, errors: [{ item: 0, field: '', code: 'schema', message: 'unknown operation' }] };
  return change(svc, { user, base, log: { op } }, async (work) => {
    const out = await ops[op](svc.cfg, work, params);
    if (exists(work, 'hierarchy.yaml') && (await svc.repo.changedFiles(work)).some((f) => f === 'hierarchy.yaml' || /^(packs|staging|retired)\//.test(f))) {
      const r = await py(svc.cfg, work, 'hierarchy_tables.py');
      if (r.code !== 0) process.stderr.write('amc: hierarchy_tables failed: ' + r.out.slice(0, 200) + '\n');
    }
    return out;
  });
}

module.exports = { structure, ops: Object.keys(ops) };
