# Deployment checklist

## Database

Create a PostgreSQL database with a supported provider. Use a unique strong password, encrypted transport, restricted network access and backups. Set `DATABASE_URL=jdbc:postgresql://HOST/DATABASE?sslmode=require`, `DATABASE_USER` and `DATABASE_PASSWORD`. Run migrations against a staging clone first. V12 adds restaurant ordering and order-linked feedback. V13 adds resumable subscription checkout. Flyway applies both at backend startup. Deploy the compatible backend and frontend together after staging validation. Prepare database backup and restore steps and separate migration and runtime credentials before rollout. [Week 6 ordering and service](week6-ordering.md)

## Spring Boot

V14 applies the revised branch and table quotas. It replaces the entitlement views and preserves all rows and QR tokens. Test a staging workspace over the new limits, including the resource-priority controls in Billing, before deploying the backend and frontend together.

V15 adds table visits, ticket details and QR service controls. Existing orders stay in history under their original tokens.

Flyway V23 adds per-visit order keys. V24 lets a guest start the visit with the first order from the existing table QR. Staff can also open a visit in **Table service**. A saved table link can submit an order as well, so staff should confirm incoming tickets before accepting them. Only an accepted guest receipt or a legacy visit code can access a shared bill. On staging Wi-Fi, check that a dropped submission is recoverable and a previous visit cannot place another order or open the new bill.

V16 adds menu photos and backfills available order milestones from the ticket audit trail. Photo uploads run through the same-origin Next.js proxy. Allow multipart requests of up to 2300 KB through the edge and proxy. Database backups include the shop's menu photos. On staging, confirm that an owner can upload and replace a photo, a guest can load it without signing in, and the guest estimate changes when the kitchen advances the ticket.

Use Java 21 and the backend Dockerfile. Set `PUBLIC_URL`, comma-separated `ALLOWED_ORIGINS`, `SECURE_COOKIES=true`, database credentials and optionally `AI_API_KEY`, `AI_MODEL`, `AI_FALLBACK_MODEL`. `ADMIN_EMAIL` and `ADMIN_PASSWORD` may bootstrap an administrator; remove those variables after account setup. Use a separate email and sign in at `/admin/login`. They do not change existing passwords or promote owner accounts. Health check `/actuator/health` is unauthenticated and exposes no details.

## Workspace password recovery

The Vercel frontend submits the form through its existing `/api/spice` rewrite. The Railway backend creates the reset link and hands the email to Gmail or Resend. Keep the email credentials in Railway's backend service variables.

| Where | Variable | Value |
| --- | --- | --- |
| Vercel Production | `BACKEND_URL` | Railway's public HTTPS origin, with no `/api` suffix |
| Railway | `PUBLIC_URL` | The exact public HTTPS frontend origin used in reset links |
| Railway | `ALLOWED_ORIGINS` | The same frontend origin, plus any other intentionally supported origins |
| Railway | `SECURE_COOKIES` | `true` |
| Railway | `PASSWORD_RESET_EMAIL_API_KEY` | A Resend sending key for the verified domain |
| Railway | `PASSWORD_RESET_EMAIL_FROM` | An address on that domain, such as `Spice Route <accounts@mail.example.com>` |

