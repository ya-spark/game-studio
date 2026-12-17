# Content editor at activemindcraft.com/editor

One Node 22 program (standard library only: no `npm install`, nothing to audit) that serves a page for editing
the Maths and English packs. It runs in a Docker container on the VPS (container `amc-editor`). Design:
`docs/specs/content-editor.md`. This folder (`content-editor/` at the root of game-studio, owner 17 Dec 2026) is the editor's
code only: the content it edits is the separate `game-content` repo, so deploying the editor, pulling content and
publishing edits work independently. A change here redeploys only the editor (workflow `deploy-editor`), never the games.
It is an owner-approved exception to "no application code in game-studio".

## What it does
Sign in (one user, one password, checked on the server), browse packs, edit items of all seven types, see the
checker's errors live, save. A save runs the real checker (`content_cli from-csv`, `gen_skills.py`, `validate`
over all packs) in a temporary copy; on any error nothing is committed. A good save is one commit to the editor's own working copy of `game-content` on the VPS (never to GitHub) by `Content editor <editor@activemindcraft.com>`, touching only
`packs/<id>/<id>.{csv,json,ids}` and `skills.yaml`. History shows the last 10 edits; Undo makes a revert commit
(checked first, history is never rewritten). `*.lesson.json` files are never read as packs and never changed.

## Going live: pull and publish (no GitHub token on the VPS)
The editor never talks to GitHub. Saved edits are commits in its working copy (each has an `Edit-Id:` line); the History
page marks them Published or Not published.
- **deploy-editor** (workflow, runs when `content-editor/**` or the game-content pin changes, or by hand) loads the latest `game-content` `main` into the working copy and restarts the
  container. It refuses, changing nothing, while edits are unpublished (`node server.js sync`, exit 4).
- **publish-content-edits** (game-studio, manual, owner only) reads the edits over SSH (`node server.js export`), applies them
  to `game-content` `main` with `git am` as `Content editor`, runs the checker over the whole tree (`node server.js check-tree`),
  pushes `game-content` `main`, moves the game-content pin and pushes it (that starts `deploy-games-web`), then runs
  `node server.js mark-published`. `bump-content-pin` stays as a fallback.
Other commands in the container: `node server.js unpublished [--json|--count]`.

## Files
`server.js` (start-up and the commands above), `lib/` (the server; `edits.js` is the unpublished, export, sync and check-tree code), `web/` (the page), `Dockerfile`, `deploy/docker-compose.yml`, `deploy/Caddyfile.snippet`,
`build-checker.sh` (builds the compiled checker `content_cli` with Dart), `test/`.

## Owner steps on the VPS
See `deploy/README.md`: five short steps, no sudo rule and no service to install. The deploy-editor workflow in
game-studio does the rest.

## Settings (environment variables, none is a secret)
`AMC_LISTEN` (0.0.0.0:7100 in the container, 127.0.0.1:7100 otherwise), `AMC_REPO_DIR`, `AMC_AUTH_FILE`,
`AMC_CHECKER` (a command line), `AMC_PYTHON`, `AMC_LOG`, `AMC_PUBLISHED` (the list of edit ids marked published), `AMC_ORIGIN`,
`AMC_TMP`. Local tests only: `AMC_INSECURE_COOKIE=1`, `AMC_LOGIN_DELAY_MS`. There is no token, remote or branch setting.

## Safety, in short
Password stored as PBKDF2-SHA256 (600000 rounds). Session cookie `amc_session` (Secure, HttpOnly, SameSite
Strict, path /editor; 2 h idle, 12 h absolute, in memory). Every change needs the CSRF header, the allowed
`Origin` and JSON. 5 wrong logins per address in 15 minutes, or 10 in a row overall, lock sign-in for 15
minutes; each attempt waits 500 ms; 60 API calls a minute per session. There is no GitHub token and no
push in this program. The changed file list is checked against the allow list before every commit. One save at a time. The edit log
is `/var/log/amc/edits.log` inside the container (volume `amc-log`).
The container runs as a non-root user, read-only, all capabilities dropped, published on `127.0.0.1:7100` only.

## Run it locally
```
mkdir -p /tmp/amc && git clone --bare ../game-content /tmp/amc/remote.git     # a throwaway stand-in for GitHub
node server.js hash-password > /tmp/amc/auth                       # asks for a name and a password
export AMC_REPO_DIR=/tmp/amc/state/repo AMC_TMP=/tmp/amc/tmp AMC_CHECKER=/path/to/content_cli
node server.js sync /tmp/amc/remote.git                            # what the deploy does: load the working copy
AMC_AUTH_FILE=/tmp/amc/auth AMC_LOG=/tmp/amc/edits.log AMC_ORIGIN=http://127.0.0.1:7100 AMC_INSECURE_COOKIE=1 node server.js
```

## Addresses
`/editor/` (pack list, filters in `?subject=&year=&topic=&q=`), `/editor/packs/<id>`, `/editor/history`. The server returns the
same app shell for any extension-less path under `/editor/`; the browser routes (history API). Sign-in shows at the same
address and the same view opens afterwards (no return parameter). Added 17 Dec 2026, 6:10 pm AEDT.

## Lessons, drafts and history (17 Dec 2026, 10:50 pm AEDT)
Packs with a lesson have a Lesson tab (`/editor/packs/<id>/lesson`): a form for the sections, diagram data as JSON, and "Edit as JSON". Saving runs the same flow as questions (work copy, `validate-lessons`, refused on error, local commit, undo, History). The version rises only when "Mark as updated (shows the dot)" is ticked. Unsaved edits are kept in the browser (localStorage) and restored after a refresh. History links to the pack, pages by 10, and lists the unpublished edits at `/editor/history?show=unpublished`.

## Tests
Browser checks (Playwright Chromium, phone and laptop, deep links, back/forward, unsaved warning):
`NODE_PATH=$(npm root -g) AMC_TEST_CHECKER=... node test/browser-check.js [screenshot dir]`.

`AMC_TEST_CHECKER=/path/to/content_cli node --test test/*.test.js` (`AMC_TEST_CONTENT` names the game-content checkout the tests copy; default `../game-content`; build the checker with `build-checker.sh`; without
`AMC_TEST_CHECKER` the tests that need it are skipped; they also need `git` and `python3` with PyYAML). Tests use a
throwaway bare repo cloned from the local checkout, never GitHub. They cover: all 160 packs write back byte for
byte, every item re-encodes to its CSV cells, a no-change save is an empty diff, login lockout (per address and
overall), CSRF, origin, path checks, the allow list, save, refused bad saves, id stability, new items, history,
undo, conflicts (same pack: 409; other pack: saved), a lesson file next to a pack, no remote and no token, the unpublished
list, export, `git am` on a clone, mark-published, the deploy sync (refuses with unpublished edits), `check-tree`, the password
hash (also one made by the earlier Go program) and `hash-password`.
