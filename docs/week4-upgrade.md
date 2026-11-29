# Week 4 SaaS upgrade — integration candidate

Base archive commit: `288742e22b44e7014ec8c962039228862a46f101`.

## What changed
- Next.js public landing page with original CSS hospitality artwork (not AI photography), interactive local-only guest demo, pricing and explicit sign-in/register routes. Privacy/terms are preliminary informational pages, not reviewed legal policies.
- Dashboard route layout, shared authenticated workspace cache, toast notifications, restaurant-to-branch navigation.
- Paginated feedback API (`/api/analytics/feedback/page`) and export (`/api/analytics/feedback/export`), authorized all-restaurant/all-branch scope, dates optional, search, rating/table/status filters, 15 records per page. Archived/suspended locations are excluded as in existing access rules. Old feedback endpoint retained for compatibility and overview.
- Saved branch AI report history and matching latest report. Legacy reports lacking date metadata are accessible in history; exact date ranges can be recovered on matching cached generation. Identical inputs reuse the existing report. New generation is subject to owner-level monthly quotas, reservation, and transactional report persistence. Dhaka calendar-month reset; existing legacy reports are not retroactively charged.
- Free 2 restaurants/2 branches per restaurant/15 tables per branch/5 new reports; Pro 5/10/50/60 at BDT 1490; Enterprise 20/25/200/300 at BDT 4990. Existing over-limit resources are retained. Non-archived restaurants and branches occupy capacity; all tables including disabled ones occupy capacity.
- Owner-scoped paid-tier complaint inbox (unresolved one/two-star feedback), enforced server-side. This is an inbox, not push/email alerts.
- SSLCOMMERZ sandbox-only hosted checkout, server-calculated amounts, external validation and idempotent transaction activation. Manual monthly renewal. Upgrade starts a new month without proration; late lower-tier transactions require reconciliation. Sandbox transactions are not real revenue.
- Separate `/admin` route: list and edit registration names, suspend/restore accounts and restaurants, list owner subscriptions and recent test payments. No private guest reviews, internal notes, contact details or AI report access.
- QR preview before explicit PNG/bulk PDF download; browser open-to-print, native sharing with download fallback and copy live link. Existing public token format is unchanged. Single-manager assignment enforced by service and unique database constraint. Removal suspends an unassigned manager; create a replacement afterwards.
- New Flyway V7–V9, no existing migration rewritten. Added integration test cases.

## Verification status
Java 21 parser and TypeScript syntax/local-import checks passed; CSS parsing passed. No Maven binary or Docker in generation environment. npm dependencies could not be installed from the offline cache. Full backend compilation, frontend typecheck/build, Testcontainers, browser tests, payment sandbox callbacks and migration execution are NOT verified. Run them before production deployment.

## Explicitly not finished
Custom QR template/logo/color editor, dedicated QR gallery route, scheduled reports, audit history, real-time push/email alerts, advanced premium comparison metrics, editable plan catalog, full admin CRUD/pagination across every directory, payment reconciliation UI, individual QR PDF, transactional manager replacement in one action, route URLs for every individual restaurant/branch and polished first-load skeletons are not implemented. Existing branch comparisons and guest message customization remain available. The current landing uses CSS illustration instead of generated photography. Commercial legal, privacy, support, and security review remains necessary. Do not advertise these unfinished features or claim commercial readiness.

## Database preflight
Run this read-only SQL in your existing Neon database before deploying V8:
```sql
SELECT branch_id, count(*) AS manager_count
FROM branch_assignments GROUP BY branch_id HAVING count(*) > 1;
```
It must return zero rows. If duplicates exist, decide the legitimate manager for each branch with the owner, remove incorrect assignments through authorized operations, and rerun. V8 deliberately fails rather than silently removing managers. Take a backup before any production migration. Verify V1–V6 checksums are unchanged. Test against local Docker or a disposable isolated database, never production data for test submissions.

## Sandbox configuration
Create a test store: https://developer.sslcommerz.com/registration/
API: https://developer.sslcommerz.com/doc/v4/

Railway variables:
- `SSLCOMMERZ_STORE_ID`
- `SSLCOMMERZ_STORE_PASSWORD`
- `SSLCOMMERZ_CALLBACK_BASE` = your existing public Railway HTTPS backend URL (no `/api`).
Keep `PUBLIC_URL` pointing to the existing Vercel frontend. No new deployment/service is required. No live-payment endpoint is supported. Do not enter real card details; use sandbox test instruments. Configure callbacks/IPN in the test store and check all payment outcomes. Only the external validation result, not a redirect or browser form, grants test entitlement.

Existing owner accounts default to Free unless an active paid-tier sandbox record exists. Payment test upgrades grant demo entitlements on the connected database. A separate production payment mode and reconciliation/refund process must be built and reviewed before charging actual customers.

## Local verification
With Java 21, Maven, Node 22, Docker:
```bash
docker compose -p spice-route up -d
mvn -f backend/pom.xml clean verify
cd frontend
npm ci
npm run typecheck
npm run build
```
Review the Testcontainers test report for skips. For local runtime use `DATABASE_URL=jdbc:postgresql://localhost:5433/spice`, `DATABASE_USER=spice`, `DATABASE_PASSWORD=spice_local`, `PUBLIC_URL=http://localhost:3000`, `ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000`, `SECURE_COOKIES=false`. Do not load production database variables into the local test backend. In another terminal run `npm run dev` inside frontend. Keep actual Gemini key server-side only.

Admin: existing bootstrap uses `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Create a unique admin email; it will not promote an existing owner account. Use the dedicated `/admin/login` page; ordinary workspace login rejects admin credentials.

## Manual smoke checks
- New owner registration and old login; owner/manager/admin route guards.
- Create two restaurants, two branches each, 15 tables; next creation rejected. Existing resources and all printed QR URLs preserved. Restore archived resource subject to capacity.
- Try a second manager on same branch; verify backend rejection. Remove manager and confirm old sessions revoked when last assignment removed.
- Submit 16 test reviews across branches; All filters return 15 then 1, blank dates all-time, review status works, CSV excludes dedicated name and phone columns, cross-tenant and admin access denied.
- QR preview does not download; explicit download works; existing printed QR scans to live form, Preview never records feedback.
- Saved AI report reopens after navigation and refresh, does not consume quota, provider failure releases reservation. Check duplicate/parallel generation.
- Sandbox success, failed/canceled payment, forged/wrong amount callback, duplicate IPN, expiry, renewal. Verify valid payments with actual sandbox credentials; do not enable publicly until tested.
- Mobile/tablet/desktop, keyboard focus, browser back/forward, loading, failure, dialog behavior and fixed toast.

## Existing deployment
Keep the GitHub remote, Vercel project, Railway service and Neon DB. Commit backend/config changes separately and deploy first only after local verification, backup and duplicate check. Old frontend endpoints remain supported. Verify Railway startup and Flyway V7–V9, then deploy frontend commit. Do not force-push, rewrite migrations, or delete the existing database. If any step fails, stop and inspect logs.
