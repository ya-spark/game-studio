'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');

const CHECK_TIMEOUT_MS = 60000;

// Runs a tool (the checker, git, python) with an argument list; no shell is involved.
// Returns { out, code }: out is stdout and stderr together. Rejects when the program cannot start or times out.
function runTool(dir, argv, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(argv[0], argv.slice(1), {
      cwd: dir || undefined,
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const chunks = [];
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, CHECK_TIMEOUT_MS);
    child.stdout.on('data', (d) => chunks.push(d));
    child.stderr.on('data', (d) => chunks.push(d));
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      const out = Buffer.concat(chunks).toString('utf8');
      if (timedOut) return reject(new Error(`${path.basename(argv[0])} timed out after ${CHECK_TIMEOUT_MS / 1000}s`));
      resolve({ out, code: code === null ? -1 : code });
    });
  });
}

function firstLines(s, n) {
  const l = s.trim().split('\n');
  return l.slice(0, n).join(' | ');
}

module.exports = { runTool, firstLines };
