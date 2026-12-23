# Halo pilot integrations

## Scope and rollout

Use the existing Nest API, PostgreSQL, Next.js role apps, Expo Router and Halo access and refresh sessions. The separate marketing site does not handle credentials. Customers use the same email identity across Google, password and email codes. Existing phone accounts have separate synthetic addresses. A phone typed into a profile does not prove account ownership. Never merge accounts on a matching number alone.

First migrate an isolated database and use the local simulation. Next verify a sender domain, then configure Google and Expo with test accounts. Test Cloudinary with fictional images. Keep SMS and WhatsApp off until the owner approves the rates and limits. No provider subscription, billing enrollment, deployment or production data change is part of this patch.

## Local development

Use Node 22 or later and PostgreSQL. Run from the repository root. Start with a new disposable database. Do not run seed or test commands against Neon production. Local credentials in backend/.env.development.local take precedence over backend/.env for the npm dev script. Shell variables take precedence over both. Keep all local secrets outside Git.

```sh
npm ci --legacy-peer-deps
createdb halo_pilot
export DATABASE_URL="postgresql://$USER@localhost/halo_pilot"
export NODE_ENV=development INTEGRATIONS_MOCK=true MEDIA_STORAGE=local
export JWT_SECRET="$(openssl rand -hex 32)"
export EMAIL_OTP_SECRET="$(openssl rand -hex 32)"
export CORS_ORIGINS=http://localhost:5180,http://localhost:5181,http://localhost:5182
export SMS_FIXED_OTP_ENABLED=false SMS_OTP_ENABLED=false WHATSAPP_ENABLED=false
export PAYMENTS_ENABLED=false AI_HAIRSTYLE_ENABLED=false REBOOKING_ENABLED=false
export ADMIN_2FA_ENABLED=false PLATFORM_ADMIN_TEST_LOGIN=false DEV_ADMIN_LOGIN_ENABLED=false
npm run dev --workspace backend
```

Set PLATFORM_ADMIN_EMAIL and a long random PLATFORM_ADMIN_PASSWORD in the private development environment before initial startup to bootstrap a local operator. Retain JWT_SECRET and EMAIL_OTP_SECRET between runs in that private file. Start clients in separate shells.

```sh
NEXT_PUBLIC_API_URL=http://localhost:3000 npm run halo -- customer web
NEXT_PUBLIC_API_URL=http://localhost:3000 npm run halo -- salon web
NEXT_PUBLIC_API_URL=http://localhost:3000 npm run halo -- platform web
EXPO_PUBLIC_API_URL="http://$(ipconfig getifaddr en0):3000" npm run halo -- customer mobile
```

The last line uses macOS Wi-Fi. Substitute your reachable LAN address on other systems. Use salon or platform in place of customer to switch mobile clients. Keep development on a trusted network. The normal launcher uses Expo Go. Native Google and remote push require a development or release build.

1. Open localhost:5180 and choose email code. Use a fictional address. In development simulation the freshly generated code appears in the UI. It is returned in developmentCode only for the first request in the cooldown. No code is printed to the server log. Never expose this mode to real users. Mock codes use a separate digest domain. A five-minute expiry, one-minute resend cooldown, five guesses, per-IP and per-address windows and single consumption apply. The server also limits overall request traffic.
2. Use an existing local test salon with an eligible subscription, staff schedule and verified admin. On an empty database the integration tests below create their own fixtures. Simulated mail does not deliver real approval links. Save an Indian mobile number in the customer profile. In notification preferences choose WhatsApp booking and payment updates. Consent is tied to the saved number. Changing it requires fresh consent.
3. Open Notifications and integrations in Platform Admin, enable WhatsApp for the simulation only, then turn it on for the salon and choose events. Book, reschedule and cancel. Check recent deliveries, opt out and repeat. Mock Meta generates mock IDs, mail is simulated, Expo transport is simulated for registered tokens, and new images use local disk. Built-in mock sends use zero estimated charge. To test real quota rejection and signed receipts without money, run the fixtures below. Google identity verification never accepts a mock credential through the running application.
4. Smoke-test password and Google login cancellations, logout, token refresh, switches, a disabled provider, expired codes, suspended tenants and negative cases from another salon. Account deletion for phone-only customers requires the original phone verification channel. Plan a support process before switching off SMS for any existing phone-only users.

