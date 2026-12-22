import { settings, mock } from "../common/integrations";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { LessThan, Repository } from "typeorm";
import { existsSync, promises as fs } from "fs";
import { randomUUID } from "crypto";
import { join } from "path";
import sharp = require("sharp");
import type { Metadata } from "sharp";

const sharpFactory = sharp as unknown as (
  input: string,
  options?: { failOn?: string },
) => { metadata(): Promise<Metadata> };
import { MediaAsset } from "./media.entity";
import { CloudinaryService } from "./cloudinary.service";

const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);

@Injectable()
export class MediaService implements OnModuleInit {
  constructor(
    @InjectRepository(MediaAsset) private readonly repo: Repository<MediaAsset>,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async onModuleInit() {
    if (process.env.MEDIA_STORAGE === "disabled" || mock()) return;
    const expired = await this.repo.find({
      where: { retentionUntil: LessThan(new Date()) },
    });
    for (const asset of expired) {
      if (asset.storageProvider === "cloudinary" && asset.publicId)
        await this.cloudinary.destroy(asset.publicId);
      else await fs.unlink(asset.storagePath).catch(() => undefined);
      await this.repo.remove(asset);
    }
  }

  async validateAndSave(
    file: any,
    ownerEmail: string,
    salonId: string | null,
    consentGiven = false,
    purpose = "private",
  ) {
    try {
      if (process.env.MEDIA_STORAGE === "disabled")
        throw new BadRequestException("Image uploads disabled");
      if (!salonId && !consentGiven)
        throw new BadRequestException("Confirm photo storage consent");
      const kinds = salonId
        ? [
            "private",
            "logo",
            "cover",
            "gallery",
            "service",
            "stylist",
            "product",
          ]
        : ["private", "profile", "reference"];
      if (!kinds.includes(purpose))
        throw new BadRequestException("Unsupported image purpose");
      if (
        !mock() &&
        process.env.MEDIA_STORAGE === "cloudinary" &&
        !this.cloudinary.enabled()
      )
        throw new BadRequestException("Storage unavailable");
      return await this.persist(
        file,
        ownerEmail,
        salonId,
        consentGiven,
        purpose,
      );
    } catch (e) {
      if (file?.path) await fs.unlink(file.path).catch(() => undefined);
      throw e;
    }
  }

  private async persist(
    file: any,
    ownerEmail: string,
    salonId: string | null,
    consentGiven: boolean,
    purpose: string,
  ) {
    if (!file)
      throw new BadRequestException(
        "Only JPEG, PNG, and WebP images are supported",
      );
    const declaredMime = String(file.mimetype || "").toLowerCase();
    if (
      declaredMime &&
      !allowed.has(declaredMime) &&
      declaredMime !== "application/octet-stream"
    )
      throw new BadRequestException(
        "Only JPEG, PNG, and WebP images are supported",
      );
    const maxBytes = Number(process.env.MEDIA_MAX_BYTES || 5 * 1024 * 1024);
    if (file.size > maxBytes)
      throw new BadRequestException(
        `Images must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller`,
      );
    let metadata: Metadata;
    try {
      metadata = await sharpFactory(file.path, { failOn: "none" }).metadata();
    } catch (error) {
      await fs.unlink(file.path).catch(() => undefined);
      const reason =
        error instanceof Error
          ? error.message.split("\n")[0]
          : "decoder failure";
      throw new BadRequestException(
        `The uploaded JPEG could not be decoded: ${reason}`,
      );
    }
    const formatMime: Record<string, string> = {
      jpeg: "image/jpeg",
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };
    const mimeType = formatMime[String(metadata.format || "").toLowerCase()];
    if (
      !mimeType ||
      (declaredMime &&
        declaredMime !== "application/octet-stream" &&
        mimeType !== declaredMime) ||
      (metadata.pages || 1) > 1
    ) {
      await fs.unlink(file.path).catch(() => undefined);
      throw new BadRequestException(
        "Only JPEG, PNG, and WebP images are supported",
      );
    }
    const width = metadata.width || 0;
    const height = metadata.height || 0;
    if (
      !width ||
      !height ||
      width < 100 ||
      height < 100 ||
      width > 8000 ||
      height > 8000 ||
      width * height > 40_000_000
    ) {
      await fs.unlink(file.path).catch(() => undefined);
      throw new BadRequestException(
        "Images must be between 100x100 and 8000x8000 pixels",
      );
    }
    const retentionDays = Math.max(
      1,
      Number(process.env.MEDIA_RETENTION_DAYS || 365),
    );
    const consentedAt = consentGiven ? new Date() : null;
    const retentionUntil = new Date(
      Date.now() + retentionDays * 24 * 60 * 60 * 1000,
    );
    const limit = purpose === "profile" || purpose === "logo" ? 512 : 1600;
    const converted = await (sharp as any)(file.path, {
      limitInputPixels: 40000000,
    })
      .rotate()
      .resize(limit, limit, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true })
      .catch(() => null);
    if (!converted || converted.data.length > maxBytes)
      throw new BadRequestException("Unable to compress this image");
    await fs.writeFile(file.path, converted.data);
    file.size = converted.data.length;
    let storageProvider: "local" | "cloudinary" = "local";
    let publicId: string | null = null;
    let storagePath = file.path;
    try {
      return await this.repo.manager.transaction(async (tx) => {
        await tx.query("SELECT pg_advisory_xact_lock(2260002)");
        const config = await settings(tx);
        const [used] = await tx.query(
          'SELECT coalesce(sum(size),0)::float8 total,coalesce(sum(size) FILTER (WHERE "salonId"=$1),0)::float8 tenant FROM media_assets',
          [salonId],
        );
        if (
          used.total + file.size > config.storageMb * 1000000 ||
          (salonId && used.tenant + file.size > config.salonMb * 1000000)
        )
          throw new BadRequestException("Image storage limit reached");
        if (this.cloudinary.enabled()) {
          try {
            const uploaded = await this.cloudinary.upload(
              file.path,
              "image/webp",
              "image.webp",
            );
            storageProvider = "cloudinary";
            publicId = uploaded.publicId;
            storagePath = uploaded.url;
            await fs.unlink(file.path).catch(() => undefined);
          } catch {
            await fs.unlink(file.path).catch(() => undefined);
            throw new BadRequestException(
              "Image storage provider is unavailable",
            );
          }
        }
        const saved = await tx.save(
          this.repo.create({
            salonId,
            ownerEmail,
            filename: file.filename,
            originalName: file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_"),
            mimeType: "image/webp",
            purpose,
            size: file.size,
            width: converted.info.width,
            height: converted.info.height,
            format: "webp",
            storagePath,
            storageProvider,
            publicId,
            visibility: "private",
            consentGiven,
            consentedAt,
            retentionUntil,
          }),
        );
        if (purpose === "gallery" && salonId)
          await tx.query(
            `UPDATE salons SET "galleryImages"="galleryImages"||jsonb_build_array($2::text) WHERE id=$1`,
            [salonId, "/media/" + saved.id],
          );
        if (["profile", "reference", "cover", "logo"].includes(purpose)) {
          const [old] = await tx.query(
            `DELETE FROM media_assets WHERE purpose=$1 AND id<>$2 AND (("salonId" IS NULL AND $3::uuid IS NULL AND "ownerEmail"=$4) OR "salonId"=$3) RETURNING *`,
            [purpose, saved.id, salonId, ownerEmail],
          );
          for (const entry of old) {
            if (purpose === "cover")
              await tx.query(
                'UPDATE salons SET "galleryImages"="galleryImages"-$2::text WHERE id=$1',
                [salonId, "/media/" + entry.id],
              );
            await this.retire(tx, entry);
          }
          if (salonId)
            await this.brand(tx, salonId, purpose, "/media/" + saved.id);
        }
        return {
          id: saved.id,
          url: `/media/${saved.id}`,
          mimeType: saved.mimeType,
          size: saved.size,
        };
      });
    } catch (e) {
      if (publicId)
        await this.retire(this.repo.manager, {
          storagePath,
          publicId,
          storageProvider: "cloudinary",
        });
      throw e;
    }
  }
  private async retire(
    tx: import("typeorm").EntityManager,
    asset: Pick<MediaAsset, "storagePath" | "publicId" | "storageProvider">,
  ) {
    await tx.query(
      'INSERT INTO media_deletion_tasks ("storageProvider","storagePath","publicId") VALUES ($1,$2,$3)',
      [asset.storageProvider, asset.storagePath, asset.publicId],
    );
  }
  private async brand(
    tx: import("typeorm").EntityManager,
    id: string,
    purpose: string,
    url: string,
  ) {
    if (purpose === "logo")
      await tx.query(
        "UPDATE salons SET theme=jsonb_set(theme,'{logoUrl}',to_jsonb($2::text)) WHERE id=$1",
        [id, url],
      );
    if (purpose === "cover")
      await tx.query(
        `UPDATE salons SET "galleryImages"=CASE WHEN $2::text='' THEN "galleryImages" ELSE jsonb_build_array($2::text)||"galleryImages" END WHERE id=$1`,
        [id, url],
      );
  }
  async mine(email: string, salon: string | null) {
    return this.repo.query(
      `SELECT id,purpose FROM media_assets WHERE ("salonId"=$1 OR ($1::uuid IS NULL AND "salonId" IS NULL AND "ownerEmail"=$2)) AND purpose IN ('profile','reference','logo','cover','gallery') ORDER BY "createdAt" DESC`,
      [salon, email],
    );
  }
  async saveGenerated(bytes: Buffer, mimeType: string, ownerEmail: string) {
    const extension = mimeType === "image/png" ? "png" : "jpg";
    const path = join(
      process.cwd(),
      "uploads",
      `halo-ai-${randomUUID()}.${extension}`,
    );
    await fs.writeFile(path, bytes);
    return this.validateAndSave(
      {
        path,
        filename: `ai-generated-${randomUUID()}.${extension}`,
        originalname: `ai-generated.${extension}`,
        mimetype: mimeType,
        size: bytes.length,
      },
      ownerEmail,
      null,
      true,
    );
  }

