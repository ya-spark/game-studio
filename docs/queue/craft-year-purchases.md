# Craft apps: buy a year of a subject (no ads)

Owner decisions (voice and thread, 26 Dec 2026, about 2:40 am AEDT):
- No ads in the Craft apps. No subscription. One product is one subject of one year, bought once, A$5.99.
- A grown-up check before every purchase.
- Free in each product: the first outcome of that year. Outcome names are never shown.
- Only revised content is sold: Year 7 and Year 8 maths. Other products stay hidden; their content stays free.
- Content and products for the other years come before the apps go to production.
- Coin packs, Remove Ads and Full Unlock are gone (coins are still earned by playing).

Plan doc: https://claude.ai/artifact/AiP9D34HzdAeU6n2WtseTb

## Built (26 Dec 2026, AEDT)
- game-factory `craft/shell` 8afe420; games-phone 3d4f857; game-content 65d1456; public fb77c3d.
- Tracker and export: `game-content/store_products.yaml`, `scripts/export_app_products.py --app <app> --dest <games-phone>/apps/<app>`.
- Ranger: 69 Year 7 topics (5 free), 90 Year 8 topics (4 free). 135 Year 7 questions with figures are left out (the pinned game code cannot draw them). The daily drip of new questions is gone.

## Left
- Owner: create `bundle_7_maths` and `bundle_8_maths` in Play Console at A$5.99; phone test with a test purchase.
- The website builds Craft from the old `game-craft-*` repos: it is unchanged and keeps this content free (owner to decide).
- Check the billing library against Play's minimum before the first upload.