## Verification commands

Use a fresh local database name beginning with halo_test for each integration run. The fixture suite writes and retains test rows.

```sh
npm test --workspace backend
db="halo_test_$(date +%s)"
createdb "$db"
TEST_DATABASE_URL="postgresql://$USER@127.0.0.1/$db" npm run test:integration --workspace backend
node --test mobile/test/*.cjs
npm run typecheck --workspace mobile
npx tsc --noEmit -p frontend
npm test --workspace marketing
for role in customer salon platform; do npm run halo -- "$role" build || break; done
git diff --check
```

## Provider setup

### Resend and email OTP

Create a [Resend account](https://resend.com/signup). In Domains add a transactional subdomain you control, publish the displayed DKIM and SPF records in DNS, verify the domain, then create a sending-only API key scoped to it. Set RESEND_API_KEY, EMAIL_FROM and an independently generated EMAIL_OTP_SECRET (32 random bytes, hex encoded) on the backend. The [resend.dev test sender](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain) can only mail your own account. Use a verified address to test real recipients. Set EMAIL_DISABLED=false and enable email OTP in Platform Admin. The MailProvider adapter is in backend/src/common/integrations.ts. EMAIL_REMINDERS_ENABLED=false leaves optional appointment email off to conserve quota. Enabling it fans out eligible email updates alongside push. Registration, resets and admin verification also use the shared mail allowance. No personal Gmail SMTP account is needed.

### Google Identity

Use [Google Auth Platform](https://console.cloud.google.com/auth/overview). Create separate development and production projects or clients. Configure Branding, Audience and test users. Request only basic identity, email and profile. Complete applicable branding/domain review before publishing. Create a Web application client. Register the exact origin http://localhost:5180 and the deployed customer HTTPS origin on their respective clients. The web button uses a popup credential callback. No redirect endpoint or client secret is used. Never add a wildcard or the admin origins.

Set NEXT_PUBLIC_GOOGLE_CLIENT_ID on Customer web and EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID on Customer mobile to the respective web IDs. List the permitted web audiences for that environment in backend GOOGLE_CLIENT_IDS, comma separated. Never accept development audiences on the production API. The [backend verifier](https://developers.google.com/identity/sign-in/web/backend-auth) validates signatures and claims and binds the Google subject. Gmail and managed Workspace accounts can link a matching customer email. Other external addresses must use email verification. First verified access resets an unverified registration's password and sessions. Admin accounts always use the existing admin flow.

For Android create an Android OAuth client for com.halosalon.mobile and each signing certificate SHA-1 (debug, internal distribution and Play App Signing as applicable). Get fingerprints from signingReport or the signing provider. For iOS create an iOS client for the same bundle ID and set EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID. The Expo plugin registers its reversed client ID as the iOS return scheme. Rebuild after changing native values. Use [Expo's native Google guide](https://docs.expo.dev/guides/google-authentication/). Native sign-in needs a custom build. Web uses Next.js. Never distribute an OAuth client secret or service account.

### Expo push, FCM and APNs

Create a separate [Expo project](https://expo.dev/) for each target. Inspect mobile/app.json and confirm the customer project belongs to your organization. Set HALO_SALON_EAS_PROJECT_ID and HALO_PLATFORM_EAS_PROJECT_ID for the two admin apps. In [Firebase Console](https://console.firebase.google.com/) register Android packages com.halosalon.mobile, com.halosalon.admin and com.halosalon.platform. Use matching client google-services.json files, with the customer file at mobile/google-services.json and the two build file paths in HALO_SALON_GOOGLE_SERVICES_FILE and HALO_PLATFORM_GOOGLE_SERVICES_FILE. Restrict client API keys by app and signing certificate. Never package a service account file. Enable FCM v1 and upload the private sending credential in Expo's credentials store for each project. Configure APNs keys, Push Notifications capability and signed provisioning profiles for the three iOS bundle IDs through Apple and Expo. See [Expo setup](https://docs.expo.dev/push-notifications/push-notifications-setup/) and [FCM v1 credentials](https://docs.expo.dev/push-notifications/fcm-credentials/).

Enable enhanced push security in Expo and supply EXPO_ACCESS_TOKEN only to the backend with access to each project. PUSH_ENABLED=true allows dispatch, subject to global, tenant, OS and user permission. Browser push continues to use the existing VAPID keys. For device checks run the following from mobile with the correct project credentials, role and reachable API environment. Review build quota first. These are manual setup commands.

```sh
export EXPO_PUBLIC_HALO_APP=customer
npx eas-cli credentials --platform android
npx eas-cli credentials --platform ios
npx eas-cli build --profile development --platform android
npx expo start --dev-client
```

Repeat with --platform ios and the salon role. Use a clean managed checkout for native builds to avoid stale generated Android identities. Install the build on a physical device. Allow notifications. Book as a different customer and inspect the salon admin notification. Tap from foreground, background and terminated state. The matching visit should appear first in the authorized list. Repeat after logout, account switch and permission revocation. Check [Expo receipts](https://docs.expo.dev/push-notifications/sending-notifications/) after 15 minutes. A ticket means acceptance, not handset delivery. Invalid devices are deactivated. The dashboard distinguishes inbox-only pushes and simulated results. Expo receipts are polled while the API runs. Keep the API awake for reminders. A sleeping free host can miss reminder windows.

### Cloudinary

Create a [Cloudinary Free account](https://cloudinary.com/pricing). In Console → Settings → API Keys obtain the product environment cloud name and create a dedicated key pair. Store CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET only on the backend. Set MEDIA_STORAGE=cloudinary, MEDIA_MAX_BYTES=5242880 and review MEDIA_RETENTION_DAYS. Avoid unsigned presets. The platform overview reads the authenticated usage endpoint with a 15-minute cache. If unavailable it still displays the database byte count. The credit display assumes Free.

The backend checks file size, decoded type and dimensions (100 to 8,000 pixels per side, at most 40 MP), rejects animated images and writes resized WebP without EXIF. New private profile and reference photos require consent, as do AI sessions. Catalogue images are available to signed-in customers. Salon admins cannot read another tenant's media. The API streams authenticated assets and generates small previews locally. The API still incurs upstream bandwidth for originals and CPU for thumbnails. Deleting or replacing a photo should be followed by a check of media_deletion_tasks. Account deletion uses the existing cleanup worker.

Legacy files retain their IDs, provider and paths. Preserve the old disk and backups. Inventory existing rows by provider, verify ownership and consent and copy local originals through the authenticated upload service in small batches. Verify the new bytes and update publicId, format, storagePath and storageProvider transactionally while retaining each media_assets.id. Reclassify legacy public catalogue photos only after owner review. Roll back by restoring the old pointers. Keep old files until the rollback window closes. Never make legacy private photos public. This migration does not move files or grant retroactive consent.

### Meta WhatsApp Cloud API

1. Create a [Meta developer account and business app](https://developers.facebook.com/apps/). Associate the correct business portfolio, add WhatsApp and follow [Cloud API setup](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started). Start with the test number and allowlisted recipients. Confirm restrictions and charges before sending. For a public sender, add and verify the business phone number and display name. Complete any required business verification, access review and messaging authorization. Do not attach billing without approval.
2. From API Setup take the phone number ID, WhatsApp Business Account ID and a scoped system-user access token. Assign the sending number and whatsapp_business_messaging permission. Use management permissions only for operators who manage templates. Set WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_BUSINESS_ACCOUNT_ID, WHATSAPP_ACCESS_TOKEN, WHATSAPP_APP_SECRET from App Settings and an independently generated WHATSAPP_VERIFY_TOKEN. Use a currently supported WHATSAPP_API_VERSION. Each salon shares the platform sender in this pilot.
3. Configure the HTTPS callback at /notifications/whatsapp/webhook on the API and subscribe to messages for the WABA. Use the same verify token. Deliver raw bytes to Nest without reserialization. Unsigned POSTs are rejected. Check Meta event IDs and Sent → Delivered → Read transitions, failures and out-of-order callbacks.
4. In WhatsApp Manager submit utility templates in the language specified in WHATSAPP_APPOINTMENT_TEMPLATE_LANGUAGE. The body must accept five text parameters in order, salon, service, date, time and stylist. Use transaction-specific text, for example “Your request at {{1}} for {{2}} on {{3}} at {{4}} with {{5}} was received.” Use distinct copy for a confirmed visit, reminder, cancellation, new time and confirmed payment. Configure only approved names in WHATSAPP_TEMPLATE_BOOKED, WHATSAPP_TEMPLATE_CONFIRMED, WHATSAPP_TEMPLATE_REMINDER, WHATSAPP_TEMPLATE_CANCELLED, WHATSAPP_TEMPLATE_RESCHEDULED and WHATSAPP_TEMPLATE_PAID. Leave the first blank to skip a request notice before confirmation. Avoid sensitive service details. Unrestricted manual messaging is disabled. Leave REBOOKING_ENABLED=false and WHATSAPP_RETURN_TEMPLATE empty for this pilot.
5. After approval, set WHATSAPP_MAX_PAISE to an integer upper estimate per attempt covering the most expensive applicable template, tax and currency conversion. Set WHATSAPP_ENABLED=true only after verifying that rate. Platform Admin must also set a positive monthly cap in rupees and enable WhatsApp. Salon Admin must enable it and select events. Subscription entitlements and the customer's explicit opt-in must both allow it. Transactions can still reach push or permitted email when WhatsApp is off. Watch for opt-outs and give users a working contact route to withdraw consent.
6. Rejected rate-limited requests can retry. An ambiguous submission is marked failed for investigation. Check Meta before taking corrective action. Sending again after an unknown result risks duplicates. This is a conservative best-effort queue, not a guarantee of exactly-once external delivery. A payment trigger stages new paid appointments, and a one-minute worker drains them. A five-minute worker checks reminders. Keep the backend running continuously or use an always-on worker before promising delivery times.

### Optional Twilio Verify SMS

Create a [Twilio account](https://www.twilio.com/try-twilio), open Verify → Services → Create, enable SMS and the India destination only. Review [India routing and registration restrictions](https://help.twilio.com/hc/en-us/articles/223134167-Limitations-sending-SMS-messages-to-Indian-mobile-devices), applicable sender/template registrations, fraud protection, permissions and trial restrictions. Copy the account SID and auth token from Console and service SID from Verify. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID, SMS_MAX_PAISE and, only after approval, SMS_OTP_ENABLED=true. Set the platform SMS spending cap and switch. Twilio controls code lifetime and verification. The backend limits requests and checks. Keep SMS_FIXED_OTP_ENABLED=false in production. For isolated development only, set a single SMS_FIXED_OTP_PHONE in E.164 and an ephemeral SMS_FIXED_OTP through the local environment. Never use real customer data or real provider credentials in that environment.

## Costs reviewed 22 December 2026

| Integration | Pilot limit or pricing | Controls |
| --- | --- | --- |
| [Resend](https://resend.com/pricing) | Free includes 3,000 transactional emails per month and 100 per day. Pro lists US$20/month for 50,000. | Halo reserves each attempt, including authentication and operational mail. It caps Free at 100 per rolling 24 hours and 3,000 per India calendar month. A lower dashboard cap is supported. Buying Pro alone will not raise these safety limits. |
| [Firebase Cloud Messaging](https://firebase.google.com/products/cloud-messaging) and [Expo Push](https://docs.expo.dev/push-notifications/faq/) | No per-message fee for these services. Expo limits each project to 600 notifications per second. | Monitor traffic, tickets and receipts. Expo build and hosting quotas are separate. Load test and add a shared rate scheduler before high-volume bursts. |
| [Google Identity Services](https://developers.google.com/identity/gsi/web/guides/overview) | The estimate assumes no metered charge for direct basic Google sign-in. No Identity Platform, Gmail sending, Maps or paid Google APIs are required by this integration. | Confirm project policies, quota and OAuth branding. |
| [Cloudinary](https://cloudinary.com/documentation/billing_and_plans) | Free includes 25 shared credits. Roughly 1 credit per GB managed storage, 1 GB image delivery or 1,000 transformations. Include backups and derived assets. | Halo limits stored bytes globally and per salon, initially 500 MB total and 50 MB per salon. Upload bytes and Cloudinary credits differ. Review rolling bandwidth and transformations directly in Cloudinary. |
| [Meta pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) and [India rate selector](https://business.whatsapp.com/products/platform-pricing#rates) | Generally charged per delivered template according to recipient market, category, currency and volume tier. Eligible utility replies inside the open customer service window can be free. Scheduled messages can be billable. | No India INR amount was verified from the downloadable rate card. Confirm the effective India rate in the sender account before setting the paise ceiling. Do not assume a free allowance. |
| [Twilio Verify](https://www.twilio.com/en-us/verify/pricing) | US$0.05 per successful verification plus channel charges. Use the [India SMS quote](https://www.twilio.com/en-us/sms/pricing/in), including retries and any applicable surcharges. | Keep disabled unless approved. A rate set too low can understate the bill. |

### Monthly scenarios

Assume one booking and three customer pushes per active customer, one admin push per booking, one email code for half of active customers and 100 other transactional emails shared by the business. Assume even traffic, no retries, no promotional traffic, no optional appointment email and no paid messages. Assume 250 MB stored across salons and 2 MB of Cloudinary delivery per active customer each month, with no provider transformations. These are planning inputs, not measured production use.

| Monthly active users | Emails | Pushes | Approx. image credits | Estimated integration spend per month |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 150 | 400 | 0.45 | US$0 within quotas |
| 1,000 | 600 | 4,000 | 2.25 | US$0 within quotas |
| 5,000 | 2,600 | 20,000 | 10.25 | US$0 only within quotas, little email headroom |

At one code per customer instead, 5,000 users need 5,100 emails. The current cap stops excess mail. Reduce demand with Google login or get approval for a paid plan and explicitly revise the backend limits. At two billable WhatsApp templates per customer multiply 200, 2,000 or 10,000 by the current India rate. At one successful SMS verification per customer the base fee alone is US$5, $50 or $250 plus SMS costs. Neither optional scenario is enabled.

Account for hosting, always-on worker capacity, database, backups, domain, taxes and build distribution separately. [Google Play Console](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) lists US$25 once. [Apple Developer Program](https://developer.apple.com/help/account/membership/program-enrollment) lists US$99 annually or local pricing. Verify enrollment eligibility and current [Expo build pricing](https://expo.dev/pricing) before building.

### Production release checklist

- [ ] Back up and test restore, then stage against a copy with fictional fixtures. Deploy backend first. TypeORM migrationsRun applies Integrations2260000000000 automatically on startup. Verify migration name, integration_settings, provider_usage, login_codes, expo_receipts, paid_alerts, user identity and consent columns and media purpose. Keep prior rows. Do not run down on live data.
- [ ] Configure backend secrets in Render, never in NEXT_PUBLIC or EXPO_PUBLIC. Use NODE_ENV=production, INTEGRATIONS_MOCK=false, no fixed codes, no dev logins, HTTPS role origins and a separate staging DB. Review .env.example. If explicitly running without providers use EMAIL_DISABLED=true and MEDIA_STORAGE=disabled. Email-dependent flows and uploads will be unavailable. Never disable mail when admin email 2FA is required.
- [ ] Set NEXT_PUBLIC_API_URL and NEXT_PUBLIC_GOOGLE_CLIENT_ID for the customer web build. Set the public API URL on the other web apps. Use the matching role for each Next build. For each Expo build set EXPO_PUBLIC_API_URL, EXPO_PUBLIC_WEB_APP_URL, EXPO_PUBLIC_HALO_APP and the relevant public client IDs. Build and test Android and iOS separately. The Customer values for project 727987038235 are the Web OAuth client ID in NEXT_PUBLIC_GOOGLE_CLIENT_ID and EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.
- [ ] Verify sender authentication, OTP throttles, administrator MFA, Google cancellation and sign-out, account linking, real device receipts, foreground/background/cold launch, opt-out, media deletion and cross-salon restrictions. Test Meta with an approved recipient after cost approval. Check subscription, invoice and payment regression tests.
- [ ] Confirm Meta opt-in wording, privacy disclosures, retention, channel support, template language and any India registration obligations before onboarding. Review store login requirements. Provider-ready labels indicate configuration presence, not a successful credential check.
- [ ] Monitor errors, queue delays, failed deliveries and provider invoices. Disable affected switches first during an incident. Keep database backups for rollback and retain signing credentials outside the repository.

### Six-month operating checklist

- [ ] Before launch use free plans only, review each account for billing settings and disable optional overages or automatic top-ups where available. Use dedicated accounts. Set both paid budgets to zero.
- [ ] Weekly compare queue status, cost reservations and actual delivery invoices. Check email headroom daily and Cloudinary rolling usage weekly. At 70% investigate. At 85% restrict optional traffic and upload sizes. Escalate before increasing any cap.
- [ ] At each month boundary reconcile Indian calendar totals with provider timezones. Refresh INR ceilings before price changes. Account for provider traffic outside Halo, pending requests and taxes. Halo cannot enforce external account caps, real carrier costs, provider bandwidth or non-Halo usage.
- [ ] Months 1–2 validate real opt-in and delivery with one salon. Months 3–4 review retention, quotas, device churn and load. Months 5–6 test recovery, forecast off-season and peak costs and obtain approval for any paid changes.

## Implementation file inventory

### New files

- `backend/src/common/integrations.ts`
- `backend/src/database/migrations/2260000000000-Integrations.ts`
- `backend/src/notifications/integrations.controller.ts`
- `backend/test/providers.test.js`
- `docs/PILOT_INTEGRATIONS.md`
- `frontend/src/components/PhotoSlots.tsx`
- `frontend/src/screens/Integrations.tsx`
- `halo-integrations.ts`
- `mobile/src/components/GoogleCustomer.tsx`
- `mobile/src/components/Integrations.tsx`
- `mobile/src/components/PhotoSlots.tsx`

### Modified files

- `.env.example`
- `backend/package.json`
- `backend/src/app.module.ts`
- `backend/src/auth/auth.controller.ts`
- `backend/src/auth/auth.dto.ts`
- `backend/src/auth/auth.service.ts`
- `backend/src/auth/user.entity.ts`
- `backend/src/business/reminders.service.ts`
- `backend/src/common/production-config.ts`
- `backend/src/customers/customer.service.ts`
- `backend/src/media/cloudinary.service.ts`
- `backend/src/media/media.controller.ts`
- `backend/src/media/media.entity.ts`
- `backend/src/media/media.service.ts`
- `backend/src/notifications/mobile-push.service.ts`
- `backend/src/notifications/notification.controller.ts`
- `backend/src/notifications/notification.entity.ts`
- `backend/src/notifications/notification.module.ts`
- `backend/src/notifications/notification.service.ts`
- `backend/src/notifications/whatsapp-webhook.controller.ts`
- `backend/src/notifications/whatsapp.service.ts`
- `backend/test/integration/release.test.js`
- `frontend/.env.example`
- `frontend/src/App.tsx`
- `frontend/src/api.ts`
- `frontend/src/components/SalonMediaUploadPanel.tsx`
- `frontend/src/components/StudioLayout.tsx`
- `frontend/src/screens/CustomersScreen.tsx`
- `frontend/src/screens/LoginScreen.tsx`
- `frontend/src/screens/ProductsScreen.tsx`
- `frontend/src/screens/ToolsScreen.tsx`
- `mobile/.env.example`
- `mobile/app.config.js`
- `mobile/app/(auth)/login.tsx`
- `mobile/app/(auth)/register.tsx`
- `mobile/app/(tabs)/account.tsx`
- `mobile/app/(tabs)/appointments.tsx`
- `mobile/app/_layout.tsx`
- `mobile/app/admin.tsx`
- `mobile/package.json`
- `mobile/src/api.ts`
- `mobile/src/components/SalonDrawer.tsx`
- `mobile/src/push.ts`
- `mobile/src/screens/MoreScreen.tsx`
- `package-lock.json`
