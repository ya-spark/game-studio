# Decisions and standing instructions

Owner decisions made in conversation: the memory a fresh session or routine run does not have.
**This file is an index (split 2026-11-21 to save tokens).** Read it, then open a file under
`docs/decisions/` only when your task touches its topic (grep it, do not read it whole). Add new
decisions to the matching topic file with the date, and update the digest here if a rule changes.
The topic files hold the full original text and win over the digest where they differ.

## Owner and how to work
- A game's folder, package and id are its name (owner, 2026-11-22): rename on rewrite; the web shows the game's title.
- Queue layout (owner, 2026-11-22): `docs/QUEUE.md` is a one-line-per-item index (each line under 20 words); detail is one file per item in `docs/queue/`. When an item changes, edit its own file and its one line; dated detail still goes in `docs/QUEUE-LOG.md`.
- Content hierarchy (owner, 2026-12-19): Subject, Year, Strand, Outcome, Activity (today's topic, lowest level). Players see only "Activity"; no "topic" wording, no Strand or Outcome on the UI. Detail in `docs/queue/content-hierarchy.md`.
- Hierarchy ids and packs (owner, 2026-12-19): all ids and keys are opaque numbered ids (`str_001`, `out_0001`, `act_0001`; the front-end key of a new activity is its act id); pack folders are `<subject>_<year>_<activity id>` (`maths_7_act_0001`); names are display only; old live packs keep readable names (`legacy: true`); strand and outcome never ship (only Year and Activity reach the build, the browser and the apps) (restated by the owner 2026-12-21: no outcome names on the report page or anywhere in the UI). Data in `game-content/hierarchy.yaml`; steps in `docs/queue/content-hierarchy.md`.
- Door runner is portrait only (owner, 2026-12-19): in landscape it asks the player to turn the phone upright, but only when the screen is landscape (width greater than height) and under 500 high; laptops and tablets are never blocked (owner, 19 Dec 2026). Plan: `docs/queue/dart-plan-limits.md`.
- Door runner two players (owner, 2026-12-19): one after another, never at the same time, replacing the race (removed from the plan); only when a specific activity is selected (not Auto select); web gets a local player switch (several players on one device, own progress, browser only, no accounts); "Who's playing?" picks two from the device's players plus Guest (two guests ok); a named player is tracked, a guest never saved; same questions and doors for both; "Pass the device" between turns; higher score wins, tie "A draw!", no "loser". Spec: `game-factory/games/door_runner/docs/SPEC.md`; checklist `docs/queue/door-runner-complete.md`.
- Player tags (owner, 2026-12-19): the web asks for no names; each player on a device is an automatic tag "gamer" + random number (gamer482); Guest stays "Guest"; nothing personal stored. To confirm: three digits, unique on the device, no typed names, one-tap "Add player", shape and colour marker with the tag, removable.
- Two-player answers (owner, 2026-12-19): a named player's answers count toward their own 8 of 10 and progress; a guest's count for nothing and nothing is saved. Credit only for the difficulty actually played (confirm with owner).
- Two-player winner (owner, 2026-12-19): more doors passed (right answers) wins; hearts, streak bonus and time do not decide; a tie is "A draw!" (tie-break by hearts lost is a later question, default draw).
- Two-player stars (owner, 2026-12-19): each named player earns stars as in a normal round by their own answers; a guest earns nothing and is not saved; no extra reward for the winner. Supersedes TWO_PLAYER rule 5 for Door runner.
- Player switch and avatars (owner, 2026-12-19): a small chip in the top bar shows the current player's avatar and tag (gamer482); tapping it lists the players with Add player and Remove (and Guest in two-player mode); each new player gets a random avatar and can choose another; avatars are non-living designs, good-looking for teenagers (art: `docs/queue/avatars.md`, being created). Colour ring or shape badge as an accessibility cue: confirm.
- Activity status colours (owner, 2026-12-19): New, Practising, Completed (all three difficulties passed), Struggling (needs teaching) and Skipped (the "I know this" tick) each have their own colour, plus a word and an icon (never colour alone). Proposed, confirm: Completed green, Struggling amber, Practising teal, New grey. Detail: `docs/queue/progression-design.md` 4e.
- Start fresh (owner, 2026-12-19): no conversion of old rung progress or old "I know this" marks; everyone starts fresh under the new progression; the new progress store uses a new key and version and ignores `amc.state`. The game is not published, so nothing is lost.
- Leaving a two-player round (owner, 2026-12-19): answers already given count for named players (pass rule, stars, progress as normal) and for nothing for a guest; no winner, no results comparison.
- Next up (owner, 2026-12-19): in Auto select a completed difficulty ends with a short "Next up" screen (next activity and difficulty, achievements) and the next one starts by itself after a few seconds, with a countdown and a Stop button; a chosen activity never auto-advances. To confirm: 5 seconds, screen-reader countdown, reduce-motion safe, pauses on focus loss.
- Strand and Outcome hidden (owner, 2026-12-19): Players never see Strand or Outcome: no achievements, labels or screens mention them. Players see only Activity names, difficulty and achievements about difficulty, activity and streaks; outcome and strand are internal ordering (Auto select) and editor data. "Outcome Conqueror" / "Constellation" achievement dropped.
- Auto select order and achievements (owner, 2026-12-19): Auto select orders activities by activity order (the single Order column of the hierarchy list, later topics.yaml key order), not by outcome; outcome and strand are not used by the game. Achievements First Steps, Level Up, Activity Master and Streak approved.
- I know this (owner, 2026-12-19): a plain tick for a student who does not want to attempt an activity; no questions; not Completed; shown differently (Skipped, own colour, word and icon); no stars, no achievements, no difficulty passed; untick any time and play later as normal. To confirm: name Skipped, grey-blue tick-circle, Auto select skips it until unticked. Replaces the 5-question check. BUILT 21 Dec 2026 (owner "go ahead"): Skipped, grey-blue tick, Auto select leaves it out until unticked; the topic star (known, "Completed") lights only when every difficulty the game offers is passed; "Proved it" achievement removed.
- Two players difficulty (owner, 2026-12-19): the LOWER of the two players' current difficulties for that activity is used; a guest counts as the other player's difficulty (two guests: easy).
- Question buckets (owner, 2026-12-18): items carry a derived profile (answer size, question size, image, parts, wrapping); each game declares limits and plays only items that fit. See `docs/FORMAT-CONSTRAINTS.md` section 8. Numbers per game still to be measured.
- Merge and deploy at once (owner, 2026-12-21): every agent merges to main and deploys right after its change, in the same agent; no review branch waiting. No browser checks of games: write the code and make sure it is good (code checks and tests).
- Old Year 7 packs retired (owner, 2026-12-21): the 13 old readable-key Year 7 maths packs are off the site (moved to `game-content/retired/y7/`); every Year 7 activity runs on its act pack (act_0009 got a new one). Detail in `docs/queue/y7-content-build.md`.
- Game states (owner, 2026-12-19; renamed 2026-12-23): `prod`, `dev`, `backlog` (were `qualified`, `testing`, `not_yet`). Players see only `prod` games on the web list, My stars and sitemap; the others are hidden (direct addresses still work). The hidden developer flag takes `?show=prod`, `dev`, `backlog`, `all` or `reset`, nothing else. Publish a game by setting it `prod` (`docs/queue/game-qualification.md`).
- Public site and ads (owner, 2026-12-24): `/` is an open landing page (no games shown, "under development" banner); AdSense child-directed, non-personalised, never in play, Auto ads off; switch in `games-web/site/ads.js`. Detail: `docs/decisions/web.md`.
- Superseded 24 Dec: Site not public yet (owner, 2026-12-21): `/` is a noindex "under development" placeholder (no ads, analytics or links); the games list moved to `/go/` (noindex, `Disallow: /go/`, out of the sitemap); all "All games" links go to `/go/`. Detail: `docs/decisions/web.md`.
- The owner is `yaseengem`. Act only on issues and comments written by them.
- The owner gives ideas and schedules; the factory does the rest. Do not wait for the owner
  unless a step is listed under "Needs the owner".
- Branch/PR workflow is suspended for now: commit and push directly to `main`, in any repo.
  Spec approval is the owner's job (an `approve` reply on the issue).
- All work goes through `ya-spark/game-studio` (owner, 2026-11-05): issues are written only there, `@claude`
  in an issue starts the work, and sessions open at the `game-studio` root, never inside `game-factory`
  or a game repo. Skills, agents and this file live in `game-studio`; the factory keeps the template,
  scripts and registry.
- Overnight `@claude` runs push to each submodule's `main` and move the pin in the same run (owner,
  2026-11-05); the rules are in `CLAUDE.md`. Setup and infrastructure changes are not covered by that
  and are pushed only when the owner says so.
