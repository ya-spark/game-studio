# Dart plan: games declare their constraint sets in code (plan only, 19 Dec 2026)

Status (19 Dec 2026, AEDT): PLAN WRITTEN, nothing coded. Flutter and Dart are not available in this session, so no `.dart` file was changed. The code is done in a session that has Flutter. Owner decisions (19 Dec 2026): "Door runner will not be played in landscape.. It should throw an error to put the phone correctly. For other point write the Dart plan now." The other point is "write these declarations into the code".

Sources: `docs/FORMAT-CONSTRAINTS.md` (the standard), `docs/queue/game-limits-door-balloon.md` (measured limits), `docs/queue/game-qualification.md`, `game-factory/registry/qualification.yaml`, `game-factory/scripts/qualification.py`.

## 1. Goal and what exists today

Goal: each game states in code which question types it plays and at which constraint set (CS1 to CS3) for each type; the engine works out each item's profile and drops items that do not fit; a game is offered for a topic only when at least 20 items qualify (the activity depth rule); a pool report tells the qualification tool how many qualify.

What exists today (all paths under `game-factory/game_core/lib/engine/`):
- `content/format_limits.dart`: the item limits (`CommonLimits`, `McqLimits`, `SeriesLimits`, `PairsLimits`, `CategoryLimits`, `WordLimits`, `NumericLimits`, `ClozeLimits`), `ShortLimits` (prompt 150, mcq option 30, tile 24), `enum SizeClass { short, long }`, `textLength(String)` (counts code points), `extension ItemSize on ContentItem` with `sizeClass`, and `sizeClassOfJson(Map)`. This is the old "short / long" rule: short when prompt (or text or hint) is at most 150, every mcq option at most 30, every tile at most 24.
- `minigames/minigame.dart`: `enum SizeAccept { any, shortOnly }`; class `MiniGame` with `itemTypes`, `minPool` (default 4), `sizes`, `accepts` (a free `bool Function(PoolItem)`), and `canPlay(PoolItem)` = type in `itemTypes` AND (`sizes == any` OR item is short) AND `accepts`. `MiniGameRegistry.offers(...)` counts `canPlay` items for the child's subject and year and hides the game under `minPool`. Note: it counts per subject and year, not per topic.
- `minigames/quiz_session.dart`: `QuizSession.start(... types, accepts, minPool = 4, count = 10)` returns null when fewer than `minPool` match.
- `content/trail.dart`: `minRoundItems = 4`; the trail uses `min(game.minPool, minRoundItems)` (lines about 170 and 315), so a game with `minPool` 20 still counts as playable on a trail rung with 4 items. That stays as is (a rung is a few questions, not an activity); see risks.
- `content/pool_report.dart`: `PoolReport.of(packs, skills)` counts items per type, subject, year, topic and `SizeClass` only. No profile.
- Games: `games/door_runner/lib/src/door_runner_screen.dart` (`doorRunnerGameFor`: `itemTypes {mcq}`, `SizeAccept.shortOnly`, `minPool: 4`), `games/balloon_pop/lib/src/balloon_pop_screen.dart` (`balloonPopGameFor`: `{mcq, numeric}`, `shortOnly`, `minPool: 4`). Others use `accepts:` (judge_bot `isClaimable`, cloze_fix `clozeFixPlays`, word_grid `gridWordFromItem`, domino_chain `dominoPlayable`, shooter `shooterPlaysItem`) or `minPool` 1 to 4.
- Web host: `games-web/overlay/craft/lib/web_product/craft_shell.dart` (about lines 233 to 289: topic list per game uses `game.minPool`; the round uses `minPool: game.minPool`) and `list_minigames.dart` (writes `minPool` and per-year counts for the list page). These read `MiniGame`, so they pick up the new rule when `canPlay` and `minPool` change.
- Tools: `registry/qualification.yaml` (per game and type: `set`, `state`, `since`, `evidence`), `scripts/qualification.py` (`show`, `set`, `table`, `check`). It holds the declared sets as data too, so the code and the yaml must agree (step 7).

## 2. New types and code

New file `game-factory/game_core/lib/engine/content/item_profile.dart` (pure Dart), new file `game-factory/game_core/lib/engine/content/constraint_sets.dart` (const tables), and edits to `minigames/minigame.dart`, `pool_report.dart` and `quiz_session.dart`. Export from `game_core.dart`. Signatures below are text for the plan, not repo code.

