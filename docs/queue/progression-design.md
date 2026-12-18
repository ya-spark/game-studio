# Progression design: how players move through activities (owner, 19 Dec 2026)

Status: DESIGN WRITTEN 19 Dec 2026 (AEDT), awaiting owner review. No code, content or app changed. Items marked "proposed, owner to confirm" are the agent's suggestions, not decisions.

Owner's words (19 Dec 2026): "The way the questions should be asked is randomize the questions, ask the easy ones first, have as many easy questions then gradually increase difficulty, if 80% score in consecutive 10 questions, then that activity (topic) is completed. Easier [difficulty] gets completed before moving to tougher [difficulties]. So each [difficulty] should have at least 20 questions. The user just keeps playing through and through, the game picks the next questions, moves to next topic, next, next, in the way shows achievements, etc won and keeps going."

Naming (owner, 19 Dec 2026): the word is **difficulty**, never "level" or "rung" in new code and wording. The three values are **easy**, **medium** and **hard** (owner: "difficult easy, medium, hard"). The topic is called an **Activity**. Every question is tagged with exactly one difficulty. Old code and docs that say "rung" stay until rewritten.

## 1. The model

- Each Activity has three difficulties: easy, medium, hard.
- A player starts at easy. Questions inside the current difficulty come in random order.
- PASS RULE, PENDING CONFIRMATION (two wordings, keep both until the owner picks). (A) Owner's first words, 19 Dec 2026: a difficulty is complete when at least 8 of any 10 consecutive answers are correct (a sliding window), with at least 10 answered; the window runs over the answers in that difficulty only. (B) Owner's later words, 19 Dec 2026: "ask in the level activity and level 20 questions, until the student gets 8 right in a row": a difficulty is complete at the first run of 8 correct answers in a row (a wrong answer resets the run to 0). Owner wrote 8 right in a row on 19 Dec; earlier rule 8 of 10; CONFIRM which. (B) is stricter. Under (B) the "at least 10 answered" clause is not needed (8 in a row already means at least 8 answered) and the sliding window is replaced by a run counter.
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

1. Two-option items: under rule (A) a 2-option guess passes 8 of 10 about 1 time in 18 (binomial, p = 0.5). Either require 3 or more options in multiple choice for completion, or raise the pass to 9 of 10 for 2-option items (guess pass about 1 in 100). Under rule (B) the concern is small: 8 in a row by pure guessing is 1 in 256 with 2 options and about 1 in 65,000 with 4 options, so this safeguard can be dropped if (B) is confirmed. Number, word, fill-the-gap and series items are not guessable this way.
2. No repeats within 10 questions; when every question in the difficulty has been seen, reshuffle and start a new cycle (never the same one twice in a row).
3. Help after 3 misses in a row: the game offers the Activity's lesson (Learn). It is an offer, not forced, and not a demotion.
4. No demotion: a completed difficulty stays completed; the window only ever moves forward.
5. The existing "I know this" button (5-question check, 4 right) becomes a short top-difficulty test: pass it and the Activity is marked complete by check, shown as such; fail it and play continues where it was. Exact length and pass mark to be settled (open question 6).

## 4. Continuous play

- The player just plays. The game picks the next question from the current difficulty; there is no menu between questions and no topic picker needed after the first choice.
- When an Activity is complete the game moves on to the next Activity in outcome order (`game-content/docs/hierarchy/year-7.md`: the Order column, Subject then Year then Outcome then Activity), then the next, and so on. The "Keep going" flow: after each completion a short celebration with one big "Keep going" button; the next Activity starts with one tap (or a few seconds after, if the player does nothing; to be settled). A small "Choose something else" stays available.
- The player can still pick any Activity or skip (the web is open: owner, 2026-11-15). The picker is a fallback, not the main path.
- Achievements: shown when earned, in the flow, and listed in My stars. Names are proposals, with no living beings and no curriculum wording:
  - Difficulty done: "Warm-up done" (easy), "Getting sharp" (medium), "Top form" (hard).
  - Activity done: "Star lit" (one Activity complete; matches the My stars star).
  - Outcome done: "Constellation" (every Activity of an Outcome complete).
  - Streaks: "Ten in a row" (10 correct in a row), "Twenty in a row", "Three days running" (play on 3 days; browser only).
  - Volume: "100 answered", "500 answered".
- All progress stays in the browser (local storage), as today (`docs/decisions/web.md`: progress is saved in the browser only, never sent). The privacy text already covers it.

## 4a. Play modes (owner, 19 Dec 2026)

Owner's words: "If there is a specific topic selected then focus questions on that moving through topics easy to hard. If the Auto select mode is selected (first item), then push forward to next topics, all easy first, then circle through higher difficulty."

