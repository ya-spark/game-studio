'use strict';
// Where content lives, and which files the editor may ever commit.
const fs = require('node:fs');
const path = require('node:path');

const PACK_ID_FORM = /^[a-z0-9][a-z0-9_]*$/;
const YAML_FILES = new Set(['hierarchy.yaml', 'topics.yaml', 'skills.yaml', 'skill_names.yaml']);
const PACK_FILE = /^(?:packs|staging\/[a-z0-9]+|retired\/[a-z0-9]+)\/([a-z0-9][a-z0-9_]*)\/\1\.(?:csv|json|ids|lesson\.json|difficulty\.txt)$/;
const RETIRED_LESSON = /^retired\/lessons\/[a-z0-9][a-z0-9_]*\.lesson\.json$/;
const TABLE_FILE = /^docs\/hierarchy\/year-\d+\.md$/;

const editorFile = (p) => YAML_FILES.has(p) || PACK_FILE.test(p) || RETIRED_LESSON.test(p) || TABLE_FILE.test(p);
const packOfFile = (p) => PACK_FILE.exec(p)?.[1] ?? '';

// {dir (relative), where: 'live'|'draft'|'retired'} or null. A live pack of an id wins over a draft one.
function findPack(root, id, withRetired = false) {
  if (!PACK_ID_FORM.test(id)) return null;
  const has = (d) => fs.existsSync(path.join(root, d, id + '.json'));
  if (has(path.join('packs', id))) return { dir: path.join('packs', id), where: 'live' };
  for (const [top, where] of [['staging', 'draft'], ...(withRetired ? [['retired', 'retired']] : [])]) {
    for (const g of groups(root, top)) if (has(path.join(top, g, id))) return { dir: path.join(top, g, id), where };
  }
  return null;
}
function groups(root, top) {
  try { return fs.readdirSync(path.join(root, top), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort(); } catch { return []; }
}
// Every pack folder: {id, dir, where}
function allPacks(root, withRetired = false) {
  const out = [], seen = new Set();
  const add = (parent, where) => {
    for (const id of groups(root, parent)) {
      const dir = path.join(parent, id);
      if (!PACK_ID_FORM.test(id) || seen.has(id) || !fs.existsSync(path.join(root, dir, id + '.json'))) continue;
      seen.add(id);
      out.push({ id, dir, where });
    }
  };
  add('packs', 'live');
  for (const g of groups(root, 'staging')) add(path.join('staging', g), 'draft');
  if (withRetired) for (const g of groups(root, 'retired')) if (g !== 'lessons') add(path.join('retired', g), 'retired');
  return out;
}

module.exports = { PACK_ID_FORM, editorFile, packOfFile, findPack, allPacks, groups };
