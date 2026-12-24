# Progression design: how players move through activities (owner, 19 Dec 2026)

UPDATE 24 Dec 2026 5:25 pm AEDT (owner: show how many topics are completed at which difficulty; "My stars is good place. Do it"): BUILT (games-web 223051d). My stars (`/trail.html`) opens with a "Progress by difficulty" panel: Easy, Medium, Hard, each with a bar and "N of all topics of the chosen year". Counts real passes in `amc.auto` (all games together), like the medals on the game pages; passing Hard alone does not add to Easy or Medium. Code: `difficultyCounts` in `site/progress.js`.

UPDATE 21 Dec 2026 7:10 pm AEDT (owner: "Stars: should passing Easy, Medium and Hard light the topic star, with I know this shown as a separate Skipped tick? Go ahead"): BUILT AND LIVE in games-web (fd685d2). The topic star (status known, shown "Completed", green) lights when every difficulty the game offers is settled and at least one is passed (`activityMastered` in web_progress_view.dart; stars already earned at hard light on load). "I know this" is a plain tick: status skipped ("Skipped", grey-blue tick), no questions, no star, no achievement, left out of Auto select and the next-topic plan until unticked; a completed topic has no tick. The 5-question check and the "Proved it" achievement are gone. My stars page shows Completed and Skipped.

Status: DESIGN WRITTEN 19 Dec 2026 (AEDT), awaiting owner review. No code, content or app changed. Items marked "proposed, owner to confirm" are the agent's suggestions, not decisions.

Owner's words (19 Dec 2026): "The way the questions should be asked is randomize the questions, ask the easy ones first, have as many easy questions then gradually increase difficulty, if 80% score in consecutive 10 questions, then that activity (topic) is completed. Easier [difficulty] gets completed before moving to tougher [difficulties]. So each [difficulty] should have at least 20 questions. The user just keeps playing through and through, the game picks the next questions, moves to next topic, next, next, in the way shows achievements, etc won and keeps going."

Naming (owner, 19 Dec 2026): the word is **difficulty**, never "level" or "rung" in new code and wording. The three values are **easy**, **medium** and **hard** (owner: "difficult easy, medium, hard"). The topic is called an **Activity**. Every question is tagged with exactly one difficulty. Old code and docs that say "rung" stay until rewritten.

RULE (owner, 19 Dec 2026): Players never see Strand or Outcome: no achievements, labels or screens mention them. Players only ever see Activity names, difficulty (easy, medium, hard) and achievements about difficulty, activity and streaks. Outcome and strand are internal ordering and editor data only; Outcome and strand are not used by the game at all (editor and organising data only). Auto select orders activities by ACTIVITY ORDER (owner, 19 Dec 2026: "Auto select still uses the outcome order - Activity order that we agreed should be used.. Not outcome order"): the single Order column (position of activities) in `game-content/docs/hierarchy/year-7.md` and, once built, the key order of topics.yaml for the year.

## 1. The model

- Each Activity has three difficulties: easy, medium, hard.
- A player starts at easy. Questions inside the current difficulty come in random order.
- PASS RULE (CONFIRMED by the owner, 19 Dec 2026: "at least 8 correct in any 10 questions in a row"): a difficulty is complete when at least 8 of any 10 consecutive answers are correct (a sliding window), and at least 10 questions have been answered in it. The window runs over the answers in that difficulty only. The wording "8 right in a row" was considered and dropped.
- Medium opens when easy is complete; hard opens when medium is complete. Completed difficulties stay completed (see no demotion, section 3).
- The Activity is complete when all three difficulties are complete.
- Within an Activity the player never sees a medium question before easy is complete, and never a hard one before medium is complete.

## 2. The 20-question rule

- Each difficulty of an Activity needs at least 20 questions for a game to offer it. This extends the existing activity depth rule (`docs/FORMAT-CONSTRAINTS.md` section 8, `minPool` 20; `docs/queue/game-qualification.md`).
- The count is of questions that fit the game: its declared types and constraint set (CS1, CS2, CS3), counted per difficulty. Questions the game rejects still play in other games and in Study.
- A game that has fewer than 20 qualifying questions in a difficulty does not offer that difficulty for that Activity. If it has fewer than 20 in easy it does not offer the Activity at all (easy is the start). A game is Qualified only when every Activity it lists has at least 20 in each difficulty it offers.
- This replaces: the three rungs per skill (`skills.yaml` items 1 to 6, 7 to 13, 14 to 20, today picked by item position) and the trail minimum of 4 (`minRoundItems = 4` in `game_core/lib/engine/content/trail.dart`; open question 4 in `docs/queue/dart-plan-limits.md`). The difficulty tag on the question replaces position.
- Content needed: at CS1 (the tightest set, so the safest to count), at least 20 per type per difficulty, which is 60 per type per Activity. A game that plays two types needs 20 per difficulty for each type it plays, or for the pool it draws from (open question 2).

