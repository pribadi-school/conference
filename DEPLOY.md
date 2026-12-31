# Conference deployment on cPanel

The public repository contains the runtime code, static branding, anonymous seed data and setup instructions. A push to GitHub makes a release available. Deploy it through cPanel only after completing the setup below.

## 1. Prepare the host

1. Create the domain `conference.pribadidepok.sch.id` with HTTPS. Keep the app, configuration, Git checkout and private uploads outside the domain’s public document root.
2. In **MySQL Databases**, create a database and a dedicated database user. The app supports MySQL 8 and MariaDB 10.11. Assign schema migration and read/write permissions on that database only. Record the full cPanel-prefixed names.
3. In **Setup Node.js App**, create a Production app at the root URL of the conference domain. Use application root `conference-app` and startup file `app.js`. Passenger supplies `PORT`. Keep the generated Node environment activation command. The app needs Node 20.19 or newer. [Node’s release list](https://nodejs.org/en/about/previous-releases) marks the requested Node 20 line as end-of-life. Prefer a supported LTS such as Node 26 if offered.
4. Ensure Bash, rsync and npm are available. In Terminal, save the activation command supplied by cPanel in `~/.conference-node` if Node is unavailable to deployment tasks. Use only the environment activation portion, omitting any trailing change of directory. This file is sourced as shell code. Restrict it to the cPanel user.
5. In **Git Version Control**, clone `https://github.com/pribadi-school/conference.git` into `~/repositories/conference` and select `main`. Keep this checkout clean. See [cPanel’s Git deployment guide](https://docs.cpanel.net/knowledge-base/web-services/guide-to-git-deployment/).

## 2. Configure Google and the application

Create a Google OAuth web application with an external audience so participants can use personal Google accounts. Configure the consent screen, test users while testing, and the OpenID, email and profile scopes. Register these exact redirect URIs.

- `https://conference.pribadidepok.sch.id/auth/google/callback`
- `https://conference.pribadidepok.sch.id/speaker/auth/google/callback`

The [Google OpenID Connect flow](https://developers.google.com/identity/openid-connect/openid-connect) uses the subject identifier for accounts. The speaker flow checks both the hosted domain claim and verified email after callback.

Copy `.env.example` to `~/conference-app/.env` once, set permissions to 600 and edit it in a private terminal or File Manager. Both the CLI and Passenger must read the same values. Never save credentials in the checkout.

| Setting | Value |
| --- | --- |
| `NODE_ENV`, `BASE_URL` | `production`, `https://conference.pribadidepok.sch.id` |
| `PORT`, `TRUST_PROXY_HOPS` | Remove the local port override. Use the host’s verified proxy hop count. Use 1 only behind a single trusted proxy that sets the forwarding headers. Confirm Express sees HTTPS and the correct client IP. |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | cPanel database details. Set `DB_SOCKET` only if the host supplies a Unix socket. |
| `SESSION_SECRET` | An independent random secret from `openssl rand -hex 32`. Rotation signs out existing sessions. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The Google web client credentials |
| `CHAIR_NAME` | Public signature for the participant welcome letter |
| `DAILY_CHALLENGE_START` | Registration opening date in WIB as `YYYY-MM-DD`. The default is `2026-12-15`. The last challenge is on 4 February 2027. |
| `ADMIN_EMAILS` | Comma-separated committee Google addresses for initial access |
| `UPLOAD_DIR`, `SPEAKER_GUIDE_DIR`, `SLIDES_TEMPLATE_URL`, `MAIL_*` | Private photo and guide directories, the approved slides link, and SMTP settings. See the portal sections below. |

## 3. Deploy and provision

1. Record the active commit and back up the application, database, and private uploads. Use **Manage → Pull or Deploy → Update from Remote**, review the commit and choose **Deploy HEAD Commit**. The [deployment config](.cpanel.yml) runs [deploy.sh](scripts/deploy.sh). It installs production packages in a temporary directory, checks the production configuration and Sharp there, then runs the migrations. Successful staging allows it to mirror the runtime files and touch `tmp/restart.txt`. The script preserves the host’s module symlink, `.env` and private uploads. Keep custom files outside the managed directories.
2. Check the deploy log. Verify `https://conference.pribadidepok.sch.id/healthz` returns HTTP 200 and `{"status":"ok"}`. Check the root page, logo and fonts.
3. In the activated environment, change to `~/conference-app`. Run `npm run seed -- --slots-only` to load the four-day timetable with 44 unassigned sessions. The committee can then assign speakers as they register. To load an approved timetable and roster together on a fresh database, run `npm run seed -- "$HOME/private/conference-data.json"` after placing the reviewed JSON there. Choose one command for the first import.
4. Have each listed admin authenticate through `/admin`. After the pending setup message, run `npm run set-admin-pin -- admin@example.org` with that person’s actual address. Enter and confirm a unique 6–12 digit PIN at the hidden prompts. The hash is tied to the Google account. Changing it invalidates previous unlocks. A database `admin` role also grants access to the PIN step.
5. School speakers can register at `/speaker`. Use **Submissions → Speaker profiles and access** to manage their accounts. Use **Programme** to assign their sessions.
6. In **Cron Jobs**, schedule hourly cleanup using the absolute Node path from the activated environment. Replace the example paths with the account’s actual paths. No resident worker is required.

```sh
cd /home/ACCOUNT/conference-app && /home/ACCOUNT/nodevenv/conference-app/VERSION/bin/node scripts/cleanup.js
```

## 4. Live verification and recovery

- Run the deployment migration before serving the new pages. The schedule comes from the programme seed. Speaker profiles and talk descriptions stay private until publication. Do not use the demo publication script on the live site.
- Choose a session as a guest, sign in, complete registration and check that the plan contains the chosen session and four keynotes. Verify that attendance remains zero. Check the letter signature, share-card PNGs, and read state of announcements.

- Test personal participant sign-in, a returning school speaker, a first-time school speaker and a personal account trying to enter the speaker portal. Check rejection and sign-out.
- Test admin sign-in, incorrect PIN, unlock, lock and PIN rotation. Confirm a refresh or Passenger restart preserves valid sessions. Inspect secure cookies and proxy configuration if a callback loses its session.
- Confirm `.env`, the checkout, scripts and raw design files are unavailable over HTTP. HTTP request throttles are per Node process. For multiple Passenger processes, configure shared limits at the hosting layer before public traffic.
- If a deploy fails, pause traffic and check the cPanel log and current revision. A staging failure leaves the previous runtime files in place. Earlier migration statements can still have taken effect. Check `schema_migrations` and correct the cause before retrying.
- If failure occurs during or after the runtime copy, restore the previous runtime and its matching production dependencies, keep the private environment and uploads in place, and restart Passenger. The rehearsal confirmed that Milestone E can run with the additive Daily Challenge tables still present. For other schema changes, check migration compatibility and use the matching database backup if required. If a database restore would discard writes made since the backup, preserve those records first. Verify `/healthz`, the home page, a stylesheet and sign-in before reopening traffic. Publish a revert commit in Git if the release itself needs to be withdrawn.

## Speaker portal

- Set `UPLOAD_DIR` to an absolute directory outside the web root. Give the Passenger user write access. Back up this directory with the database so saved profile and published photos remain available. Verify `node -e "require('sharp')"` in the cPanel Node environment during setup.
- A first-time speaker with a verified school Google account receives a roster entry. Previously linked accounts retain their roster entries. Disabling an account's speaker access in the committee portal blocks speaker sign-in. Session access follows the assignments in `session_speakers`.
- Unpack the private speaker guide package outside the web root and set `SPEAKER_GUIDE_DIR` to the resulting directory. Keep `index.html` and `img/` together and use `/speaker/guide/img/` for image URLs. Place `en.pdf` and `id.pdf` alongside the HTML if available. Local development defaults to `tmp/speaker-guide`. The portal serves these files to signed-in speakers.
- Set `SLIDES_TEMPLATE_URL` when the approved Canva template is available.
- Verify that a speaker can save a photo and an 80–150-word profile, save a session draft, submit the session and see its revision history. Confirm the two partners share the same session. Use the committee review screen to request a revision, approve a submitted version, then publish the approved revision. Review profile and session publications separately.

## Committee operations

- **Landing Page Photos → Open Photo Studio** generates conference portraits after an administrator uploads a source photo and selects a theme. Set the optional `OPENAI_API_KEY` in the server environment to enable edits. Generated portraits stay in that administrator’s studio until they choose **Add to collage**. The staging photo is cleared when the job finishes.
- Schedule `scripts/process-photo-studio.js` with the activated Node environment every minute if Photo Studio is enabled, so queued jobs can continue after a Passenger restart. The dashboard also starts work when jobs are submitted or viewed. Back up the database to retain studio drafts and published portraits.

- Google sign-in and the personal PIN are required for the committee dashboard, exports and code display. Reviewers can see private revisions and photos. A publication copies the exact approved version to the public programme. Later drafts remain private.
- Use the programme builder to reorder the playlist and edit roster assignments. Working titles stay in the committee and speaker workflow until a session revision is published.
- Set `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASSWORD` and `MAIL_FROM` before checking **Also send by email**. Portal announcements appear immediately. With SMTP configured, run `npm run send:announcements` from the activated app environment under cPanel Cron every five minutes, or invoke its CLI with the known absolute Node path. The worker processes up to 10 messages per run, requires encrypted SMTP and retries failed sends. Verify delivery with a test account before mailing the conference roster.
- Use Stream and codes to prepare validity windows and reveal the codes. Replacing a code invalidates its previous value and changes its window. Re-generate outstanding codes after rotating `SESSION_SECRET`. Confirm the committee can generate and display a code, and a registered participant can redeem it only within its window in WIB.

## Attendance and certificates

- Enter signatory names under **Admin → Certificates** before the first code window opens. An issued certificate keeps its recipient name, confirmed attendance total, signatories and verification code. Signatory changes apply to new issues.
- **Watch Live** records attendance once per session per participant. A participant needs five confirmed sessions on each of the four days, including each day's keynote. The speaker certificate becomes available after the committee marks the assigned session **Aired**.
- The committee can issue up to 50 eligible certificates per batch, download existing certificates and queue a resend to the recipient's account email. If the recipient's account has an existing certificate, a new issue or resend preserves its original verification code.
- With SMTP configured, run `npm run send:certificates` from the activated app environment under cPanel Cron every five minutes, or invoke `scripts/send-certificates.js` with the known absolute Node path. Check delivery status in **Admin → Certificates**. The worker retries failures and sends the original certificate. Use a test address for the first delivery.
- Set `BASE_URL` to the public HTTPS origin before issuing certificates. Scan the sample issue's QR code and check `/verify` on the actual domain. The public verifier shows the recipient name, certificate type, event and issue date.

## Daily Challenge

- Migration `007_daily_challenge.sql` installs the approved 40 questions. **Admin → Quiz bank** lets the committee add, edit or deactivate questions, with at least two active questions required. Today’s questions, choices and explanations stay fixed in WIB.
- Verify that two accounts see the same puzzle and quiz, and that an account with both roles sees the same stamps from either portal. Try a wrong quiz answer, then reload and confirm the explanation and saved first choice. Verify a successful Sudoku, a completed check-in and the quiz stamp after two correct choices. A stale form from the previous WIB date should redirect to the current challenge with a message.
- Verify the displayed registration opening date before making the website public. The challenge closes at midnight WIB following 4 February. The 14-day history remains available.

## Release verification

The local release checks cover the Node and MySQL test suite, Chromium at 360 and 1440 px, keyboard day tabs, focus return, reduced motion, and an interrupted speaker profile submission. The cPanel rehearsal used a local runtime layout and a disposable MySQL database. It exercised the upgrade from Milestone E, an invalid database configuration, and rollback to the prior runtime.

Live Passenger, Google OAuth, SMTP, and the approved stream and roster configuration require verification on the hosting account.
