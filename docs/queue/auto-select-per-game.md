# Auto select per game, difficulty ticks, hard-set difficulty (owner, 19 Dec 2026 AEDT)

Status: BUILT for Learn and Door runner (19 Dec 2026 AEDT), pushed to game-factory `main` (a52b7ed) and games-web `main` (f70acff, factory.ref a52b7ed); NOT deployed (pins in game-studio not moved). Applies to ALL games: the shared pieces are in game_core and the web shell, the other games roll out as they are reworked (list at the end). Keep adding owner rules here as they arrive.

What is built (SH1, one copy):
- game_core `engine/content/auto_select.dart`: `DifficultyMode` (Auto select, easy, medium, hard), `AutoSelect.next(..., only:)` (fixed difficulty), `currentDifficulty`, `finished`. `engine/content/next_topic.dart`: `planNextTopic` (stays in the game, moves up, then "game done" and another game or Learn last), `gamesSupporting` (the "Also plays this topic" row). Tests `test/engine/next_topic_test.dart`, `auto_select_test.dart`.
- game_core `kit/results/next_topic_card.dart`: the ONE next-topic screen (`NextTopicCard`, `NextTopicScreen`), 5 second countdown, Go now (Enter), Stop (S / Esc), no key tips on phones, fits 390x844, 844x390 and 1280x720. `RoundResults` draws it instead of "Next game" when `RoundFlow.proposal` is set; `RoundFlow.proposalGo/Stop/Shown` replace `nextUp`/`playNextUp`; `next_up.dart` (`proposeNextUp`, `roundPassed`) is deleted.
- games-web shell (`craft_shell.dart`, `web_bar.dart`, `web_flow.dart`): Auto select runs in the game on screen (Learn or any web game, link `#/learn/auto` or `#/play/<game>/auto`), offers per game = activities with 20+ questions the game accepts per difficulty; progress `amc.auto` by activity and difficulty (hand-picked topics feed it too, so a pass in Learn counts in Door runner); difficulty selector `amc.difficulty` in the bar and the phone menu drawer (the label reads "Difficulty: Auto" on wide windows and in the drawer); hard-set difficulty stays fixed (a chosen topic plays only it, Auto select walks only it); three marks per topic in the activity dialog and on the first screen, green when done; "Also plays this topic" strip (horizontal scroll) on the first screen of a chosen topic, a tap switches game on the same topic; the Auto select entry in the activity dialog is an accent card with a MODE/ON badge.
- When all is done in the game: "You have done all the excitement in this game" and the proposal moves to another game, Learn last; when nothing is left anywhere it says so with "Pick a topic".
- Timing choice to confirm with the owner: Learn (turn based) shows the card 1.1 s after the passing answer; Door runner (real time) is never cut short: the card shows on its results screen at the end of the round, the Auto bar shows "Passed" meanwhile. A pass in Door runner can therefore show a few questions after it happened.
- Tested: 14 widget tests (`web_auto_test.dart`), game_core 141 kit tests, Door runner 100, the other RoundResults games; Playwright Chromium on a local web build of the Years 7 to 10 build at 390x844, 844x390 and 1280x720 (screenshots looked at): Door runner Auto select first screen, results with the card and 5 second countdown to the next activity, activity dialog with accent Auto card and marks, difficulty dialog and drawer, hard-set, all-done, Learn card; no page scrolled (scrollHeight == innerHeight). Not tested: the live site, a game being done while another still has topics in a real browser (covered by pure tests only), a real wait through all 20 questions per difficulty, screen readers, Mind builds beyond compiling.
- 4 web_shell_test failures (unsupported-screen tests) were failing before and still are.

