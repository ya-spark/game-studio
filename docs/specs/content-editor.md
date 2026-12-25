# Content editor (activemindcraft.com/editor): spec

Drafted 16 Dec 2026, 6:06 pm AEDT. Reworked to pull-and-publish 17 Dec 2026, 5:10 pm AEDT (owner, in chat: "Yes, rework the editor now"):
the VPS holds no GitHub token. Editor code moved to `content-editor/` in game-studio, apart from the content, 17 Dec 2026, 5:15 pm AEDT (owner, in chat: "Create a folder in games studio for now"; "I wanted editor code and content separated so that the deploy, push pull works independently"). Sections 1, 3.7, 3.8, 4, 5, 6, 7, 8 and 12 below describe that design. Source of truth for the owner's words: `docs/queue/AMC-content-editor.md`.

## 0. Version 2: the whole content (26 Dec 2026; owner: "see the entire content, modify, edit, and all")
This section replaces what sections 1, 3, 4 and 7 say about scope; the rest still holds. Screens and limits are listed in
`content-editor/README.md`.
- **Scope:** the editor now changes `hierarchy.yaml`, `topics.yaml`, `skill_names.yaml`, `skills.yaml`, the year tables in
  `docs/hierarchy/`, and pack and lesson files under `packs/`, `staging/` and `retired/` (allow list `lib/paths.js`).
- **Ids never change or get reused.** Editing a prompt now keeps the question's id (`.ids` is rewritten before `from-csv`),
  so learners keep their progress. Deleted ids stay retired. Legacy keys and product ids are read only.
- **Going live is deliberate:** a new activity is `not built`, then a draft in `staging/y<year>/` (status `draft`); "Make
  live" (20 questions or more) moves it to `packs/` and lists it in `topics.yaml`. New lessons start `hidden`.
- **Retiring** moves files to `retired/` and hierarchy entries to a `retired:` section; History undoes.
- **API added:** `GET /map`, `GET /search?q&subject&year`, `POST /structure {base, op, params}` (ops in `lib/structure.js`).
- **Known limit (games-web):** `merge_game_content.py` replaces a copy bundled in an app only when the question count
  differs, so a wording change (or a retirement) of an app-bundled set may not reach the web games.

## 1. Goal
A web page where one person browses every Maths and English pack, edits items, sees the checker's
errors, and saves. A save is checked, then committed to the editor's own working copy of `game-content` on the VPS
(never to GitHub). It goes live only when the owner runs the manual `publish-content-edits` workflow.
Not a goal: new packs, new topics, images or audio, price tiers, apps, Science (later).

## 2. Users
- One person (the owner, or someone they give the password to). One username, one password.
- Checked on the server only. No accounts, no roles, no sign-up, no reset by email.
- Phone and laptop both work (390x844, 1280x720). The page shows no app names (Craft, Scout, Ranger,
  Champion, Mind, Ember, Presto).

## 3. Screens

**Addresses (17 Dec 2026, 6:10 pm AEDT).** Every view has its own address, clean paths via the history API:
`/editor/` (pack list; filters in the query: `?subject=&year=&topic=&q=`), `/editor/packs/<id>` (one pack),
`/editor/history`. Anything else under `/editor/` shows "Page not found". The server answers any extension-less
GET under `/editor/` that is not an API path or a file with the same app shell (files with an extension that do
not exist stay 404; the page loads its css and js by absolute path). Links are real anchors (open in a new tab,
copy the link); back and forward work; refresh or a pasted link reopens that view. A signed-out visitor sees
sign-in at the same address and, after signing in, the same view opens: there is no return parameter, so no open
redirect. Leaving a pack with unsaved changes (link, back button) asks first; closing the tab already warned.

