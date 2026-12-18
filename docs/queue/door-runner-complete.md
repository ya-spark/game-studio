# Door runner: completion checklist (owner, 19 Dec 2026)

- Status: DECIDED, mostly NOT BUILT. Written 2:45 AM AEDT 19 Dec 2026. Doc change only; no code, content, games-web, apps or workflow touched.
- Owner's words (19 Dec 2026): "I want to complete the first game with everything and all rules before I move to next." The first game is Door runner. Other games wait (including their two-player modes).
- The one place behaviour is written: `game-factory/games/door_runner/docs/SPEC.md` (sections Orientation, Qualification and sizes, Progression, Two players: one after another). Detail lives in `docs/queue/progression-design.md`, `docs/queue/dart-plan-limits.md`, `docs/queue/game-limits-door-balloon.md`, `docs/queue/game-qualification.md`, `docs/FORMAT-CONSTRAINTS.md`, `game-factory/docs/TWO_PLAYER.md`.
- Goal: a Flutter session can build everything below without asking the owner again, except the open questions at the end.

## Checklist (status: DONE / DECIDED not built / OPEN question)

| # | Item | Status | Needs Flutter |
|---|---|---|---|
| 1 | One-player game: field, doors, controls, question dialog, hearts, keys, results (web and apps) | DONE | no |
| 2 | Look (Wingy-style scene), test IDs, keyboard (U2, B-09), web intro and results (B-20) | DONE | no |
| 3 | Declare `mcq` at CS1, 2 to 4 options, A1 (5 chars), Q2, I0, unbroken 6; drop `shortOnly` and `minPool: 4` (default 20) | DECIDED, not built (dart plan steps 1 to 4) | yes |
| 4 | Item profile, constraint tables, declaration API, matcher, pool report (shared engine, plan steps 1 to 5, 7) | DECIDED, not built | yes |
| 5 | Series (rolling question) declaration | DECIDED to wait: only when the rolling-series rules are built (plan step 8) | yes, later |
| 6 | Orientation: pause and "Turn your phone upright" on landscape and under 500 high; laptops and tablets never blocked (plan section 4) | DECIDED, not built | yes |
| 7 | Re-measure 4 doors (a door is about a quarter narrower); measured so far only 3 doors | OPEN work, no owner question | yes (browser) |
| 8 | Difficulty tag on every question; pick random within a difficulty; no repeat in 10; pass rule 8 of any 10 consecutive (at least 10 answered); medium and hard gating | DECIDED, not built (engine in `game_core`) | yes |
| 9 | Play modes (Auto select ends a difficulty with a "Next up" screen, 5 s countdown, Stop; no auto-advance in a chosen activity): Auto select (all easy across the year, then medium, then hard) and a selected activity (easy, medium, hard, then "Keep going") | DECIDED, not built (web shell + engine) | yes |
| 10 | Needs-teaching mark and lesson offer (also after 3 misses in a row; offer only; clears on a pass) | DECIDED, not built; lesson content missing for new activities | yes |
| 10a | Activity status colours and icons: New, Practising, Completed, Struggling, Skipped (the "I know this" tick, no questions; owner, 19 Dec; colours to confirm) | DECIDED, not built (web shell) | yes |
| 11 | Saved progress per activity and difficulty (window of last answers, complete flag, date) and "Keep going" and achievements flow | DECIDED, not built | yes |
| 12 | Player switch on the web: several players on one device, own progress each, browser only, no accounts, no names: tags gamer+random number (owner, 19 Dec) (new shell feature) | DECIDED (chip in top bar with avatar and tag, list with Add player and Remove, random avatar); avatar art being created (`docs/queue/avatars.md`); tag details and accessibility cue to confirm | yes |
| 13 | `GameHost` additions: list of players, report an answer with its player (none for a guest) | DECIDED, not built | yes |
| 14 | Two players one after another: "2 players" only with an activity selected; "Who's playing?" (device players + Guest, two guests ok); same questions and doors (one seed); lower of the two difficulties; "Pass the device"; higher score wins, "A draw!", no "loser"; Play again swaps who goes first; names and markers shown | DECIDED, not built | yes |
| 15 | Remove the old race (`door_runner_race.dart`, `DoorRunnerRaceScreen`, `lane2`/`locked1`/`locked2`, `door_runner.race.*` IDs, its tests, 600 dp rule) in the same change as 14 | DECIDED, not built | yes |
| 16 | Content: Year 7 questions, difficulty-tagged, at least 20 per difficulty per activity that fit CS1 (4 options preferred) | PARTLY: Outcome 1 built and staged in `game-content/staging/y7` (5 packs: order_of_operations, place_value, rounding_estimating, whole_add_subtract, whole_multiply_divide) with difficulty tags; other outcomes not built | no (content) |
| 17 | Lessons for every activity that Door runner offers (needed for needs-teaching; today 13 Year 7 maths lessons exist, `docs/queue/LEARN-lessons.md`) | NOT BUILT; Outcome 1 activities need a check | no (content) |
| 18 | Qualification: yaml rows `testing` to `qualified` after checks and the owner's yes; in-game topic list and "Next game" follow the state | DECIDED, not built (Dart part) | yes |
| 19 | Update SPEC after each build step (CLAUDE.md rule) and the game's `how to play` text if wording changes | ongoing | no |