1. **Activity selected.** Every question comes from that activity: easy first, then medium, then hard, with the pass rule of section 1. When the activity is complete the game offers "Keep going" to the next activity (section 4).
2. **Auto select** (the first entry in the activity dropdown). The game moves forward through the activities in outcome order (`game-content/docs/hierarchy/year-7.md`), asking easy questions in each. When the easy difficulty of the activities is done it circles back through them at medium, then again at hard.

ANSWERED (owner, 19 Dec 2026): "Autoselect can be selected anytime. Starts with first one not done at low difficulty level. User can select a topic or Autoselect. Circle runs all easy through all topics of the year, then circle back to medium all topics...... etc. As mentioned, ask in the level activity and level 20 questions, until the student gets 8 right in a row." Recorded as:
- (a) Auto select can be chosen at any time, and the player can switch between Auto select and a chosen activity at any time (this is how a player leaves it).
- (b) Auto select starts at the first activity not yet done, at the lowest difficulty (easy).
- (c) The circle covers ALL activities of the year (not per outcome): all easy across the year, then all medium, then all hard.
- (d) Per visit: the game asks questions from the current activity and difficulty (its 20 or more questions, random order) until the student gets 8 right in a row (see the pass rule, pending confirmation), then that difficulty is complete and the game moves on.

Still to confirm with owner (agent's reading):
- In Auto select, a pass (8 of 10 consecutive) completes that activity's easy difficulty and the game moves to the next activity; the round-robin then repeats at medium and at hard.
- An activity whose game has fewer than 20 qualifying questions in a difficulty is skipped for that difficulty (section 2).
- Progress is shared between the two modes (same saved state): a difficulty completed in one counts in the other.
- Achievements fire in both modes.

## 5. What it needs

- Content (`game-content`): a `difficulty` field on every question (easy, medium or hard); at least 20 per type per difficulty at CS1, 60 per type per Activity; every existing question to be tagged once (it replaces the position-based rungs). The validator reports an Activity/type with fewer than 20 in any difficulty.
- Engine (`game-factory/game_core`; Flutter needed, so a later session): the question picker (random, difficulty-gated, no-repeat window), the pass rule (sliding window 8 of 10), progress save (per Activity per difficulty: window of last answers, completed flag, completed date), achievements. It replaces the rung logic in `trail.dart` and relates to `mastery.dart` (states locked, unseen, practising, secure, mastered) and `progress.dart`; the states are to be mapped or simplified. Tests: pure Dart, on the VM.
- Web shell (`games-web`, Flutter, later): "Keep going" flow, achievement toasts, My stars showing difficulty progress. Read only for this design: today progress lives in browser keys `amc.state`, `amc.proved`, `amc.best.<gameId>`, `amc.coins` (`web_progress_view.dart`).
- Editor (`content-editor/`): a difficulty badge on each item and counts per difficulty per type per Activity, red under 20.
- Catalog and qualification: `registry/qualification.yaml` and `scripts/qualification.py` count qualifying questions per difficulty; `make_catalog.py` hides a difficulty or Activity that falls short; the pool report shows it.

## 6. Open questions for the owner

1. Progress already saved under the old rungs and "I know this" marks (`amc.state`): keep as is, convert (known = Activity complete), or start fresh?
2. How many types does a mixed-type game pick from: all types it declares, mixed at random, or one type per round? Does the 20 count apply per type or to the whole pool?
3. Is the 8 of 10 window per game, or per Activity across all games (so a child can switch games and keep one running score)?
4. Does a wrong streak (3 misses) trigger the lesson offer, and is it only an offer?
5. Two-option items: require 3 or more options, or pass at 9 of 10 (section 3)?
6. The "I know this" top-difficulty test: how many questions, what pass mark, and does passing complete all three difficulties?
7. Should the next Activity start automatically after a few seconds, or only after a tap?
8. Daily goals (for example "answer 20 today"): wanted or not?
9. Achievement names in section 4: approved or changed? Any wanted for English?
10. Existing questions with no clear difficulty: who tags them (an agent pass, then the owner reviews a sample)?
11. ANSWERED (owner, 19 Dec 2026): Auto select starts at the first activity not yet done, at easy.
12. ANSWERED (owner, 19 Dec 2026): the player can switch between Auto select and a chosen activity at any time.
13. ANSWERED (owner, 19 Dec 2026): the circle covers every activity of the year (all easy, then all medium, then all hard).
14. ANSWERED (owner, 19 Dec 2026): per visit, questions continue until the pass rule is met (no cap), subject to question 15.
15. NEW: which pass rule: 8 right in a row (owner's later words) or 8 of any 10 consecutive (earlier words)? If "in a row", drop the "at least 10 answered" clause and the 2-option safeguard?
16. NEW: with no cap, a student who keeps missing may stay on one activity for a long time. Should the lesson offer (3 misses) and an optional "skip for now" cover this?
