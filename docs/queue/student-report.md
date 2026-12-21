# Student report (time played, completions, every answer)

Owner, 21 Dec 2026: "a place to check how long the student was actively playing, what is completed on which date and time, and each question: what he did right or wrong", plus "a bar chart that shows active time, hour wise, day wise, etc." Decision card: data kept **on the device only** (nothing sent anywhere, no names).

## Status
- 2:10 am AEDT 22 Dec 2026: outcome split REVERTED (owner: outcomes never show in the UI). games-web back to the 8851110 report layout; the catalog carries no outcome names.
- 11:35 pm AEDT 21 Dec 2026: completions and the answer drill-down split by outcome (owner, 21 Dec 2026). make_catalog.py reads game-content hierarchy.yaml and adds `outcome` and `outcomeOrder` to each catalog topic entry (only the name and order ship). hierarchy.yaml's header still says no build reads it: update when game-content is next edited.
- 11:06 pm AEDT 21 Dec 2026: "Clear report data" button removed; Report and My stars open in a new tab (owner, 21 Dec 2026). Deployed on the owner's go.
- 8:46 pm AEDT 21 Dec 2026: Chart period picker pushed (games-web f4699a9): date picker (month picker in Month view), Prev / Next (Hour 1 day, Day 7 days, Week 1 week, Month 1 month; never past today), Today; Hour shows 0 to 23 of the chosen day (23/25 on clock-change days), Day the 14 days to it, Week 12 weeks to its week (marked), Month 12 months; chosen period total above the chart. Node tests under Sydney, New York, UTC. No browser check (owner rule). Deploy: see next line.
- 7:07 pm AEDT 21 Dec 2026: LIVE. Pushed game-factory 26fa2e3, games-web 7e4d2d0, pins in game-studio 609c075; deploy-games-web run 50756094064 green (rebuilt p1 p2 y0 y7 y11). No browser check (owner rule).
- 6:54 pm AEDT 21 Dec 2026: BUILT and committed locally (game-factory 26fa2e3, games-web 7e4d2d0). NOT PUSHED: this session's git proxy has no push access to `ya-spark/game-factory` or `ya-spark/games-web` (403), so the pins are not moved and nothing is deployed. Next: push game-factory `main` (26fa2e3), then games-web `main` (7e4d2d0, factory.ref already 26fa2e3), move both pins here, push, watch deploy-games-web.

## What it is
- Page: `/report.html` (also `/report`), `games-web/site/report.html` + `site/report.js` (pure functions, `node site/report.test.js`). Same look as My stars. Links: "Report" chip next to "My stars" on the games list, the list footer, the list side panel (`panel.js`), the game side panel and the phone strip (`web_shell_layout.dart`).
- Sections: active time bar chart (plain SVG) with Hour (last 24 h or a chosen day), Day (14 days), Week (12 weeks, Monday first), Month (12 months), each movable to a chosen date / week / month (picker, Prev, Next, Today) and totals (today, this week, all time); Completed (date and time, game, what, score); Answers: subject and year > activity > each question (when, game, level, question, answer given, right answer, mark, time taken) with right and wrong counts; "Clear report data" (confirm; removes only the four report keys); "Saved on this device only. Nothing is sent anywhere."
- Names come from `catalog.json` (topic titles, game titles); otherwise the key. No tier names, nothing about curriculum.

## Storage (localStorage, this device only)
- `amc.log`: one record per answer `{t, g, k, d, i, q, a, c, r, ms, h, o, p}`, newest 5000 kept.
- `amc.active`: `{"YYYY-MM-DDTHH": seconds}` (local hour); `amc.activeAct`: `{"YYYY-MM-DD": {"<topic key>": seconds}}`; older than 400 days dropped.
- `amc.done`: `{t, e: difficulty|known|round|check, g, k, d, n, of, s, st, ok}`, newest 2000 kept.
- Writer: `games-web/overlay/common/lib/web_product/web_report.dart` (pure, tested in `overlay/craft/test/web_report_test.dart`) and `web_active.dart` (timer every 5 s; counts only while the page is visible and there was a pointer, key, touch or wheel input in the last 60 s; started in both `main_web.dart`).
- The craft shell (`craft_shell.dart`) logs each answer, a passed difficulty, a topic marked known, the "I know this" check and each round with answers (when it ends or is left for another round).

## game_core (backwards compatible)
- `QuizSession.answer(chosen:, shown:, expected:)` optional; `AnswerResult` gains optional `item`, `chosen`, `shown`, `expected`, `hinted`, `timedOut`, `timeMs`; `QuizSession.markShown()` starts the answer time (else it runs from the previous answer or the round start).
- Report the answer given: the choice kit (Balloon pop, Shooter, Cloze fix, Tug of war), Door runner (first door), Judge bot (True/False, the claim shown). Other games and Learn (the Quick quiz lives in the paused apps) record "not recorded" for the answer given; right or wrong, question and right answer are always there.

## Checks (21 Dec 2026, no browser per the owner)
- game_core: analyze clean, 527 tests pass. door_runner 120 pass (1 old analyze warning in a test); judge_bot 69 pass; balloon_pop 11 pass. dart format clean.
- Overlay (run against the template as a stand-in app, since the app repos are not reachable here): analyze clean; web_report_test 8/8, web_panel_test 5/5, web_state 13/13, web_catalog 12/12; web_auto_test with the new log asserts passes the Auto select test (1 old failure, same as before the change); web_shell, web_struggle, web_rotation failures are the same count before and after (template lacks Door runner and the app games).
- Node: report.test.js (also under TZ Australia/Sydney and America/New_York), panel, progress, visibility, serve-static, test_make_catalog: all pass.
- Not checked: a real web build and the page in a browser (owner: no browser).
