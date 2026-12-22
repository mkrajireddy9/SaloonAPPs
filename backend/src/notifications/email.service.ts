import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { Resend } from "resend";

@Injectable()
export class EmailService {
  async send(to: string, subject: string, html: string, idempotencyKey?: string) {
    const key = process.env.RESEND_API_KEY;
    const from = process.env.NODE_ENV === "development" ? "onboarding@resend.dev" : process.env.EMAIL_FROM;
    if (!key || !from) throw new ServiceUnavailableException("Email delivery is not configured");
    try {
      const { data, error } = await new Resend(key).emails.send({ from, to, subject, html }, { idempotencyKey });
      if (error || !data?.id) throw Error();
      return { id: data.id };
    } catch {
      throw new ServiceUnavailableException("Email provider did not confirm acceptance");
    }
  }
}
