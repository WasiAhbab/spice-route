# Week 5: payment results, platform administration and subscription lifecycle

Source baseline: `bf58d8345406ccd8f3e90bee32e47fd6a67801ce` (uploaded production main archive).

## Lifecycle contract

- Paid access is active until its paid expiry. Same-plan renewals open five days before expiry.
- At expiry, seven 24-hour days of grace begin. Paid quotas still apply; the UI labels this as grace access rather than an active paid term. Renewal during grace extends from the previous expiry by one calendar month in Asia/Dhaka. After grace a new paid term starts from the verified payment time. Upgrades start a new period; lower tiers are available after grace.
- At expiry + 168 hours, effective limits become Free: 2 restaurants, 2 branches per restaurant, 15 tables per branch, 5 new AI reports per calendar month. Historical AI usage is not erased; if the Free monthly allowance is already exhausted, new generation is blocked until next month or upgrade.
- Database views enforce the hierarchy at request time, including for existing QR tokens. Older resources are retained first by creation time; migrated legacy rows have no true creation dates, so ties use a stable ID order. Disabled tables still occupy capacity, as in Week 4. Archive/suspension flags remain independent. Owners can use Billing > Choose resources to keep to swap quota priority; this never increases capacity. Historical feedback and private reports belonging to locked resources remain in storage. Saved reports for usable branches are still readable.
- **No automatic physical deletion.** A JSON workspace backup is available to owners before and after downgrade, including locked/archived restaurants, branches, tables, feedback and AI reports. It includes personal customer data and QR tokens, so handle it securely. It is an export, not a one-click import/restore utility. Locking is intentionally reversible; a paid reactivation restores access up to the new plan's limits. A separate approved data-deletion/retention policy would be needed for permanent purging.
- Free legacy workspaces already above limits will be quota-locked when V11 is deployed; use the preflight below and communicate with affected owners before production deployment. Existing manually archived/suspended resources stay archived/suspended.

## Renewal email setup (required to send real email)

The backend uses the Resend HTTPS API, avoiding SMTP port restrictions. Create a Resend API key and verify a domain you control. A Vercel-provided `.vercel.app` hostname is not a domain for which you control DNS. The test sender `onboarding@resend.dev` is limited to your own verified recipient; it is not a production sender for arbitrary owners. Add only these new variables on Railway:

```
RENEWAL_EMAIL_API_KEY=<secret, server-side only>
RENEWAL_EMAIL_FROM=Spice Route <billing@your-verified-domain.example>
```

Keep PUBLIC_URL set to the production Vercel hostname. The scheduler runs every five minutes while Railway is running, with unique (owner, expiry, milestone) rows, latest-due catch-up, up to five delivery attempts spaced 30 minutes apart, and provider idempotency. Milestones: 72 hours before expiry, 24 hours after expiry, 72 hours after expiry, and start of the seventh grace day (144 hours after expiry), before the 168-hour lock. If the application is down, the latest applicable milestone is queued on restart; missed older ones are not sent in a burst. Renewal supersedes obsolete unsent notices. A successful API response records provider acceptance, not guaranteed inbox delivery. Unconfigured mail leaves notices pending; five failed attempts require operator review. Email uses the account's existing email address; this release does not introduce email ownership verification or bounce/webhook handling. Do not enable external email on a copied production database or with real customer data in local tests.

## Admin portal

Sign in through `/login` using the existing ADMIN account; routing sends administrators to `/admin`. The overview and paged directories show account/restaurant metadata, branch/table/manager counts, subscription lifecycle, sandbox payment ledger, aggregate usage and renewal delivery records. Configuration indicators are not real-time provider health probes. Owners and restaurants can be renamed or suspended/reactivated with an audit record. Admins cannot read customer ratings, reviews, contact details, notes, QR tokens, private reports or owner backups through the authenticated APIs. Admins can verify unsettled payments using the validation ID from the merchant gateway; the same verified amount/currency/status and idempotency rules apply. A `REVIEW_REQUIRED` payment still needs human reconciliation; this release does not implement refunds, plan grants or tenant impersonation. Sandbox collections are not real revenue. Infrastructure/database administrators with direct DB access remain outside the application's role boundary.

## Payment outcome

Gateway browser callbacks redirect to `/dashboard/billing?transaction=<id>`. The UI fetches the owner-scoped transaction and subscription state, never trusting the query string for a payment result. PENDING polls briefly, then allows manual refresh. PAID displays current plan/expiry, FAILED and CANCELLED display a safe retry path, and REVIEW_REQUIRED shows a reconciliation message. Late verified callbacks may supersede tentative failure/cancel states; replayed success cannot extend a period twice. A missing/invalid validation or provider outage keeps the payment pending and allows operator verification. IPN validation failures return an error for gateway retry.

## Required pre-deployment checks

