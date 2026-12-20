# Halo store release pack

## Halo Salon

Find salons, compare services and book your next visit. Choose a stylist, manage appointments, save preferences in your hair passport and view invoices due at the salon.

Reviewers need access to a test phone that can receive an SMS code. Check discovery with location denied, booking, cancellation, payment history and account deletion.

## Halo Salon Admin

Manage salon appointments, service prices and customer visits. Review invoices and record payments collected at the salon.

Provide reviewers an approved test salon code, verified email and password. Use a dedicated salon for testing transfer and closure.

## Halo Platform Admin

Review salon applications, manage salon access and handle suspensions or reactivation.

Use an isolated review environment with a dedicated platform test account. Decide whether to distribute privately before preparing a public listing.

## Supply before submission

- Confirmed production website, support contact, and developer/legal entity.
- Public URLs: `/privacy-policy`, `/terms`, `/delete-account` on that website.
- Store screenshots from the final signed build on real Android/iPhone devices.
- Apple signing/App Store Connect access and Google Play upload credentials.
- Review account and instructions with working production login. Never put
  credentials in this tracked file.
- Accurate App Privacy and Google Data Safety responses reflecting the enabled
  production features and SDKs. Review collection of contact details, photos,
  location, purchases, push tokens, and diagnostics. Do not claim “no data collected”.
- Content/age rating, countries, pricing, and any regional declarations chosen by the owner.
- Device acceptance: consent/permissions, declined permissions, SMS or staff login,
  password recovery, booking, rescheduling, cancellation, offline recovery,
  push delivery, account deletion, and sign-in after app restart.

## Build preparation

Use the named profiles and identifiers in [the release checklist](./PRODUCTION_AUDIT.md). Check each project's production variables, credentials and support URLs independently. Keep reviewer credentials outside the repository. Test the signed Android and iOS artifacts before submission.
