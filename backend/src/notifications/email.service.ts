import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Resend } from "resend";

@Injectable()
export class EmailService {
  constructor(private readonly config: ConfigService) {}

  async sendTestEmail() {
    const apiKey = this.config.get<string>("RESEND_API_KEY");

    if (!apiKey) {
      throw new Error("RESEND_API_KEY is missing");
    }

    const resend = new Resend(apiKey);

    const { data, error } = await resend.emails.send({
      from: "Halo Salon <onboarding@resend.dev>",
      to: "halosalonapp@gmail.com",
      subject: "Halo Salon - Test Email",
      html: "<h1>Welcome to Halo Salon</h1><p>Resend integration is working.</p>",
    });

    if (error) {
      throw new Error("Resend could not send the test email");
    }

    return data;
  }
}