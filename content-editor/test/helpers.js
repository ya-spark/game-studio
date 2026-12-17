'use strict';
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// The game-content checkout the tests copy from: AMC_TEST_CONTENT, or ../game-content (this folder sits at the root of
// game-studio, next to the game-content submodule), or null.
function contentDir() {
  const d = process.env.AMC_TEST_CONTENT ? path.resolve(process.env.AMC_TEST_CONTENT) : path.resolve(__dirname, '..', '..', 'game-content');
  return fs.existsSync(path.join(d, 'topics.yaml')) ? d : null;
}

// The compiled checker for tests: AMC_TEST_CHECKER, or null (the tests that need it are skipped).
function testChecker() {
  const p = process.env.AMC_TEST_CHECKER;
  return p && fs.existsSync(p) ? p : null;
}

const GIT_ENV = { GIT_AUTHOR_NAME: 'Tester', GIT_AUTHOR_EMAIL: 't@example.test', GIT_COMMITTER_NAME: 'Tester', GIT_COMMITTER_EMAIL: 't@example.test' };

function sh(dir, ...args) {
  return execFileSync(args[0], args.slice(1), { cwd: dir, env: { ...process.env, ...GIT_ENV }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function tmpDir(prefix = 'amc-test-') { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); }

function packIDs(root) {
  return fs.readdirSync(path.join(root, 'packs'), { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(root, 'packs', e.name, e.name + '.csv')))
    .map((e) => e.name);
}

module.exports = { contentDir, testChecker, sh, tmpDir, packIDs };