Rule (owner, 19 Dec 2026): Players never see Strand or Outcome: no achievements, labels or screens mention them; "Outcome 1" below is internal content wording only. The game does not use outcomes or strands: Auto select follows activity order. Achievements First Steps, Level Up, Activity Master and Streak approved (owner, 19 Dec 2026).

## Order of work
1. Content first, in parallel with code: finish Outcome 1 (check 20 per difficulty per activity at CS1, A1 answers, 4 options) and stage the other outcomes as needed for the first activities. The game is not publishable before 20 per difficulty exist.
2. Engine foundations (items 3, 4): profile, constraint tables, declarations, pool report; Door runner declares mcq CS1 (dart plan steps 1 to 4, 7).
3. Orientation (item 6) and the 4-door re-measure (item 7): small, self-contained.
4. Difficulty, picker, pass rule, saved progress (items 8, 11): pure-Dart engine with VM tests first.
5. Play modes and needs-teaching (items 9, 10) in the web shell; lessons offer.
6. Player switch and `GameHost` players (items 12, 13): web shell, then `GameHost`.
7. Two players one after another and removal of the race (items 14, 15): last, because it needs 4, 8, 12 and 13.
8. Qualification (item 18): measure, owner's yes, set `qualified`, release order of `dart-plan-limits.md` step 10 (game-factory first, then the pins, then deploy and live check).

Dependencies: two players needs the player switch, the difficulty engine and the activity selection; needs-teaching needs lessons; qualifying needs content.

## Tests and browser checks after the build
- Pure-Dart and widget tests: one named test per acceptance line in SPEC (orientation edges, declaration at the smallest and largest item, pass rule window, auto select order, lower-of-two difficulty, guest not saved, tie "A draw!", Play again swap, the old race IDs gone). `flutter analyze`, `dart format --set-exit-if-changed .`, `flutter test` in `game_core`, `games/door_runner`; `scripts/ad_safety_check.sh`.
- Browser (Playwright Chromium) at 390x844, 844x390, 1280x720, 1024x768: play a full round in one player at each difficulty; at 844x390 the message shows, the round pauses and resumes after turning back with score kept; no page scroll (`scrollHeight <= innerHeight`); two-player flow at 390x844 with touch: Who's playing, Pass the device, results, Play again; Auto select hides "2 players"; a guest leaves no trace in browser storage; two named players keep separate progress; look at every screenshot.
- Real items: 3 and 4 doors with the longest allowed answers (5 chars, 6 digits) and a 150-character question.
- Off-device (owner): feel and speed, touch swipe, background pause, read aloud, phone turning on a real phone.

