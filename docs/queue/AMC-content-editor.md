# Content editor at activemindcraft.com/editor

- Status: REWORKED TO PULL-AND-PUBLISH 17 Dec 2026, 5:10 pm AEDT (owner, in chat: "Yes, rework the editor now"). Built, tested locally, not deployed: owner does the steps in `docs/queue/editor-setup-checklist.md`. (First Go build: game-content `34421ef`, 16 Dec 11:21 pm AEDT; Node and Docker rewrite 17 Dec 12:20 am AEDT.)
- Version 2 (26 Dec 2026, AEDT): the editor manages all content (map, structure, drafts and go-live, all question fields, lessons, search). Built and tested with node on branch `claude/project-thread-in3svk`; not pushed to `main`, not deployed. Next: UI review, then push to `main` (deploys the editor).
- Owner request (16 Dec 2026, in session): "I want an interface to see the content, modify it. It will be hosted as activemindcraft.com/editor. There a person can see the content and edit it as needed."
- Spec: docs/specs/content-editor.md, drafted 16 Dec 2026, 6:06 pm AEDT.
- Next step: owner runs the deploy-editor workflow, makes `/etc/amc/auth` (hash-password in a container), adds the Caddy route, runs the workflow again; later runs publish-content-edits to make saved edits live.
- Links: content lives in `game-content/` (packs `packs/<id>/<id>.csv` source, `.json`, `.ids`; `topics.yaml`, `skills.yaml`, `skill_names.yaml`); build and validate with `game_core` `content_cli` (`from-csv`, `validate`); web deploy is `deploy-games-web` (VPS, static files).

## What it is
A web page under `/editor` where a person browses every content pack (subject, year, topic, item types, items) and edits items (prompt, options, answer, explanation, difficulty), adds or removes items, and sees validation errors before saving.

## Owner answers (16 Dec 2026, in session)
1. Who edits: one username and password, checked by the server only (not in the page code).
2. Saving: commit straight to GitHub `game-content`.
3. Going live: automatic (each save commits to main; the site rebuilds and deploys).
4. First version scope: Maths and English, all years, all item types.
5. A save that fails the content checker is refused and the errors are shown; nothing is committed.

