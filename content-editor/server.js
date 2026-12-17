#!/usr/bin/env node
'use strict';
// The content editor server (activemindcraft.com/editor): Node 22, standard library only. It holds no GitHub token and
// never talks to GitHub. Settings come from AMC_* environment variables.
//
//   node server.js serve                 run the server
//   node server.js hash-password         print a password line for the auth file (hidden prompt, or stdin)
//   node server.js sync SOURCE           load published game-content (a git bundle or repository) into the working
//                                        copy; refuses (exit 4) when saved edits are not published yet
//   node server.js unpublished [--json|--count]   list the saved edits that are not published yet
//   node server.js export                the same as JSON with a patch (git am) of all of them, for the publish workflow
//   node server.js mark-published ID...  remember that these edits are on GitHub now
//   node server.js check-tree DIR        run the checker over a whole checkout (exit 1 on errors)
//
// See README.md for the setup and docs/specs/content-editor.md in game-studio for the design.
const { loadConfig } = require('./lib/config');

const EXIT_REFUSED = 4;

async function serve() {
  const { createApp, prepareServe } = require('./lib/app');
  const cfg = loadConfig();
  const { server, svc } = createApp(cfg);
  const problem = await prepareServe(svc);
  if (problem) { process.stderr.write(`amc: ${problem}\n`); process.exit(1); }
  const stop = () => { server.close(); server.closeAllConnections(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  const i = cfg.listen.lastIndexOf(':');
  const host = cfg.listen.slice(0, i) || '0.0.0.0';
  const port = parseInt(cfg.listen.slice(i + 1), 10);
  server.listen(port, host, () => process.stderr.write(`amc: listening on ${cfg.listen}\n`));
}

async function repoCommand(cmd, args) {
  const cfg = loadConfig();
  const edits = require('./lib/edits');
  const { Repo } = require('./lib/repo');
  if (cmd === 'sync') {
    if (!args[0]) throw new Error('usage: node server.js sync <bundle or repository>');
    try {
      const sha = await edits.sync(cfg, args[0]);
      process.stdout.write(`Working copy loaded at ${sha}\n`);
    } catch (e) {
      if (e instanceof edits.Refused) { process.stderr.write(`REFUSED: ${e.message}\n`); process.exit(EXIT_REFUSED); }
      throw e;
    }
    return;
  }
  if (cmd === 'check-tree') {
    if (!args[0]) throw new Error('usage: node server.js check-tree <dir>');
    const r = await edits.checkTree(cfg, args[0]);
    process.stdout.write(r.text + '\n');
    process.exit(r.ok ? 0 : 1);
  }
  if (cmd === 'mark-published') {
    const n = edits.markPublished(cfg, args);
    process.stdout.write(`${n} edit id(s) marked published\n`);
    return;
  }
  const repo = new Repo(cfg);
  if (!repo.hasRepo()) {   // nothing loaded yet: nothing is unpublished
    if (cmd === 'export') process.stdout.write(JSON.stringify({ upstream: '', head: '', count: 0, editIds: [], edits: [], patch: '' }) + '\n');
    else process.stdout.write(args.includes('--count') ? '0\n' : args.includes('--json') ? '[]\n' : 'No unpublished edits.\n');
    return;
  }
  if (cmd === 'export') {
    process.stdout.write(JSON.stringify(await edits.exportEdits(repo)) + '\n');
    return;
  }
  const list = await edits.unpublished(repo);
  if (args.includes('--count')) process.stdout.write(`${list.length}\n`);
  else if (args.includes('--json')) process.stdout.write(JSON.stringify(list.map(edits.publicEdit)) + '\n');
  else if (list.length === 0) process.stdout.write('No unpublished edits.\n');
  else for (const e of list) process.stdout.write(`${e.time}  ${e.pack || '-'}  ${e.message}  (${e.user || 'unknown'})  ${e.editId}\n`);
}

async function main() {
  const cmd = process.argv[2] || 'serve';
  if (cmd === 'serve') return serve();
  if (cmd === 'hash-password') return require('./lib/hashcmd').run(process.argv.slice(3));
  if (['sync', 'unpublished', 'export', 'mark-published', 'check-tree'].includes(cmd)) return repoCommand(cmd, process.argv.slice(3));
  process.stderr.write('usage: node server.js serve | hash-password [FILE] | sync SOURCE | unpublished [--json|--count] | export | mark-published ID... | check-tree DIR\n');
  process.exit(64);
  return undefined;
}

main().catch((e) => { process.stderr.write(`amc: ${e.message}\n`); process.exit(1); });
