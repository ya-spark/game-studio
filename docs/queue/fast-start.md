# Fast start: a game loads one activity first (owner, 24 Dec 2026)

- Owner: "The loading of the games when i click a game is taking long time.. can you load only needed components and start the game?"
- Found: a Year 7 or 8 game read every question file (79 or 95) and lesson file (69 or 85) of the year before its first screen, 4 to 5 MB before compression; the engine, code and settings loaded in steps; the app code was asked for again on every click and the engine after 5 minutes.
- Built (games-web README, "Fast start"): one activity's pack first, the rest in the background; first files together and kept by the browser (`?v=<hash>`); best compression made at build time; the games list fetches the first files while the visitor chooses.
- First visit, Year 7, Chrome, compressed: about 3.8 MB in about 170 requests before, about 2.8 MB in about 20 now. Next game: only the page, the counts and one question file (tens of KB). Sizes measured from the builds, not timed in a browser.
- Not done, on purpose: splitting each game's code out. All the games together are about 6 percent of the app code; most of it is the Flutter framework.
- What is left in a first visit is the Flutter engine (1.5 MB) and the app code (0.95 MB).