## Owner decisions (16 Dec 2026, later in session)
- (Superseded 17 Dec 2026, 5:15 pm AEDT: code now lives in `content-editor/` in game-studio, see the Move section at the end.) Code lived in `game-content/editor/`. The URL is `activemindcraft.com/editor` (not /amc).
- Note: the editor's own commits go to `game-content`, which is the repo it lives in and the one `deploy-games-web` watches; (moot since the move) the editor commits only under `packs/` and the yaml files.
- A small server on the VPS is fine for /editor (the owner approved it).
- The GitHub token: the owner puts it on the VPS. Claude never creates, holds or sees it.
- /editor is served straight from the VPS, no Cloudflare in front.
- Consequence: the VPS itself must serve HTTPS for the login (a certificate on the VPS, for example Let's Encrypt), rate-limit and lock out repeated wrong passwords, and keep the password as a hash set by the owner. Open: who writes the VPS server setup steps (Claude writes the code and a short setup note; the owner runs the VPS-side steps).

## What this needs (to settle before building)
- A small server on the VPS (no backend exists today; the owner approved one for this tool): login, the content checker, the GitHub commit. The checker is `dart run game_core:content_cli validate` plus `from-csv`; ids must stay stable.
- A GitHub token with write access to `game-content` only. It is a secret: it must be set by the owner on the VPS (never in the repo, never by Claude). Claude does not create or hold it. Same for the password hash.
- VPS and Cloudflare setup is an owner item already (see ISSUE-10); this depends on it.
- Auto-deploy risk: a valid but wrong edit goes live in 6 to 8 minutes. Suggest keeping a git history revert path and showing the last 10 edits in the page.

## Constraints that apply
- No secrets in the repo; no backend unless the owner approves one (factory rule: games have no backend; this is a tool page, so it needs the owner's yes).
- Content rules stay: en-AU, no curriculum names, no living beings, item ids stay stable (ids are kept by prompt key in `.ids`), validator must pass.
- The web must not show app names (Craft, Scout, Ranger, Champion, Mind, Ember, Presto).

## Progress (16 Dec 2026, 11:21 pm AEDT)
- Built slices 1 to 3 in `game-content/editor/`: server, web page, history and undo, deploy files, `build-checker.sh`.
- Checker: compiled Dart `content_cli` works without Flutter (scratch pubspec with yaml, crypto, cryptography; `dart compile exe`), checks all 160 packs in 0.4 s.
- Owner decision (16 Dec): no pin-moving workflow and no second token; the `bump-content-pin` workflow in game-studio (daily 6:43 am AEDT, existing `CROSS_REPO_TOKEN`) moves the `game-content` pin. Edits go live at the next daily run (or run it by hand). The scheduled session was deleted. 
- (Patch for editor-only commits dropped on 17 Dec 2026: the editor is not in game-content any more.)
- Tested: Go tests against the real checker and a throwaway remote; Playwright at 390x844 and 1280x720 (login no scroll, filter, edit, bad item blocks Save, save, history, undo, no app names).
- Owner still: VPS user, binaries, GitHub token (game-content only), password line, systemd unit, Caddy route.

## Rewrite in Node, in Docker (owner decision 16 Dec; done 17 Dec 2026, 12:20 am AEDT)
- Why: no Go on the VPS side to maintain, no systemd service, no sudo rule. Node 22, standard library only (no npm install). Same behaviour, same page (`web/` unchanged), same security, same `AMC_*` settings.
- Docker: `game-content/editor/Dockerfile` (node:22-bookworm-slim, git, python3, python3-yaml, the code, the compiled `content_cli`; non-root), `deploy/docker-compose.yml` (container `amc-editor`, published on 127.0.0.1:7100 only, `/etc/amc/github-token` and `/etc/amc/auth` mounted read-only, volumes for the clone and the edit log, healthcheck, restart unless-stopped).
- Deploy: `.github/workflows/deploy-editor.yml` builds `content_cli` with Dart, runs `node --test`, then `scripts/deploy-editor.sh` (SSH and scp with the `VPS_SSH_*` secrets, `docker build` and `docker compose up -d` on the VPS, health check, rollback to the previous image). Only the `amc-editor` container and image are touched. Missing `/etc/amc/auth` or `/etc/amc/github-token`: the image is built, nothing starts, the run ends green with a warning.
- The git token reaches git only through `GIT_ASKPASS` (`askpass.js` reads the file); `node server.js hash-password` never echoes or logs the password.
- Daily pin move: the `bump-content-pin` workflow (6:43 am AEDT). Editor sudo rule and `install-release.sh` are gone.
- Checked against the Go program on the same data: `/topics`, `/packs` and all 160 `/packs/<id>` answers equal; saves of 23 packs (every item type, edits, a new item, reorder) gave byte-identical csv, json, ids and skills.yaml.

## Rework: pull and publish, no token on the VPS (17 Dec 2026, 5:10 pm AEDT)
- Owner decision (in chat, 17 Dec 2026): the editor code is served by Node (page and API); `game-content` is pulled onto the VPS by a workflow; a separate manual workflow commits and pushes content changes to GitHub. "Yes, rework the editor now."
- Why: the VPS held a GitHub token that could write `game-content`. Now a break-in on the VPS cannot push anything.
- Editor (`game-content/editor`): `askpass.js`, the token file and every push are gone (`lib/repo.js`, `save.js`, `history.js`). Saves and undos run the real checker (`content_cli` plus `gen_skills.py`) in a temp worktree and, only if it passes, commit to the VPS working copy's `main` (refused with the errors otherwise). Each commit has `Edit-Id:`; an undo has `Reverts-Edit:`.
- New commands in the container: `node server.js unpublished [--json|--count]`, `export` (JSON with a patch), `mark-published ID...`, `sync SOURCE` (loads a bundle, refuses with exit 4 if edits are unpublished), `check-tree DIR`. New API `GET /unpublished`; History shows Published or Not published.
- deploy-editor (workflow and `scripts/deploy-editor.sh`): checks out `game-content` main with history, ships a git bundle, refuses before touching anything if edits are unpublished (exit 4, red run), else stops the editor, runs `sync`, starts it, health check and rollback as before. Missing `/etc/amc/auth`: still exit 0 with a warning. Tested with a stubbed docker: `scripts/test-deploy-editor.sh`.
- publish-content-edits (new, `.github/workflows/publish-content-edits.yml`): manual, owner only; reads edits over SSH (`scripts/editor-vps.sh`), `git am` as `Content editor <editor@activemindcraft.com>`, checker over the whole tree, pushes `game-content` main, moves and pushes the pin, marks the edits published. `bump-content-pin` stays as a fallback.
- Tests: `node --test` (27, with the real checker) includes: no remote and no token, refused bad save leaves HEAD unchanged, unpublished list, export, `git am` on a clone, mark-published, deploy sync refusing then accepting, undo across a publish, `check-tree` pass and fail. Playwright Chromium at 390x844 and 1280x720: sign in, edit, save, History with the unpublished note, undo; login does not scroll.
- Not tested here: a real Docker build and run, SSH to the VPS, the two workflows on GitHub (first runs are the test), Caddy, a real `git am` conflict on GitHub.

## Move to content-editor/ (17 Dec 2026, 5:15 pm AEDT)
- Owner (in chat): "Create a folder in games studio for now"; "I wanted editor code and content separated so that the deploy, push pull works independently".
- The editor code (`server.js`, `lib/`, `web/`, `test/`, `Dockerfile`, `deploy/`, `build-checker.sh`) is `content-editor/` at the root of game-studio. `game-content/editor/` is deleted (game-content main first, then the pin here). The patches folder is dropped.
- deploy-editor: also runs on `content-editor/**` and `scripts/deploy-editor.sh` changes and on game-content pin moves; unpublished edits on such a push give a green warning, by hand a red run (`DEPLOY_REFUSAL=warn`). publish-content-edits and the tests use the new paths (`AMC_TEST_CONTENT` names the game-content checkout for the tests).
- Tests: `node --test` 27 of 27 with the real checker (Dart 3.13.7), `scripts/test-deploy-editor.sh` 26 checks (stubbed docker, ssh and scp), Playwright Chromium at 390x844 and 1280x720 (details in `docs/QUEUE-LOG.md`).

## Aligned with the hierarchy and format constraints (19 Dec 2026, 1:10 AM AEDT; owner, 19 Dec: "check if the editor is aligned ... if not, align it", "and publish it")
- Screens say "Activity" instead of "topic" (filter, column, pack header). Ids, pack ids, `topics.yaml` shape and built json unchanged.
- Strand and Outcome are read (read only) from the tables in `game-content/docs/hierarchy/year-*.md` (`content-editor/lib/hierarchy.js`; the private official-codes column is never read). Shown only in the editor, in the pack list and pack header; packs with no table row (Foundation to Year 6, Year 9 up, other years) show a dash.
- Question count per activity is marked "under 20" when below the `minPool` of 20 (FORMAT-CONSTRAINTS section 8). It counts all items of the pack, not items qualifying for a game.
- Each question line shows its size, answer A1 to A4 and question Q1 to Q3 (section 3 and 4); a "!" in warning colour marks A4 or Q3 (only roomy games can show it). Hard limits are still checked by the content checker.
- Gaps: no per-game qualifying count (needs the Dart pool report; qualification state per game is not shown); no image size (I0 to I3), constraint set (CS) or wrapping check; Strand and Outcome exist for Years 7 and 8 only.

## Strand and Outcome filters (19 Dec 2026, 1:20 AM AEDT; owner, 19 Dec: "Editor filter does not have filter for strand and outcome")
- The pack list has Strand and Outcome filters next to Subject, Year and Activity. Outcome options follow the chosen Subject, Year and Strand; changing Subject, Year or Strand clears the filters below it. Both live in the address (`?strand=&outcome=`), survive refresh and back, combine with the other filters, and "Reset filters" clears all. The `/packs` call takes `strand` and `outcome`; packs without them (outside Years 7 and 8) never match.
- Tests: `node --test` (new filterPacks test; Dart-checker tests skip here). Playwright Chromium 390x844 and 1280x720 with a stub checker: Algebra gives 2 packs, then "Letters for numbers" gives 1, reload and back keep it, reset gives 160, no horizontal scroll. Not checked: a signed-in look at the live site (no login here).

## Live (26 Dec 2026, 3:58 am AEDT)
- Full content editor and UI review fixes deployed (main cc2798b, deploy-editor run 51817794424, container healthy). UI reviewed from code only, not seen on a screen. Rollback: revert 75b4281..cc2798b and push.
- Open: games-web `scripts/merge_game_content.py` replaces a set bundled in an app only when its question count differs, so wording fixes may not reach those web games.