  async get(
    id: string,
    ownerEmail: string,
    isAdmin: boolean,
    salonId: string | null,
  ) {
    const asset = await this.repo.findOne({
      where: { id, ...(salonId ? { salonId } : {}) },
    });
    if (!asset) throw new NotFoundException("Media asset not found");
    if (
      asset.ownerEmail !== ownerEmail &&
      !(isAdmin && salonId && asset.salonId === salonId)
    ) {
      if (
        !asset.salonId ||
        isAdmin ||
        !["logo", "cover", "service", "gallery", "stylist", "product"].includes(
          asset.purpose,
        )
      )
        throw new ForbiddenException("You cannot access this image");
      const [salon] = await this.repo.query(
        "SELECT id FROM salons WHERE id=$1 AND active",
        [asset.salonId],
      );
      if (!salon) throw new ForbiddenException();
    }
    if (asset.storageProvider === "local" && !existsSync(asset.storagePath))
      throw new NotFoundException("Media file is missing");
    return asset;
  }

  async readPrivate(id: string, ownerEmail: string) {
    const asset = await this.get(id, ownerEmail, false, null);
    if (asset.ownerEmail !== ownerEmail) throw new ForbiddenException();
    return this.bytes(asset);
  }
  async bytes(asset: MediaAsset) {
    if (asset.storageProvider === "local")
      return {
        bytes: await fs.readFile(asset.storagePath),
        mimeType: asset.mimeType,
      };
    const response = await fetch(
      this.signedUrl(asset.publicId!, asset.format),
      { signal: AbortSignal.timeout(10000) },
    );
    if (!response.ok)
      throw new NotFoundException("Private image is unavailable");
    return {
      bytes: Buffer.from(await response.arrayBuffer()),
      mimeType: asset.mimeType,
    };
  }

  signedUrl(publicId: string, format?: string | null) {
    return this.cloudinary.signedUrl(publicId, format);
  }

  async remove(
    id: string,
    ownerEmail: string,
    isAdmin: boolean,
    salonId: string | null,
  ) {
    const asset = await this.get(id, ownerEmail, isAdmin, salonId);
    if (
      asset.ownerEmail !== ownerEmail &&
      !(isAdmin && salonId && salonId === asset.salonId)
    )
      throw new ForbiddenException();
    if (salonId && asset.purpose === "logo")
      await this.brand(this.repo.manager, salonId, "logo", "");
    if (salonId && ["cover", "gallery"].includes(asset.purpose))
      await this.repo.query(
        'UPDATE salons SET "galleryImages"="galleryImages"-$2::text WHERE id=$1',
        [salonId, "/media/" + id],
      );
    if (asset.storageProvider === "cloudinary" && asset.publicId)
      await this.cloudinary.destroy(asset.publicId);
    else await fs.unlink(asset.storagePath).catch(() => undefined);
    await this.repo.remove(asset);
    return { success: true };
  }
}
