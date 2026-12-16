# Content editor at activemindcraft.com/editor

- Status: OWNER ANSWERS IN 16 Dec 2026; spec to write; not started (nothing starts until the owner says start).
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
