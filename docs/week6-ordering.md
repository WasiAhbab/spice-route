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
- Item suggestions are directional. Owners can save a side or drink for a specific menu item. Automatic matches use dish compatibility, with branch-local order history used to rank compatible matches after three shared orders. Availability and guest-selected dietary tags filter the results.

## Local launch

Requirements are the same as the main README: Java 21, Maven, Node.js 22, and Docker Compose. On a local development database, use the project’s normal startup flow:

1. Back up any local database you need to keep, then start the local PostgreSQL service with `docker compose up -d`.
2. Start Spring Boot with `mvn -f backend/pom.xml spring-boot:run`, or use `node scripts/local-sandbox.mjs` for [hosted subscription checkout](week5-lifecycle.md#sslcommerz-sandbox-checkout). Flyway applies pending migrations to the configured database at startup.
3. In another terminal, start the web app with `cd frontend && npm ci && npm run dev`.
4. Create an owner and restaurant, add a branch and tables, add menu items from **Dashboard → Menu**, then download the table QR as the owner or an assigned manager. Create a waiter under **Dashboard → Staff & service** and sign in at `/waiter/login`.
5. Scan the guest QR on a phone or visit `/menu/{table-token}`. Review and place the order, then verify that the visit opened in **Dashboard → Table service**. Accept it in **Kitchen**, claim it in the waiter’s **Service queue**, and mark it served after delivery. The guest can then leave feedback from the receipt.

Use a disposable local database for testing. No migration was run against Neon or another production database as part of this change.

## Production migration

V12 adds the ordering schema, V13 adds resumable sandbox checkout, V14 updates entitlement views, V15 adds table visits and ticket details, and V16 adds menu photos and order timing. Before a production rollout, back up Neon and start the new backend against a staging clone so Flyway can apply pending migrations. Verify existing orders and old feedback QR links, then test new visits with distinct owner, manager, waiter, and platform-admin identities. Include a workspace with existing locations above the V14 limits. Keep secrets in deployment secret storage and roll out the backend and frontend together.

## Plan capacity

| Plan | Restaurants | Branches per restaurant | Maximum branches | Tables across the workspace |
| --- | ---: | ---: | ---: | ---: |
| Free | 2 | 1 | 2 | 5 |
| Pro | 5 | 3 | 15 | 20 |
| Enterprise | 20 | 10 | 200 | 50 |

Tables in available branches share the workspace allowance, including disabled tables. Existing locations above the allowance remain saved. Billing shows locked resources and lets owners choose which ones to prioritize.

## Operational notes

- Human tokens are unique per branch. Public order lookup and feedback use random opaque UUIDs; do not expose them in platform-admin tools or logs.
- New QR codes link to menus. Reprint codes after migrating if tables already have QR cards that point to the old feedback flow.
- Recommendation acceptance events are stored by tenant and branch. The suggestion logic is local, explainable association and curated rules, not an online learning model.

## Shift workflow

1. Open **Table service** in the owner or manager dashboard, or **Tables** in the waiter workspace. Owners and managers can print table signs from Tables & QR. Waiters can show individual QR codes from the table floor. The first guest or staff order can start the visit. Staff can also open the visit before the first ticket.
2. Guests scan the table QR and order directly. After the kitchen accepts a ticket, its receipt in the same browser tab allows that guest to see the shared check and ask for service or the bill. If an order’s response is lost, **Check submission** uses the same reference in the same browser tab, including after a reload. The check never confirms receipt until the server returns the ticket.
3. In **Menu**, use **Choices & allergens** to set minimum and maximum selections, prices, and restaurant-provided allergen information. Orders snapshot the selections, notes, and final price. In **Kitchen**, owners and managers can void a line with a reason. The original line and correction remain in staff history.
4. Managers can pause QR orders during a rush, while staff orders can continue. Close the shared check after all its tickets are served or canceled. The shift summary shows closed checks and the value of served tickets, separate from money collected.

### Kitchen, waiter, and guest handoff

1. A new QR order appears under **Kitchen → Incoming**. Select **Accept order** to confirm it. Confirmed orders appear automatically in the assigned branch’s waiter **Service queue**.
2. A waiter claims the ticket, or an owner or manager uses **Assign waiter** in the kitchen. Staff-entered orders start with the waiter who entered them. The kitchen advances the ticket through **Start preparing** and **Mark ready**.
3. The assigned waiter finds it under **Ready to serve** and selects **Mark served** after delivery. A manager can also close the ticket on the assigned waiter’s behalf. A ticket closed without a recorded waiter still accepts general feedback.
4. The guest receipt unlocks feedback once served and names the recorded waiter in the optional service rating. The owner’s **Staff & service** scorecards show deliveries and guest reviews. Ratings for the overall visit and the team are tracked separately from waiter ratings.

V18 records the waiter responsible for service separately from the person who entered the order. It backfills historical delivery credit from recorded waiter actions. Existing guest reviews keep their original attribution.

V15 is additive. The subscription sandbox remains independent of restaurant checks. Workspace export format 2 includes menus, assignments, visits, orders, corrections, and order-linked feedback. Restore service from a database backup when operational IDs and existing QR links must be preserved.

## Menu photos and guest estimates

- In **Menu**, choose **Add photo** or **Edit photo** next to an item. The preview shows the entire photo in the same frame used on guest and waiter menus. Re-upload the original file to replace a photo cropped by an earlier version. A compact JPEG is stored in Postgres with the catalog. Database backups include photo files. The workspace JSON export includes catalog data.
- Set **Usual prep time** when editing an item. Existing dishes start at 15 minutes. Guests see an estimated range on the order receipt. It uses the longest item preparation time, larger quantities, earlier active orders, and recent ready-to-served times at that branch when enough completed tickets are available.
- Staff should mark **Start preparing**, **Mark ready**, and **Mark served** as these events happen. Use **Update guest wait** for a specific delay. A kitchen status change restores the automatic estimate. When the range passes, the receipt shows a delay until a new estimate or kitchen status arrives.