### 2.1 Profile derivation (`item_profile.dart`)

```
enum AnswerSize { a1, a2, a3, a4 }       // longest answer text: <=5, 6-12, 13-30, >30
enum QuestionSize { q1, q2, q3 }         // prompt: <=40, 41-150, 151-300
enum ImageSize { i0, i1, i2, i3 }        // none, small icon, medium, large
enum ItemKind { single, multiPart }      // group is added when that format exists
enum ConstraintSet { cs1, cs2, cs3 }

class ItemProfile {
  final ItemType type;
  final ItemKind kind;
  final int parts;                // options, steps, pairs, items or gaps
  final int answerChars;          // longest answer-side text in code points
  final AnswerSize answer;        // from answerChars via the A1..A4 table
  final int questionChars;
  final QuestionSize question;
  final ImageSize image;
  final int unbrokenWidth;        // longest run with no plain space (no-break space U+00A0 does not break) in any never-wrap field
  final bool anyWraps;            // some answer field has a plain space
  final int? numberDigits;        // numeric: digits shown (whole 0..999 test)
  final bool wholeNumber0to999;   // numeric CS1 test
  ItemProfile.of(ContentItem item);   // the one derivation
  ConstraintSet? get lowestSet;       // lowest CS the item fits for its type, null if none (invalid for the standard)
  bool fits(SetLimits l);             // true when every measure is within l
}
extension ItemProfileOf on ContentItem { ItemProfile get profile => ItemProfile.of(this); }
```

Derivation rules (exact, from FORMAT-CONSTRAINTS sections 2 to 6):
- Answer-side text per type: mcq `options`; series `steps`; pairs both sides of each pair; category each item `text`; match both sides; numeric the shown answer string (`numericFromJson` in `content/numeric.dart`); word the word; cloze the accepted forms and the gap text. `answerChars` is the maximum `textLength(...)`.
- Question text: `prompt` (or `text` for cloze/word hint rules, as `sizeClassOfJson` already reads `prompt`, `text`, `hint`).
- Image: read from the item's image field. Pixel sizes are still undecided (section 10 of the standard), so version 1 sets `i0` when there is no image and `i2` when there is one with no size, and a table `ImageSizeRule` is the one place to change when thresholds are set. Door runner and Balloon pop need I0 only, so this works for them now.
- Unbroken width: split every never-wrap answer field on plain spaces (U+0020) only; the longest piece counts. `2 x 3 x 5` (plain spaces) is 1 char pieces; the same expression with U+00A0 is one run of 9.
- Keep `sizeClass` and `sizeClassOfJson` until every game declares sets, then delete them (step 9).

### 2.2 Constraint sets as data (`constraint_sets.dart`)

```
class SetLimits {
  const SetLimits({required this.answerMax, required this.questionMax,
      required this.imageMax, this.unbrokenMax, this.wraps = false,
      this.partsMin, this.partsMax, this.tileMax, this.wholeNumber0to999 = false,
      this.lettersMax, this.gapsMax, this.textMax});
  final AnswerSize answerMax; final QuestionSize questionMax; final ImageSize imageMax;
  final int? unbrokenMax;      // never-wrap width; null = wraps allowed, no limit
  final bool wraps;
  final int? partsMin, partsMax;
  final int? tileMax;          // 24 for CS2 of series, category
  ...
}
abstract final class ConstraintSets {
  static const Map<ItemType, Map<ConstraintSet, SetLimits>> table = { ... };
  static SetLimits of(ItemType t, ConstraintSet s);
}
```

