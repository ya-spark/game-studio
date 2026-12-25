// The page run in node against the real server (test/fakedom.js): every view and the main tasks of an editor.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { withEnv, root, ORIGIN } = require('./env');
const { makePage } = require('./fakedom');
const Diagrams = require('../web/diagrams');
const { allPacks } = require('../lib/paths');

const factory = path.join(__dirname, '..', '..', 'game-factory', 'game_core', 'lib', 'engine', 'content', 'lesson_validator.dart');

test('every picture kind of the checker has a form and an example', { skip: !fs.existsSync(factory) && 'no game-factory checkout' }, () => {
  const src = fs.readFileSync(factory, 'utf8');
  const block = src.slice(src.indexOf('lessonDiagramSamples'));
  const kinds = [...block.slice(0, block.indexOf('\n};')).matchAll(/^ {2}'([a-z_]+)':/gm)].map((m) => m[1]);
  assert.ok(kinds.length >= 20, kinds.join());
  for (const k of kinds) { assert.ok(Diagrams.KINDS[k], 'no form for ' + k); assert.ok(Diagrams.SAMPLES[k], 'no example for ' + k); }
});

const signIn = async (e) => {
  const page = makePage({ base: e.base, origin: ORIGIN, url: '/editor/?subject=maths&year=7' });
  await page.AMC.ready;
  await page.field('User name').type('owner');
  await page.field('Password').type('correct horse battery');
  await page.find('button', 'Sign in').click();
  await page.waitFor(() => page.text().includes('Year 7 Maths'), 'the content map');
  return page;
};
const openMap = async (page, subject, year) => { await page.AMC.nav(`/editor/?subject=${subject}&year=${year}`); };
const noDevWords = (page) => assert.doesNotMatch(page.text().replace(/Advanced: [^.]*/g, ''), /\bcommit\b|\bJSON\b|\bpack\b|workflow|repository/i);
const saveDialog = async (page) => {
  await page.waitFor(() => { const b = page.doc.getElementById('save'); return b && !b.disabled; }, 'Save to be ready');
  await page.doc.getElementById('save').click();
  await page.find('.modal button', 'Save').click();
};

withEnv('page: every question and every lesson of the content can be drawn and opened', async (e) => {
  const page = await signIn(e);
  try {
    const { AMC } = page;
    const S = AMC.S;
    let questions = 0, sections = 0, pictures = 0;
    for (const p of allPacks(root)) {
      const file = (ext) => path.join(root, p.dir, p.id + ext);
      const doc = JSON.parse(fs.readFileSync(file('.json'), 'utf8'));
      AMC.questions.loadDoc({ ...doc, base: 'x', rungs: [], at: null });
      S.view = 'pack';
      for (const it of S.items) { S.open = it._uid; if (it.figure) pictures++; questions++; }
      const types = new Map(S.items.map((it) => [it.type, it]));
      for (const it of types.values()) { S.open = it._uid; AMC.render(); assert.ok(page.doc.querySelector('.item.open .editor'), p.id); }
      for (const it of S.items.filter((x) => x.figure)) { S.open = it._uid; AMC.render(); }
      assert.ok(!AMC.questions.qDirty(), p.id + ' is changed by only showing it');
      if (!fs.existsSync(file('.lesson.json'))) continue;
      AMC.lesson.load(doc.id, { lesson: JSON.parse(fs.readFileSync(file('.lesson.json'), 'utf8')), base: 'x' });
      S.view = 'lesson';
      for (const sec of S.lesson.cur.sections) { S.lopen = sec._uid; AMC.render(); sections++; }
      assert.ok(!AMC.lesson.lDirty(), p.id + ' lesson is changed by only showing it');
    }
    assert.ok(questions > 1000 && sections > 500, `${questions} questions, ${sections} sections, ${pictures} pictures`);
    for (const kind of Object.keys(Diagrams.KINDS)) {
      for (const data of [{}, JSON.parse(JSON.stringify(Diagrams.SAMPLES[kind]))]) Diagrams.form((t, a, ...k) => page.doc.createElement(t), kind, data, () => {});
    }
    assert.deepStrictEqual(page.errors, []);
  } finally { page.close(); }
});

