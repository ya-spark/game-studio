# Game limits measured: Door runner and Balloon pop (web build, live)

Status: measured 2026-12-18, uncommitted draft. DECISION (owner, 19 Dec 2026): Door runner is portrait only; in landscape it shows a message asking the player to turn the phone upright, only when width is greater than height and height is under 500 (laptops and tablets never blocked; owner, 19 Dec 2026 AEDT). Dart plan: `docs/queue/dart-plan-limits.md`. Read-only on all repos (nothing in game, content or apps changed).
Build tested: https://activemindcraft.com/ranger/ (Year 7 app, `gamesCommit` 6fcae97, `gamesWebCommit` 693aff0), spot check of Door runner on /champion/ (Year 11 app, same games commit).

## Method
- Playwright Chromium, deviceScaleFactor 1, sizes 390x844, 844x390, 1280x720. Direct route `#/play/<game>/maths/7/number_properties`.
- The pack `maths_7_number_properties.json` and `content/index.json` were intercepted with `page.route`: 16 synthetic mcq items replaced the pack, and the index sha256 and size were rewritten to match. This worked. (First tries stalled at "Getting ready" because the index hash no longer matched; loading is also slow and flaky, 15 to 70 s.)
- 16 test items (4 options each): answers of 1, 3, 5, 8, 12, 20, 30 characters (upper case letters, spaces every 4 letters), unbroken digit runs of 6, 8, 10, 12, the expression `2 x 3 x 5`, and questions of 30, 60, 100, 150 characters. Every item starts with a tag (K00 to K15) so the item on screen is known; the tag is read from the semantics tree, and the right answer is picked by reading door/balloon labels.
- Door runner was measured with reduced motion (doors stand at the runner line, their largest size). Balloon pop with motion (reduced motion makes its timer run out at once).
- "Text height" below is the glyph height of capitals/digits in the screenshot (cap height). Font size is about cap height / 0.72. Readable = font at least 14 px = cap height at least about 10 px.
- Test text is upper case, which is wider than normal text, so real mixed-case answers fit roughly 10 to 15 percent more characters.
- Not testable: the game itself already filters items (`SizeAccept.shortOnly`: prompt at most 150, mcq option at most 30 characters), so longer items never reach these games; they could not be fed in.
- Not tested: numeric items in Balloon pop (5 balloons), 2-option items, 4 doors (the web build always gives 3 doors; 4 is native Champion only, `harder`), the younger levels (2 doors, 3 large balloons), image on a question.
- No page scroll anywhere: Door runner scrollHeight equals innerHeight at all three sizes (checked); Balloon pop screens fitted in the viewport in all screenshots.

## Door runner (3 doors at Year 7 and Year 11 on the web)

Answer text is one line inside a fixed label on the door, scaled down to fit (never wraps, never cut off). Door text size at the runner line:

| Answer | 1280x720 cap / font | 390x844 cap / font | 844x390 |
|---|---|---|---|
| 1 to 5 characters (also `2 x 3 x 5`, 6 digits) | 22 px / about 30 px | 14 px / about 19 px | not visible |
| 8 characters | 14 to 18 / 20 to 25 | 10 to 11 / about 14 to 15 | not visible |
| 8 digits | 16 / 22 | 11 / 15 | not visible |
| 10 digits | 13 / 18 | 9 / 12.5 (below 14) | not visible |
| 12 characters or 12 digits | 10 to 11 / 14 to 15 | 7 / 10 (unreadable) | not visible |
| 20 characters | 6 to 7 / 9 | 4 / 5.5 | not visible |
| 30 characters | 4 / 5.5 | 3 / 4 | not visible |

Limits per screen (readable, at the runner line):

| | 1280x720 | 390x844 | 844x390 |
|---|---|---|---|
| Largest answer, characters | 12 (borderline), 10 comfortable | 8 (5 for full size) | none (answers not visible) |
| Longest unbroken number | 12 digits (borderline), 10 comfortable | 8 digits | none |
| Question fully visible in the chip (2 lines, ellipsis) | 100 characters yes, 150 cut at about 125 | 60 yes, 100 cut at about 62 | 100 yes (2 lines), 150 cut |
| Options | 3 doors side by side, no overlap | 3 doors, no overlap (doors 105 px wide) | 3 doors, but hidden |

Findings:
- Phone landscape (844x390) is broken for answers: the lane field is only about 35 px tall (HUD, question chip and the "hold to slow" bar take the rest), so only the bottom edge of the doors shows and no label can be read, for any length. Seen with and without reduced motion. The child must open the question dialog (tap the chip or Enter) to see the answers. Screenshots below.
- While doors are approaching they are smaller than at the runner line (a door 73 percent of full width was seen mid-approach), so the sizes above are the best case; a 5-character label is about 14 px font mid-approach on a phone.
- Question chip: always two lines then an ellipsis; the full text is in the dialog (answers as large buttons there, same text as on the door). So Q2 is playable, but only 40 characters (Q1) are certain to be seen without opening the dialog; about 60 characters on a phone.
- Image: the game does not draw an item image anywhere (no Image widget in `door_runner/lib/src`). An item with an image plays without it; only I0 is safe.
- Options per item: the code takes 2 (younger), 3 (older), 4 (native Champion only). Only 3 was measured. With 4 lanes a door is about 25 percent narrower, so the readable answer length drops by about a quarter (estimate, not measured).
- Series idea (doors carry next steps, question grows): the layout can take it if each step is A1 (at most 5 characters, as already planned) and the growing series stays within about 60 characters (at most 8 steps of about 6 characters with separators fits the chip on a phone; beyond that the ellipsis hides the newest step, so the chip should clip the start of the series, not the end). Not tested with real series items; the landscape-phone problem applies equally.

