# Content editor at activemindcraft.com/editor

One Node 22 program (standard library only: no `npm install`, nothing to audit) that serves a page for editing
the Maths and English packs. It runs in a Docker container on the VPS (container `amc-editor`). Design:
`docs/specs/content-editor.md`. This folder (`content-editor/` at the root of game-studio, owner 17 Dec 2026) is the editor's
code only: the content it edits is the separate `game-content` repo, so deploying the editor, pulling content and
publishing edits work independently. A change here redeploys only the editor (workflow `deploy-editor`), never the games.
It is an owner-approved exception to "no application code in game-studio".

## What it does
Sign in (one user, one password, checked on the server), then manage all the Maths and English content, Foundation to
Year 12, in plain language:
- **Content map:** Subject, Year, Strand, Outcome, Activity, with status (Live, Draft, No questions yet), question counts by
  difficulty and lesson state. Add, rename, reorder, move and retire strands, outcomes and activities; organise a year into
  strands; bring retired ones back.
- **Activities:** new ones start empty and hidden, the first save makes a draft, "Make live" needs 20 questions.
- **Questions:** all seven types and every column the checker reads (pictures drawn from data, drop-down choices,
  calculator, trail step, working, tolerance, unit). Add, duplicate, reorder, delete, find, copy or move to another activity.
  Picture and sound *files* can only be removed, not uploaded.
- **Lessons:** create, edit (forms for all 21 picture kinds), show or hide, retire.
- **Settings:** title, activity name, the three trail step names.
- **Search** across all content, and **History** with undo.
Not editable: prices and products, permanent ids, legacy keys, versions, subjects and years, the official curriculum
codes (never read), `catalogue.*`, assets.

Every save runs the real checker (`content_cli`, `gen_skills.py`, `hierarchy_check.py`) on a temporary copy; on any error
nothing is committed. A good save is one commit in the editor's own working copy of `game-content` on the VPS (never to
GitHub) by `Content editor <editor@activemindcraft.com>`, limited to the allow list in `lib/paths.js`. Nothing is deleted:
retired things move to `retired/` and History can undo. New activities live in `staging/`, which neither the games nor the
website read, until "Make live".

Unsaved work is kept in the browser. If somebody else saved the same activity or lesson since, the kept work is shown with
a warning and saving it is refused (409), so it never replaces theirs; "Copy my changes" gives it as readable text.
An activity with saved but unpublished changes says so on its page and on the content map. Ctrl+S (Cmd+S) saves.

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
`/editor/?subject=maths&year=7` (content map), `/editor/packs/<id>` (questions), `/editor/packs/<id>/lesson`,
`/editor/packs/<id>/settings`, `/editor/search?q=`, `/editor/history` (`?show=unpublished`). The server returns the same app
shell for any extension-less path under `/editor/`; the browser routes. Unsaved questions and lessons are kept in the browser
and brought back after a refresh.

The page is plain scripts in `web/`: `core.js` (shared), `map.js`, `questions.js`, `lesson.js`, `diagrams.js` (picture
forms), `activity.js`, `pages.js` (search, history), `app.js` (sign-in and addresses).

## Rolling back the editor
- A new image that is not healthy is replaced by the previous one by `deploy-editor` itself.
- To go back by choice: `git revert` the editor commits in game-studio, push `main` (runs `deploy-editor`). If saved edits are
  unpublished, publish them first (the deploy refuses to overwrite them).
- The data on the VPS (volume with the working copy and published-ids list) keeps the same format, so the previous editor
  reads it. It does not understand drafts in `staging/` made by this version (it shows them read only) and cannot undo
  this version's structure changes; `publish-content-edits` works either way.
- A content change (not code) is undone from History, or with `git revert` in `game-content` and a pin move.

## Tests
`AMC_TEST_CHECKER=/path/to/content_cli AMC_TEST_CONTENT=../game-content node --test test/*.test.js` (build the checker with
`build-checker.sh`; without it the tests that need it are skipped; they also need `git` and `python3` with PyYAML; about
4 minutes). Tests use a throwaway bare repo cloned from the local checkout, never GitHub. `intact.test.js` saves every
pack, lesson and yaml file unchanged and expects an empty diff; `structure.test.js` covers the content map changes and
publishing (`git am`, `check-tree`); `web.test.js` runs the page in node against the server (a small stand-in DOM, so it
checks behaviour, not looks). `test/browser-check.js` still targets the old screens and needs rewriting before use
(owner's rule: no browser checks).
