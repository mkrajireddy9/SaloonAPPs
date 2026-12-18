import { useState } from "react";
import { clearAuthSession, request } from "../api";

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await request("/account/me", { method: "DELETE", body: JSON.stringify({ email, confirmation }) });
      clearAuthSession();
      window.location.assign("/");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to delete account"); }
    finally { setBusy(false); }
  };
  return <section className="panel" aria-label="Delete account">
    <h2>Delete account</h2>
    <p>Permanently delete your Halo account, profile, reviews, AI history and photos. Upcoming appointments and memberships will be cancelled. Anonymized booking and payment records remain. Deletion does not issue refunds; contact the salon about any money owed.</p>
    {!open ? <button className="button" onClick={() => setOpen(true)}>Delete my account</button> : <form onSubmit={event => { event.preventDefault(); void remove(); }}>
      <label className="field"><span>Confirm your account email</span><input type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
      <label className="field"><span>Type DELETE to confirm</span><input required value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button className="button" type="submit" disabled={busy || confirmation !== "DELETE"}>{busy ? "Deleting…" : "Permanently delete account"}</button>
      <button className="button" type="button" disabled={busy} onClick={() => setOpen(false)}>Keep my account</button>
    </form>}
  </section>;
}
