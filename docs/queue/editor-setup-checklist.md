# Content editor: your setup checklist (owner steps)

Claude never holds a token or password. You do these steps. Rewritten 17 Dec 2026, 12:20 am AEDT: the editor is Node in a Docker container (no systemd, no sudo, no service user, no binaries to copy). Spec: `docs/specs/content-editor.md` (sections 6, 8). Short version for the VPS: `game-content/editor/deploy/README.md`.

## A. On GitHub (browser)
1. **Editor token.** GitHub > Settings > Developer settings > Fine-grained tokens > Generate.
   - Only repository: `ya-spark/game-content`. Permission: Contents = Read and write. Nothing else.
   - Set an expiry (for example 90 days). Copy it once. Put the expiry date in your calendar.
   - Done 16 Dec: the token is in `/etc/amc/github-token` on the VPS.
2. **No second token (owner, 16 Dec).** Going live does not use a pin token or a workflow in `game-content`. The `bump-content-pin` workflow in `game-studio` moves the `game-content` pin every day at 6:43 am AEDT (existing `CROSS_REPO_TOKEN`). Saved edits go live at the next daily run, or run that workflow by hand.

## B. On the VPS (SSH), one command per step
3. `/etc/amc/github-token` exists (mode 0600). Done.
4. In game-studio on GitHub: Actions > **deploy-editor** > Run workflow. It builds the checker and the image on the VPS and ends green with a warning: `/etc/amc/auth` is missing.
5. Make the password line (asks for a user name and a password twice, 16 or more characters; nothing is shown or logged; writes `/etc/amc/auth`, mode 0600):
   `docker run --rm -it --user "$(stat -c %u:%g /etc/amc)" -v /etc/amc:/etc/amc amc-editor:latest node server.js hash-password /etc/amc/auth`
6. **Caddy:** add `game-content/editor/deploy/Caddyfile.snippet` to the activemindcraft.com block and reload Caddy: `/editor/*` goes to `127.0.0.1:7090`, with HTTPS and `X-Forwarded-For` passed on. No Cloudflare for this route (your decision).
7. Run **deploy-editor** again (step 4). It starts the container `amc-editor`, checks it is healthy, and rolls back to the previous image if not.

## C. First test
8. Open `https://activemindcraft.com/editor/`, sign in, open a pack (browse only first).
9. Make one small edit on a test item, save, and check a new commit appears in `game-content`. It goes live at the next daily pin move (or run `bump-content-pin`).

## D. Later
10. Before the token expires, make a new one, replace `/etc/amc/github-token`, then `docker restart amc-editor`. If saving fails with "Saving is off: token problem", this is why.
11. If a token leaks: revoke it in GitHub. It can write to `game-content` only.
12. Logs: `docker logs amc-editor`; edit log `docker exec amc-editor cat /var/log/amc/edits.log`.

## Also needed for W8 and Cloudflare (when you add it)
13. Add a Cloudflare rule that does not cache game pages or `/editor/*`.