The table is a const copy of FORMAT-CONSTRAINTS section 7, one row per type (mcq, series, pairs, match, category, numeric, word, cloze) and three sets. Values (starting values, as in the standard):
- mcq: CS1 A1, Q2, I0, 2 to 4 options, unbroken 5, no wrap; CS2 A3, Q2, up to I2, wraps; CS3 A4, Q3, up to I3, wraps.
- series: CS1 A1, Q2, I0; CS2 A3 (tiles 24), Q2, I1; CS3 A4, Q3, I3. Steps 3 to 8 in all.
- pairs: CS1 A2, Q1, I1; CS2 A3, Q2, I1; CS3 A4, Q3, I3. 3 to 6 pairs.
- match: CS1 A2, Q1, I0; CS2 A3, Q2, I1; CS3 A4, Q3, I3. Parts as in section 1.
- category: CS1 A2, Q1, I0; CS2 A3 (tiles 24), Q2, I1; CS3 A4, Q3, I3.
- numeric: CS1 whole number 0 to 999 (shown up to 5 chars), Q2, I0; CS2 up to 8 digits and 3 decimals, Q2, I1; CS3 same, Q3, I3.
- word: CS1 3 to 10 letters, hint Q1; CS2 3 to 14, hint Q2; CS3 3 to 14, hint Q2, I3.
- cloze: CS1 1 gap, text 100; CS2 1 to 2 gaps, text 150; CS3 1 to 3 gaps, text 200.
`ItemProfile.lowestSet` walks CS1, CS2, CS3 and returns the first the item fits. "An item that fits CS1 also fits CS2 and CS3" holds because each field's limits grow with the set; a test checks it (section 5).

### 2.3 Per-game declaration API (extends `SizeAccept`, then replaces it)

