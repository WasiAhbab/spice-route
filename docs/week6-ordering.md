# Week 6 ordering and service

Week 6 adds branch-scoped menus, waiter accounts, QR self-ordering, kitchen operations, order slips, feedback, and restaurant-local recommendations. The existing Spring Boot + Next.js app, session authentication, owner/manager permissions, billing, and feedback workflows remain in place.

## What is included

- A restaurant-wide menu catalog with branch availability, stock toggles, and branch price overrides.
- A dedicated `/waiter/login` sign-in for owner-provisioned waiter accounts. Waiters only see branches assigned to their account and cannot use owner, manager, staff administration, subscription, or platform admin endpoints.
- New table QR codes open `/menu/{table-token}`. Old QR links to `/feedback/{table-token}` continue to use the legacy feedback flow.
- Anonymous guest and assigned-waiter orders with stable human order tokens, opaque public order tokens, item and price snapshots, request idempotency, and branch-level database constraints.
- A mobile kitchen board and waiter order history with validated order state transitions and an event timeline. The kitchen board polls every three seconds and order history every ten seconds.
- Printable order slips with feedback links. Restaurant bills are informational; they do not trigger payments or use the subscription sandbox.
- Optional anonymous order feedback with separate food, environment, staff, overall, and assigned-waiter scores. One response per order is enforced by a unique index. Owner/manager feedback views include these responses; platform admins have no feedback API access.
- A separate recommendation service using curated restaurant pairings, branch-local co-purchase confidence and lift after a three-order minimum, availability, and explicitly selected dietary tags. It uses deterministic category pairings as a cold-start fallback. It does not claim model training or send customer data to an external LLM.

## Local launch

Requirements are the same as the main README: Java 21, Maven, Node.js 22, and Docker Compose. On a local development database, use the project’s normal startup flow:

1. Back up any local database you need to keep, then start the local PostgreSQL service with `docker compose up -d`.
2. Start Spring Boot with `mvn -f backend/pom.xml spring-boot:run`, or use `node scripts/local-sandbox.mjs` for [hosted subscription checkout](week5-lifecycle.md#sslcommerz-sandbox-checkout). Flyway applies V12 and V13 to the configured database at startup.
3. In another terminal, start the web app with `cd frontend && npm ci && npm run dev`.
4. Create an owner and restaurant, add a branch and tables, add menu items from **Dashboard → Menu**, then download a table QR. Create a waiter under **Dashboard → Staff & service** and sign in at `/waiter/login`.
5. Open a guest QR on a phone or visit `/menu/{table-token}`. Place an order, move it through the kitchen board, print the slip, and submit feedback after it is ready or served.

Use a disposable local database for testing. No migration was run against Neon or another production database as part of this change.

## Production migration

V12 and V13 are additive migrations applied by Flyway when the backend starts. V12 adds the ordering schema and V13 adds the checkout channel and resumable sandbox URL. Before a production rollout, back up Neon, apply both migrations to a staging clone, inspect the schema and test with distinct owner, manager, waiter, and platform-admin identities. Keep secrets in deployment secret storage. Roll out the backend and frontend together so the menu QR routes, subscription checkout and APIs are available.

## Operational notes

- Human tokens are unique per branch. Public order lookup and feedback use random opaque UUIDs; do not expose them in platform-admin tools or logs.
- New QR codes link to menus. Reprint codes after migrating if tables already have QR cards that point to the old feedback flow.
- Recommendation acceptance events are stored by tenant and branch. The suggestion logic is local, explainable association and curated rules, not an online learning model.
