import { ClosureForm } from "./ClosureForm";
import { target } from "../../src/target";
import Link from "next/link";
export const metadata = { title: "Delete your account | Halo Salon" };
export default function DeleteAccountPage() {
  return <main className="legal-page">
    <Link href="/">← Back to {target.name}</Link>
    <h1>{target.role === "admin" ? "Salon account and transfer" : "Delete your Halo account"}</h1>
    <ClosureForm />
    {target.role === "user" && <>
    <h2>Accounts created with email</h2>
    <p>You can permanently delete your customer account from the mobile app or this website.</p>
    <ol><li>Sign in to the account you want to delete.</li><li>Open My account, then Delete account.</li><li>Enter your account email, type DELETE, and confirm.</li></ol>
    <Link href="/account">Sign in and open My account</Link>
    <h2>What is removed</h2><p>Your profile and login, saved preferences, passport, reviews, AI sessions, push subscriptions and personal notifications are removed. Photos are removed through a persistent cleanup queue; provider outages are retried.</p>
    <h2>Bookings and payments</h2><p>Upcoming bookings and memberships are cancelled. Anonymized booking and accounting records remain, without your email, phone number or profile link. Account deletion does not automatically refund payments. Contact the salon before deletion if you need a refund.</p>
    </>}
    <h2>Salon records and backups</h2><p>Consultations recorded independently by a salon may require a separate deletion request to that salon. Existing backups expire under the operator’s retention policy. Deleted accounts must remain deleted if a backup is restored.</p>
    <h2>Unable to sign in?</h2><p>Use <Link href="/forgot-password">password recovery</Link>, or contact your salon through the details shown in Halo. Salon administrators must transfer salon responsibilities before requesting deletion.</p>
  </main>;
}