## 3. Safeguards (proposed, owner to confirm)

1. Option count (ANSWERED, owner, 19 Dec 2026: "Preferably 4 else 3 else 2 (2 only in dire situations like true or false)"): multiple-choice items have 4 options; 3 only when 4 sensible options do not exist; 2 only in exceptional cases such as true/false. Content rule: the writer aims for 4 options on every multiple-choice item. Constraint note: a game's declared option range (for example Door runner 2 to 4 options in `docs/queue/dart-plan-limits.md`) is a capacity limit, not the writing target. Guessing risk: with 4 options, 8 of 10 by guessing is far below 1 in 1,000; for the genuinely 2-option items (true/false) it stays about 1 time in 18 (binomial, p = 0.5). ANSWERED (owner, 19 Dec 2026: "For true or false also, they are just questions as any other. So 8/10"): true/false items are ordinary questions; the pass rule stays at least 8 correct in any 10 consecutive for every question type, with no special rule and no extra pass mark. A "cannot pass alone" / 9 of 10 rule was considered and dropped. Number, word, fill-the-gap and series items are not guessable this way.
2. No repeats within 10 questions; when every question in the difficulty has been seen, reshuffle and start a new cycle (never the same one twice in a row).
3. Help after 3 misses in a row: the game offers the Activity's lesson (Learn). It is an offer, not forced, and not a demotion.
4. No demotion: a completed difficulty stays completed; the window only ever moves forward.
5. "I know this": ANSWERED (owner, 19 Dec 2026): "I know this - This is just a tick when the student does not want to attempt. Marked and shown differently in progress." "I know this" is a plain tick the student uses when they do not want to attempt an activity; no questions are asked. It is NOT Completed: the activity is marked "Skipped" (name to confirm; the control keeps the owner's wording "I know this") and is shown differently from Completed and Struggling in progress, the dropdown and My stars, with its own colour, word and icon (proposed, confirm with owner: grey-blue with a tick-circle icon). It gives no stars and no achievements and does not count as passing any difficulty. It can be undone at any time (untick), and the student can still play the activity later, which then updates progress normally. Proposed, confirm with owner: Auto select skips ticked activities for good until unticked (default), or includes them again in the next circle if the owner wants.

## 4. Continuous play

- The player just plays. The game picks the next question from the current difficulty; there is no menu between questions and no topic picker needed after the first choice.
- When an Activity is complete the game moves on to the next Activity in activity order (`game-content/docs/hierarchy/year-7.md`: the single Order column; later the key order of topics.yaml for the year), then the next, and so on. The "Keep going" flow: after each completion a short celebration with one big "Keep going" button; the next Activity starts with one tap (or a few seconds after, if the player does nothing; to be settled). A small "Choose something else" stays available.
- The player can still pick any Activity or skip (the web is open: owner, 2026-11-15). The picker is a fallback, not the main path.
- Achievements: shown when earned, in the flow, and listed in My stars. APPROVED (owner, 19 Dec 2026, "Yes, approve these four names"): First Steps, Level Up, Activity Master, Streak. Other names below stay proposals. All have no living beings and no curriculum wording; none is about an outcome or strand (owner, 19 Dec 2026: "Outcome Conqueror - This is not needed.. Remember the user does not see the outcome level anything."):
  - Difficulty done: "Warm-up done" (easy), "Getting sharp" (medium), "Top form" (hard).
  - Activity done: "Star lit" (one Activity complete; matches the My stars star).
  - Streaks: "Ten in a row" (10 correct in a row), "Twenty in a row", "Three days running" (play on 3 days; browser only).
  - Volume: "100 answered", "500 answered".
- All progress stays in the browser (local storage), as today (`docs/decisions/web.md`: progress is saved in the browser only, never sent). The privacy text already covers it.

Next up (continuous play, answers question 7): "It starts by itself after a short 'Next up' screen with a few seconds to stop." In Auto select, when an activity's difficulty is completed the game shows a short "Next up" screen (the next activity's name and difficulty, achievements earned) and starts the next one by itself after a few seconds, with a visible countdown and a Stop button (and Esc and the keyboard) to pause or leave. Confirm with owner: 5 seconds; the countdown is also announced to screen readers; reduce-motion safe; no extra tap needed; the countdown pauses if the window loses focus. In a chosen-activity mode there is no auto-advance: the player stays in that activity (a "Keep going" button is offered, never automatic).

