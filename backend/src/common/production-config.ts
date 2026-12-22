export function productionProblems(env: Record<string, string | undefined>) {
  const problems: string[] = [];
  const present = (key: string) => Boolean(env[key] && !/replace-with|your-|xxxx|example\.com|verified-domain/i.test(env[key]!));
  const requireKeys = (keys: string[]) => { for (const key of keys) if (!present(key)) problems.push(`${key} must be configured`); };
  requireKeys(["DATABASE_URL", "JWT_SECRET", "FRONTEND_URL", "CORS_ORIGINS", "PLATFORM_ADMIN_EMAIL", "PLATFORM_ADMIN_PASSWORD"]);
  if(env.EMAIL_DISABLED!=="true"||env.ADMIN_2FA_ENABLED==="true")requireKeys(["RESEND_API_KEY","EMAIL_FROM"]);
  if(env.EMAIL_DISABLED==="true"&&env.ADMIN_2FA_ENABLED==="true")problems.push("Email is required for administrator verification");
  if ((env.JWT_SECRET?.length || 0) < 32) problems.push("JWT_SECRET must contain at least 32 characters");
  if ((env.PLATFORM_ADMIN_PASSWORD?.length || 0) < 12) problems.push("PLATFORM_ADMIN_PASSWORD must contain at least 12 characters");
  for (const key of ["INTEGRATIONS_MOCK","ALLOW_EMPTY_LOGIN", "PLATFORM_ADMIN_TEST_LOGIN", "SMS_FIXED_OTP_ENABLED"])
    if (env[key] === "true") problems.push(`${key} must be disabled`);
  for (const value of [env.FRONTEND_URL, ...(env.CORS_ORIGINS || "").split(",")].filter(Boolean)) {
    try { const url = new URL(value!.trim()); if (url.protocol !== "https:" || ["localhost", "127.0.0.1", "::1"].includes(url.hostname)) throw new Error(); }
    catch { problems.push("Frontend and CORS URLs must be explicit public HTTPS origins"); }
  }
  if(env.MEDIA_STORAGE!=="disabled"){
  if (env.MEDIA_STORAGE !== "cloudinary") problems.push("MEDIA_STORAGE must use permanent cloudinary storage");
  requireKeys(["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]);
  }
  if (env.PAYMENTS_ENABLED === "true") {
    if (env.PAYMENT_PROVIDER !== "razorpay") problems.push("Online payments require the supported razorpay provider");
    requireKeys(["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"]);
    if (env.RAZORPAY_KEY_ID?.startsWith("rzp_test_")) problems.push("Live online payments require live provider credentials");
  }
  if (env.AI_HAIRSTYLE_ENABLED === "true") requireKeys(["GEMINI_API_KEY"]);
  if (!/^\d+$/.test(env.TRUST_PROXY_HOPS || "0")) problems.push("TRUST_PROXY_HOPS must be a non-negative integer");
  return [...new Set(problems)];
}
