# Year 8 maths content build (private, running note)

Owner, 21 Dec 2026 (7:18 pm AEDT "OK start now"): build Year 8 maths the way Year 7 was built ([y7-content-build.md](y7-content-build.md)). Plan approved: 16 outcomes, 85 activities (act_0085 to act_0169), listed in game-content `hierarchy.yaml` (Year 8 order) and `docs/hierarchy/year-8.md`. Every official Year 8 maths content description is covered (private mapping in the plan doc and in the `codes` of each activity). Revision topics and extensions that no description needs were dropped (owner: keep around 85).

Rules: our own names and wording; questions from our own generators (`scripts/gen/gen_y8_oNN.py`, library `y8lib.py`, a thin wrapper of `y7lib.py` with the year set to 8 and staging in `staging/y8/`); every answer recomputed by a checker (`check_y8_oNN.py`, with `--require20` and `--mutate`); lessons written fresh (`status: draft`). No book, publisher, author or curriculum name anywhere public (code, content, file names, commits); no page numbers or ISBN. Packs `maths_8_act_NNNN`, staged in `staging/y8/`, NOT registered: Year 8 stays hidden until the owner switches it on. Owner rule (21 Dec 2026): merge and deploy right after each change, in the sub agent itself. No browser checks and no visits to the live site (owner).

| # | Outcome | Activities | Status |
|---|---|---|---|
| 1 | Negative numbers and roots | act_0085 to act_0088 (4) | staged, 564 items, 21 Dec 7:39 pm AEDT |
| 2 | Algebraic expressions | act_0089 to act_0094 (6) | staged, 816 items, 21 Dec 7:41 pm AEDT |
| 3 | Brackets and indices | act_0095 to act_0098 (4) | staged, 616 items, 21 Dec 7:38 pm AEDT |
| 4 | Equations and inequalities | act_0099 to act_0107 (9) | staged, 1323 items, 21 Dec 7:44 pm AEDT |
| 5 | Area and circles | act_0108 to act_0111 (4) | staged, 588 items, 21 Dec 8:04 pm AEDT |
| 6 | Volume and time | act_0112 to act_0114 (3) | staged, 412 items, 21 Dec 8:04 pm AEDT |
| 7 | Right-angled triangles | act_0115 to act_0118 (4) | staged, 598 items, 21 Dec 8:03 pm AEDT |
| 8 | Fractions and decimals | act_0119 to act_0121 (3) | staged, 441 items, 21 Dec 8:06 pm AEDT |
| 9 | Percentages and money | act_0122 to act_0127 (6) | staged, 881 items, 21 Dec 8:30 pm AEDT |
| 10 | Ratios and rates | act_0128 to act_0135 (8) | staged, 1172 items, 21 Dec 8:35 pm AEDT |
| 11 | Position in three dimensions | act_0136 to act_0136 (1) | staged, 155 items, 21 Dec 8:21 pm AEDT |
| 12 | Straight-line graphs | act_0137 to act_0143 (7) | staged, 1024 items, 21 Dec 8:27 pm AEDT |
| 13 | Transformations, congruence and similarity | act_0144 to act_0152 (9) | staged, 1310 items, 21 Dec 10:49 pm AEDT |
| 14 | Data displays | act_0153 to act_0161 (9) | staged, 1211 items, 21 Dec 10:49 pm AEDT |
| 15 | Summarising data | act_0162 to act_0164 (3) | staged, 444 items, 21 Dec 8:49 pm AEDT |
| 16 | Probability | act_0165 to act_0169 (5) | staged, 764 items, 21 Dec 10:50 pm AEDT |

Build notes per outcome: `game-content/docs/outcome-builds/y8-outcome-NN.md`.

## Done, 21 Dec 2026 10:54 pm AEDT
All 85 activities staged in game-content `staging/y8/` (12,319 questions, 85 draft lessons), every checker passing with `--require20 --mutate`, Dart from-csv byte-identical and validate 0 errors, hierarchy check 0 problems, leak check 0. Pin f9b8979; deploy-games-web green. Not registered: Year 8 stays hidden until the owner switches it on (an `activate_y7.py`-style step for Year 8 is still to write). `deploy-editor` fails in its server tests on main since before this work. New Flutter figure kinds needed are listed in each `docs/outcome-builds/y8-outcome-NN.md`.

## Live, 21 Dec 2026 11:20 pm AEDT
Owner: "Make Year 8 Live." Switched on with `python3 scripts/gen/activate_y7.py --year 8 act_0085 ... act_0169` (the script now takes --year and runs every Year 8 outcome checker first: all passed with --require20). topics.yaml gains the 85 keys under `maths: 8:` (Year 7 block unchanged), packs moved to `packs/` without `status: draft`, skills.yaml only gains entries, hierarchy status built. Dart validate of all 301 packs: 0 errors; 154 lessons 0 errors. The five old Year 8 packs stay live beside them. Deployed with a deploy-games-web dispatch (games y7, the Years 7 to 10 build). No topic art yet for act_0085 to act_0169 (plain icon).
