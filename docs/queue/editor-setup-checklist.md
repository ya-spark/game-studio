# Content editor: your setup checklist (owner steps)

Claude never holds a token or password. You do these steps. Reworked 17 Dec 2026, 5:10 pm AEDT: **pull and publish, no GitHub token on the VPS.** The editor is Node in a Docker container (no systemd, no sudo, no service user). Spec: `docs/specs/content-editor.md` (sections 6, 8). Short version for the VPS: `content-editor/deploy/README.md`.

## A. On GitHub (browser)
1. **No editor token any more.** Nothing to create. The `CROSS_REPO_TOKEN` and `VPS_SSH_*` secrets in game-studio, which the games deploy already uses, are the only secrets involved.
2. **Optional cleanup on the VPS:** `/etc/amc/github-token` (made 16 Dec) is not read by anything now. Delete it (`rm /etc/amc/github-token`), and revoke that fine-grained token in GitHub > Settings > Developer settings.

## B. On the VPS (SSH), one command per step
3. In game-studio on GitHub: Actions > **deploy-editor** > Run workflow. It builds the checker and the image on the VPS, loads the latest `game-content` into the editor's working copy, and ends green with a warning: `/etc/amc/auth` is missing.
4. Make the password line (asks for a user name and a password twice, at least 9 characters, 12 or more advised; nothing is shown or logged; writes `/etc/amc/auth`, mode 0600):
   `docker run --rm -it --user "$(stat -c %u:%g /etc/amc)" -v /etc/amc:/etc/amc amc-editor:latest node server.js hash-password /etc/amc/auth`
5. **Caddy:** DONE (owner, 17 Dec). The route already exists in `/home/track/pro/_infra/Caddyfile.prod`: `/editor/*` goes to `127.0.0.1:7100` with `X-Forwarded-For`, and `/editor` redirects to `/editor/`. Port 7090 is the /writer app, not the editor. Reference: `content-editor/deploy/Caddyfile.snippet`.
6. Run **deploy-editor** again (step 3). It starts the container `amc-editor`, checks it is healthy, and rolls back to the previous image if not.

## C. First test
7. Open `https://activemindcraft.com/editor/`, sign in, open a pack (browse only first).
8. Make one small edit on a test item and save. The History page shows it as "Not published". Nothing has gone to GitHub.
9. In game-studio: Actions > **publish-content-edits** > Run workflow (owner only; tick dry_run first if you want to see it apply and check without pushing). It reads the edits from the VPS, commits them to `game-content` as `Content editor`, runs the checker, pushes `game-content` `main`, moves the pin and pushes it. `deploy-games-web` then makes it live. The History page shows "Published".

## D. Everyday use
10. Edit and save as often as you like. Publish when you want the edits live (step 9).
11. **deploy-editor refuses while edits are unpublished** (red run, "Run the publish-content-edits workflow first", nothing changed). Publish, then deploy again. It runs itself after every publish (the pin push), and finds nothing to refuse.
12. If publishing says the edits do not apply: `game-content` main changed the same pack since. Nothing was pushed. Undo the edit in the editor, or ask Claude to merge it by hand.
13. Logs: `docker logs amc-editor`; edit log `docker exec amc-editor cat /var/log/amc/edits.log`; unpublished list `docker exec amc-editor node server.js unpublished`.

## Also needed for W8 and Cloudflare (when you add it)
14. Add a Cloudflare rule that does not cache game pages or `/editor/*`.
