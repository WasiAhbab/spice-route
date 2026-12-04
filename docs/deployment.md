# Deployment checklist

## Database

Create a PostgreSQL database with a supported provider. Use a unique strong password, encrypted transport, restricted network access and backups. Set `DATABASE_URL=jdbc:postgresql://HOST/DATABASE?sslmode=require`, `DATABASE_USER` and `DATABASE_PASSWORD`. Run migrations against a staging clone first. V12 adds restaurant ordering and order-linked feedback. V13 adds resumable subscription checkout. Flyway applies both at backend startup. Deploy the compatible backend and frontend together after staging validation. Prepare database backup and restore steps and separate migration and runtime credentials before rollout. [Week 6 ordering and service](week6-ordering.md)

## Spring Boot

V14 applies the revised branch and table quotas. It replaces the entitlement views and preserves all rows and QR tokens. Test a staging workspace over the new limits, including the resource-priority controls in Billing, before deploying the backend and frontend together.

V15 adds table visits, ticket details and QR service controls. Existing orders stay in history under their original tokens. After upgrading, staff must open a visit in **Table service** and give the guest its six-digit code before a new QR order can be sent. Deploy the corresponding frontend and backend together and confirm that a guest can browse, submit an order, request the bill, and recover a dropped submission on staging Wi-Fi.

V16 adds menu photos and backfills available order milestones from the ticket audit trail. Photo uploads run through the same-origin Next.js proxy. Allow multipart requests of up to 2300 KB through the edge and proxy. Database backups include the shop's menu photos. On staging, confirm that an owner can upload and replace a photo, a guest can load it without signing in, and the guest estimate changes when the kitchen advances the ticket.

Use Java 21 and the backend Dockerfile. Set `PUBLIC_URL`, comma-separated `ALLOWED_ORIGINS`, `SECURE_COOKIES=true`, database credentials and optionally `AI_API_KEY`, `AI_MODEL`, `AI_FALLBACK_MODEL`. `ADMIN_EMAIL` and `ADMIN_PASSWORD` may bootstrap an administrator; remove those variables after account setup. Use a separate email and sign in at `/admin/login`. They do not change existing passwords or promote owner accounts. Health check `/actuator/health` is unauthenticated and exposes no details.

## Workspace password recovery

The owner and manager sign-in page sends one-time reset links through Resend. Use a sender on a verified domain. The backend reuses `RENEWAL_EMAIL_API_KEY` and `RENEWAL_EMAIL_FROM` by default. To use a separate sender, set `PASSWORD_RESET_EMAIL_API_KEY` and `PASSWORD_RESET_EMAIL_FROM` in the backend secret manager. Set `PUBLIC_URL` to the exact HTTPS frontend origin and keep it in `ALLOWED_ORIGINS`. Keep email click tracking disabled for the recovery sending domain. [Resend verified domains](https://resend.com/docs/dashboard/domains/introduction)

Flyway V19 adds the password reset token table. Links expire after 30 minutes. A completed reset invalidates the account’s other reset links and sessions. Verify delivery with a staging owner inbox and confirm the new password works before enabling recovery for customers.

## Next.js

Set `BACKEND_URL` to the backend HTTPS origin (no `/api` suffix), then build and deploy the frontend with a Node.js runtime, not static export. Its rewrite forwards same-origin browser requests to the backend. Configure TLS, proxy timeouts, request-size limits and trusted edge rate limits. Never expose the backend's AI key to Next.js. Scan actual QR codes on an external phone after deployment.

## Release gates

Use the verification checklist, run dependency vulnerability scans, assess CSP and browser security headers, validate authorization with distinct tenants, review privacy/retention obligations and verify production resource limits. Test backup/restore and rollback. No real deployment or independent security audit has been completed for this revision.
