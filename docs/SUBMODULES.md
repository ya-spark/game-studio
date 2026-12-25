# Submodules (moved from CLAUDE.md, 2026-11-21)

`game-studio` is the master repo. The submodules:

- `games-phone/` (private repo `ya-spark/games-phone`: the Android phone apps Block Fall, Block Puzzle and Wingy, 2.x; replaces
  their `apps/*` repos, which are kept for rollback). `update = none` like the TV repo: `git submodule update --init --checkout games-phone`
- `game-factory/`
- `apps/game-block-fall`, `apps/game-block-puzzle`, `apps/game-wingy`
- the five new apps: `apps/game-craft-preteen` = Craft Scout, `apps/game-craft-lowteen` = Craft Ranger,
  `apps/game-craft_highteen` = Craft Champion, `apps/game-mind-1` = Mind Ember, `apps/game-mind-9` = Mind Presto
  (see `docs/PLAN-new-apps.md`)
- `games-web/` (`ya-spark/games-web`, the web deploy repo; PUBLIC since 2026-11-15, so it must never hold secrets,
  content packs, store or private app code: only the thin web shells, `games.yaml`, scripts and the catalog page;
  see `docs/DEPLOY-TO-VPS-AS-WEB.md`)
- `game-content/` (private repo `ya-spark/game-content`: packs, topics, price tiers, publish and product-sync workflows;
  see `docs/issue-drafts/09-content-repo.md`). The content editor's code is NOT in it: it is the folder `content-editor/` in this
  repo (owner, 17 Dec 2026, an exception to "no application code in game-studio"; see `docs/specs/content-editor.md`)
- `games-androidtv/` (private repo `ya-spark/games-androidtv`: the Android TV apps generated from game-factory). It has
  `update = none`, so recursive checkouts in workflows skip it; fetch it with `git submodule update --init --checkout games-androidtv`
- `public/` (privacy policy site, GitHub Pages from `ya-spark/public`; one policy per game at `<game>/privacy.md`,
  kept in sync with each game's `store/google-play/privacy_policy.md`; the repo must stay public)
