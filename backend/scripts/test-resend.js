const { Resend } = require("resend");

async function main() {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.error("RESEND_API_KEY is missing");
    process.exitCode = 1;
    return;
  }

  const resend = new Resend(apiKey);

  const { data, error } = await resend.emails.send({
    from: "Halo Salon <onboarding@resend.dev>",
    to: "halosalonapp@gmail.com",
    subject: "Halo Salon - Resend Test",
    html: `
      <h1>Welcome to Halo Salon</h1>
      <p>Your email integration is working successfully.</p>
    `,
  });

  if (error) {
    console.error("Email failed:", error.message);
    process.exitCode = 1;
    return;
  }

  console.log("Email sent successfully!");
  console.log("Email ID:", data.id);
}

main().catch(() => {
  console.error("Unexpected error sending email.");
  process.exitCode = 1;
});