The backend can reuse `RENEWAL_EMAIL_API_KEY` and `RENEWAL_EMAIL_FROM` when separate recovery settings are absent. Verify a domain you control in Resend by adding its DNS records. Turn off click tracking for the recovery sender domain. The Mailpit inbox is for local development with a loopback frontend. [Resend verified domains](https://resend.com/docs/dashboard/domains/introduction)

Flyway V19 and V20 add token tables for password reset and account confirmation. Rebuild the Vercel frontend when its backend URL changes. Submit a reset for a test owner with an inbox you control. Confirm the message arrives, the link opens the public frontend, the new password signs in, and the same link fails when reused. Links expire after 30 minutes. Completing a reset invalidates the account's other reset links and sessions. A successful form submission means the request was accepted for processing. Check Resend's delivery events when a message fails to arrive.

### Gmail without a custom domain

[Gmail through Google Apps Script](https://developers.google.com/apps-script/guides/web) sends recovery email from the Google account that deploys the script. Railway uses its HTTPS endpoint, which works on plans that block outbound SMTP. This sender handles password recovery and account confirmation. It is intended for low-volume workspaces. Google lists a quota of 100 email recipients per day for consumer accounts, shared by that account’s Apps Scripts. [Railway email networking](https://docs.railway.com/networking/outbound-networking), [Google quotas](https://developers.google.com/apps-script/guides/services/quotas)

1. Create a standalone Apps Script project under the Gmail account that should send recovery emails. Copy in [the recovery script](../scripts/password-recovery-gmail.gs). Set the public frontend origin in `configureSpiceRoute` to match Railway's `PUBLIC_URL`. Run `configureSpiceRoute` in the editor to initialize the signing secret and authorize sending.
2. Deploy it as a web app, executing as yourself and allowing access from **Anyone**. The app accepts only requests signed with the shared secret and links to the configured frontend. In Railway, add the deployment’s `/exec` URL as `PASSWORD_RESET_GMAIL_URL` and the script property `SPICE_RECOVERY_SECRET` as `PASSWORD_RESET_GMAIL_SECRET`. Keep the secret in the two settings panels. Redeploy the backend after saving.
3. Request a reset for a test owner whose inbox you control, then check the message, public link, and new sign-in. If Apps Script refuses delivery, check its executions and remaining mail quota.

When configured, Gmail takes priority over Resend for password recovery.

## Next.js

Set `BACKEND_URL` to the backend HTTPS origin (no `/api` suffix), then build and deploy the frontend with a Node.js runtime, not static export. Its rewrite forwards same-origin browser requests to the backend. Configure TLS, proxy timeouts and request-size limits. Set up network rate limits below before public traffic. Never expose the backend's AI key to Next.js. Scan actual QR codes on an external phone after deployment.

## Network rate limits

The browser calls the Vercel frontend at `/api/spice`. The frontend middleware reads Vercel’s platform-managed client address on these API requests and sends the backend a short-lived, signed network identifier. PostgreSQL still enforces the limits. The backend accepts the identifier only when the signature, timestamp, request method, and API path match. Account and table limits continue to apply. [Vercel request headers](https://vercel.com/docs/headers/request-headers)

1. Keep **Automatically expose System Environment Variables** enabled for the Vercel project so the middleware can identify its Vercel runtime. [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)
2. Generate a random secret with `openssl rand -hex 32`. Set the exact same value as `RATE_LIMIT_PROXY_SECRET` on the Vercel frontend and Railway backend. Use a different secret for each isolated environment. Keep it server-side, outside version control, and redeploy both services.
3. On staging, confirm that two test clients on different networks receive separate network limits. Check that repeated requests still trigger the expected limit and that unsigned traffic to the backend is limited by the direct peer. Don't send load-test traffic to production.

If the secret is missing, mismatched, or the signed identity is unavailable, the backend uses the direct network peer. Behind a proxy, that fallback can group visitors together. Host setups other than Vercel should apply per-client limits at their trusted edge; the application does not trust arbitrary forwarding headers.

## Release gates

Use the verification checklist, run dependency vulnerability scans, assess CSP and browser security headers, validate authorization with distinct tenants, review privacy/retention obligations and verify production resource limits. Test backup/restore and rollback. Record staging and live smoke results for the exact release in [Verification](verification.md).

### Updated confirmation email appearance

The registration email includes a branded HTML layout and a plain-text fallback. If you use the Gmail Apps Script sender, copy the updated `scripts/password-recovery-gmail.gs` into the existing Apps Script project and deploy a new version of the existing web app. Keep the existing deployment URL and settings. A Git push alone does not update the Apps Script deployment. Check a new registration message in an inbox you control after deployment.