## 4a. Play modes (owner, 19 Dec 2026)

Owner's words: "If there is a specific topic selected then focus questions on that moving through topics easy to hard. If the Auto select mode is selected (first item), then push forward to next topics, all easy first, then circle through higher difficulty."

1. **Activity selected.** Every question comes from that activity: easy first, then medium, then hard, with the pass rule of section 1. When the activity is complete the game offers "Keep going" to the next activity (section 4).
2. **Auto select** (the first entry in the activity dropdown). The game moves forward through the activities in activity order (`game-content/docs/hierarchy/year-7.md`, the Order column), asking easy questions in each. When the easy difficulty of the activities is done it circles back through them at medium, then again at hard.

ANSWERED (owner, 19 Dec 2026): "Autoselect can be selected anytime. Starts with first one not done at low difficulty level. User can select a topic or Autoselect. Circle runs all easy through all topics of the year, then circle back to medium all topics...... etc. As mentioned, ask in the level activity and level 20 questions, until the student gets 8 right in a row." Recorded as:
- (a) Auto select can be chosen at any time, and the player can switch between Auto select and a chosen activity at any time (this is how a player leaves it).
- (b) Auto select starts at the first activity not yet done, at the lowest difficulty (easy).
- (c) The circle covers ALL activities of the year (the whole year in activity order): all easy across the year, then all medium, then all hard.
- (d) Per visit: the game asks questions from the current activity and difficulty (its 20 or more questions, random order) until the pass rule of section 1 is met (8 of any 10 consecutive), then that difficulty is complete and the game moves on.

