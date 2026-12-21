# Commercial feature checks

Run these checks against staging using a fresh salon and test mailboxes. Repeat the workflow in both directions between the web app and a phone. The backend applies the Business2230000000000, Operations2240000000000 and Launch2250000000000 migrations at startup. Existing salons stay unmanaged until a platform operator assigns the first term.

| Workflow | First client | Second client | Expected result |
| --- | --- | --- | --- |
| Price list | Salon Admin saves a ₹500 service with 20% off and a ₹300 service with a ₹250 offer, each 30 minutes | Customer books both | The quote and invoice subtotal are ₹650 and the visit lasts one hour. |
| Availability | Customer requests 10 AM for one hour | Another customer requests 10:30 AM with the same stylist | The later request fails. A visit starting at 11 AM remains available. |
| Checkout | Customer creates a pay-at-salon invoice | Salon Admin confirms the booking and records receipt | Refresh both clients. The same invoice is paid exactly once. |
| Membership | Salon Admin completes an eligible visit | A second session repeats the completion | The balance falls once. Neither client can reopen a completed appointment. |
| Plans | Platform Admin creates a plan under Subscriptions and assigns a trial | Salon Admin opens My subscription | The statement shows the trial and its end date. Other salons cannot see this statement. |
| Renewals | Platform Admin records a payment already received using a unique reference | Salon Admin refreshes the statement | The next term starts when current coverage ends. Reusing the payment reference must fail. |
| Staff | Owner enables a configured stylist or reception email under Team access | Staff opens Staff sign in from the salon login page | Follow the link on web or paste the code into the mobile app within 15 minutes. The second use fails. |
| Shifts | Staff clocks in and refreshes the schedule | Owner opens Team access | The on-shift indicator appears. Revoking access invalidates the staff session and ends the shift. |

## Operating assumptions

- Fresh installations include Starter at ₹499, Professional at ₹999 and Enterprise at ₹1,999 monthly. Annual rates initially equal twelve monthly payments. Confirm the rates and trial before publication. Existing plan names and prices are preserved. Configure their limits in Help → Plans. Manual payment entries record money already received. Recurring subscriptions require separate owner authorization.
- Trial length is 14 days. Renewals extend coverage in calendar months or years. Grace days are entered per term. Coverage boundaries use India time. Booking and reminder times use SALON_TIMEZONE, defaulting to Asia/Kolkata.
- Expiry hides available slots and blocks new bookings. Existing appointments remain manageable.
- Configure SALON_ADMIN_WEB_URL for staff email links and the email provider for delivery. A staff session lasts up to 12 hours. The mobile app keeps it in memory.
- Stylist schedules use exact names. Choose distinct names within a salon. Commission figures are estimates based on all completed, paid visits under the current name and rate. They do not constitute a payroll ledger.
- Local browser checks use simulated sessions. Signed builds, real inbox and push delivery, and cross-device tests are still required.

## Register and onboarding

Open **Salon register** on the Salon Admin website or **Register** in the mobile Salon Admin app. The Start tab shows the salon's setup progress and links to prices, branches, stylists and team access. Save billing details before issuing a walk-in bill. Use the existing appointment invoice flow for booked visits to avoid counting the same sale twice.

- The register uses INR and India business dates. Trial the invoice on a physical printer or use the system print dialog to save a PDF. Verify the seller details, buyer details, place of supply, classification codes, rate and tax treatment with the salon before issuing real invoices. The template assumes one exclusive GST rate, one service code and one product code. Mixed rates, e-invoicing and tax filing are outside this implementation.
- Record purchases in Stock. Enter supplier, cost, price and reorder threshold. Use Suppliers to save contact details, review deliveries in a selected period or remove the contact without deleting its purchase history. Reuse the product name to receive more units. Verify low stock, weighted average cost and stock deducted during services.
- Add a service and a product to New bill. Split the amount across cash, UPI and card. These amounts record external collections. For partial payment enter a customer name, then collect the balance in Invoices. Unpaid voids restore stock. For a paid or partially paid walk-in, return funds by the original methods first. Use Issue credit note only for a full reversal including stock return. Correct the bill by reissuing it. Verify the reversal in the report for the credit date.
- Report uses billed register sales and paid appointments before tax, less recorded inventory consumption and expenses. It excludes payroll unless entered as an expense, membership sales, platform fees and unrecorded costs. The cash figure covers walk-in tenders and cash expenses only.
- Import accepts the first worksheet of an XLSX or UTF-8 CSV, up to 1 MB and 500 data rows. Keep phone numbers as text. Use the headers below. Duplicate rows within a file fail the import. Existing phone numbers or service names are skipped. Imported customer contacts are private to the salon and distinct from login identities.

```csv
name,price,minutes
Classic cut,350,45
```

```csv
name,phone,email
Sample customer,919000000000,sample@example.invalid
```

## Optional recurring payments

Keep the switches off until the matching account and provider are ready. Configure backend secrets outside source control. Appointment checkout has a separate switch and webhook.