## Balloon pop (older level: 4 balloons for a 4-option item; numeric 5; native Champion 6)

Balloon size and text size are the same at all three screen sizes (balloon box 80 px, text 16 px bold, shrunk to fit 80 px wide). Cap height by answer:

| Answer | Cap height / font (all screens) | Notes |
|---|---|---|
| 1 to 5 characters, 6 digits, `2 x 3 x 5` | 13 px / 16 px | unshrunk |
| 8 characters, 8 digits | 11 px / 13.5 px | just below 14 |
| 10 digits | 10 / 12 | below 14 |
| 12 characters or digits | 7 to 8 / 10 | unreadable |
| 20 characters | 4 / 5 | unreadable |
| 30 characters | 3 / 4 | unreadable |

Big finding: the dark text on the yellow (and orange) balloons has no contrast outside the balloon body (about 58 px wide, against a dark navy sky), so any text wider than the body is cut at both ends. Seen with 5 capitals (`XBHSC` loses its first letter), 6 digits (`78804` visible out of 788040), 8 characters. White text on red, blue and purple balloons overflows the body but stays readable. Balloon 3 is yellow whenever the item has 3 or more options, so the safe width for every option is the body width: about 5 characters or 5 digits.

| | All three sizes |
|---|---|
| Largest answer, characters (all balloon colours legible) | 5 |
| Largest answer, characters at 14 px or more on white balloons only | 7 (8 is 13.5 px) |
| Longest unbroken number (all colours legible) | 5 digits (6 digits clip on yellow) |
| Question fully visible | all 150 characters: the question wraps with no limit (5 lines at 390 wide, 3 lines at 844 or 1280) |
| Options | 4 balloons, staggered lanes, no overlap seen |

- Landscape phone (844x390): works. A 3-line question (150 characters) leaves a field about 140 px high, balloons barely float but stay visible and tappable.
- Image: not shown (the shared `ChoiceGameScreen` has no image). Only I0 is safe; the starting declaration of I1 is not supported by the code.
- 5 or 6 balloons (numeric items, native Champion) were not measured. Balloon width is capped at 1.4 x lane width (83 px for 6 balloons on a 390 phone), so overlap of neighbouring balloons is possible on a phone (estimate).

## Suggested declarations

| Game | Answer | Question | Image | Unbroken width | Parts | Confidence |
|---|---|---|---|---|---|---|
| Door runner | A1 (5 characters); up to 8 readable on phone portrait and 12 on a laptop, but shrinking | Q2, but about 60 characters (Q1 plus a bit) is all a phone chip shows | I0 | 6 digits (8 at the most) | 2 to 3 doors (4 only native Champion, untested) | High for phone portrait and laptop; High that phone landscape fails (needs a layout fix or the game must refuse that size) |
| Balloon pop | A1 (5 characters) | Q2 (up to 150), also Q3 would wrap | I0 | 5 characters (digits 5) | 2 to 4 options tested; 5 (numeric) untested | High for answers and questions; medium for 5 to 6 balloons |

Do not give either game A2 for now. Balloon pop's dark balloons make A2 unreadable at 6 or more wide characters unless the text colour or balloon art changes (a light text outline would let 7 characters work).

## Screenshots (all in `/tmp/claude-0/-home-user/37e7810a-28df-54ee-b448-d26e0653a1a4/scratchpad/lim/shots/`)
- Door runner: `door_K00..K15_<size>.png` (K02 5 chars, K03 8, K04 12, K05 20, K06 30, K07 to K10 digits 6/8/10/12, K11 expression, K12 to K15 question 30/60/100/150). Sizes 1280x720 and 390x844 complete; 844x390 has 11 of 16 (K01, K05, K07, K08, K15 missing; enough to show the problem).
- Door runner, Year 11 app spot check: `champ_K00..K15_1280x720.png` (identical numbers, still 3 doors).
- Door runner landscape with motion: `motion_door_runner_844x390_a.png`, `motion_door_runner_844x390_b.png`.
- Balloon pop: `balloon_K00..K15_<size>.png` for 1280x720, 390x844 and 844x390 (844x390 has 15 of 16).
- Scripts: `lim/harness.js`, `lim/cases.js`, `lim/runq.js` (Door runner), `lim/runb.js` (Balloon pop), `lim/an_door.py`, `lim/an_bal.py` in the same scratchpad.
