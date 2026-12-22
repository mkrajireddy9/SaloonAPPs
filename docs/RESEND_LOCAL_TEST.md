# Local Resend delivery test

Use the existing backend/.env key. Set NODE_ENV=development and EMAIL_TEST_TOKEN to a fresh value from `openssl rand -hex 32` in your local shell. Backend/.env is ignored by Git. Keep the token in the same shell for the test.

From the repository root:

```sh
export NODE_ENV=development
export EMAIL_TEST_TOKEN="$(openssl rand -hex 32)"
npm run dev --workspace backend
```

To keep the exports in one shell, start the backend in the background or export the same token in the second shell. Use the configured backend port (default 3000).

```sh
curl --fail-with-body -X POST http://127.0.0.1:3000/development/email/test -H "x-halo-email-test: $EMAIL_TEST_TOKEN"
```

The endpoint accepts only loopback requests in local development with the correct token. It sends one fixed test message to halosalonapp@gmail.com using onboarding@resend.dev. Repeated requests on the same UTC day reuse the same Resend idempotency key. A returned ID confirms acceptance. Check the Resend email activity and Gmail inbox or spam folder for delivery. The development sender requires the recipient to be your Resend account email. To disable the endpoint, remove EMAIL_TEST_TOKEN and restart the backend.
