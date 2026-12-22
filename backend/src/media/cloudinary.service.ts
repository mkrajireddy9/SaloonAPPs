import { Injectable } from "@nestjs/common";
import {mock} from "../common/integrations";
import { randomUUID,createHash } from "crypto";
import { promises as fs } from "fs";

type CloudinaryAsset = {
  publicId: string;
  url: string;
  width?: number;
  height?: number;
  format?: string;
};

@Injectable()
export class CloudinaryService {
  enabled() {
    return (
      !mock() && process.env.MEDIA_STORAGE === "cloudinary" &&
      Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
          process.env.CLOUDINARY_API_KEY &&
          process.env.CLOUDINARY_API_SECRET,
      )
    );
  }
  private signature(value: string) {
    return createHash("sha1")
      .update(`${value}${process.env.CLOUDINARY_API_SECRET}`)
      .digest("hex");
  }
  private deliverySignature(value: string) {
    return createHash("sha1")
      .update(`${value}${process.env.CLOUDINARY_API_SECRET}`)
      .digest("base64url")
      .slice(0, 8);
  }
  async upload(
    path: string,
    mimeType: string,
    originalName: string,
  ): Promise<CloudinaryAsset> {
    if (!this.enabled()) throw new Error("Cloudinary configuration is missing");
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `halo/${randomUUID()}`;
    const signature = this.signature(
      `public_id=${publicId}&timestamp=${timestamp}&type=authenticated`,
    );
    const form = new FormData();
    form.append(
      "file",
      new Blob([await fs.readFile(path)], { type: mimeType }),
      originalName,
    );
    form.append("api_key", process.env.CLOUDINARY_API_KEY!);
    form.append("timestamp", String(timestamp));
    form.append("public_id", publicId);
    form.append("type", "authenticated");
    form.append("signature", signature);
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`,
      { method: "POST", body: form, signal: AbortSignal.timeout(15000) },
    );
    if (!response.ok) {
      const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
      const reason = /signature/i.test(error.error?.message || "") ? "signature rejected" : /api.?key|cloud.?name|credentials/i.test(error.error?.message || "") ? "credentials rejected" : "provider rejected request";
      throw new Error(`Cloudinary upload failed with ${response.status}: ${reason}`);
    }
    const result = (await response.json()) as {
      public_id: string;
      secure_url: string;
      width?: number;
      height?: number;
      format?: string;
    };
    return {
      publicId: result.public_id,
      url: result.secure_url,
      width: result.width,
      height: result.height,
      format: result.format,
    };
  }
  signedUrl(publicId: string, format?: string | null) {
    const extension = format || "jpg";
    const path = `v1/${publicId}.${extension}`;
    return `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/authenticated/s--${this.deliverySignature(path)}--/${path}`;
  }
  async destroy(publicId: string) {
    if (!this.enabled()) throw new Error("Cloudinary configuration is missing");
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = this.signature(
      `invalidate=true&public_id=${publicId}&timestamp=${timestamp}&type=authenticated`,
    );
    const form = new URLSearchParams({
      public_id: publicId,
      type: "authenticated",
      invalidate: "true",
      timestamp: String(timestamp),
      api_key: process.env.CLOUDINARY_API_KEY!,
      signature,
    });
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/destroy`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: form,
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!response.ok) throw new Error("Cloudinary deletion failed");
    const result = await response.json() as { result?: string };
    if (result.result !== "ok" && result.result !== "not found")
      throw new Error("Cloudinary did not confirm deletion");
  }
}
