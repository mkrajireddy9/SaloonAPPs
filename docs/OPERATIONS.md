# Halo Operations Guide

## Production deployment

1. Select the confirmed production PostgreSQL instance. The local `.neon` pointer
   and backend environment currently refer to different projects/providers; do
   not migrate either until the production target is identified.
2. Run `npm run build --workspace backend`, then
   `node backend/scripts/check-production.js /path/to/production.env`. The command
   reports missing variable names without printing secret values.
3. Deploy the API and Next.js web service using `render.yaml`. The web app uses
   `NEXT_PUBLIC_API_URL` at build time. Set `FRONTEND_URL` and `CORS_ORIGINS` to
   the confirmed web HTTPS origin. Migrations run individually at API startup;
   this is required when a later migration uses a newly added PostgreSQL enum value.
4. Configure Cloudinary authenticated image storage, a verified Resend sender,
   platform-admin credentials, and the JWT secret before starting the API.
5. Keep payments, AI, and WhatsApp disabled until their live credentials and
   provider workflows have been tested. Never enable fixed OTP or test-admin login.
6. Set `TRUST_PROXY_HOPS` to the hosting provider's exact proxy topology. Without
   it, forwarded client-IP headers are ignored. Production rate limits share
   PostgreSQL counters; a database outage rejects requests instead of bypassing limits.
7. Production API documentation is disabled. HTTPS responses include HSTS;
   frontend and API responses have Content-Security-Policy headers.
8. Point uptime monitoring at `/health`; configure `ERROR_MONITORING_WEBHOOK_URL`
   for backend 5xx alerts. Never use query strings to store application secrets.

## Backups and restore

Run `DATABASE_URL='...' ./scripts/backup-db.sh` from a machine with `pg_dump` installed. Restore only into a test database first with `DATABASE_URL='...' ./scripts/restore-db.sh backups/file.dump`. Backup files are ignored by Git.

## Rollback

Tag releases with `git tag v0.1.0 && git push origin v0.1.0`. To roll back, deploy the last known-good tag, keep environment variables unchanged, and apply only forward-compatible migrations. Never automatically run destructive down migrations against production.

## Load and recovery tests

Run `k6 run -e API_URL=https://your-api.example.com load/health.js` only against a staging/test deployment. For recovery testing, create a temporary PostgreSQL database, restore a dump, verify `users`, `salon`, `appointments`, `reviews`, and `payments`, then delete the temporary database.

## Monitoring

Point a free uptime monitor at `GET /health`. The endpoint returns HTTP 200 only when the application can execute `SELECT 1`; database failures return HTTP 503. Request logs are JSON lines with a request ID and timing data.


## Payment webhooks and refunds

Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and a separate
`RAZORPAY_WEBHOOK_SECRET` in the backend environment. Point Razorpay webhooks to
`https://<api-domain>/payments/razorpay/webhook` and enable `payment.captured` and
`refund.processed`. Signatures are checked against the raw request body.
The generic `/payments/webhook` endpoint requires `PAYMENT_WEBHOOK_SECRET`;
it rejects requests when that secret is absent.

Razorpay full refunds use a stable idempotency key per payment. A provider
response with `pending` returns `refundStatus: pending` without marking the
payment refunded. The signed `refund.processed` event completes the record;
retrying the refund request also reconciles the provider result safely.
Other online providers require refunds through their dashboard until an adapter
is implemented. Pay-at-salon refund records represent an offline refund and
require staff to return the money.

API reference: https://razorpay.com/docs/api/refunds/normal-refunds-idempotent/

Before enabling live payments, verify capture, rejection, retries, pending refund
completion, and duplicate webhooks with provider test credentials.


## Account deletion and recovery

Customer account settings include permanent deletion. The API requires the current
customer session, account email, and explicit `DELETE` confirmation. It removes the
user, reviews, passport, AI sessions, tokens, and personal notifications; upcoming
appointments and memberships are cancelled. Accounting/booking rows are anonymized.
The durable `media_deletion_tasks` outbox retries provider failures every five
minutes. Alert on tasks older than one hour or repeated attempts. Independent salon
consultations without a reliable account link require a salon privacy request.

Existing refresh tokens must be renewed by signing in after this release: refresh
JWTs are now hashed in full before bcrypt and receive unique IDs on rotation.
Suspended salons cannot refresh existing sessions. Photo delivery also checks the
current account and tenant status.

Restore deleted-account exclusions and replay outstanding media-deletion tasks
before reopening a restored production database. Do not restore an old backup and
silently re-enable deleted accounts. Backups and provider snapshots must expire
under the operator's documented retention policy.

## Mobile production builds

The Expo account is accessible, but the production EAS environment currently has
no variables. Configure `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_WEB_APP_URL` with the
verified HTTPS production URLs. Production app configuration rejects local URLs.
Use a compatible EAS CLI (`>=27.11.0`; the locally installed version is older).
Build production AAB/IPA binaries after deployed API checks pass. Do not submit a
preview APK as the store release. Supply Apple signing/App Store Connect and Google
Play service-account access through their credential flows, never in repository files.
The public account-deletion information URL is `/delete-account`.
