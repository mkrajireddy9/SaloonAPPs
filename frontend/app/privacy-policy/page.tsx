import Link from "next/link";

export const metadata = {
  title: "Privacy Policy | Halo Salon",
  description:
    "How Halo Salon handles account, appointment, and consultation information.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="legal-page">
      <Link href="/">← Back to Halo Salon</Link>
      <p className="legal-eyebrow">LEGAL</p>
      <h1>Privacy Policy</h1>
      <p className="legal-lead">
        Halo Salon uses the information you provide to support appointments,
        salon operations, and hair consultations.
      </p>
      <section>
        <h2>Information we collect</h2>
        <p>
          We may collect your name, email address, phone number, appointment
          details, salon preferences, and consultation notes. Photos are
          collected only when you choose to use the consultation experience.
        </p>
      </section>
      <section>
        <h2>Salon records and reminders</h2>
        <p>Salons can import customer contact details, record staff shifts and keep invoices and payment references. Imported contacts do not create Halo accounts or enroll anyone in messaging. Contact your salon to correct its records. Razorpay handles recurring payment authorization when enabled.</p>
        <p>Verified phone users can turn on a WhatsApp reminder 30 days after their last completed visit at each salon. You can turn it off in notification preferences.</p>
      </section>
      <section>
        <h2>How we use information</h2>
        <p>
          We use this information to manage your account, schedule appointments,
          personalize salon conversations, send requested notifications, and
          improve the service.
        </p>
      </section>
      <section>
        <h2>Photos and AI processing</h2>
        <p>
          Uploaded photos may be processed by configured AI services to create
          hair observations and recommendations. Do not upload another person’s
          photo without their permission. Photos are stored privately for the configured retention period, or until you delete them or your account.
        </p>
      </section>
      <section>
        <h2>Your choices</h2>
        <p>
          You can permanently delete your customer account under My account → Delete account. Your profile, reviews, saved photos and AI history are removed; photo storage failures are retried. Upcoming bookings and memberships are cancelled. Anonymized booking and accounting records remain. Contact the salon about independent salon records, refunds, access, or exports.
        </p>
      </section>
      <p><Link href="/delete-account">Account deletion instructions</Link></p>
      <section>
        <h2>Contact</h2>
        <p>
          For privacy requests, contact the salon administrator through the
          contact details shown in the app.
        </p>
      </section>
      <p className="legal-updated">Last updated: December 18, 2026</p>
    </main>
  );
}
