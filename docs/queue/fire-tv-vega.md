# Fire TV (Vega OS) and Android TV games

- 25 Dec 2026, 1:30 am AEDT, Fire TV: all eight apps are in `ya-spark/games-firestick` (140560b), games from game-factory b6499f9. The Mind
  and Craft apps are written by `scripts/make_collection.py`. Tests and packed pages pass here; the GitHub build passes (it leaves out the
  Craft apps, whose questions are in private game-content). Not yet tried on the stick. Next: owner pulls and runs `scripts/build_game.sh all --install`.
- 25 Dec 2026, 1:07 am AEDT, Android TV: all eight apps are in `ya-spark/games-androidtv` (274843a), generated from game-factory b6499f9
  (`scripts/new_game.py --tv`, shell in `tv/container/`). Each passed its remote-only test. Test APKs build in that repo's
  `build-test-apks` run; not yet tried on a real TV. Nothing goes to Play (release is manual, no secrets set).

- 25 Dec 2026, 12:05 am AEDT: plan approved by the owner; Wingy speed test built (ya-spark/games-firestick, run 51589669217, page confirmed inside
  the armv7 package). Owner has the stick on Vega OS 2.0, the SDK and Developer Mode ready. Next: owner installs it and reports the speed readout.
- 24 Dec 2026, 11:14 pm AEDT, owner: eight apps to start on both platforms: Block Puzzle, Block Fall, Wingy, and the five Craft and Mind
  collections. One repo per TV platform, a folder per app. Paid with something free; purchase logic later. Stick: Fire TV Stick 4K Select;
  computer: Ubuntu. This replaces the four-app list and the time limit below. Plan updated; approval still open.
- 24 Dec 2026, 11:11 pm AEDT: plan written, waiting for the owner's approval. Plan: `docs/PLAN.md` in `ya-spark/games-firestick`. No game code changed.
- Owner, 24 Dec 2026: first games Block Fall, Block Puzzle, Wingy, Door runner; single player only; works with a shared remote; no ads, a
  purchase prompt after a time limit (limit decided later, can differ per app); reuse the game logic and keep all platforms in sync; more
  games will be added to both platforms. He has a Fire Stick and an Amazon developer account.
- Android TV has its own repo, `ya-spark/games-androidtv` (created by the owner 24 Dec 2026, empty); work starts after Fire TV.
- Neither repo is a submodule here yet; add them when the plan is approved.
