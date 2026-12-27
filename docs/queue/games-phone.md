# Android phone apps 2.0.0 (games-phone)

Updated 26 Dec 2026, 2:28 am AEDT. Detail: `docs/QUEUE-LOG.md`; repo `games-phone/README.md` and `ROLLBACK.md`.

Next:
1. Owner adds the five secrets to `ya-spark/games-phone`.
2. Run `release-to-closed-testing-<app>` with upload for all three; check with `check-play-status-<app>`.
3. At upload: copy each `store/google-play/privacy_policy.md` to `public/<game>/privacy.md`; give the owner the Data safety answers (`data_safety.md`).
4. Owner: AdMob consent message (Everywhere), Play Console audience 18+, countries without EU/UK; test on a phone; promote.
5. Screens of the three apps: shared (done, `game-factory/phone/shell`). Services are still a copy per app.
6. Craft: done, in games-phone (`apps/craft_scout|ranger|champion`), code shared in `game-factory/craft/shell`; the website still builds from the old repos. Mind: move to the Block Fall style screens, drop parent area and child profiles (owner card, 26 Dec 1:33 am AEDT).
7. Mind Ember and Presto are in games-phone at 2.0.0 (no grown-up step). Home screen, daily reward and more games are now like the other apps (26 Dec); settings, shop and challenges keep their Mind content. Website Mind has no profiles or parent area already, so it is unchanged. No privacy policy pages for the Mind apps yet.

26 Dec 2026 3 am AEDT: privacy links, policies and Play Console notes done (games-phone `docs/PLAY_CONSOLE.md`). Upload also needs AdMob ids for Mind and Craft.

26 Dec 2026 3:48 am AEDT: all eight release builds pass on GitHub (games-phone 23f891a, Gradle memory capped). Craft has no ads now, so only Mind needs AdMob ids.

28 Dec 2026 8 am AEDT: owner added the five secrets; a signed Wingy release build passed (no upload). Left: Mind AdMob ids, closed-testing upload, phone test.
