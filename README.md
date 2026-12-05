# Spice Route

Restaurant feedback SaaS using Next.js, Spring Boot, Spring Data JPA, Java 21 and PostgreSQL 16. This is a refactored release candidate, not a certified production deployment.

## Local development

Requirements: Java 21, Maven 3.9+, Node.js 22, Docker Desktop and Docker Compose.

From the project root:

```sh
docker compose up -d
```

The backend defaults match `compose.yaml`. To enable AI Insights locally, set a valid Gemini API key in the ignored `backend/.env.local` file, then restart the backend. Keep the file private. For example, on a new setup you can create it in zsh using a hidden prompt:

```sh
read -rs 'AI_API_KEY?Gemini API key: '
echo
(umask 077; printf 'AI_API_KEY=%s\n' "$AI_API_KEY" > backend/.env.local)
unset AI_API_KEY
mvn -f backend/pom.xml spring-boot:run
```

In a second terminal:

```sh
cd frontend
cp .env.example .env.local
npm ci
npm run dev
```

Open http://localhost:3000. The frontend forwards `/api/spice/*` to `BACKEND_URL`; this keeps browser sessions same-origin. Sign in again after upgrading. The old `NEXT_PUBLIC_API_URL` setting is no longer used. Backend health: http://localhost:8080/actuator/health.

For local account emails, run `docker compose up -d --wait mailpit`, add `PASSWORD_RESET_LOCAL_INBOX=true` to your existing `backend/.env.local`, and restart the backend. Request a confirmation at `/register` or a password reset at `/forgot-password`, then open the [local email inbox](http://localhost:8025). When Gmail or Resend is configured, both emails go to the recipient’s address.

To run the hosted SSLCOMMERZ sandbox locally, install `cloudflared` and save your sandbox store ID and password in the ignored `backend/.env.sandbox` file. Start the backend with `node scripts/local-sandbox.mjs` in place of the Maven command above. Keep the launcher running while using billing. See [sandbox checkout setup](docs/week5-lifecycle.md#sslcommerz-sandbox-checkout).

To seed a separate demo workspace, enable the local email inbox and run `python3 scripts/seed.py` from the root. The script completes email confirmation through Mailpit and requests a bearer session. Keep printed demo credentials private.

## Upgrade an existing local installation

1. Back up your database before changing code: `docker compose exec -T postgres pg_dump -U spice -d spice > ../spice-backup.sql`.
2. Stop the old frontend and backend, keep PostgreSQL and its existing volume.
3. Use the new source with the same Compose project name (`docker compose -p spice-route up -d` if needed) and database URL. Confirm the database is the intended one before booting the backend.
4. Flyway V1 is byte-for-byte preserved. V2 adds indexes and V3 adds rate-limit buckets. Do not edit V1, run `flyway clean`, or remove Docker volumes.
5. Reinstall frontend dependencies, restart backend and sign in again. Verify the workflows in `docs/verification.md`.

## Restaurant ordering

See [Week 6 ordering and service](docs/week6-ordering.md) for waiter sign-in, branch menus, table QR ordering, kitchen workflows, order-linked feedback, plan capacity, and staging migration steps.

## Design and architecture

The backend uses domain entities, JPA repositories, feature services, request controllers and Spring Security. Data access uses Spring Data JPA and JPQL alongside parameterized SQL through JdbcTemplate for workflows such as orders, subscriptions, and reporting. Schema changes are SQL migrations managed by Flyway. Hibernate validates the schema and does not create/drop tables. QR generation is separated from the HTTP controller. AI generation is split into provider, redaction, validation and persistence.

Browser authentication uses hashed, revocable, 12-hour opaque sessions with HttpOnly SameSite=Lax cookies. Trusted API clients can request bearer tokens using `X-Session-Mode: bearer`. Protected APIs deny access by default and enforce roles and branch ownership. Rate limits are stored in PostgreSQL with row locks. On Vercel, configure the shared proxy secret described in [deployment](docs/deployment.md#network-rate-limits) so the backend can distinguish clients behind the proxy. Local and unsigned traffic uses the direct peer address. Account and table limits provide additional protection.

AI outputs reference actual comment indices. Counts and examples are calculated server-side; malformed/empty reports are rejected. The primary model and optional fallback are configurable. The semantic accuracy of the analysis still requires review, and regex/literal redaction does not guarantee that arbitrary free text contains no personal information. Do not send sensitive customer comments to an AI provider without an appropriate privacy policy and consent/contractual basis. Model availability, quota, and privacy terms are provider-dependent.

## Deployment

See `docs/deployment.md`. The backend and frontend have Dockerfiles; use a managed PostgreSQL instance such as Neon if appropriate. Set secrets through your host's secret manager, never in Git. Use HTTPS and `SECURE_COOKIES=true` in production. Configure `PUBLIC_URL` and `ALLOWED_ORIGINS` to the exact frontend origin. `BACKEND_URL` is a frontend server/build variable, not a client-side secret. Build with the real backend origin. The Next.js proxy must support the maximum AI request duration; select hosting accordingly.

## Verification

```sh
mvn -f backend/pom.xml clean verify
cd frontend
npm ci
npm run format:check
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

GitHub Actions runs Maven verification plus frontend formatting, type checking, the production build, and Playwright browser tests. Backend integration tests use PostgreSQL through Testcontainers and require Docker. The browser suite checks the interface with local API fixtures. See [verification](docs/verification.md) for hosted smoke tests.

## Refinement release

See [Refinement release and acceptance checks](docs/refinement-release.md) before upgrading an existing database.

## Cloud Deployment

- Database: Neon PostgreSQL (Singapore)
- Backend: Spring Boot hosted on Railway
- Frontend: Next.js
- Database migrations: Flyway
- AI provider: Google Gemini
- Sensitive credentials are managed through environment variables.
