# Content editor at activemindcraft.com/editor

- Status: BUILT AND TESTED 16 Dec 2026, 11:21 pm AEDT (game-content `34421ef`, `editor/`). Not deployed: owner does the VPS steps in `game-content/editor/README.md`.
- Owner request (16 Dec 2026, in session): "I want an interface to see the content, modify it. It will be hosted as activemindcraft.com/editor. There a person can see the content and edit it as needed."
- Spec: docs/specs/content-editor.md, drafted 16 Dec 2026, 6:06 pm AEDT.
- Next step: Claude writes the spec; owner sets up the VPS server and the GitHub token; owner says start.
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
- Code lives in `game-content/editor/` (private repo `ya-spark/game-content`, so the code stays private). The URL is `activemindcraft.com/editor` (not /amc).
- Note: the editor's own commits go to `game-content`, which is the repo it lives in and the one `deploy-games-web` watches; the build must ignore `editor/` changes so editing the program does not redeploy the sites, and the editor commits only under `packs/` and the yaml files.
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
- Built slices 1 to 3 in `game-content/editor/`: Go server, web page, history and undo, deploy files, `build-checker.sh`.
- Checker: compiled Dart `content_cli` works without Flutter (scratch pubspec with yaml, crypto, cryptography; `dart compile exe`), checks all 160 packs in 0.4 s.
- Owner decision (16 Dec): no pin-moving workflow and no second token; the `bump-content-pin` workflow in game-studio (daily 6:43 am AEDT, existing `CROSS_REPO_TOKEN`) moves the `game-content` pin. Edits go live at the next daily run (or run it by hand). The scheduled session was deleted. 16 Dec: owner asked to rewrite the editor in Node instead of Go (not started; design question open).
- Patch awaiting approval: `game-content/editor/patches/content-tip-ignores-editor.patch` (plan-games-web.sh and build_game.sh use the last content commit, so editor-only commits do not redeploy).
- Tested: Go tests against the real checker and a throwaway remote; Playwright at 390x844 and 1280x720 (login no scroll, filter, edit, bad item blocks Save, save, history, undo, no app names).
- Owner still: VPS user, binaries, GitHub token (game-content only), password line, systemd unit, Caddy route.
