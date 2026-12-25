'use strict';
// Existing content stays intact: opening and saving with no change gives an empty diff for every pack, lesson and yaml
// file of the real content.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { contentDir, testChecker, sh, tmpDir, packIDs } = require('./helpers');
const hier = require('../lib/hier');
const topics = require('../lib/topics');
const { allPacks } = require('../lib/paths');
const { finalLesson, fileText } = require('../lib/lesson');
const model = require('../lib/model');
const { writeQuestions } = require('../lib/writepack');

const root = contentDir();
const opts = { skip: root ? false : 'no game-content checkout (set AMC_TEST_CONTENT)' };
const checker = testChecker();
const full = { skip: !root || !checker ? 'needs the content checkout and the checker' : false };
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

test('hierarchy.yaml: parsed like YAML, and renaming everything to its own name changes nothing', opts, () => {
  const text = read('hierarchy.yaml');
  const h = hier.parse(text);
  const y = JSON.parse(spawnSync('python3', ['-c', 'import yaml,json,sys;print(json.dumps(yaml.safe_load(open(sys.argv[1]))))', path.join(root, 'hierarchy.yaml')], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout);
  assert.deepStrictEqual(h.next, y.next);
  assert.deepStrictEqual([...h.strands.keys()], Object.keys(y.strands));
  assert.deepStrictEqual([...h.outcomes.keys()], Object.keys(y.outcomes));
  assert.deepStrictEqual([...h.acts.keys()], Object.keys(y.activities));
  for (const [id, a] of h.acts) assert.strictEqual(a.fields.name, y.activities[id].name, id);
  for (const s of Object.keys(y.order)) for (const [year, gs] of Object.entries(y.order[s].years)) {
    assert.deepStrictEqual(h.order[s].years.get(Number(year)).groups.map((g) => [g.outcome, g.activities]), gs.map((g) => [g.outcome, g.activities]));
  }
  let t = text;
  for (const s of h.strands.values()) t = hier.renameStrand(t, s.id, s.name);
  for (const o of h.outcomes.values()) t = hier.renameOutcome(t, o.id, o.name);
  for (const [id, a] of h.acts) for (const k of ['name', 'pack', 'status']) if (a.fields[k] !== undefined) t = hier.setActivityField(t, id, k, a.fields[k] === 'null' ? null : a.fields[k]);
  assert.strictEqual(t, text);
});

test('topics.yaml and skill_names.yaml: rewriting a line with what it holds changes nothing', opts, () => {
  const text = read('topics.yaml');
  let t = text;
  for (const s of model.SUBJECTS) for (let y = 0; y <= 12; y++) {
    const es = topics.entries(text, s, y);
    for (const e of es) t = topics.renameTopic(t, s, y, e.key, e.name);
    t = topics.reorderTopics(t, s, y, es.map((e) => e.key));
  }
  assert.strictEqual(t, text);
  const names = read('skill_names.yaml');
  let n = names;
  for (const l of names.split('\n')) {
    const m = /^([a-z]+\/\d+\/[a-z0-9_]+):/.exec(l);
    if (m) { const v = topics.rungNames(names, m[1]); assert.ok(v, m[1]); n = topics.setRungNames(n, m[1], v); }
  }
  assert.strictEqual(n, names);
});

test('every lesson saves back byte for byte', opts, () => {
  let n = 0;
  for (const p of allPacks(root)) {
    const f = path.join(root, p.dir, p.id + '.lesson.json');
    if (!fs.existsSync(f)) continue;
    const src = fs.readFileSync(f, 'utf8');
    assert.strictEqual(fileText(finalLesson(JSON.parse(src), p.id, JSON.parse(src), false)), src, p.id);
    n++;
  }
  assert.ok(n > 100, `${n} lessons`);
});

test('every pack saved with no change leaves an empty diff (CSV, JSON, ids, side files)', full, async () => {
  const work = path.join(tmpDir(), 'w');
  sh('.', 'git', 'clone', '--quiet', root, work);
  const cfg = { checker, python: 'python3' };
  const ids = packIDs(work);
  let next = 0;
  const run = async () => {
    while (next < ids.length) {
      const id = ids[next++];
      const doc = model.packDoc(work, id);
      // gen_skills writes skills.yaml for the whole tree; several at once would race, so it is checked once below
      await writeQuestions(cfg, work, id, JSON.parse(JSON.stringify(doc.items)));
    }
  };
  await run();
  assert.strictEqual(sh(work, 'git', 'status', '--porcelain', '--untracked-files=all'), '');
});