## Open questions for the owner (listed, not decided; 1 remains)
1. ANSWERED (owner, 19 Dec 2026): named players' answers count for their own progress, a guest's for nothing. Confirm with owner: a named player on a higher difficulty is credited only for the lower difficulty actually played and does not complete a higher one.
2. ANSWERED (owner, 19 Dec 2026): doors passed only decide the winner (tie is "A draw!"). Later: break a tie by fewer hearts lost? (default draw).
3. ANSWERED (owner, 19 Dec 2026): each named player earns stars as in a normal round by their own answers; a guest earns nothing; no extra reward for the winner.
4. ANSWERED (owner, 19 Dec 2026): "Start fresh. This game is not published." No conversion of old rung progress or old "I know this" marks; everyone starts fresh under the new system, and no one's progress is lost because the game is not published. Implementation note: the new progress store uses a new key and version, so the old saved state (`amc.state`) is ignored, not migrated.
5. ANSWERED (owner, 19 Dec 2026): "Answers already given count, no winner." If a two-player round is left midway, the answers already given count for named players (their own pass rule, stars and progress as in a normal round) and for nothing for a guest; there is no winner and no results comparison.
6. ANSWERED (owner, 19 Dec 2026): "It starts by itself after a short 'Next up' screen with a few seconds to stop." In Auto select, when an activity's difficulty is completed the game shows a short "Next up" screen (the next activity's name and difficulty, achievements earned) and starts the next one by itself after a few seconds, with a visible countdown and a Stop button (and Esc and the keyboard) to pause or leave. Confirm with owner: 5 seconds; the countdown is also announced to screen readers; reduce-motion safe; no extra tap needed; the countdown pauses if the window loses focus. In a chosen-activity mode there is no auto-advance: the player stays in that activity (a "Keep going" button is offered, never automatic).
7. ANSWERED (owner, 19 Dec 2026): the four achievements First Steps, Level Up, Activity Master, Streak are approved.
8. ANSWERED (owner, 19 Dec 2026): "I know this - This is just a tick when the student does not want to attempt. Marked and shown differently in progress." "I know this" is a plain tick the student uses when they do not want to attempt an activity; no questions are asked. It is NOT Completed: the activity is marked "Skipped" (name to confirm; the control keeps the owner's wording "I know this") and is shown differently from Completed and Struggling in progress, the dropdown and My stars, with its own colour, word and icon (proposed, confirm with owner: grey-blue with a tick-circle icon). It gives no stars and no achievements and does not count as passing any difficulty. It can be undone at any time (untick), and the student can still play the activity later, which then updates progress normally. Proposed, confirm with owner: Auto select skips ticked activities for good until unticked (default), or includes them again in the next circle if the owner wants.
9. Who writes the missing lessons and in what order (progression-design Q18)?

Also answered (owner, 19 Dec 2026): status colours for activities (progression-design 4e); the colours themselves (green, amber, teal, grey) and the status line showing the difficulty are to confirm. The open count is now 1 (who writes the lessons and in what order).

Answered so far (owner, 19 Dec 2026): counting of named players' answers, winner by doors passed, stars as a normal round, player tags, and the switch: the player switch is a small chip in the top bar showing the current player's avatar and tag (for example gamer482); tapping it opens a list of the players on the device with Add player and Remove (and the Guest entry in two-player mode). Every new player starts with a random avatar and can change it by choosing from a set of avatars. Avatars are non-living designs only (robots, shapes, objects, planets; the no-living-beings rule), good-looking for teenagers. The avatar replaces the shape-and-colour marker idea; confirm with owner: keep a colour ring or shape badge as an accessibility cue. The first avatar set is being created by another agent: `docs/queue/avatars.md` (being created).
