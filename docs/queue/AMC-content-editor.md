# AMC: content viewer and editor at activemindcraft.com/amc

- Status: POSTED 16 Dec 2026 (owner request); spec not written; not started (nothing starts until the owner says start).
- Owner request (16 Dec 2026, in session): "I want an interface to see the content, modify it. It will be hosted as activemindcraft.com/amc. There a person can see the content and edit it as needed."
- Next step: Claude drafts a short spec with the open questions below; owner answers; owner says start.
- Links: content lives in `game-content/` (packs `packs/<id>/<id>.csv` source, `.json`, `.ids`; `topics.yaml`, `skills.yaml`, `skill_names.yaml`); build and validate with `game_core` `content_cli` (`from-csv`, `validate`); web deploy is `deploy-games-web` (VPS, static files).

## What it is
A web page under `/amc` where a person browses every content pack (subject, year, topic, item types, items) and edits items (prompt, options, answer, explanation, difficulty), adds or removes items, and sees validation errors before saving.

## Open questions (owner)
1. Who may edit: only the owner, or a few named people? How do they sign in (the studio has no backend and no accounts today)?
2. Where do edits go: (a) the page downloads the edited pack and a person sends it to Claude, (b) the page commits to `game-content` on GitHub (needs a token held somewhere safe, so a small server), or (c) a small server on the VPS saves drafts and Claude reviews them. Recommendation: start with read-only browse plus edit and download (a), add saving later.
3. After an edit: does it go live by itself (build and deploy), or does the owner or Claude approve first? Recommendation: approve first.
4. Scope for the first version: Maths and English packs only, all years? Include game-only fields (series, pairs, category items, word items) or just multiple choice and numeric?
5. Must it hide anything (answers for a student who might open it)? Public URL or behind a password.

## Constraints that apply
- No secrets in the repo; no backend unless the owner approves one (factory rule: games have no backend; this is a tool page, so it needs the owner's yes).
- Content rules stay: en-AU, no curriculum names, no living beings, item ids stay stable (ids are kept by prompt key in `.ids`), validator must pass.
- The web must not show app names (Craft, Scout, Ranger, Champion, Mind, Ember, Presto).
