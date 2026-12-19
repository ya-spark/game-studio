# Auto select per game, difficulty ticks, hard-set difficulty (owner, 19 Dec 2026 AEDT)

Status: PLANNED (discussion with the owner; nothing coded). Applies to ALL games, not only Learn: build once in game_core and the web shell, then roll out to each game as it is reworked. Keep adding owner rules here as they arrive.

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
