'use strict';
// `node server.js hash-password [FILE]`: asks for a user name and a password (twice), prints the line for the
// auth file: user:pbkdf2-sha256$... On a terminal the password is not echoed. Without a terminal, stdin holds
// the user name, the password and (optional) the password again, one per line. The password is never printed,
// logged or put in an argument. With FILE, the line is written there (mode 0600) instead of to stdout.
const fs = require('node:fs');
const { hashPassword, PBKDF2_ITERATIONS } = require('./auth');

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    process.stderr.write(prompt);
    let buf = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const finish = (err, val) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener('data', onData);
      process.stderr.write('\n');
      if (err) reject(err); else resolve(val);
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return finish(null, buf);
        if (ch === '\x03') return finish(new Error('cancelled'));
        if (ch === '\x04') return finish(null, buf);
        if (ch === '\x7f' || ch === '\b') buf = Array.from(buf).slice(0, -1).join('');
        else if (ch >= ' ') buf += ch;
      }
      return undefined;
    };
    stdin.on('data', onData);
  });
}

function readLine(prompt) {
  return new Promise((resolve) => {
    process.stderr.write(prompt);
    let buf = '';
    const stdin = process.stdin;
    stdin.setEncoding('utf8');
    stdin.resume();
    const onData = (chunk) => {
      buf += chunk;
      const i = buf.indexOf('\n');
      if (i >= 0) { stdin.pause(); stdin.removeListener('data', onData); resolve(buf.slice(0, i).replace(/\r$/, '')); }
    };
    stdin.on('data', onData);
  });
}

async function run(args) {
  const outFile = args[0];
  let user, a, b;
  if (process.stdin.isTTY) {
    user = (await readLine('User name: ')).trim();
    a = await readHidden('Password: ');
    b = await readHidden('Again: ');
  } else {
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    const lines = Buffer.concat(chunks).toString('utf8').split('\n').map((l) => l.replace(/\r$/, ''));
    user = (lines[0] || '').trim();
    a = lines[1] ?? '';
    b = lines[2] === undefined || lines[2] === '' ? a : lines[2];
  }
  if (user === '' || /[:\r\n]/.test(user)) throw new Error('the user name is empty or has a colon');
  if (a !== b) throw new Error('the two passwords differ');
  if (Array.from(a).length < 12) throw new Error('use at least 12 characters (16 or more is advised)');
  const line = `${user}:${await hashPassword(a, PBKDF2_ITERATIONS)}\n`;
  if (outFile) {
    fs.writeFileSync(outFile, line, { mode: 0o600 });
    fs.chmodSync(outFile, 0o600);
    process.stderr.write(`Wrote the line to ${outFile}\n`);
  } else {
    process.stdout.write(line);
  }
}

module.exports = { run };