Still to confirm with owner (agent's reading):
- In Auto select, a pass (8 of 10 consecutive) completes that activity's easy difficulty and the game moves to the next activity; the round-robin then repeats at medium and at hard.
- An activity whose game has fewer than 20 qualifying questions in a difficulty is skipped for that difficulty (section 2).
- Progress is shared between the two modes (same saved state): a difficulty completed in one counts in the other.
- Achievements fire in both modes.

## 4b. Needs teaching (owner, 19 Dec 2026)

ANSWERED (owner, 19 Dec 2026): "The topics that the student attempts but cannot clear are marked so that he can be taught". An activity the student attempts but does not clear (does not meet the pass rule) is marked "needs teaching" in the saved progress, so the student can be taught it with the activity's lesson (the Read-the-lesson control already exists in the web shell).

Proposed details, confirm with owner:
- Attempted but not cleared: at least 10 answered in a difficulty without passing, or the student leaves the activity (or switches to another) without passing after at least 10 answered.
- Where the mark shows: a "Learn this" mark on the activity in the dropdown and in My stars, and a short list "Needs teaching" (in My stars).
- Auto select offers the lesson first when it lands on a marked activity (an offer the student can skip).
- The mark clears when that difficulty is passed, not before (reading the lesson alone does not clear it).
- Activities with no lesson yet (the new ones) cannot offer teaching until a lesson exists: they are marked, but "Learn this" is hidden. Content dependency: lessons for the new activities (today only 13 Year 7 maths lessons exist).

## 4c. Players on a device (owner, 19 Dec 2026)

Several players can share one browser, each with own progress (local only, no accounts). Player tags (owner, 19 Dec 2026): the web asks for no names. Each player on a device is an automatically generated tag "gamer" plus a random number (for example gamer482); the Guest entry stays "Guest"; nothing personal is stored. Proposals, confirm with owner: three digits, unique on the device (re-draw on a clash), the player cannot type a name, a player is created with one tap ("Add player"), a shape and colour marker is shown with the tag (screen reader and colour-blind clarity), players can be removed on the device. ANSWERED (owner, 19 Dec 2026): the player switch is a small chip in the top bar showing the current player's avatar and tag (for example gamer482); tapping it opens a list of the players on the device with Add player and Remove (and the Guest entry in two-player mode). Every new player starts with a random avatar and can change it by choosing from a set of avatars. Avatars are non-living designs only (robots, shapes, objects, planets; the no-living-beings rule), good-looking for teenagers. The avatar replaces the shape-and-colour marker idea; confirm with owner: keep a colour ring or shape badge as an accessibility cue. The first avatar set is being created by another agent: `docs/queue/avatars.md` (being created).

## 4d. Two-player rounds and the pass rule

ANSWERED (owner, 19 Dec 2026): in a two-player round a named player's answers count toward their own pass rule (at least 8 correct in any 10 consecutive) and their own progress; a guest's answers count for nothing and nothing about a guest is saved. Both play the same questions at the lower of the two difficulties, so a named player on a higher difficulty is credited for the lower difficulty's questions only (proposal, confirm with owner: their answers count only toward the difficulty actually played; they do not complete a higher difficulty).

Winner of a two-player round: ANSWERED (owner, 19 Dec 2026): in a two-player round the winner is the player with more doors passed (right answers); hearts, streak bonus and time do not decide it; equal doors passed is "A draw!". The on-screen game score and streak still show during a run but do not decide the winner; the results screen shows each player's doors passed. Open for later (default draw): should a tie be broken by fewer hearts lost?

Stars in a two-player round: ANSWERED (owner, 19 Dec 2026): in a two-player round each named player earns stars exactly as in a normal round, by their own answers; a guest earns nothing and nothing about a guest is saved; the winner gets no extra reward.

## 4e. Status colours (owner, 19 Dec 2026)

DECIDED (owner, 19 Dec 2026): "'I know this': Completed and struggling different colors." Each activity in the dropdown shows a status with its own colour: New, Practising, Completed (reached only when all three difficulties are passed), Skipped (the "I know this" tick, see below) and Struggling (a different colour; this is the needs-teaching mark: attempted but not cleared). Colour is never the only cue: each status also has its word and an icon. Confirm with owner: Completed green, Struggling amber, Practising the current teal, New grey; while practising the status line also says which difficulty (easy, medium, hard) the player is on. "I know this": ANSWERED (owner, 19 Dec 2026): "I know this - This is just a tick when the student does not want to attempt. Marked and shown differently in progress." "I know this" is a plain tick the student uses when they do not want to attempt an activity; no questions are asked. It is NOT Completed: the activity is marked "Skipped" (name to confirm; the control keeps the owner's wording "I know this") and is shown differently from Completed and Struggling in progress, the dropdown and My stars, with its own colour, word and icon (proposed, confirm with owner: grey-blue with a tick-circle icon). It gives no stars and no achievements and does not count as passing any difficulty. It can be undone at any time (untick), and the student can still play the activity later, which then updates progress normally. Proposed, confirm with owner: Auto select skips ticked activities for good until unticked (default), or includes them again in the next circle if the owner wants. For readers: a "rung" was the old three-step ladder per activity (questions 1 to 6, 7 to 13, 14 to 20 by position in `skills.yaml`), replaced by the three difficulties.

Leaving a two-player round midway: "Answers already given count, no winner." If a two-player round is left midway, the answers already given count for named players (their own pass rule, stars and progress as in a normal round) and for nothing for a guest; there is no winner and no results comparison.

## 5. What it needs

- Content (`game-content`): lessons for every activity that lacks one (needed for needs-teaching); mcq items written with 4 options (3 or 2 only as section 3 allows); a `difficulty` field on every question (easy, medium or hard); at least 20 per type per difficulty at CS1, 60 per type per Activity; every existing question to be tagged once (it replaces the position-based rungs). The validator reports an Activity/type with fewer than 20 in any difficulty.
- Engine (`game-factory/game_core`; Flutter needed, so a later session): the question picker (random, difficulty-gated, no-repeat window), the pass rule (sliding window 8 of 10), progress save (per Activity per difficulty: window of last answers, completed flag, completed date), achievements. It replaces the rung logic in `trail.dart` and relates to `mastery.dart` (states locked, unseen, practising, secure, mastered) and `progress.dart`; the states are to be mapped or simplified. Tests: pure Dart, on the VM.
- Web shell (`games-web`, Flutter, later): "Keep going" flow, achievement toasts, My stars showing difficulty progress. Read only for this design: today progress lives in browser keys `amc.state`, `amc.proved`, `amc.best.<gameId>`, `amc.coins` (`web_progress_view.dart`).
- Editor (`content-editor/`): a difficulty badge on each item and counts per difficulty per type per Activity, red under 20.
- Catalog and qualification: `registry/qualification.yaml` and `scripts/qualification.py` count qualifying questions per difficulty; `make_catalog.py` hides a difficulty or Activity that falls short; the pool report shows it.

## 6. Open questions for the owner

1. ANSWERED (owner, 19 Dec 2026): "Start fresh. This game is not published." No conversion of old rung progress or old "I know this" marks; everyone starts fresh under the new system, and no one's progress is lost because the game is not published. Implementation note: the new progress store uses a new key and version, so the old saved state (`amc.state`) is ignored, not migrated.
2. How many types does a mixed-type game pick from: all types it declares, mixed at random, or one type per round? Does the 20 count apply per type or to the whole pool?
3. Is the 8 of 10 window per game, or per Activity across all games (so a child can switch games and keep one running score)?
4. Does a wrong streak (3 misses) trigger the lesson offer, and is it only an offer?
5. ANSWERED (owner, 19 Dec 2026): aim for 4 options, 3 if 4 do not exist, 2 only for true/false and similar (section 3, point 1).
6. ANSWERED (owner, 19 Dec 2026): "I know this - This is just a tick when the student does not want to attempt. Marked and shown differently in progress." "I know this" is a plain tick the student uses when they do not want to attempt an activity; no questions are asked. It is NOT Completed: the activity is marked "Skipped" (name to confirm; the control keeps the owner's wording "I know this") and is shown differently from Completed and Struggling in progress, the dropdown and My stars, with its own colour, word and icon (proposed, confirm with owner: grey-blue with a tick-circle icon). It gives no stars and no achievements and does not count as passing any difficulty. It can be undone at any time (untick), and the student can still play the activity later, which then updates progress normally. Proposed, confirm with owner: Auto select skips ticked activities for good until unticked (default), or includes them again in the next circle if the owner wants.
7. ANSWERED (owner, 19 Dec 2026): "It starts by itself after a short 'Next up' screen with a few seconds to stop." In Auto select, when an activity's difficulty is completed the game shows a short "Next up" screen (the next activity's name and difficulty, achievements earned) and starts the next one by itself after a few seconds, with a visible countdown and a Stop button (and Esc and the keyboard) to pause or leave. Confirm with owner: 5 seconds; the countdown is also announced to screen readers; reduce-motion safe; no extra tap needed; the countdown pauses if the window loses focus. In a chosen-activity mode there is no auto-advance: the player stays in that activity (a "Keep going" button is offered, never automatic).
8. Daily goals (for example "answer 20 today"): wanted or not?
9. Achievement names in section 4: approved or changed? Any wanted for English?
10. Existing questions with no clear difficulty: who tags them (an agent pass, then the owner reviews a sample)?
11. ANSWERED (owner, 19 Dec 2026): Auto select starts at the first activity not yet done, at easy.
12. ANSWERED (owner, 19 Dec 2026): the player can switch between Auto select and a chosen activity at any time.
13. ANSWERED (owner, 19 Dec 2026): the circle covers every activity of the year (all easy, then all medium, then all hard).
14. ANSWERED (owner, 19 Dec 2026): per visit, questions continue until the pass rule is met (no cap), subject to question 15.
15. ANSWERED (owner, 19 Dec 2026): the pass rule is at least 8 correct in any 10 consecutive questions.
16. ANSWERED (owner, 19 Dec 2026, see section 4b): activities not cleared are marked needs teaching. Earlier question: with no cap, a student who keeps missing may stay on one activity for a long time. Should the lesson offer (3 misses) and an optional "skip for now" cover this?
17. NEW: confirm the details of section 4b: when an activity counts as attempted-not-cleared (10 answered, or leaving), where the mark shows, lesson offered first by Auto select, mark clears only on a pass.
18. NEW: lessons for the new activities: who writes them, and in what order (activity order, or the activities most often marked)?
19. ANSWERED (owner, 19 Dec 2026): true/false items use the same 8 of 10 rule as every other question; no special rule.

## Cleared harder difficulty settles the lower ones (owner, 21 Dec 2026, 6:45 pm AEDT)
"If higher difficulty is cleared, the lower difficulty greys out as it is not needed anymore." A difficulty below a completed one counts as settled for Auto select and is shown grey; this answers open point 3 of the hand-off (no warm-up on a lower level the student already cleared). The rule "easier is completed before tougher" still holds in Auto select with the selector on Auto; a cleared harder difficulty can only come first when the student fixed it.
