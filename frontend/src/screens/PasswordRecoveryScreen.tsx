import { useEffect, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { request } from "../api";

export function PasswordRecoveryScreen({
  mode,
  onBack,
}: {
  mode: "forgot" | "reset" | "verify";
  onBack: () => void;
}) {
  const token = new URLSearchParams(window.location.search).get("token") || "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    if (mode === "verify" && token)
      void request<{ message: string }>(
        `/auth/verify-email?token=${encodeURIComponent(token)}`,
      )
        .then((result) => setMessage(result.message))
        .catch(() => setError("This verification link is invalid or expired."));
  }, [mode, token]);
  const submit = async () => {
    setSubmitted(true);
    if ((mode === "forgot" && !email.trim()) || (mode === "reset" && password.length < 8)) {
      setError(mode === "forgot" ? "Enter your email address." : "Use at least 8 characters for your new password.");
      return;
    }
    if (submitting || message) return;
    setError("");
    setSubmitting(true);
    try {
      const result =
        mode === "forgot"
          ? await request<{ message: string }>("/auth/forgot-password", {
              method: "POST",
              body: JSON.stringify({ email }),
            })
          : await request<{ message: string }>("/auth/reset-password", {
              method: "POST",
              body: JSON.stringify({ token, password }),
            });
      setMessage(result.message);
    } catch {
      setError(
        "We could not complete that request. Please check the details and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <main className="auth-page auth-recovery">
      <section className="auth-card">
        <div className="auth-photo" aria-hidden="true"><span>Halo Salon</span></div>
        <div className="auth-form">
          <button className="auth-link" onClick={onBack}>
            <ArrowLeft size={15} />
            Back to sign in
          </button>
          <div className="auth-identity">Account security</div>
          <h1>
            {mode === "forgot"
              ? "Reset your password"
              : mode === "reset"
                ? "Choose a new password"
                : "Verify your email"}
          </h1>
          {mode === "verify" ? (
            <p role="status" className={error ? "auth-error" : "auth-status"}>
              {error || message || "Verifying your email..."}
            </p>
          ) : (
            <>
              {mode === "forgot" && (
                <>
                  <p className="auth-copy">
                    Enter your email and we will send a reset link if an account
                    exists.
                  </p>
                  <label className="auth-label" htmlFor="recovery-email">Email address</label>
                  <input id="recovery-email"
                    className={submitted && !email.trim() ? "has-error" : ""}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    type="email"
                    autoComplete="email"
                    disabled={submitting || Boolean(message)}
                  />
                </>
              )}
              {mode === "reset" && (
                <>
                  <p className="auth-copy">
                    Choose a password with at least 8 characters.
                  </p>
                  <label className="auth-label" htmlFor="recovery-password">New password</label>
                  <input id="recovery-password"
                    className={submitted && password.length < 8 ? "has-error" : ""}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    type="password"
                    autoComplete="new-password"
                    disabled={submitting || Boolean(message)}
                  />
                </>
              )}
              <button
                className="primary wide"
                onClick={() => void submit()}
                disabled={submitting || Boolean(message)}
                aria-busy={submitting}
              >
                <Check size={16} />
                {submitting
                  ? "Please wait..."
                  : mode === "forgot"
                    ? "Send reset link"
                    : "Save new password"}
              </button>
              {message && <p role="status" className="auth-status">{message}</p>}
              {error && <p role="alert" className="auth-error">{error}</p>}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