In `minigames/minigame.dart`:
```
/// One line of a game's declaration: a type at a constraint set, with optional tighter parts.
class TypeDeclaration {
  const TypeDeclaration(this.type, this.set, {this.partsMin, this.partsMax,
      this.unbrokenMax, this.extra});
  final ItemType type;
  final ConstraintSet set;
  final int? partsMin, partsMax;      // for a game narrower than the set (Door runner mcq 2 to 4)
  final int? unbrokenMax;             // a game narrower than the set (Door runner and Balloon pop: 5 or 6)
  final bool Function(ContentItem item)? extra;   // a rule beyond the set (Bridge builder: whole 0..999 is numeric CS1 already)
  SetLimits get limits;               // set limits with the game's own narrowing applied (never wider)
  bool accepts(ItemProfile p);
}
```
`MiniGame` gains `final List<TypeDeclaration> declares;` (default empty). Rules:
- `itemTypes` becomes a getter: `{for (d in declares) d.type}` when `declares` is not empty, else the constructor's `itemTypes` (so undeclared games keep working).
- `canPlay(PoolItem p)` = if `declares` is empty: today's rule (type, `sizes`, `accepts`). Otherwise: a declaration for `p.item.type` exists AND `declaration.accepts(p.item.profile)` AND `accepts?.call(p)` (the game's own extra rule stays for things like judge_bot's `isClaimable`). `sizes` is ignored once `declares` is set.
- `minPool` default becomes `20` (`static const int defaultMinPool = 20;` in `minigame.dart`, read by the standard's activity rule). Games that still use the old rule keep their explicit number until declared; a game with `declares` must not pass a `minPool` below 20 (assert in the constructor; `domino_chain` minPool 1 and `word_builder` 3 are changed when those games declare).
- Narrowing may never widen: `TypeDeclaration` asserts `partsMin/Max` and `unbrokenMax` are inside the set's limits.
- A mirror: `MiniGame.declaration` getter returns the list in the shape `qualification.yaml` uses (`multiple_choice: CS1` ...), for the check in step 7.

### 2.4 Matcher and the 20-question rule

- Matcher: `MiniGame.canPlay` above is the one matcher; the round (`QuizSession.start(accepts: game.canPlay)`), the trail, the registry and the web shell all call it already. No second copy.
- Activity count: add `int MiniGame.qualifying(Iterable<PoolItem> pool)` (count of `canPlay`) and `bool MiniGame.offeredFor(Iterable<PoolItem> pool) => qualifying >= minPool`. `MiniGameRegistry.offers` uses `offeredFor`. Today `offers` counts per subject and year only; the standard counts per activity (game on a topic), so the web shell's topic filter (`craft_shell.dart` about line 248, already per topic) is the real gate and `offers` stays per year as a coarse filter.
- What a game does with fewer than 20: it is not offered for that topic (hidden in the topic list and not started by "Next game"). `QuizSession.start` still returns null under `minPool`, as a safety net; its default `minPool` changes from 4 to 20 only for games with `declares` (the web shell passes `game.minPool`; Quick quiz passes 1 and Study passes 3 to 4, so they are untouched; confirm in step 5 by grepping callers).
- A round draws `count` (10) questions from the qualifying pool, so 20 gives two different rounds before repeats (the reason for the rule).

### 2.5 Pool report for the qualification tool

Extend `pool_report.dart`: `PoolReport.of(packs, skills)` also stores each row's `ItemProfile`. New methods:
```
int countFor(MiniGame game, {String? subject, int? year, String? topic});   // qualifying questions for that game
Map<String, int> byProfile({ItemType? type, String? subject, int? year, String? topic});  // "mcq CS1 A1 Q2 I0" -> count
List<ActivityRow> activities(Iterable<MiniGame> games);  // per game, per topic: qualifying, minPool, offered (bool)
```
Output for the tool: a command in the game_core CLI (there is `test/engine/cli_test.dart`, so a `bin/` CLI exists; find its entry with `grep -rn PoolReport game-factory/game_core/bin`) prints JSON `{game: {topic: {qualifying, minPool, offered}}}`. `scripts/qualification.py` gets `pools --json FILE` to read it and `check` fails (state `qualified` needs every listed topic offered). The exact wiring of the CLI command is for the Flutter session to confirm.

## 3. Door runner and Balloon pop declarations

From `docs/queue/game-limits-door-balloon.md` ("Suggested declarations"):

Door runner (`game-factory/games/door_runner/lib/src/door_runner_screen.dart`, `doorRunnerGameFor`):
```
declares: const [
  TypeDeclaration(ItemType.mcq, ConstraintSet.cs1, partsMin: 2, partsMax: 4, unbrokenMax: 6),
  // series CS1 (rolling question): added with the rolling-series rules, see open question 2
],
// remove: sizes: SizeAccept.shortOnly,   minPool: 4 -> use the default 20
```
Answers A1 (5 characters), question Q2, image I0, unbroken width 6 (8 at most readable on a phone; 6 is the standard's value and the 6-digit item was readable).

Balloon pop (`game-factory/games/balloon_pop/lib/src/balloon_pop_screen.dart`, `balloonPopGameFor`):
```
declares: const [
  TypeDeclaration(ItemType.mcq, ConstraintSet.cs1, unbrokenMax: 5),
  TypeDeclaration(ItemType.numeric, ConstraintSet.cs1, unbrokenMax: 5),
],
// remove: sizes: SizeAccept.shortOnly,  minPool: 4 -> default 20
```
Balloon pop's measured safe width is 5 characters or digits (yellow and orange balloons clip the sixth); numeric CS1 shows up to 5 characters, so they agree. Balloon pop numeric items were not measured (5 balloons); the qualification state stays `not_yet` until measured (the yaml `state` is separate from the declaration).

Files that change in each game:
- Door runner: `door_runner_screen.dart` (the declaration); `test/door_runner_screen_test.dart` or a new `test/door_runner_declaration_test.dart` (step 4); `docs/SPEC.md` of the game (a "Question limits" section and the portrait-only rule; CLAUDE.md says behaviour goes in the game's SPEC.md in the same commit).
- Balloon pop: `balloon_pop_screen.dart`; new `test/balloon_pop_declaration_test.dart`; its `docs/SPEC.md`.
- Tests that use `minPool` 4 for these games (grep `doorRunnerGame\|balloonPopGame` in `game_core/test` and `games/*/test`) need fixtures of 20 qualifying items.
- Door runner's old `shortOnly` rule dropped options over 30 characters and prompts over 150; the new rule is much tighter (5 characters), so many items fall out: the pool report must be run before pushing (risk 1).

## 4. Door runner is portrait only

Rule (owner, 19 Dec 2026): Door runner is not played in landscape; it shows an error asking for the phone to be turned upright.

Wording (child-friendly, no curriculum or brand words): title "Turn your phone upright", line "Door runner needs the phone standing up. Turn it and the game goes on." Optional small phone-turning drawing from shapes (no living beings). Same text read by the screen reader (`Semantics` label).

Test id (hard rule 4): add to `game-factory/games/door_runner/lib/src/door_runner_ids.dart`: `static const turnUpright = Key('door_runner.turn_upright');` (and `turnUprightText` if a text finder is wanted).

The rule (proposal, decided here for owner review): block only when the screen is landscape AND short. Define in a small pure function so it is testable and the number lives in one place:
```
// in door_runner_style.dart or a new ui/door_runner_orientation.dart
const double landscapeBlockMaxHeight = 500;
bool mustTurnUpright(Size s) => s.width > s.height && s.height < landscapeBlockMaxHeight;
```
Why 500: the measured failure is 844x390 (field about 35 px tall). 1280x720 plays fine (measured), so laptops and wide windows are never blocked. A tablet held sideways (for example 1024x768) is not blocked and plays as today. A short laptop window under 500 tall (rare) shows the message; the message text is still true (it will play when the window is taller), so the text says "turn your phone upright or make the window taller"? Proposal: keep one text for phones; do not add the window variant. Open question 3.

Where it goes:
- `door_runner_screen.dart`, `build()` (about line 373): after the `_race` branch, before the `Scaffold` body switch, read `MediaQuery.sizeOf(context)` and, when `mustTurnUpright(size)`, return the `Scaffold` (same `DoorRunnerIds.screen` key and `DrColors.ink` background) whose body is a new `DoorRunnerTurnUpright` widget, with an exit button (`DoorRunnerIds.exit`, calls `widget.onExit`) so the child is never stuck. Apply it in every phase (intro, play, results), so the start screen also asks first (nothing to read in 35 px). The race screen (`DoorRunnerRaceScreen`) is for two players on a keyboard on wide windows (600 dp and up); it is reached only on wide windows, so it is not blocked; the same function is applied there only if the window is landscape and short.
- New widget `game-factory/games/door_runner/lib/src/ui/door_runner_turn_upright.dart` (`DoorRunnerTurnUpright`), using the same style tokens as the intro (`door_runner_style.dart`, `DrColors`). Keep it responsive; no scrolling.
- `ui/door_runner_frame.dart` does not change: the frame only lays out an upright play area. Doing the block in the screen's `build` means the field is not built at all in landscape.

Not losing the round: the game runs on a `Ticker` and `DoorRunnerState` (`rules/door_runner_state.dart`) with `pause()` and `resume()`; `_pause()` and `_resume({countIn})` exist (about lines 258 to 275). Do it with a size check, not rebuilding the state:
- In the screen state, `@override void didChangeMetrics()` (add `WidgetsBindingObserver`, already mixed in, `didChangeAppLifecycleState` exists) and also in `build()` compute `blocked = mustTurnUpright(size)`. When `blocked` becomes true while `_phase == _Phase.play` and not paused, call `_pause()` once (state `_pausedByTurn = true`). The `DoorRunnerState` and score, hearts and streak are untouched because the `_st` object stays in the State and is not rebuilt.
- When `blocked` becomes false and `_pausedByTurn` is true, call `_resume()` (with the count-in the game already has) and clear the flag. If the child had paused by hand before turning, `_pausedByTurn` is false, so the game stays paused.
- While blocked, the ticker must not advance doors: the existing `st.paused` stops it; also guard `_onTick` with `if (blocked) return;` so a metrics change that arrives late cannot move the doors.
- The question dialog (`_openQuestion`, `_dialogOpen`): if it is open when the phone turns, the dialog already paused the game; leave it, and show the message above it only after the dialog closes (the dialog is a route; the turn message is in the screen body behind it). Simplest and safe: on turn, close nothing, set the flag; the message appears as soon as the dialog closes.
- Keyboard and `GameKeyboard`: not active while blocked (the message has no key handler except Esc to exit).
- Also pause on the web when the tab goes to the background is already handled by lifecycle.

How to widget-test (new `games/door_runner/test/door_runner_orientation_test.dart`, same style as the `t.view.physicalSize` tests in `door_runner_keys_test.dart` and `door_runner_race_screen_test.dart`):
1. Pure function: `mustTurnUpright(Size(844, 390))` true, `(390, 844)` false, `(1280, 720)` false, `(1024, 768)` false, `(900, 499)` true, `(900, 500)` false (the boundary), `(390, 390)` false (square).
2. Start screen: set `t.view.physicalSize = Size(844, 390)` with `devicePixelRatio = 1`, pump `DoorRunnerScreen`; expect `DoorRunnerIds.turnUpright` found and `DoorRunnerIds.start` not found; then 390x844: message gone, start found. `addTearDown(t.view.reset)`.
3. Mid round: start at 390x844, pump a few frames so score or doors exist, read `st.paused == false`; resize to 844x390; pump; expect message shown and the game paused (a test hook: expose `@visibleForTesting` `isPaused` on the State, or check `DoorRunnerIds.pause`/resume overlay); resize back to 390x844; pump past the count-in; expect no message, the round is the same (score and hearts equal to before), and the game running again.
4. Manually paused before turning stays paused after turning back.
5. Exit button while blocked calls `onExit`.
6. 1280x720 never shows the message.

## 5. Order of work: small steps, one commit each

All work happens in `game-factory` (game_core and the games) unless stated. Before each push: `flutter analyze`, `dart format --set-exit-if-changed .`, `flutter test`, run in `game_core` and in each touched game (`games/door_runner`, `games/balloon_pop`), plus `bash scripts/ad_safety_check.sh` for the template as the factory CLAUDE.md says. Checks are not a gate by the studio rule, but run them and log failures.

1. Profile: `item_profile.dart` (derivation only, no behaviour change). Tests in `game_core/test/engine/item_profile_test.dart`: each measure at the set's minimum and maximum (A1 at 5 and 6 characters; A2 at 12 and 13; A3 at 30 and 31; Q1 at 40 and 41; Q2 at 150 and 151; Q3 at 300), code points count once (a symbol), unbroken run with plain space vs U+00A0, parts counts per type, an item that fits CS1 also fits CS2 and CS3, `lowestSet` per type with one item at each set's edge.
2. Constraint-set tables: `constraint_sets.dart` as a const copy of section 7. Test that the table equals the standard: a test reads `docs/FORMAT-CONSTRAINTS.md`? (not available inside game_core); instead a plain table test with the section 7 values written out, so a change shows as a failing test and a visible diff (the standard says narrowing needs content fixed first). Test monotonic growth CS1 to CS3 for every field.
3. Declaration API and matcher: `TypeDeclaration`, `MiniGame.declares`, `canPlay` change, `defaultMinPool = 20`, `qualifying`, `offeredFor`, the assert that narrowing does not widen. Tests in `game_core/test/engine/declaration_test.dart` and update `trail_test.dart` (its helper builds `MiniGame(... minPool: 4 ...)`, still valid): declared game accepts the item at the set's maximum and rejects one character more; narrowing (`partsMax: 3`) rejects a 4-option item; a game with `declares` empty behaves exactly as before; `minPool` 20: 19 qualifying items = not offered, 20 = offered; `offers` hides it; `QuizSession.start` with `minPool: 20` and 19 returns null.
4. Door runner and Balloon pop declarations (one commit each game, or both in one): section 3. Tests: `door_runner_declaration_test.dart` and `balloon_pop_declaration_test.dart`: build items at the declared smallest and largest values (mcq with 2 and 4 options at A1 5 characters; 6 characters rejected; unbroken 6 digits accepted for Door runner and 5 for Balloon pop, 6 rejected; question 150 accepted, 151 rejected; image rejected) and play one round through the existing screen test helpers; pool of 19 vs 20. Update the existing Door runner and Balloon pop screen tests whose fixtures had fewer than 20 items. The game's `docs/SPEC.md` gets a "Question limits" section.
5. Pool report: `PoolReport` stores profiles, adds `countFor`, `byProfile`, `activities`; the CLI command and tests in `pool_report` tests (find with `grep -rln PoolReport game_core/test`), and a golden-style test with a small fixture pack.
6. Door runner portrait only: section 4: `door_runner_ids.dart`, `ui/door_runner_turn_upright.dart`, `door_runner_screen.dart`, `door_runner_orientation_test.dart`, SPEC.md ("Portrait only", the 500 rule, pause and resume). One commit.
7. Qualification tool link: `scripts/qualification.py` gets `pools --json` and a check that `registry/qualification.yaml` sets equal the code declarations (a small `MiniGame.declaration` JSON dump through the CLI, or a Dart test that reads the yaml with a tiny parser and compares); tests in `scripts/tests/`. The yaml rows for Door runner (mcq CS1, series CS1) and Balloon pop (mcq CS1, number CS1) already match the declarations (series only after step 8).
8. (Later, with the rolling-series work) add `TypeDeclaration(ItemType.series, ConstraintSet.cs1)` to Door runner with the series rules in `SPEC.md`.
9. (Later, when every game declares) remove `SizeAccept`, `sizes`, `sizeClass` and `ShortLimits`; update the validator and `pool_report` callers. Then narrow `minRoundItems`/trail only if the owner asks (risk 3).
10. Release order (the studio rule): push `game-factory` `main` first; then change `games-web/factory.ref` to the new `game-factory` `main` commit and push `games-web` `main`; then move the pins in `game-studio` (`game-factory`, `games-web`) and push `game-studio` `main`; wait for `deploy-games-web`; check `https://activemindcraft.com/<slug>/build-info.json` shows the new `gamesCommit` and `gamesWebCommit`. App game repos (`apps/*`) stay untouched (paused). The overlay (`games-web/overlay`, Dart) needs no edit for the 20 rule because it already reads `game.minPool` and `canPlay`; only its tests change if a fixture has fewer than 20.

## 6. Risks, browser checks and open questions

Risks:
1. Much less content qualifies. 5 characters is tight: from the standard's table, Year 7 maths multiple choice is 51 percent A1, so about half of mcq items fit Door runner and Balloon pop, and the 20-question rule applies per activity. Many activities may drop below 20 for these two games; the pool report (step 5) must be run on every pack before the web build, and the lists of lost activities sent to the owner.
2. The 20 rule hides games from topics that have 8 items per type today (Year 7 maths batches have 8 items per type). Expect empty "Next game" lists until content grows; Study and Quick quiz are unaffected (they do not declare, and Quick quiz passes `minPool` 1).
3. Trail rungs use `min(game.minPool, 4)`; a rung can still offer a game that has fewer than 20 in the activity. Decide whether a rung must follow the same rule (open question 4).
4. Door runner `unbrokenMax: 6` is wider than Balloon pop's 5. A 6-digit number is readable in Door runner and clips on Balloon pop's yellow balloons; they are separate declarations, which is intended.
5. The block in landscape applies to the start screen and results too; the exit button must always work. A device that reports a wrong size at first frame could flash the message; the rule uses `MediaQuery.sizeOf`, which is correct on the first frame.
6. Image sizes are not measurable yet (pixel thresholds undecided); version 1 treats any image as I2. Both games declare I0, so this only matters for other games later.
7. The series rolling question is not in Door runner yet (`itemTypes {mcq}`); declaring series CS1 before the rules exist would offer items the game cannot play.

Checks in a browser after the push (Playwright Chromium, per the studio rule, on the live web build for a Year 7 and a Year 11 app):
- 390x844: Door runner plays, no message, no page scroll (`scrollHeight <= innerHeight`), screenshot looked at.
- 844x390: the message "Turn your phone upright" is shown, no doors, no scroll; set the viewport to 390x844 mid-round and see the round continue with the same score and hearts and the game resume after the count-in; the exit button works.
- 1280x720: plays as before; also 1024x768 (tablet landscape, not blocked) and 1280x480 (short wide window: shows the message).
- An activity with fewer than 20 qualifying items for Door runner or Balloon pop no longer lists the game; one with 20 or more does. Check `build-info.json` shows the new commits.
- Balloon pop 390x844 and 844x390 still play (landscape was fine).

Open questions for the owner:
1. ANSWERED (owner, 19 Dec 2026, AEDT): "Block only short wide screens". Door runner shows the 'Turn your phone upright' message only when the screen is landscape (width greater than height) AND height is under 500; laptops and tablets still play.
2. Door runner series (rolling question): declare it now (and not play it), or only when the rolling-series game rules are built? This plan says only when built.
3. Should the message have a second line for a short browser window ("or make the window taller")? Plan says no.
4. Should trail rungs also need 20 qualifying items for a declared game, or keep today's minimum of 4 for a rung?
5. The old `short`/`long` rule: keep for games that have not declared yet (plan), or declare every game now in one go?
6. Balloon pop: accept 5 characters as the safe width, or fix the balloon text colour first so 7 would work (the measurement suggests a light text outline)?