**Round 3 (17 Dec 2026, 10:50 pm AEDT).**
- **Drafts:** unsaved edits (questions and lesson) are kept in this browser (`localStorage`, key `amc.draft.v1.<user>.<q|l>.<pack>`, written 0.4 s after a change and when the tab hides). A refresh, a closed tab or an expired session restores them with "Restored unsaved edits from <time> (Discard them)". Cleared on save, Discard, or "Leave". If the pack was saved by someone since, the notice says so; the usual 409 flow applies on save.
- **Lesson tab:** packs with a `<id>.lesson.json` get tabs Questions and Lesson at `/editor/packs/<id>` and `/editor/packs/<id>/lesson`. Both tabs keep their edits; moving between them does not ask. The form covers title, summary, reading time and the sections (explain, worked example, tip, try it: add, move, remove, counters with the checker's limits), key terms and each diagram (kind, description, data as JSON). "Edit as JSON" is the fallback for anything else. The checker runs per change (`POST /packs/<id>/lesson/validate`) and again on save.
- **Lesson save:** `PUT /packs/<id>/lesson` `{base, message, lesson, markUpdated}`: work copy, the real checker `validate-lessons` on that one file, refused on any error (422), one local commit with the note, 409 when the lesson file changed after `base`. Only `packs/<id>/<id>.lesson.json` may change. The server sets `id` and `pack` and never trusts `version` from the page: the version goes up by one only when the save dialog's box "Mark as updated (shows the dot)" is ticked (spec learn-lessons section 5: the "Lesson updated" dot depends on `version`). Lesson saves appear in History (tag "lesson", link to the Lesson tab) and can be undone like any edit. Not built: the drawn preview of diagrams and the per-kind data forms (data is JSON).
- **History:** each entry links to its pack; paging (`?page=N`, 10 a page, `GET /history?limit=&offset=`; only the 10 newest can be undone); the "not published" note links to `/editor/history?show=unpublished`, the list of saved edits waiting for the publish workflow.
- **Phone:** the top bar reads "Editor"; pack rows are two lines ("title", then "Maths · Year 7 · 20 items"); the move and remove buttons stay on the item's line.
Round 2 (17 Dec 2026): the Packs link keeps the last list filters; `/editor/history/` also works; cancelling the
leave prompt on back/forward restores the entry with `history.go` (no extra entries); one leave prompt at a time; a
late answer of an earlier navigation cannot overwrite the current view; "Page not found" only for a 404 (other
errors show the server's message with Try again); if the session runs out mid-edit, signing in again keeps the
edited items.
1. **Login.** Username, password, Sign in. Wrong password shows one plain line. Locked shows "Try again in N minutes".
2. **Pack list.** Table of packs: title, subject, year, topic, item count, last edited. Filters: subject (Maths,
   English), year (F to 12), topic (depends on year), a text box on title. Click a row to open it.
3. **Pack view.** Header (id, title, counts per type). List of items in order, one line each: number,
   type chip, difficulty, prompt (cut at 80 chars). Buttons: Add item, Save, Discard changes. A banner
   shows "Unsaved changes" and the live validation state.
4. **Item editor** (opens beside or under the line). Fields by type, same as the CSV columns:
   - all: type (fixed after creation), difficulty (1 to 5 as in the pack), prompt, explanation.
   - `mcq`: 2 to 4 options, a radio for the correct one.
   - `numeric`: answer, unit, expression (cannot use `**`, `round()` or `//`), tolerance.
   - `series`: 3 to 8 steps, in the right order; up and down buttons.
   - `pairs`: 3 to 6 left and right boxes; right sides must differ.
   - `category`: 2 to 4 category names; 3 to 12 items, each with a category; no `=` in item text.
   - `word`: answer (letters only, 3 to 14), hint, letters (max 20, must hold every answer letter).
   - `cloze`: prompt with `{{1}}` to `{{3}}`; for each gap 1 to 6 accepted words.
   - Counters show the limit next to each field (for example "3 of 4 options").
5. **Add, remove, reorder.** Add item: choose a type, get a blank form. Remove asks "Remove this item?".
   Reorder by up and down buttons (drag is a later extra). Difficulty ordering: a "Sort by difficulty"
   button (stable sort, easiest first). Note: item order is the release order (`seq`), and rungs are
   cut from it by position, so the page warns when a move changes which rung an item falls in.
6. **Validation panel.** Fixed panel listing errors and warnings from the checker: item number, field,
   message. Click to jump to the item. Save is disabled while there is any error.
7. **Save box.** A commit message (required, 3 to 120 chars, one line). Saving says "Saved on the editor server. It is
   not live yet: it goes live when the owner publishes the saved edits".
8. **History.** Last 10 edits (time in AEDT, message, pack, who, status Published or Not published). Each has Undo, which
   makes a revert commit (never rewrites history). Undo runs the checker first; if the revert fails the checker, it is
   refused. A note above the table counts the edits that are saved but not published yet.

## 4. API
JSON over HTTPS under `/editor/api`. The page is static files served by the same program at `/editor/`.

| Method and path | Body | Answer |
|---|---|---|
| `POST /session` | `{user, password}` | 200 `{csrf}` and a cookie; 401; 429 `{retryAfterSec}` |
| `DELETE /session` | none | 204 |
| `GET /packs?subject=&year=&topic=&q=` | none | `[{id, title, subject, year, topic, items, editedAt}]` |
| `GET /topics` | none | the subject, year and topic tree from `topics.yaml` |
| `GET /packs/:id` | none | `{id, title, subject, year, topic, version, base, items:[...]}` |
| `POST /packs/:id/validate` | `{items}` | `{ok, errors:[{item, field, code, message}], warnings:[...]}` |
| `PUT /packs/:id` | `{base, message, items}` | 200 `{commit}` (a commit in the working copy, not on GitHub); 422 `{errors}`; 409 `{theirs}`; 413 |
| `GET /history` | none | last 10 `[{commit, editId, time, message, pack, user, isUndo, undone, published}]` |
| `GET /unpublished` | none | `{count, edits:[{commit, editId, time, message, pack, user, isUndo}]}`, newest first |
| `POST /history/:commit/undo` | none | 200 `{commit}`; 422; 409 |

- `items` use the pack JSON shape (see `packs/*/*.json`). `base` is the commit the page loaded from.
  Each item keeps its `id` (for example `maths_7_fractions_ratios.0001`). A new item has no id; the server
  makes it.
- Session: random 32-byte id in a cookie `amc_session`, `Secure; HttpOnly; SameSite=Strict; Path=/editor`.
  Idle timeout 2 hours, absolute 12 hours. Sessions live in server memory; a restart signs everyone out.
- CSRF: every `POST`, `PUT`, `DELETE` needs header `X-CSRF` equal to the `csrf` from login. Also check
  `Origin` is `https://activemindcraft.com`. JSON only (`Content-Type: application/json`).
- Rate limit: 5 wrong logins per IP per 15 minutes, and 10 in a row overall locks login for 15 minutes
  (so a spread-out attack is slowed too). Every login attempt waits 500 ms. API: 60 requests a minute
  per session. The client IP comes from the Caddy `X-Forwarded-For` header only.
- Errors never say whether the user name or the password was wrong.

## 5. Server
**Language: Node 22, standard library only (owner, 16 Dec 2026; this replaced the first Go build).** No npm
dependencies, so there is no install step and nothing to audit; `node:http`, `node:crypto` (PBKDF2) and `node:test` are
enough. **It runs as a Docker container** (`amc-editor`), not a systemd service: the image is `node:22-bookworm-slim`
plus `git`, `python3` and `python3-yaml`, the server code, `web/` and the compiled checker. The deploy-editor workflow
(game-studio) ships the bundle over SSH and runs `docker compose up -d`, the same way the games deploy does. No sudo rule.

**The checker: run the real Dart tool, do not port it** (recommended). The rules live in `game_core`
(`content_cli`: `from-csv`, `validate`; limits in `format_limits.dart`). A port would drift, and the
studio's rule is one copy of the tool. How:
- The deploy-editor workflow (game-studio) builds `dart compile exe` of `content_cli` at the commit in
  `game-content/factory.lock` (`content-editor/build-checker.sh`) and puts it into the image build. Nothing is copied
  by hand. Moving the tool is the same one-line `factory.lock` change as today.
- If the compiled tool cannot read a topic or catalogue the same way as `scripts/cli.sh`, the fallback is
  Dart SDK on the VPS (about 600 MB). Slice 1 proves which one works before any other work.
- The server keeps a working copy of `game-content` in `/var/lib/amc/repo` (a Docker volume). It has no remote and
  no credentials; the deploy loads published content into it (section 6). Per save it works in a temp copy (a git
  worktree), so a failed check leaves nothing behind; only after the checker passes is the commit moved onto the
  working copy's `main`. A save or undo that fails the checker is refused (422) and changes nothing.

**Writing a save so results match the pipeline.** Same steps as `docs/ADD_A_PACK.md`:
1. Take the pack's items from the page, put them into the CSV with the existing header row and `#meta` rows
   (keep every `#meta` line as it was; the editor never changes id, version, subject, year, topic, title,
   product or tier). Write all 23 columns, in the file's own column order.
2. Run `content_cli from-csv` into the pack folder. This writes the `.json` and updates `.ids`. Item ids stay
   stable because `.ids` keeps them by prompt key: so **editing a prompt makes a new key and so a new id**. The page
   says so when the prompt text changes ("this counts as a new item for learners' history"); an edit to
   options, answer, explanation or difficulty keeps the id. Removed items leave their id retired in `.ids`.
3. Run `content_cli validate` on the whole `packs` folder (skills check needs the whole set).
4. Run `python3 scripts/gen_skills.py` to rewrite `skills.yaml` (it reads pack sizes; a pack over 20 items
   splits in thirds). Run it with `--check` afterwards. Only `skills.yaml` and the pack's three files may
   change; anything else changed stops the save.
5. If any step fails: nothing is committed, the errors go back to the page (code 422).
Every file is written with LF line endings and UTF-8, and the CSV is quoted as the tool quotes it, so a
save with no real change makes an empty diff (the server answers "No changes" and commits nothing).

## 6. Pull and publish (no token on the VPS; owner, 17 Dec 2026, 5:10 pm AEDT)
The VPS never talks to GitHub and holds no GitHub token. Content moves in two directions by two workflows in
`game-studio`, which already hold the secrets (`CROSS_REPO_TOKEN`, `VPS_SSH_*`):

**Pull (deploy-editor).** On a push that moves the `game-content` pin, or by hand, the workflow checks out
`game-content` `main` with its history, builds the checker, runs the tests, and `scripts/deploy-editor.sh` uploads the
image bundle plus a git bundle of `game-content`. On the VPS it builds the image, then:
1. Counts unpublished edits (`node server.js unpublished --count` in a one-off container on the data volume). If there are
   any it **refuses** (exit 4, red run, "Run the publish-content-edits workflow first") before stopping anything.
2. Stops `amc-editor`, runs `node server.js sync` (loads the bundle, moves `main` and `refs/amc/upstream` to it; it
   re-checks for unpublished edits and refuses again if one was saved meanwhile, then the old container is restarted).
3. Starts the new container, waits for healthy, rolls back to the previous image if it is not.
If `/etc/amc/auth` is missing it builds the image, starts nothing and ends green with a warning (exit 0).

**Publish (publish-content-edits, manual, owner only: `github.actor == 'yaseengem'`).**
1. Reads the edits over SSH: `docker exec amc-editor node server.js export` (JSON with a `git format-patch` stream).
2. Applies them with `git am --3way` on top of `game-content` `main`, as `Content editor <editor@activemindcraft.com>`.
3. Builds the checker and runs it over the whole result (`node server.js check-tree`: `content_cli validate` on every pack,
   then `gen_skills.py --check`). Any error stops the run; nothing is pushed.
4. Pushes `game-content` `main` (`CROSS_REPO_TOKEN`), then moves the `game-content` pin in `game-studio` and pushes it
   (a push with that token, so `deploy-games-web` and `deploy-editor` start).
5. Runs `node server.js mark-published <edit ids>` so the page shows the edits as published. If that step fails
   nothing is wrong: the next deploy finds the edits on GitHub by their `Edit-Id`.
`dry_run` stops after step 3. The `bump-content-pin` workflow stays as a fallback that moves the pin to the `main` tip.

**Rules that make this safe.**
- Every editor commit has `Edited by: <login>` and `Edit-Id: <uuid>` lines. The Edit-Id survives `git am`, so an edit is
  recognised on GitHub even though its commit id changed. An undo carries `Reverts-Edit: <id>`.
- Unpublished = commits in `refs/amc/upstream..main` whose Edit-Id is not in the published list and not found in the content
  being loaded. The list is the file `/var/lib/amc/published-ids`.
- Only `packs/<id>/<id>.csv`, `.json`, `.ids` and `skills.yaml` can be in an editor commit; the server checks the changed
  file list before committing and refuses anything else.
- Push conflict is no longer the server's problem: if `game-content` `main` changed the same files, `git am` fails, the
  workflow stops with a clear message and pushes nothing. Two browser tabs on one pack still give 409 as before.
- Going live: a commit to `game-content` alone does not start `deploy-games-web`; the pin move does. Publishing moves the pin,
  so an edit is live minutes after the owner runs the workflow (the web deploy takes a few minutes).

## 7. Safety
- Never edits: anything outside the four paths in section 6, `#meta` rows, `topics.yaml`, `catalogue.*`,
  `skill_names.yaml`, assets, workflows, `factory.lock`.
- Pack id in a URL is checked against the folder list (no `..`, no slashes). Never runs a shell string with
  user text; the tool gets argument lists.
- Limits: request body 512 KB; a pack at most 120 items; prompt 600 chars; one save at a time (a lock);
  the checker times out at 60 s.
- Backup is git history. Undo is a revert commit. The server also logs each save (time, user, pack,
  commit, edit id) to `/var/log/amc/edits.log` inside the container (volume `amc-log`).
- Honest risks:
  - **A valid but wrong edit goes live** when the owner publishes (nothing is automatic any more). The checker cannot judge a wrong
    answer that is still well formed. Mitigation: a "Check your work" confirm on save listing what changed
    (a diff view), the 10-edit undo, and git history.
  - **Concurrent edits.** Two people on one pack: the second gets 409 and no edit is lost silently.
  - **No token on the VPS.** A break-in on the VPS cannot push to GitHub; the worst case is wrong edits sitting unpublished,
    which the owner reads in the History page and in the publish run's log before they go anywhere.
  - **Edits waiting too long, or the VPS volume lost.** Unpublished edits exist only on the VPS volume until published;
    deploy-editor refuses to overwrite them. Publish often.
  - **Password guessing** on the open internet: hash, lockout, password of at least 9 characters (12+ advised; owner, 2026-12-17).
  - **Server down** is not a content risk: the sites are static and do not need it.
  - **Prompt edits change ids** (section 5); learners' saved progress on that item is lost. The warning is the guard.
  - A bug in the editor code is not shipped to learners: it is in `content-editor/`, a different repo from the content, off the games' deploy path (below).

## 8. Owner steps on the VPS (checklist only; the short version is `content-editor/deploy/README.md`)
- [x] ~~GitHub token on the VPS~~ no longer used (owner, 17 Dec 2026, 5:10 pm AEDT). The file `/etc/amc/github-token` from 16 Dec can be deleted; nothing reads it.
- [ ] Run the deploy-editor workflow once (it builds the image and warns that `/etc/amc/auth` is missing).
- [ ] Make the password line: `docker run --rm -it --user "$(stat -c %u:%g /etc/amc)" -v /etc/amc:/etc/amc amc-editor:latest node server.js hash-password /etc/amc/auth` (asks twice, writes `/etc/amc/auth`, 0600).
- [x] (already on the VPS, 17 Dec) Add one route to the existing web server (Caddy): `/editor/*` to `127.0.0.1:7100`, with its HTTPS, and send `X-Forwarded-For`. No Cloudflare.
- [ ] Run the deploy-editor workflow again, open the page, sign in, and open a pack.
- [ ] To publish saved edits: Actions > publish-content-edits > Run workflow (owner only).
No service user, no systemd unit, no sudo rule, no binaries to copy (these were in the first Go design and are gone).

## 9. Editor code and content are separate (17 Dec 2026, 5:15 pm AEDT)
- The editor (Node, page and API, Dockerfile, tests) is `content-editor/` at the root of game-studio: an owner-approved exception to
  "no application code in game-studio", "for now" (it can move to its own repo later). It is no longer in `game-content`, so a code
  change never touches the content repo, never moves the game-content pin and never redeploys the games.
- Three independent routes: (1) editor code or new content: `deploy-editor` (push to `content-editor/**`, `scripts/deploy-editor.sh`, a
  game-content pin move, or by hand) rebuilds the image and loads the latest `game-content` main into the VPS working copy; (2) saved
  edits to GitHub: the manual `publish-content-edits`; (3) content to the sites: `deploy-games-web` from the game-content pin.
- Why a pin move also deploys the editor: new content (the Learn agent's packs) must reach the editor's working copy, or later edits
  would conflict with it. If unpublished edits exist, a pin or code push ends green with a warning and changes nothing on the VPS; by
  hand it is a red run. A pin move made by `publish-content-edits` finds its edits by `Edit-Id` and goes through.
- `plan-games-web.sh` keeps `CONTENT_TIP` as the last commit that changed content (packs and yaml), so a docs-only commit in game-content builds nothing.

## 10. Test plan
- Unit tests (`node --test`, Node 22): each limit for every type (just inside, just outside); the `=` rule in category text; expression
  rules; unique pair right sides; id stability (edit options keeps id, edit prompt changes it); CSV writer
  round trip against the real packs (read pack, write, diff is empty for all 160 packs); login lockout and
  CSRF; path checks; the staged-file allow list; conflict handling (two tabs on one pack); the unpublished list, export, `git am` on a clone, mark-published, and the deploy sync (refuses with unpublished edits, accepts after publishing) against a throwaway bare repository.
- Checker contract test: for a set of good and bad items, the server's answer equals the output of `scripts/cli.sh validate`.
- Browser test (Playwright Chromium) at 390x844 and 1280x720: sign in, filter to Maths year 7, open
  `maths_7_fractions_ratios`, edit one option, add a bad item and see the panel block Save, fix it, save to a
  test repo (not the real one), see the history row, undo. LOOK at the screenshots; check `scrollHeight <= innerHeight`
  on the login page and no horizontal scroll on the others; check no app name appears in the page text.
- Test repo: a throwaway bare repository cloned from `game-content` (it stands for GitHub), never the real `main`; no token is involved.

## 11. Slices (each shippable and checked on its own)
1. **Read-only browse.** Server, login, rate limit, pack list with filters, pack view, history list. Proves the
   checker binary runs on the VPS (`validate` on all packs). No writes, no token needed.
2. **Edit, validate, save.** Item editors for all seven types, add/remove/reorder, difficulty sort, validation
   panel, save with message, token, commit to a test repo first and then `game-content`; the `plan-games-web.sh` change.
3. **History and undo.** Last 10 edits, diff on save, revert commits, the conflict page.
4. **Polish** (only if asked): drag to reorder, search inside items, more subjects.

## 12. Open questions (only what blocks)
0. **Going live. ANSWERED, CHANGED AGAIN (owner, 17 Dec 2026): pull and publish.** No token on the VPS; deploy-editor pulls, the manual publish-content-edits pushes and moves the pin (section 6). Items 1 and 5 below are superseded.
1. **Going live. ANSWERED, CHANGED (owner, 16 Dec 2026): no second token, no pin workflow.** The `bump-content-pin` workflow in `game-studio` moves the `game-content` pin every day at 6:43 am AEDT (owner, 16 Dec; replaced the scheduled Claude session) and can be run by hand. Only the editor token exists, on the VPS. Sections 6 and 8 that mention a pin-moving workflow or pin token are superseded.
2. **Checker on the VPS. ANSWERED (owner, 16 Dec 2026): compiled Dart program.**
3. **Server language. ANSWERED (owner, 16 Dec 2026): Node 22, standard library only, in a Docker container (first built in Go, then rewritten the same day; behaviour and page unchanged).**
4. **Prompt edits. ANSWERED (owner, 16 Dec 2026): a new item id is fine; only that item's progress resets.**
