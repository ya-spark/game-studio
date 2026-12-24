# Public site, landing page and child-safe ads

- Status: pages and ad places pushed 24 Dec 2026 about 6:20 pm AEDT; ads ON since 24 Dec about 8 pm AEDT (games list 4498211146, side 7807075770, end of round 6493994106)
- Previous next step: owner restarts AdSense review, keeps Auto ads off, sends three ad unit ids (games list, side, phone results)
- Code: `games-web/site/ads.js` (the only ad switch), `games-web/scripts/site_pages.py` (landing, lessons, about, contact, privacy), `overlay/common/lib/web_product/web_ads.dart` (right column)

## Notes
- Owner 24 Dec: AdSense, child-safe ads only; open the site; landing page shows no games; keeps an "Under development, developers only" banner (a notice, not a lock; `BANNER` in site_pages.py).
- AdSense refused the site on 24 Dec for "Low value content". The banner may count against the next review: remove it before asking again if the owner agrees.
- Lessons are still marked draft in game-content.
