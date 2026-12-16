# PDSC 2027

The conference app includes the public programme, registration, participant and speaker portals, and committee controls. The approved [plan](PLAN.md) links to the private local export. [Deployment](DEPLOY.md) covers cPanel and Google configuration.

## Current scope

Guests can plan sessions on `/`. Their choices merge into the account on sign-in. The four keynotes are mandatory. A participant completes registration at `/participant/register` and lands on the welcome letter at `/participant`. Set `CHAIR_NAME` in the local environment for the signature. The programme supports day tabs, search and language filters. Share-card photos are processed in the browser.

The public pages only read published speaker and session snapshots. Speakers edit their private profile and session from their portal. The committee dashboard reviews and publishes exact revisions, manages the programme and prepares event communications. A stream becomes available when the day has an 11-character YouTube video ID in `streams`. Registered participants redeem attendance codes on Watch Live and download their certificate once eligible. Speakers can download a certificate after their premiere is confirmed. Certificates carry a code and QR link for public verification.

The Daily Challenge shares a check-in, a 6×6 Sudoku and two quiz questions between both portals. Progress follows the signed-in account. Each challenge opens at midnight WIB. Committee edits to the quiz bank apply to future days. The last challenge opens on 4 February 2027.

## Local setup

Use MySQL 8 or MariaDB 10.11, and Node.js with npm. The compatibility minimum is Node 20.19. Prefer a supported LTS release for new installations.

1. Create a clean UTF-8 database and assign a dedicated user with schema and data permissions on that database.
2. Run `npm ci`. Copy `.env.example` to `.env` and set `DB_NAME`, `DB_USER`, `DB_PASSWORD` and `DB_HOST`. Use `DB_SOCKET` for a local socket if needed. Generate a random `SESSION_SECRET` with `openssl rand -hex 32`.
3. Run `npm run migrate`, then choose **one** seed command below. Start with `npm run dev` and visit [localhost:3217](http://localhost:3217). Check [database readiness](http://localhost:3217/healthz).
4. For real sign-in, create a Google web client, register the two local redirects below and set both Google variables. Restart after editing `.env`. Leaving both blank in development shows a preview with sign-in disabled. There is no local login bypass.

| Seed command | Intended use |
| --- | --- |
| `npm run seed` | Anonymous development sample with the conference timing and duo structure |
| `npm run seed -- design-export/assets/data/conference-data.json` | Private local export, used only with a separate empty database |

For a local demo with anonymous published speakers, language tags and two announcements, run `npm run seed:demo` once after the default anonymous seed. The private roster seed leaves all profiles unpublished.

Both programme seeds are transactional and leave an existing programme unchanged. Neither grants access. Migration history includes checksums. Add a new numbered SQL file for a schema change. Keep each DDL statement restartable and end it with a semicolon followed by a newline.

### Google redirects for local development

- `http://localhost:3217/auth/google/callback`
- `http://localhost:3217/speaker/auth/google/callback`

Use the same origin in `BASE_URL`. The committee uses the first callback. See [DEPLOY.md](DEPLOY.md) for speaker and committee provisioning.

Speakers register at `/speaker` using their school Google account. The first sign-in creates their speaker roster entry. The committee can manage speaker access and assign sessions. The default local guide directory is `tmp/speaker-guide`. Configure private photo storage with `UPLOAD_DIR` and a guide directory with `SPEAKER_GUIDE_DIR` for production.

## Tests

- `npm test` runs configuration, signed-token, Sudoku and streak checks without MySQL. Set the database variables below to enable the corresponding integration suites.
- Create a disposable MySQL database ending in `_test` and grant the configured database user access to it. Run `TEST_DB_NAME=pdsc_a_test npm test` to exercise HTTP and session behaviour. The suite migrates, seeds and inserts synthetic test records into that database. Use a fresh test database for a clean run.
- Google token tests use a local signing key and a simulated provider. Actual Google and Passenger checks are in the deployment guide.

- Set `TEST_SPEAKER_DB_NAME` to a separate, clean database ending in `_test` to exercise speaker profile validation, re-encoded photos and concurrent duo edits.

- Set `TEST_COMMITTEE_DB_NAME` to a separate, clean MySQL database ending in `_test` for the committee integration tests.

- Set `TEST_ATTENDANCE_DB_NAME` to a separate, clean MySQL database ending in `_test` to exercise attendance, certificate issuance, verification and queued delivery. The suite uses a test mail transport.
- Set `TEST_DAILY_DB_NAME` to a separate, clean MySQL database ending in `_test` to test WIB rollover, concurrent requests from both portals, locked first answers and quiz-bank edits.
