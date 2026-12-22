import {request} from "../api";
import { useEffect, useState, type CSSProperties } from "react";
import { ArrowRight, CalendarDays, ShieldCheck, Store } from "lucide-react";
import { target } from "../target";
import { signIn } from "../../../halo-app";
import { useToast } from "../components/Toast";
import type { Role } from "../types";


export function LoginScreen({
  onLogin,
  onGoogleLogin,onCode,
  onRegister,
  onResendVerification,
  error,
}: {
  onLogin: (
    email: string,
    password: string,
    role: Role,
    tenantCode?: string,loginCode?:string,
  ) => void | Promise<void>;
  onCode:(email:string,code:string)=>Promise<void>;
  onGoogleLogin: (credential: string, role: Role) => void | Promise<void>;
  onRegister: (
    name: string,
    email: string,
    password: string,
    role: Role,
    salonName: string,
    salonLocation: string,
  ) => void | Promise<void>;
  onResendVerification: (email: string) => void | Promise<void>;
  error?: string;
}) {
  const { showToast } = useToast();
  const role = target.role;
  const page = signIn[role];
  const Icon = role === "user" ? CalendarDays : role === "admin" ? Store : ShieldCheck;
  const [tenantCode, setTenantCode] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [options,setOptions]=useState({emailOtp:false,google:false});
  const [sent,setSent]=useState(false);
  const [code,setCode]=useState("");
  const [notice,setNotice]=useState("");
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [viaCode,setViaCode]=useState(false);

  useEffect(()=>{if(role==="user")void request<typeof options>("/auth/customer-options").then(setOptions).catch(()=>{})},[role]);
  async function send(){
    if(!email.trim()||busy)return;
    setBusy(true);
    try{
      const result=await request<{developmentCode?:string}>("/auth/user/email-code",{method:"POST",body:JSON.stringify({email:email.trim()})});
      setSent(true);setCode("");
      setNotice(process.env.NODE_ENV==="development"&&result.developmentCode?"Development code "+result.developmentCode:"Check your email. Codes expire after five minutes. Wait one minute before resending.");
    }catch{setNotice("Unable to send. Try password sign-in.")}
    finally{setBusy(false)}
  }
  const [loginCode,setLoginCode]=useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [salonName, setSalonName] = useState("");
  const [salonLocation, setSalonLocation] = useState("");
  const [registering, setRegistering] = useState(()=>role==="admin"&&location.search.includes("register=1"));
  const coded=viaCode&&!registering&&role==="user";
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!showAlternatives || registering || role !== "user" || !options.google) return;
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      window.google?.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential)
            void onGoogleLogin(response.credential, role);
        },
      });
      const target = document.querySelector(".google-login");
      if (target instanceof HTMLElement)
        window.google?.accounts.id.renderButton(target, {
          theme: "outline",
          size: "large",
          width: 400,
          text: "continue_with",
        });
    };
    document.head.appendChild(script);
    return () => script.remove();
  }, [onGoogleLogin, role, registering, options.google, showAlternatives]);
  useEffect(() => {
    if (error) showToast(error, error.startsWith("Enter the six-digit")?"success":"error");
  }, [error]);
  const cssVars = { "--dark": page.color, "--rust": page.color } as CSSProperties;
  const logo = <span className="brand-mark"><Icon aria-hidden size={24} /></span>;
  const googleConfigured = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);
  const missing = {
    name: registering && !name.trim(),
    salonName: registering && role === "admin" && !salonName.trim(),
    salonLocation: registering && role === "admin" && !salonLocation.trim(),
    email: !email.trim(),
    password: !coded&&!password,
  };
  const submitForm = async () => {
    setSubmitted(true);
    if (busy || Object.values(missing).some(Boolean)) return;
    if(coded&&!sent)return send();
    setBusy(true);
    try {
      if(coded)await onCode(email.trim(),code);
      else if (registering) await onRegister(name, email, password, role, salonName, salonLocation);
      else await onLogin(email, password, role, tenantCode,loginCode||undefined);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className={`login-page login-${target.id}`} style={cssVars}>
      <section className="login-art">
        <div className="login-brand">
          {logo}
          <div>
            <strong>{target.name}</strong>

          </div>
        </div>
        <div className="login-message">
          <span className="halo-monogram" aria-hidden="true">H</span>
          <h1>{page.headline}</h1>
          <p>{role === "user" ? "Choose a stylist, compare services and keep track of your next appointment."
            : role === "admin" ? "Plan appointments, manage services and keep track of payments."
            : "Review access requests and manage salon accounts across Halo."}</p>
        </div>
      </section>
      <section className="login-panel">
        <form className="login-form" noValidate onSubmit={event => { event.preventDefault(); void submitForm(); }}>
          <div className="mobile-login-brand">
            {logo}
            <b>{target.name}</b>
          </div>
          <label className="eyebrow">{page.label}</label>
          <h2>
            {registering
              ? `Register with ${target.name}`
              : role === "user" ? "Sign in" : page.title}
          </h2>
          <p className="login-copy">
            {registering
              ? role === "admin"
                ? "Admin registrations require approval."
                : "Create your guest account."
              : role === "admin" ? "Use your salon code and administrator email."
              : role === "user" ? "Sign in to book a visit or manage an existing one." : "For authorized platform administrators only."}
          </p>
          {!registering && role === "admin" && (
            <>
              <label className="login-label" htmlFor="salon-code">Salon code</label>
              <input id="salon-code" value={tenantCode} onChange={event => setTenantCode(event.target.value)}
                placeholder="Enter your salon code" autoCapitalize="none" />
            </>
          )}
          {registering && (
            <>
              <label className="login-label">Full name</label>
              <input
                className={submitted && missing.name ? "has-error" : ""}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter your name"
                type="text"
              />
            </>
          )}
          {registering && role === "admin" && (
            <>
              <label className="login-label">Salon name</label>
              <input
                className={submitted && missing.salonName ? "has-error" : ""}
                value={salonName}
                onChange={(event) => setSalonName(event.target.value)}
                placeholder="Enter your salon name"
                type="text"
              />
              <label className="login-label">Salon location</label>
              <input
                className={submitted && missing.salonLocation ? "has-error" : ""}
                value={salonLocation}
                onChange={(event) => setSalonLocation(event.target.value)}
                placeholder="City or full salon address"
                type="text"
              />
            </>
          )}
          <label className="login-label" htmlFor="email">Email address</label>
          <input
            className={submitted && missing.email ? "has-error" : ""}
            id="email" value={email}
            onChange={(event) => {setEmail(event.target.value);setSent(false);setCode("");setNotice("")}}
            placeholder="Enter your email"
            type="email"
          />
          {!registering && role!=="user" && (loginCode||error?.includes("code")) && <label className="login-label">Email sign-in code<input autoComplete="one-time-code" inputMode="numeric" placeholder="Leave blank to resend" value={loginCode} maxLength={6} onChange={e=>setLoginCode(e.target.value)}/></label>}
          {coded?<>{sent&&<label className="login-label">Email code<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/><button type="button" disabled={busy} onClick={()=>void send()}>Resend</button></label>}<p role="status">{notice}</p></>:<>
          <label className="login-label" htmlFor="password">Password</label>
          <input
            className={submitted && missing.password ? "has-error" : ""}
            id="password" value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            type={showPassword ? "text" : "password"}
            autoComplete={registering ? "new-password" : "current-password"}
          />
          {role === "user" && <button type="button" className="text-button" aria-controls="password" onClick={() => setShowPassword(value => !value)}>
            {showPassword ? "Hide password" : "Show password"}
          </button>}
          {!registering && (
            <div className="login-row">
              <button
                type="button"
                onClick={() => {
                  window.history.pushState({}, "", "/forgot-password");
                  window.location.reload();
                }}
              >
                Forgot password?
              </button>
            </div>
          )}
          </>}
          <button
            className="primary wide login-submit"
            type="submit" disabled={busy} aria-busy={busy}
          >
            {registering
              ? role === "admin"
                ? "Request admin access"
                : "Create account"
              : coded?sent?"Verify code":"Send code":page.action}{" "}
            <ArrowRight size={17} />
          </button>
          {error && <p className="login-error">{error}</p>}
          <div className="login-secondary">
          {role==="admin"&&!registering&&<a href="/pricing">Explore plans or request a demo</a>}
          {role==="admin"&&!registering&&<a href="/team">Staff sign in</a>}
          {(role === "admin" || error?.toLowerCase().includes("verify your email")) && email.trim() && (
            <button
              className="text-button verification-resend"
              type="button"
              onClick={() => void onResendVerification(email.trim())}
            >
              {role === "admin" ? "Resend verification or salon code" : "Resend verification email"}
            </button>
          )}
          {role !== "platform_admin" && <button
            className="text-button"
            type="button"
            onClick={() => {
              setRegistering((value) => !value);
              setShowAlternatives(false);
              setViaCode(false);
              setSent(false);
              setPassword("");
              setShowPassword(false);
              setSubmitted(false);
            }}
          >
            {registering ? "Back to sign in" : role === "admin" ? "Request salon access" : "New to Halo? Create an account"}
          </button>}
          {role === "user" && !registering && (options.emailOtp || (options.google && googleConfigured)) && (
            <button type="button" className="text-button" aria-expanded={showAlternatives} onClick={() => setShowAlternatives(value => !value)}>
              {showAlternatives ? "Hide sign-in options" : "Other sign-in options"}
            </button>
          )}
          {showAlternatives&&role==="user"&&options.emailOtp&&!registering&&<button type="button" onClick={()=>{setViaCode(!viaCode);setSubmitted(false)}}>{coded?"Use password":"Use email code"}</button>}
          {showAlternatives && !registering && role === "user" && options.google && googleConfigured && (
            <div className="google-login" aria-label="Continue with Google" />
          )}
          {role !== "platform_admin" && <a className="text-button" href="/delete-account">
            {role === "admin" ? "Transfer salon or delete account" : "Delete account"}
          </a>}
          </div>
        </form>
      </section>
    </main>
  );
}
