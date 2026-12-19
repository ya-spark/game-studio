# Door runner: touch moves, next topic after a pass, no keyboard tips on phones (owner, 19 Dec 2026)

- Status: BUILT in game-factory (commits in the report of the sub agent), tested with `flutter test` and `flutter analyze`; web build and Playwright check see the report. Not pinned or deployed yet.
- Next topic after a pass (8 of 10): one shared rule `proposeNextUp` (`game_core/lib/kit/results/next_up.dart`): the next activity in activity order the SAME game can run, only then another game. Used by every game through `RoundResults(correct, total)` and `RoundFlow.nextUp`; the web shell answers in `games-web/overlay/craft/.../craft_shell.dart` (`_nextUpAfter`). Puzzle (Mind) games have no topics and keep "Next game".
- Door runner touch: tap a lane moves the runner; tap a door rushes the runner to the door (0.4 s) and picks on arrival; swipe up on a lane zaps (0.12 s); the question pop-up holds everything until closed. SPEC: `game-factory/games/door_runner/docs/SPEC.md`.
- No keyboard tips on mobile screens in any game: `keyHintsVisible` (shorter side 600 dp); other games when next reworked.

UPDATE 19 Dec 2026: the `proposeNextUp` rule described above is replaced by `planNextTopic` and the shared next-topic card (5 second countdown); see `auto-select-per-game.md`. The Door runner touch and no-keyboard-tips-on-phones parts stand.
