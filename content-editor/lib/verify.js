'use strict';
// The checks every change must pass before it is committed: the real checker on the packs and lessons it touched (all
// packs when something players see changed), gen_skills.py and hierarchy_check.py from the content repo.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runTool, firstLines } = require('./exec');
const { issue, parseIssues, checkerArgs, packJSONFiles, validateLessonFile } = require('./checker');
const { findPack, packOfFile, allPacks } = require('./paths');
const topics = require('./topics');

// A topics file that also names the activities of draft packs (they are not in topics.yaml until they go live).
function withTopics(work, extra, fn) {
  if (!extra.length) return fn(path.join(work, 'topics.yaml'));
  let text = fs.readFileSync(path.join(work, 'topics.yaml'), 'utf8');
  for (const e of extra) {
    if (!topics.entries(text, e.subject, e.year).some((x) => x.key === e.topic)) text = topics.addTopic(text, e.subject, e.year, e.topic, 'Draft activity');
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'amc-topics-')); // a folder of its own: no skills.yaml beside it
  const file = path.join(dir, 'topics.yaml');
  fs.writeFileSync(file, text);
  return Promise.resolve(fn(file)).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

function packMeta(work, loc, id) {
  const d = JSON.parse(fs.readFileSync(path.join(work, loc.dir, id + '.json'), 'utf8'));
  return { subject: d.subject, year: d.year, topic: d.topic };
}

// `validate` over the given pack files. packID '' means every error counts.
async function validate(cfg, work, files, topicsFile, packID, rowBase = 0, scope = '') {
  const { out } = await runTool(work, [...checkerArgs(cfg), 'validate', ...files,
    '--root', work, '--topics', topicsFile, '--catalogue', path.join(work, 'catalogue.json')]);
  const res = parseIssues(out, packID, rowBase, scope);
  if (!out.includes('error(s)') && res.errors.length === 0) throw new Error('the checker gave no summary line: ' + firstLines(out, 3));
  return res;
}

async function py(cfg, work, script, ...args) {
  return runTool(work, [cfg.python, path.join(work, 'scripts', script), ...args]);
}

const exists = (work, f) => fs.existsSync(path.join(work, f));
const PLAYERS_SEE = /^(packs\/|topics\.yaml$|skills\.yaml$|skill_names\.yaml$)/;

// files: the changed files. focus: a pack id (only its problems block) or ''. Returns {errors, warnings}.
async function verify(cfg, work, files, focus = '') {
  const errors = [], warnings = [];
  const take = (r) => { errors.push(...r.errors); warnings.push(...r.warnings); };
  if (files.some((f) => PLAYERS_SEE.test(f))) {
    take(await validate(cfg, work, packJSONFiles(work), path.join(work, 'topics.yaml'), focus));
    if (!errors.length) {
      const r = await py(cfg, work, 'gen_skills.py', '--check');
      if (r.code !== 0) errors.push(issue('skills', 'the trail steps (skills.yaml) would be out of step: ' + firstLines(r.out, 2)));
    }
  }
  const drafts = [...new Set(files.filter((f) => f.startsWith('staging/') && exists(work, f)).map(packOfFile))];
  for (const id of drafts) {
    const loc = findPack(work, id);
    if (!loc) continue;
    await withTopics(work, [packMeta(work, loc, id)], async (t) => take(await validate(cfg, work, [path.join(work, loc.dir, id + '.json')], t, id)));
  }
  for (const f of files) {
    if (f.startsWith('retired/') || !f.endsWith('.lesson.json') || !exists(work, f)) continue;
    take(await validateLessonFile(cfg, work, packOfFile(f), path.join(work, f)));
  }
  if (exists(work, 'hierarchy.yaml') && files.some((f) => f === 'hierarchy.yaml' || f === 'topics.yaml' || /^(packs|staging|retired)\//.test(f))) {
    const r = await py(cfg, work, 'hierarchy_check.py');
    if (r.code !== 0) errors.push(issue('hierarchy', 'the content map would not be consistent: ' + firstLines(r.out.split('\n').filter((l) => l.startsWith('ERROR') || l.includes('hierarchy.yaml')).join('\n').replace(/^ERROR /gm, ''), 3)));
  }
  return { errors, warnings: focus ? warnings : [] }; // a change across many packs would return hundreds of notes
}

// The whole tree (the publish workflow): every live and draft pack, every lesson, skills.yaml, hierarchy.yaml.
async function checkTreeAll(cfg, dir) {
  const root = path.resolve(dir);
  const packs = allPacks(root);
  const files = packs.map((p) => path.join(p.dir, p.id + '.json'));
  for (const p of packs) if (exists(root, path.join(p.dir, p.id + '.lesson.json'))) files.push(path.join(p.dir, p.id + '.lesson.json'));
  const drafts = packs.filter((p) => p.where === 'draft');
  const res = { errors: [], warnings: [] };
  const live = packJSONFiles(root);
  const v = await validate(cfg, root, live, path.join(root, 'topics.yaml'), '');
  res.errors.push(...v.errors);
  for (const p of drafts) {
    await withTopics(root, [packMeta(root, p, p.id)], async (t) => res.errors.push(...(await validate(cfg, root, [path.join(root, p.dir, p.id + '.json')], t, p.id)).errors));
  }
  for (const f of files.filter((x) => x.endsWith('.lesson.json'))) res.errors.push(...(await validateLessonFile(cfg, root, packOfFile(f), path.join(root, f))).errors);
  let text = res.errors.slice(0, 20).map((e) => `ERROR [${e.code}] ${e.where} ${e.message}`).join('\n');
  if (!res.errors.length) {
    const g = await py(cfg, root, 'gen_skills.py', '--check');
    if (g.code !== 0) return { ok: false, text: 'skills.yaml is out of step: ' + firstLines(g.out, 3) };
    if (exists(root, 'hierarchy.yaml')) {
      const h = await py(cfg, root, 'hierarchy_check.py');
      if (h.code !== 0) return { ok: false, text: firstLines(h.out, 10) };
    }
    text = `${live.length} pack(s) and ${drafts.length} draft(s): 0 error(s); skills.yaml in step; hierarchy consistent`;
  }
  return { ok: !res.errors.length, text };
}

module.exports = { verify, validate, withTopics, checkTreeAll, py };
