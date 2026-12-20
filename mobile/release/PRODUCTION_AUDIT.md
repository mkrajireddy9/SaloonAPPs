# Halo mobile production audit

20 December 2026 · Local changes based on `b1b7667` · Customer, Salon Admin and Platform Admin · Android and iOS

**Hold store submission until signed device testing and operational checks are complete.** These changes are local. Deploy the API with the salon transfer migration and the matching web account pages before distributing the mobile builds.

## Changes since the audit

- The apps validate the saved session and role, coordinate token refresh, offer offline retry and clear revoked sessions. Notification responses are handled on native platforms only.
- Customer hides AI when unavailable and asks for location during discovery. Phone-only users can confirm account deletion by SMS in the app and on the web.
- The release uses pay-at-salon invoices. Customers and salon admins select appointments. The API prevents duplicate invoicing and salon admins can confirm collection. Online checkout remains outside this release.
- Salon owners receive their code on approval. Pending registrations can be withdrawn. Active owners can transfer to a new email address. Acceptance within 24 hours replaces the old login and preserves the salon records. Check the business retention policy before publishing.
- Customer and appointment access now uses the authenticated user ID. The three apps have distinct launcher and splash art and reduced native permissions.
- Expo dependency checks and the mobile production dependency audit passed locally. Use the root npm lockfile.

## Local validation

- 15 mobile tests and TypeScript, 18 backend unit tests and 17 integration tests with a disposable PostgreSQL database.
- All three Expo web apps passed sign-in, home screen, reload and sign-out in a 390 × 844 browser with mocked local responses. This check caught a web-only notification crash that was fixed before the successful rerun.
- Three Next.js production builds, three Expo web exports, six native JavaScript exports and six native project generations. Project generation does not establish signing, native compilation or delivery.

## Build configuration

Use `EXPO_PUBLIC_API_URL=https://halo-api-hkrc.onrender.com` for each app. Set `EXPO_PUBLIC_WEB_APP_URL` to the matching website. Use the named EAS profiles from `mobile/eas.json`.

| Profile | Android and iOS identifier | Website |
| --- | --- | --- |
| customer | com.halosalon.mobile | https://halo-web-7ti9.onrender.com |
| salon | com.halosalon.admin | https://halo-salon-admin.onrender.com |
| platform | com.halosalon.platform | https://halo-platform-admin.onrender.com |

The staff config reads `HALO_SALON_EAS_PROJECT_ID`, `HALO_PLATFORM_EAS_PROJECT_ID`, `HALO_SALON_GOOGLE_SERVICES_FILE` and `HALO_PLATFORM_GOOGLE_SERVICES_FILE`. Confirm the values resolve to the correct project and package before building. The latest eight Customer builds inspected were Android preview or development builds on older commits. Store credentials, store records and signed builds for this revision remain unverified.

## Operator follow-up

- Configure production environment variables in each EAS project. Link both staff projects and verify matching Firebase files, push credentials and package IDs. Confirm URLs from a signed build.
- Replace test .local accounts with reachable verified operator mailboxes. Test email recovery, SMS, verification, approval and transfer delivery. Keep fixed OTP and test login disabled and remove the development admin flag.
- Verify provider quotas, media deletion, notifications and monitoring. Confirm which reminders are enabled. Complete the store pack and decide Platform Admin distribution.
- Confirm public account deletion works end to end from each website. Review [Apple account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/) and [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en).

## Remaining device and operational tests

- [ ] Install fresh and upgrade builds on Android and iPhone. Test each app side by side, including sign-out, relaunch, keyboard, safe areas, font scaling, screen readers, offline retry and slow API startup. Check iPad layouts because tablet support is enabled.
- [ ] Customer — real SMS delivery, wrong or expired code, resend, location denial, manual discovery, empty results, booking, rescheduling, cancellation, invoice, notifications and deletion.
- [ ] Salon Admin — new registration, verification, approval and rejection, code delivery, password reset, scheduling conflicts, cancellation, prices, uploads, customer isolation, invoices, account transfer and closure.
- [ ] Platform Admin — approval, rejection, suspension and reactivation, tenant code management, role isolation, recovery and auditability. Use staging fixtures for changes.
- [ ] Verify push delivery while open, backgrounded and terminated. Test denied permissions and correct destinations. Verify privacy language against local secure storage and cached location.
- [ ] Confirm supported store SDK versions and signing, Play internal testing and TestFlight. Check monitoring, backup restoration, rollback, service cold starts and release support ownership before rollout.
