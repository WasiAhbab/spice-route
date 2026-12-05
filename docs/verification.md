# Verification and release checklist

## Automated checks

Run the same checks as the GitHub Actions **Verify** workflow.

```sh
mvn -f backend/pom.xml verify
cd frontend
npm ci
npm run format:check
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

The Maven suite uses Java 21 and runs PostgreSQL integration tests through Testcontainers when Docker is available. Review the skipped-test count. The Playwright suite runs the production frontend build in desktop Chromium and a mobile-emulated Chromium context. It uses synthetic API fixtures to check sign-up and validation, the guest order retry, kitchen ticket transitions, and Spice Quest progress with Bangla. Email providers, the real gateway, and infrastructure need staging checks.

## Local verification record

| Date | Check | Result |
| --- | --- | --- |
| 2026-12-05 | Maven verification, including PostgreSQL integration tests | 65 passed, zero skipped |
| 2026-12-05 | Frontend formatting, TypeScript and production build | Passed |
| 2026-12-05 | Playwright desktop and mobile-emulated Chromium | 8 passed across sign-up, guest order retry, kitchen status, and Spice Quest |
| 2026-12-05 | Local production frontend, Spring Boot and PostgreSQL with simulated Vercel ingress | Two source networks stayed separate, repeat requests shared their own bucket, and unsigned requests used the direct peer |

Hosted acceptance, physical-phone testing, and capacity measurements are pending for the audited changes.

## Staging and hosted checks

Use a test workspace and a separate test database for writes. Keep inbox, provider, and payment activity confined to test accounts.

| Role | Journey to verify |
| --- | --- |
| Owner | Confirm the account email, sign in, set up a restaurant and branch, save menu items and suggestions, and print a table QR. Check subscription and backups. |
| Manager | Sign in, open an assigned branch, manage kitchen tickets, check feedback, and verify other branches remain inaccessible. |
| Waiter | Sign in, open a table visit, claim or receive an assigned ticket, deliver it, and close the check after service. |
| Guest | Scan the printed QR, use the current visit code, place an order, review the receipt, and leave order or waiter feedback. |
| Platform admin | Use the separate sign-in, review a test workspace, inspect a sandbox payment and audit activity, and verify guest feedback stays private. |

- Verify that two clients on different networks stay in separate rate-limit buckets through Vercel and Railway. Keep repeated-request and load testing on staging.
- Complete registration and recovery using a test inbox. Check password reset expiry, reuse, session revocation, and origin enforcement.
- Run sandbox payment success and cancellation with an approved test store. Check repeated callbacks and the payment result screen.
- Generate and revisit an AI report on synthetic feedback. Verify behavior with an unavailable provider and check that evidence matches the source feedback.
- Scan a physical QR from Android and iOS. Include keyboard navigation, poor connectivity, mobile zoom, and an unaided walk-through by someone new to the project.
- Test backup restoration and database migration on a staging copy. Record latency and error rates during an isolated concurrency test before inviting a restaurant pilot.

Record the commit, environment, affected role, device, outcome, and test evidence for each run. Keep the automated results separate from staged and production results. Completion of the automated checks alone does not establish production capacity or usability.
