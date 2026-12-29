"use client";

import { useEffect, useState, type FormEvent } from "react";
import { actionKeys, salonActions, type SalonAction } from "../../../halo-closure";
import { target } from "../../src/target";

async function post(path: string, data: object) {
  const origin = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
  const res = await fetch(origin + path, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await res.json();
  if (!res.ok) throw new Error([body.message].flat().join(" ") || "Please try again.");
  return body.message as string;
}

export function ClosureForm() {
  const [token, setToken] = useState("");
  const [action, setAction] = useState<SalonAction | "">("");
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const customer = target.role === "user";
  useEffect(() => {
    const code = new URLSearchParams(location.hash.slice(1)).get("accept");
    if (code && target.role === "admin") setToken(code);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (!customer && !token && !action)) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setMessage("");
    try {
      if (customer && !sent) {
        await post("/auth/user/request-otp", { phone });
        setSent(true);
        setMessage("Check your phone for a verification code.");
        return;
      }
      const result = customer
        ? await post("/account/phone/delete", { phone, ...fields })
        : token
          ? await post("/account/salon/accept", { token, ...fields })
          : await post("/account/salon/close", { action, ...fields,
              confirmation: action === "cancel-transfer" ? "CANCEL" : fields.confirmation });
      setMessage(result);
      setDone(true);
      if (token) window.history.replaceState(null, "", location.pathname);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally { setBusy(false); }
  }
  if (target.role === "platform_admin") return <p>Arrange a verified handover with your platform operator before closing an administrator account.</p>;
  const confirmation = <label>Type DELETE to confirm<input name="confirmation" required pattern="DELETE" autoComplete="off" /></label>;
  return <section className="closure">
    <h2>{customer ? "Delete a phone-only account" : token ? "Accept salon ownership" : "Manage salon ownership"}</h2>
    {!done && <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {customer ? <>
          <p>This permanently removes your mobile account and cancels future appointments. Enter your sign-in number with country code.</p>
          <label>Mobile number<input type="tel" value={phone} placeholder="+91" autoComplete="tel" readOnly={sent} required onChange={e=>setPhone(e.target.value)} /></label>
          {sent && <>
            <label>SMS code<input required autoComplete="one-time-code" inputMode="numeric" name="code" pattern="[0-9]{4,10}" /></label>
            {confirmation}
            <button type="button" onClick={()=>{setSent(false);setMessage("");}}>Change number or resend</button>
          </>}
        </> : token ? <>
          <p>Accept only if you recognize this invitation. You will become the salon owner and the previous owner’s login will be deleted. Business records stay with the salon.</p>
          <label>Your name<input name="name" autoComplete="name" required minLength={2} maxLength={100} /></label>
          <label>New password (12 or more characters)<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
        </> : <>
          <label>Choose an action<select required value={action} onChange={e=>{setAction(e.target.value as SalonAction);setMessage("");}}>
            <option value="" disabled>Choose an action</option>
            {actionKeys.map(key=><option key={key} value={key}>{salonActions[key].label}</option>)}
          </select></label>
          {action && <p>{salonActions[action].description}</p>}
          <label>Your salon email<input type="email" name="email" required autoComplete="username" /></label>
          <label>Current password<input type="password" name="password" required autoComplete="current-password" /></label>
          {action === "transfer" && <label>New owner’s email (unused in Halo)<input type="email" name="successor" autoComplete="off" required /></label>}
          {action && action !== "cancel-transfer" && confirmation}
        </>}
        <button className="primary" type="submit">{busy ? "Please wait…" : customer ? sent ? "Permanently delete account" : "Send verification code" : token ? "Accept ownership and replace previous login" : action ? salonActions[action].button : "Choose an action"}</button>
      </fieldset>
    </form>}
    <p role="status">{message}</p>
  </section>;
}
