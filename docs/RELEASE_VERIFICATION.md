# Release verification — 18 December 2026

This is a local verification record, not a production sign-off.

## Completed

- Backend build and 18 service/configuration tests pass.
- Desktop Next.js production build passes.
- Mobile TypeScript check and Expo web export pass.
- Fresh PostgreSQL migration boot was tested; the enum transaction failure was
  corrected by using one transaction per migration.
- 13 real HTTP/database integration tests pass: health and migrations, salon and
  customer isolation, suspension, logout, full-token refresh rotation, private
  media authentication, account deletion, durable cleanup retries, shared rate
  limits, independent booking slots per salon, booking/pay-at-salon/rescheduling/
  cancellation, and salon-admin request/approval/login.
- Backup and single-transaction restore succeeded into a distinct temporary
  database: all 27 table names and row counts matched.
- CI includes a disposable PostgreSQL 18 service and the integration tests.
- Compatible dependency updates removed all high/critical audit findings (from
  8 high and 5 critical). Six moderate transitive tooling findings remain;
  eliminating them requires separate dependency upgrades and regression testing.
- Next.js is now 15.5.31; Vite is 6.4.6. PostCSS is pinned by an override to a
  patched compatible 8.5.x version because Next retained an older nested dependency.

## External blockers

| Item | Evidence / required resolution |
| --- | --- |
| Production host | Configured API health URL timed out after 30 seconds. Connect Render to inspect service state, logs, deployment and environment. |
| Database target | `.neon` points to unavailable project `solitary-cloud-11026678`; the connected account exposes `lingering-cloud-34636900`; backend configuration points to Render PostgreSQL. Owner must identify the intended production instance. No production migrations or restore were performed. |
| Private storage | Cloudinary upload and read-only Basic-auth ping both return HTTP 401. Replace the invalid key/secret pair and rerun `node backend/scripts/verify-storage.js /path/to/env`. |
| Payments | Configured keys are Razorpay test keys; signed webhook secret is missing. Live checkout/refunds require live credentials and a configured signed webhook. |
| Mobile release | Expo account access works. Production environment has no variables. Configure confirmed public HTTPS API/web URLs; obtain/verify signing and store access before AAB/IPA builds. |
| Real-world delivery | Verified email domain, real OTP/push delivery and paid AI quota/billing remain unverified. |
| Store and device acceptance | Owner/developer contact details, real screenshots, privacy declarations, Apple/Google access and real-device acceptance remain required. See `mobile/release/STORE_LISTING.md`. |

## Repeatable commands

```bash
npm run test --workspace backend
TEST_DATABASE_URL=postgresql://...@127.0.0.1:5432/halo_test_ci npm run test:integration --workspace backend
npm run build --workspace frontend
npm run typecheck --workspace mobile
npm run build:web --workspace mobile
node backend/scripts/check-production.js /path/to/production.env
API_URL=https://... WEB_URL=https://... node scripts/release-smoke.js
```

Recovery test (two separate disposable local databases only):

```bash
TEST_DATABASE_URL=postgresql://...@127.0.0.1:5432/halo_test_source RESTORE_DATABASE_URL=postgresql://...@127.0.0.1:5432/halo_test_restore node scripts/verify-recovery.js
```