1. Use a separate feature branch, local Docker/Postgres and existing sandbox gateway; verify all automated tests and browser paths. No real money.
2. Back up Neon, create a disposable migration-test branch from production data, and run the backend on it with ALL email, AI, payment and admin bootstrap secrets blank. Never connect Railway to the test branch. Check V11 migration, query the views and compare existing counts before merging.
3. Before production migration, identify current Free/expired owners that would exceed quotas. On the production clone after V11 (read-only query):

```sql
SELECT r.owner_id, count(*) AS locked_restaurants
FROM restaurants r JOIN workspace_entitlements e ON e.owner_id=r.owner_id
WHERE e.plan='FREE' AND r.active AND NOT r.archived
  AND NOT EXISTS (SELECT 1 FROM usable_restaurants q WHERE q.id=r.id)
GROUP BY r.owner_id;
SELECT r.owner_id, count(*) AS locked_branches
FROM branches b JOIN restaurants r ON r.id=b.restaurant_id
JOIN workspace_entitlements e ON e.owner_id=r.owner_id
WHERE e.plan='FREE' AND r.active AND NOT r.archived AND NOT b.archived
  AND NOT EXISTS (SELECT 1 FROM usable_branches q WHERE q.id=b.id)
GROUP BY r.owner_id;
SELECT r.owner_id, count(*) AS locked_tables
FROM restaurant_tables t JOIN branches b ON b.id=t.branch_id JOIN restaurants r ON r.id=b.restaurant_id
JOIN workspace_entitlements e ON e.owner_id=r.owner_id
WHERE e.plan='FREE' AND r.active AND NOT r.archived AND NOT b.archived
  AND NOT EXISTS (SELECT 1 FROM usable_tables q WHERE q.id=t.id)
GROUP BY r.owner_id;
```

4. Test renewal at the five-day boundary, after expiry, and at grace end on a dedicated local owner using test-only subscription dates. Test both checkout success and cancel/failure, pending callback, cross-owner transaction access, duplicate callbacks, QR links for retained/locked resources, resource swap and restoration, and owner backup. Verify admin cannot call private APIs even with a valid admin session. Verify email with a test recipient and a dedicated test database, not a production data clone.
5. Confirm `npm audit`, production frontend build, Maven verification, migration test, and live test before merging. Keep current production backup. V11 adds metadata and views; it does not delete data. Do not manually edit migration history or roll back schema by deleting V11.

## Verification limitations

The package was generated from the uploaded source; no repository, Railway, Neon, Vercel, or Resend account was modified. Java syntax parsing, pure subscription-window boundary assertions and TS syntax parsing were run in the authoring environment. A partial type check using older local dependency declarations reported only missing `libphonenumber-js` declarations in the unchanged feedback component; the exact locked dependency build is still required. Maven, Docker and PostgreSQL are not available in the authoring environment. Full framework compilation, SQL execution, HTTP integration tests, payment checkout and real email delivery must be verified locally before deployment.

## SSLCOMMERZ sandbox checkout

For local development, install `cloudflared` and set `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD` in the ignored `backend/.env.sandbox` file. Restrict the file with `chmod 600 backend/.env.sandbox`. With local PostgreSQL running, stop the existing backend and start it with `node scripts/local-sandbox.mjs` from the project root. The launcher opens a fresh public HTTPS tunnel for payment callbacks. Open the frontend at `http://localhost:3000` and keep the launcher running through payment. A checkout started before a launcher restart still points to its previous tunnel, so begin a fresh checkout once its link expires.

If Cloudflare quick tunnels are unavailable, the launcher also supports localhost.run over SSH. Set `SPICE_SANDBOX_TUNNEL=ssh` in `backend/.env.sandbox` and put the verified localhost.run host key in `backend/.env.sandbox-known-hosts`. Use the published fingerprint to verify the key. [localhost.run host key documentation](https://localhost.run/docs/security)

On a hosted backend, set `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, and `SSLCOMMERZ_CALLBACK_BASE` in the host's environment. Use credentials from your sandbox store and supply the HTTPS callback origin without an `/api` suffix. The callback must reach the same backend and database that create the checkout. Set `PUBLIC_URL` to the frontend origin where the owner signed in.

Sign in as an owner, open **Subscription**, choose a paid plan, then select **Continue to payment**. Complete a test payment on the hosted SSLCOMMERZ sandbox page. Return to billing to see its verified status, or use **Resume checkout** in payment activity during the first 30 minutes. If the store is unconfigured, billing displays that status and allows plan comparison.

An expired checkout link can still receive a late provider confirmation. A verified payment flagged by SSLCOMMERZ for risk appears as **Needs review** and waits for reconciliation before the subscription can change.

Flyway V13 stores the checkout channel and resumable checkout URL. Older simulator rows remain available in payment activity as archived local tests. Verify the provider callback with a dedicated test owner and database before rollout.