- Queue loop (owner, 2026-11-22): one session does all work with `/run-queue`, wakes hourly for 36 hours; role agents deleted; checks are not a gate (log, still push); VPS web deploy by pin push allowed; app games paused until the web is complete. Detail: `docs/decisions/operations.md`.
- Do not create repos in `ya-spark` (403). The owner creates them; attach them with `add_repo`.
- Ads (owner, 2026-11-22): web AdSense real ids/slots may be used and changed freely; ask only before creating new ad units or deleting ads; AdMob stays out until the owner gives access. Replaces "no real ad ids" for web.
- Revised games (owner, 2026-11-22): a game that is rewritten or revised gets everything a new game gets (`game-factory/docs/BEST_PRACTICES.md`, keyboard, frame and chrome, responsive layout, question and skill contracts, SPEC, Figma or code art, no living beings).
- Game art (owner, 2026-12-16): Figma first; Hugging Face image generation (`game-factory/scripts/gen_art.py`) is allowed as the fallback for game artwork (supersedes "no AI-generated images" for games; detail in `docs/decisions/web.md`). No living beings still applies.
- No living beings in games (owner, 2026-11-22): no people and no animals as characters or in art; characters are toys, robots, shapes or objects. Exception (owner, 2026-12-18): Wingy stays as is, it has no face.
- Never touch secrets. Test ad IDs only in debug; the owner has supplied the real release AdMob IDs (in `app.config.yaml` `admob.release`, 2026-10-31).

