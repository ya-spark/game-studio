# Content editor: your setup checklist (owner steps)

Claude never holds a token or password. You do these steps. Do them when the editor build is reported ready. Spec: `docs/specs/content-editor.md` (sections 6, 8).

## A. On GitHub (browser)
1. **Editor token.** GitHub > Settings > Developer settings > Fine-grained tokens > Generate.
   - Only repository: `ya-spark/game-content`. Permission: Contents = Read and write. Nothing else.
   - Set an expiry (for example 90 days). Copy it once. Put the expiry date in your calendar.
2. **No second token (owner, 16 Dec).** Going live does not use a pin token or a workflow in `game-content`. The `bump-content-pin` workflow in `game-studio` moves the `game-content` pin every day at 6:43 am AEDT (it uses the existing `CROSS_REPO_TOKEN`). Saved edits go live at the next daily run, or run the workflow by hand.

## B. On the VPS (SSH)
3. Make a service user with no login: `useradd --system --shell /usr/sbin/nologin amc`.
4. Make folders: `/opt/amc` (program files), `/etc/amc` (secrets, mode 0700, owner `amc`), `/var/log/amc`.
5. Do not copy the programs by hand. GitHub builds both and installs them over SSH. Do the deploy steps in `game-content/editor/deploy/README.md` (a sudo rule for the SSH user (no new secrets: the workflow `deploy-editor` is in game-studio and uses the games deploy secrets)), then run the `deploy-editor` workflow once (Actions in game-studio). Done 16 Dec: token file step 6 (the token is in place).
6. Put the editor token (step 1) in `/etc/amc/github-token`, mode 0600, owner `amc`.
7. Make the password: run `/opt/amc/amc hash-password` (asks twice, prints a hash). Put the user name and the hash in `/etc/amc/auth`, mode 0600. Use 16 or more characters.
8. Install the `amc.service` file (Claude supplies it): it listens on `127.0.0.1:7090`, restarts on failure. Then `systemctl enable --now amc`.
9. **Caddy:** add one route so `activemindcraft.com/editor/*` goes to `127.0.0.1:7090`, with HTTPS and `X-Forwarded-For` passed on. No Cloudflare for this route (your decision).

## C. First test
10. Open `https://activemindcraft.com/editor/`, sign in, open a pack (browse only first).
11. Make one small edit on a test item, save, and check a new commit appears in `game-content` and, after 6 to 8 minutes, the change is live.

## D. Later
12. Before the token expires, make a new one and replace `/etc/amc/github-token`. If saving fails with "Saving is off: token problem", this is why.
13. If a token leaks: revoke it in GitHub. It can write to `game-content` only.

## Also needed for W8 and Cloudflare (when you add it)
14. Add a Cloudflare rule that does not cache game pages or `/editor/*`.