1. Create a test plan in Platform Admin. Use a non-production backend with test Razorpay credentials and a dedicated random SUBSCRIPTION_WEBHOOK_SECRET. Set SUBSCRIPTIONS_ENABLED=true. Production checks for a live key ID.
2. Point Razorpay subscription notifications to the API path /renewals/webhook. Subscribe to subscription.charged and subscription state events, including authenticated, activated, pending, halted, paused, resumed, completed and cancelled. Preserve raw request bytes. See [subscription events](https://razorpay.com/docs/webhooks/subscriptions/) and [signature validation](https://razorpay.com/docs/webhooks/validate-test/).
3. Sign in as the active salon owner. In My subscription, select monthly or annual and authorize on the hosted Razorpay page. Test renewal after existing coverage, payment failure, duplicate events and cancellation. The configured payment limits are 12 monthly or 3 annual collections. A verified captured INR charge grants the provider's coverage dates. An existing mandate keeps its original price. Stop renewal before changing plans or transferring ownership.
4. Enable RENEWAL_REMINDERS_ENABLED with RESEND_API_KEY, EMAIL_FROM and SALON_ADMIN_WEB_URL. Verified owners with email enabled receive notices seven days before, one day before and on expiry, unless already renewed or on an active or authenticated mandate.

## Optional rebooking reminders

Configure WHATSAPP_ENABLED, provider credentials, WHATSAPP_RETURN_TEMPLATE and REBOOKING_ENABLED. The return template should have one body variable for the salon name and use the configured WhatsApp template language. Test with an opted-in, verified phone account. Customers control WhatsApp and rebooking separately in notification preferences. The job checks for a completed visit 30 days ago, no later completed visit and no open future booking with that salon. Imported contacts are excluded. The API checks every 30 minutes while running. A sleeping service may miss a delivery window.

Use provider test accounts to confirm live delivery separately from the automated tests. The automated suite mocks the provider calls.

## Release checks for Launch2250000000000

- Back up the database before deploying the API. Release the matching clients together. Older tokens lack a device ID and will require a fresh login. Configure the three HTTPS web origins and the API URL in each matching build. Set SALON_ADMIN_WEB_URL for staff email, NEXT_PUBLIC_SALON_ADMIN_WEB_URL for pricing links and EXPO_PUBLIC_WEB_APP_URL to each app's own website. Rebuild native apps with expo-sharing.
- After testing Resend with verified administrator mailboxes, set ADMIN_2FA_ENABLED=true. Sign in with a password, submit the emailed code within five minutes and verify rejection of a reused code. Check Devices from two browsers and a phone. Revoke one, then sign out everywhere. Staff access uses separate single-use links and owner revocation.
- Check /pricing on Salon Admin, switch between monthly and annual rates, request a demo and check Platform Admin → Help. Respond, verify email delivery and repeat for an authenticated help request. Review the cancellation text before launch. Customers may cancel before the appointment starts. Refund requests require salon review.
- Approve a fresh salon or create one in Platform Admin. Verify a 14-day Professional trial, falling back to the lowest-priced enabled plan if Professional is unavailable. Follow Register → Start through billing, services, branches, stylists and invitations. Check that a staff email receives the correct salon code.
- Use Help → Plans to confirm limits. New custom plans start at one branch and three staff with optional features disabled. Existing memberships can still be redeemed after downgrading. Advanced dashboard breakdowns, new memberships, salon branding writes, salon AI requests and WhatsApp dispatch are plan-gated. Consumer AI remains subject to the deployment feature switch. Existing unmanaged salons need an initial term.
- For manual plan changes, request a new plan from the owner account. Check rejection for insufficient capacity. In Platform Admin → Help → Plans, confirm the payment reference only after collection. Check that the next term starts after current paid coverage and that a withdrawn request cannot be billed. No mid-term proration is applied. For Razorpay automatic renewal, stop the old mandate before authorizing the replacement.
- Use a staging Razorpay account for appointment checkout. Configure PAYMENTS_ENABLED=true, PAYMENT_PROVIDER=razorpay, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET. Send payment.captured and refund.processed to /payments/razorpay/webhook. This secret is separate from subscription billing. Mobile opens /checkout on the matching website and reads the server balance on return. A browser success message alone cannot mark an invoice paid.
- Make a ₹125 advance on a ₹500 confirmed visit, collect ₹375 at reception, reverse the salon collection with a reason and return those funds before requesting the full provider refund. Verify one credit entry, including after repeated webhook delivery. Check PDF output on web and file sharing on Android and iOS. Statement PDFs are basic payment records. Confirm business and tax requirements before use as tax invoices.
- In Help → Salon data, export JSON records and any separate base64 media parts. Protect the files as private customer data. Verify each part before offboarding. Stop mandates and resolve open visits first. Platform Admin must confirm the salon code. Offboarding suspends the salon, closes shifts and revokes access while preserving records.
- Run the API continuously for notification retries. Test an unreachable provider, recovery, opt-out and final failure after the configured attempt limit. Retry sweeps run every minute for due queue entries. Check real inboxes and provider dashboards in staging.