Owner's rules (verbatim intent):
1. Auto select is tied to the game the student is playing. It walks only the activities (topics) that this game supports, in activity order. It never jumps to another game by itself.
2. When a topic is picked by hand, the first screen (before play starts) shows the OTHER games that also support that topic, so the student can switch game for the same topic.
3. When the game has no more activities at the current difficulty, it STAYS in the game and moves up to the next difficulty (easy for all supported activities, then medium, then hard).
4. When everything in this game is finished (all supported activities, all three difficulties): say "you have done all the excitement in this game", then propose the next topic with another game or Learn.
5. After a pass (8 of any 10 in a row, 20 questions per difficulty) the screen proposes the next topic AND has a countdown timer, then moves on automatically (Go now and Stop stay).
6. Each topic shows three marks (easy, medium, hard). A difficulty turns GREEN once completed.
7. The student can hard-set the difficulty (easy, medium or hard) for a topic; that screen also shows the same other-games row for the topic.
8. Everything in these rules should be implemented for the other games too (note each as the game is reworked). Also: no keyboard tips on phones (separate standing rule).

Open design points (to confirm with the owner one at a time): where a hard-set difficulty is chosen on the first screen; whether progress counts across games (proposed: yes, keyed by activity and difficulty); countdown length (the Auto select bar uses 5 seconds); which games support which activities (games.yaml and skills).

Owner answers, 19 Dec 2026 AEDT:
- ONE shared next-topic screen for every game, one countdown of 5 seconds (Go now and Stop stay). It replaces both the Auto select "Next up" bar and the results screen "Next topic" line, so only one proposal ever shows.
- In the "Choose a topic" dropdown/dialog, the Auto select entry must be highlighted differently from the ordinary topics (own colour and style, e.g. a distinct accent card at the top) so the student can tell it is a different mode, not a topic. Applies to every game.

## Door runner key rules (apply to other games when reworked)
Owner, 19 Dec 2026: "for a wrong selection, in door runner ... pop up has next button with space and enter ... should respond to up arrow only so user don't need to move hand a lot."
- Rule: a pop-up shown right after a pick the player makes with the arrow keys is closed by the arrow key already under the hand (Up), not by Space or Enter. Show it on the button as "Next (↑)" via `hintedLabel` and `keyNameOf(context, GameAction.up)`, hidden on phones.
- Only that key closes it: Space, Enter, Q and number keys do nothing while it shows (no pause either). Handle one key-down once and drop repeats, so the closing press never also acts in the next state.
- Door runner done in game-factory (door_runner_screen.dart, SPEC "Wrong-answer pop-up keys"). Left as they were: question dialog (Esc / Space / Enter back), results and start (Enter / Space), pause (Esc / Space), race Next (Enter / Space).
- To check in other games: any wrong-answer or feedback pop-up that uses Space or Enter after arrow or lane play.

Owner answer, 19 Dec 2026 AEDT: the hard-set difficulty (easy, medium, hard) is chosen in the SAME place where the student selects the topic, game and so on (the selection bar/menu: Game, Year, Activity, plus a Difficulty selector; in the phone menu drawer it sits with them). Choosing Auto select there means the game picks the difficulty; choosing a fixed difficulty keeps it fixed. The 'other games that support this topic' row shows on the first screen for the chosen topic and difficulty. Applies to every game.


## Per-game rollout (this rule set applies to every game when it is reworked; tick when done)
Each game needs: its offers counted by `canPlay` (done centrally in the shell for every web game), results through `RoundResults` (shows the next-topic card by itself), the shared card keys, and no Space/Enter on arrow-key pop-ups (Door runner key rules above).
- Learn (Quick quiz): DONE (shell card 1.1 s after the pass; its own summary is the app's).
- Door runner: DONE (SPEC section "Auto select tied to this game").
- Uses RoundResults already, so the card shows for them as soon as a web round passes a difficulty (check their wrong-answer pop-ups for Space/Enter after arrow play): Bridge builder, Domino chain, Flash review, Judge bot, Word grid, Balloon pop? (verify), the shared quiz games in `game_parts.dart` and `choice_game.dart`.
- To check game by game: Tug of war, Sort bins, Cloze fix, Memory match, Wind-up dash and every other quiz-based game: that `onAnswered` is called per answer (needed for the pass rule) and that a mid-round pass is fine for a real-time game.
- Puzzle (Mind) games have no topics: unchanged ("Next game").
- App games: paused.

Owner answer, 19 Dec 2026 AEDT: in Door runner (real-time games) the next-topic card shows at the END of the round, not the moment the pass happens. Keep as built. In Learn it shows about 1.1 s after the passing answer.