## Naming and public identity
- Public developer/studio name: **Active Mind Craft**. Do not show the owner's personal name or
  GitHub username in anything public (policies, store listings, links).
- Package prefix: `com.activemindcraft.<game>` (the owner owns activemindcraft.com).
- Public contact email (policies, store listings): `ggprouser@gmail.com` (owner, 2026-11-05). Play requires a
  working address. `ggadmuser@gmail.com` is for internal and Google purposes (Play Console account, the
  content rating questionnaire, Google notices); never show it publicly.
- Repos: one private repo per game named `ya-spark/game-<id-kebab>`; master repo
  `ya-spark/game-studio` pins game-factory and every game as submodules.
- New games must have original names and mechanics; never copy an existing game's name or art.

## Digest of the topic files (read the file before acting on anything in it)

- **Progression: three difficulties (easy, medium, hard) per activity, 8 of 10 consecutive to complete, 20 questions per difficulty (owner, 2026-12-19); play modes: a selected activity goes easy to hard; Auto select (first dropdown item) goes through activities all easy first, then circles at medium and hard; owner answers 19 Dec: Auto select starts at the first activity not done, switch any time, circle covers all activities of the year; pass rule confirmed: 8 of any 10 consecutive; activities attempted but not cleared are marked needs teaching (owner, 19 Dec); mcq items have 4 options, 3 if not possible, 2 only for true/false (owner, 19 Dec); true/false uses the same 8 of 10 rule (owner, 19 Dec); details in `docs/queue/progression-design.md`.**
- **Vision (owner, 2026-11-21): an education platform; games are the medium.** Content and games are modules joined by a closed set of question formats; Mind hubs are "keeping the mind sharp". Read `docs/VISION-education.md` before planning any app, game or content work.

- `decisions/craft-and-mind-apps.md`: Craft Scout/Ranger/Champion (education, by school stage) and Mind Ember/Presto
  (adult casual hubs). Store names only on Play; repos and ids use age-band names (ids are historical, see `web.md`).
  Packages `com.activemindcraft.<name>`. Content is original, en-AU, never mentions a curriculum, no people in art.
  Children's apps: family-safe ads, parental gate, no Play Games sign-in in Scout/Ranger. Money model, coin prices,
  game access (free vs coins), engine vendoring and the content repo are all there. The 2026-11-15 move away from
  coins is in `web.md`.
  **25 Dec 2026: no ads in any Craft (children's) game; year content is bought. Adult games use ads and some purchases (`docs/VISION-education.md` section 10).**
  **26 Dec 2026: Craft sells one subject of one year once (A$5.99), first outcome free, only Year 7 and 8 maths on sale.**
- `decisions/release-and-store.md`: **default track is closed testing (alpha), never internal or beta unless asked;
  production always needs the owner**; browser test before every closed-testing release; testing countries are
  Australia and India only; Play service account permissions; privacy policies on GitHub Pages (`ya-spark/public`,
  keep public, in sync with each game's `store/google-play/privacy_policy.md`).
- `decisions/operations.md`: design handoff (Figma file, palettes, fonts, no human figures), content hosting and
  the one purchase-check service exception, `CI_ENABLED` switch, content setup order, hub copies of old games,
  VPS web hosting and DNS, workflow and agent names, automatic UAT deploys (no secrets, DNS, Caddy, tags, versions).
- `decisions/web.md` (read its 2026-11-21 section "Web and app differ on purpose" first: web all free and ad-funded, progress saved in the browser, rungs open by purchase or ad in the app, keyboard play everywhere): web is a separate catalog product in `ya-spark/games-web` (public, no secrets), live at
  `activemindcraft.com/games/<slug>/`, no saved progress, nothing purchasable; `/appgames/` is test copies the studio
  session does not touch; issue posting resumed 2026-11-16; landing page never mentions age or audience.

## Needs the owner (everything else is automated)
1. Review the store text drafts in each game's `store/google-play/`.
2. Create the Google Play developer account (identity verification; 12-tester closed test for 14
   days if it is a personal account created after Nov 2023).
3. ~~Create an AdMob account; send app IDs and ad unit IDs~~ Done: real release IDs are in `app.config.yaml` (2026-10-31).
4. ~~Create the upload keystore and a Play service account~~ Done (owner, 2026-10-31): stored only as GitHub Actions
   secrets in each game repo (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `PLAY_SERVICE_ACCOUNT_JSON`). Steps in
   `game-factory/docs/PLAY_SETUP.md`.
5. ~~Upload the first release of each game by hand in Play Console~~ Done: every game was published once to internal testing (owner, 2026-10-31), so tag builds can upload new versions there.
6. Device checks: ads, haptics, game feel, screenshots (no emulator in the sandbox).
- No keyboard tips on mobile screens in any game (owner, 19 Dec 2026): key names on buttons, key hint lines and key numbers show only when the window's shorter side is 600 dp or more (`keyHintsVisible` in `game_core/lib/kit/keys/key_labels.dart`); phones, web or app, show none. Apply it when a game is next reworked; Door runner and the shared results screen already follow it.
