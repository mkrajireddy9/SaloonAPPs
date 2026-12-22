import { mock, ready } from "../common/integrations";
import { randomUUID } from "crypto";
import { Injectable } from "@nestjs/common";

type WhatsAppTemplateParameter = { type: "text"; text: string };

@Injectable()
export class WhatsAppService {
  isConfigured() {
    return ready().whatsapp;
  }

  async sendAppointmentTemplate(
    recipientPhone: string,
    parameters: string[],
    approvedTemplate?: string,
  ): Promise<string | null> {
    if (!this.isConfigured() || !approvedTemplate)
      throw Error("WhatsApp unavailable");
    if (mock()) return "mock-wa-" + randomUUID();

    const phone = recipientPhone.replace(/\D/g, "");
    if (phone.length < 8)
      throw new Error("The WhatsApp recipient phone number is invalid");

    const templateName = approvedTemplate;
    const languageCode =
      process.env.WHATSAPP_APPOINTMENT_TEMPLATE_LANGUAGE || "en_US";

    const template: {
      name: string;
      language: { code: string };
      components?: Array<{
        type: "body";
        parameters: WhatsAppTemplateParameter[];
      }>;
    } = {
      name: templateName,
      language: { code: languageCode },
    };
    if (parameters.length) {
      template.components = [
        {
          type: "body",
          parameters: parameters.map((text) => ({ type: "text", text })),
        },
      ];
    }

    const apiVersion = process.env.WHATSAPP_API_VERSION || "v27.0";
    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        signal: AbortSignal.timeout(12000),
        method: "POST",
        headers: {
          authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: phone.length === 10 ? "91" + phone : phone,
          type: "template",
          template,
        }),
      },
    );
    const body = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
      messages?: Array<{ id?: string }>;
    };
    if (response.status === 429) throw Error("Meta rate limited");
    if (!response.ok || !body.messages?.[0]?.id)
      throw Error("Meta delivery unconfirmed");
    return body.messages[0].id;
  }
}
