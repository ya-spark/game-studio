# Cloudflare in front of the site and longer caching (queued, owner 21 Dec 2026)

- Status: QUEUED 6:05 pm AEDT 21 Dec 2026. Owner: "We will do cloudflare later" and "2,6 QUEUE".
- What: put the Cloudflare proxy in front of activemindcraft.com and give long cache lifetimes to wasm, fonts and content packs. Compression already runs in the Node server (`scripts/serve-static.cjs`); Caddy must not compress again (the server skips responses that already carry Content-Encoding).
- Who: owner and VPS side (Cloudflare account and DNS are owner-only). Claude can prepare the cache headers in the server when asked.
- Next: the owner says when; then measure load times after real use.
