# PDSC 2027

Milestone A provides an Express and EJS conference entry page, Google OpenID Connect, MySQL-backed sessions, three access levels, and the cPanel deployment scripts. The full conference pages are scheduled in [PLAN.md](PLAN.md). Its design links refer to the private local export.

## Local setup

Use MySQL 8 and Node.js with npm. The compatibility minimum is Node 20.19. Prefer a supported LTS release for new installations.

1. Create a clean UTF-8 database and assign a dedicated user with schema and data permissions on that database.
2. Run `npm ci`. Copy `.env.example` to `.env` and set `DB_NAME`, `DB_USER`, `DB_PASSWORD` and `DB_HOST`. Use `DB_SOCKET` for a local socket if needed. Generate a random `SESSION_SECRET` with `openssl rand -hex 32`.
3. Run `npm run migrate`, then choose **one** seed command below. Start with `npm run dev` and visit [localhost:3217](http://localhost:3217). Check [database readiness](http://localhost:3217/healthz).
4. For real sign-in, create a Google web client, register the two local redirects below and set both Google variables. Restart after editing `.env`. Leaving both blank in development shows a preview with sign-in disabled. There is no local login bypass.

| Seed command | Intended use |
| --- | --- |
| `npm run seed` | Anonymous development sample with the conference timing and duo structure |
| `npm run seed -- design-export/assets/data/conference-data.json` | Private local export, used only with a separate empty database |

Both seeds are transactional and leave an existing programme unchanged. Neither grants access. Migration history includes checksums. Add a new numbered SQL file for a schema change. Keep each DDL statement restartable and end it with a semicolon followed by a newline.

### Google redirects for local development

- `http://localhost:3217/auth/google/callback`
- `http://localhost:3217/speaker/auth/google/callback`

Use the same origin in `BASE_URL`. The committee uses the first callback. See [DEPLOY.md](DEPLOY.md) for speaker and committee provisioning.

## Tests

- `npm test` runs configuration and signed-token checks offline. The integration suite is skipped unless `TEST_DB_NAME` is set.
- Create a disposable MySQL database ending in `_test` and grant the configured database user access to it. Run `TEST_DB_NAME=pdsc_a_test npm test` to exercise HTTP and session behaviour. The suite migrates, seeds and inserts synthetic test records into that database. Use a fresh test database for a clean run.
- Google token tests use a local signing key and a simulated provider. Actual Google and Passenger checks are in the deployment guide.
