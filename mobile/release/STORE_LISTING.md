# Halo Salon store release pack

App name: Halo Salon
Bundle ID / Android application ID: `com.halosalon.mobile`
Category: Lifestyle

## Short description

Find salons, book appointments, and explore hairstyles with Halo Salon.

## Full description

Halo Salon brings salon discovery, appointment booking, and your hair profile
into one place. Browse salons and services, choose a stylist, request an
appointment, and manage your bookings from your account.

Save your preferences and appointment history in your personal hair passport.
Where enabled by the operator, use a photo with your consent to explore
AI-assisted hairstyle recommendations. AI previews are illustrative and do not
guarantee the result of a salon service.

Manage your profile, notification preferences, and account deletion from My account.
Payment methods and appointment availability depend on the selected salon.

## Supply before submission

- Confirmed production website, support contact, and developer/legal entity.
- Public URLs: `/privacy-policy`, `/terms`, `/delete-account` on that website.
- Store screenshots from the final signed build on real Android/iPhone devices.
- Apple signing/App Store Connect access and Google Play upload credentials.
- Review account and instructions with working production login; never put
  credentials in this tracked file.
- Accurate App Privacy and Google Data Safety responses reflecting the enabled
  production features and SDKs. Review collection of contact details, photos,
  location, purchases, push tokens, and diagnostics; do not claim “no data collected”.
- Content/age rating, countries, pricing, and any regional declarations chosen by the owner.
- Device acceptance: consent/permissions, declined permissions, OTP/Google login,
  password recovery, booking, rescheduling, cancellation, offline recovery,
  push delivery, account deletion, and sign-in after app restart.

## Build and submit

Configure the `production` EAS environment with the confirmed HTTPS API and web
URLs before building. Account access was verified, but production variables were
empty and the installed EAS CLI did not meet this project's minimum version.
Use EAS CLI >=27.11.0.

```bash
cd mobile
npx eas-cli@28.5.0 build --profile production --platform android
npx eas-cli@28.5.0 build --profile production --platform ios
```

Inspect final artifacts and test them before submission. Google Play requires the
production AAB rather than the existing internal-preview APK. Submit only after
provider/account configuration and production API verification are complete.

```bash
npx eas-cli@28.5.0 submit --profile production --platform android
npx eas-cli@28.5.0 submit --profile production --platform ios
```

References:
- https://developer.apple.com/support/offering-account-deletion-in-your-app/
- https://support.google.com/googleplay/android-developer/answer/13327111