withEnv('page: map, new activity, first question, lesson, settings, search, history', async (e) => {
  const page = await signIn(e);
  try {
    const { AMC } = page;
    const S = AMC.S;
    noDevWords(page);
    for (const year of [0, 3, 12]) { await openMap(page, 'english', year); assert.ok(page.text().includes('English')); noDevWords(page); }

    // a year that is not sorted yet: organise it, then add an activity; it opens ready for its first question
    await openMap(page, 'maths', 12);
    assert.ok(page.text().includes('Not yet in a strand'));
    await page.find('button', 'Organise into strands').click();
    await page.field('Name of the first outcome').type('Calculus basics');
    await page.find('.modal button', 'Organise').click();
    await page.waitFor(() => page.text().includes('Calculus basics') && !page.text().includes('Not yet in a strand'), 'the organised year');
    await page.find('button', '+ Add activity').click();
    await page.field('Name').type('Rates of change');
    await page.find('.modal button', 'Add activity').click();
    await page.waitFor(() => S.view === 'pack' && page.text().includes('No questions yet'), 'the new activity');
    noDevWords(page);
    const id = S.pack.id;
    await page.find('button', '+ Add question').click();
    await page.field('Question').type('What is 2 + 3?');
    const answers = page.$$('.item.open input').filter((i) => /^Answer \d/.test(i.attrs['aria-label'] || '') && i.attrs.type !== 'radio');
    for (let i = 0; i < 4; i++) await answers[i].type(String(5 + i));
    await page.field('Explanation').type('Count on from 2.');
    await saveDialog(page);
    await page.waitFor(() => page.text().includes('Draft: students cannot see it'), 'the draft');
    assert.ok(fs.existsSync(path.join(e.cfg.repoDir, 'staging', 'y12', id, id + '.json')));
    assert.ok(page.find('button', 'Make live…').disabled, 'too few questions to go live');

    // a lesson: hidden until turned on
    await AMC.nav(AMC.packUrl(id, 'lesson'));
    await page.find('button', 'Create lesson').click();
    assert.ok(page.text().includes('Lesson title'));
    await page.field('Summary').type('How fast something changes over time.');
    await page.find('.line button.main', /Explanation/).click();
    await page.find('.line button.main', /Explanation/).click();
    await AMC.nav(AMC.packUrl(id, 'settings'));
    assert.ok(page.text().includes('Names of the three steps'));
    noDevWords(page);
    await page.field('Title of the question set').type('Rates');
    await page.find('button', 'Save settings').click();
    // the unsaved lesson has to be saved or discarded first
    assert.ok(page.text().includes('Save first'));
    await page.find('.modal button', 'OK').click();

    // what was typed in the settings is kept while looking at another tab, and saving it waits for the lesson
    await AMC.nav(AMC.packUrl(id, 'lesson'));
    await AMC.nav(AMC.packUrl(id, 'settings'));
    assert.strictEqual(page.field('Title of the question set').value, 'Rates');

    // leaving with unsaved work asks
    const leaving = AMC.nav('/editor/history');
    await page.waitFor(() => page.text().includes('You have unsaved changes'));
    await page.find('.modal button', 'Leave').click();
    await leaving;
    assert.strictEqual(S.view, 'history');
    assert.ok(page.text().includes('waiting to be published'));
    noDevWords(page);

    await AMC.nav('/editor/search');
    await page.doc.getElementById('q').type('2 + 3');
    await page.waitFor(() => page.text().includes('Rates of change'), 'search results');
    await page.$$('a.result')[0].click();
    await page.waitFor(() => S.view === 'pack' || S.view === 'lesson');

    // retire from the map, then bring it back
    await openMap(page, 'maths', 12);
    await page.find('.act button.more', '⋯').click();
    await page.find('.modal button', 'Retire activity').click();
    await page.find('.modal button', 'Retire').click();
    await page.waitFor(() => page.text().includes('Rates of changeActivity'), 'the retired list');
    await page.find('button', 'Bring back').click();
    await page.waitFor(() => !page.text().includes('Rates of changeActivity') && page.text().includes('Rates of change'), 'brought back');

    await AMC.nav('/editor/history');
    await page.$$('button').filter((b) => b.textContent === 'Undo')[0].click();
    await page.find('.modal button', 'Undo').click();
    await page.waitFor(() => page.text().includes('Undo: '), 'the undo');
    await page.find('button', 'Sign out').click();
    assert.ok(page.text().includes('Sign in to edit'));
    assert.deepStrictEqual(page.errors, []);
  } finally { page.close(); }
});

withEnv('page: an existing activity can be edited, duplicated, copied and reordered from the screen', async (e) => {
  const page = await signIn(e);
  try {
    const { AMC } = page;
    const S = AMC.S;
    await AMC.nav('/editor/packs/maths_7_act_0004');
    const n = S.items.length;
    await page.$$('button.more')[0].click();
    await page.find('.modal button', 'Duplicate').click();
    assert.strictEqual(S.items.length, n + 1);
    const prompt = page.doc.querySelector('.item.open textarea');
    await prompt.type('A new wording of this question?');
    await saveDialog(page);
    await page.waitFor(() => page.text().includes('All saved') && S.orig.length === n + 1, 'the save');
    const copied = S.items[1];
    await page.$$('button.more')[1].click();
    await page.find('.modal button', 'Copy to another activity…').click();
    await page.waitFor(() => page.text().includes('Copy this question'), 'the picker');
    await page.find('.modal button', 'Copy').click();
    await page.waitFor(() => page.text().includes('Question copied.'), 'the copy');
    assert.ok(copied.id);
    await AMC.nav('/editor/packs/maths_7_act_0004/settings');
    await page.field('Step 1').type('Warm up');
    await page.find('button', 'Save settings').click();
    await page.waitFor(() => page.text().includes('These names were chosen'), 'the step names');
    assert.deepStrictEqual(page.errors, []);
  } finally { page.close(); }
});
