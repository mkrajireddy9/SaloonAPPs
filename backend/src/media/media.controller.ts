import sharp = require("sharp");
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { mkdirSync } from "fs";
import { resolve } from "path";
import { randomUUID } from "crypto";
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { AuthService } from "../auth/auth.service";
import { JwtAuthGuard } from "../auth/auth.guard";
import { JwtService } from "@nestjs/jwt";
import { isAdminRole, UserRole } from "../auth/user.entity";
import { MediaService } from "./media.service";

const { diskStorage } = require("multer") as {
  diskStorage: (options: any) => any;
};

const uploadDirectory = resolve(process.cwd(), "uploads");
mkdirSync(uploadDirectory, { recursive: true });

@Controller("media")
@ApiTags("media")
@ApiBearerAuth()
export class MediaController {
  constructor(
    private readonly service: MediaService,
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
  ) {}
  @Post("upload")
  @UseGuards(JwtAuthGuard)
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(
    FileInterceptor("file", {
      storage: diskStorage({
        destination: uploadDirectory,
        filename: (
          _req: any,
          file: any,
          cb: (error: Error | null, name: string) => void,
        ) =>
          cb(
            null,
            `${randomUUID()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`,
          ),
      }),
      limits: {
        fileSize: Number(process.env.MEDIA_MAX_BYTES || 5 * 1024 * 1024),
      },
    }),
  )
  @ApiOperation({ summary: "Upload and validate a private image asset" })
  upload(
    @UploadedFile() file: any,
    @Body() body: { consentGiven?: string;purpose?:string },
    @Req() request: { user: { email: string; salonId?: string | null } },
  ) {
    return this.service.validateAndSave(
      file,
      request.user.email,
      request.user.salonId || null,
      body.consentGiven === "true",body.purpose,
    );
  }
  @Get("mine")
  @UseGuards(JwtAuthGuard)
  mine(@Req() req:any){return this.service.mine(req.user.email,req.user.salonId||null)}
  @Get(":id")
  @ApiOperation({
    summary:
      "Read an authorized private image asset using bearer auth or an image token",
  })
  async get(
    @Param("id") id: string,
    @Query("token") token: string | undefined,
    @Req() request: any,
    @Res() response: any,
  ) {
    const accessToken = request.headers.authorization?.startsWith("Bearer ")
      ? request.headers.authorization.slice(7) : token;
    let user: { sub: string; type: string; email: string; role: UserRole; salonId?: string | null };
    try {
      if (!accessToken) throw new Error("Missing token");
      user = this.jwt.verify(accessToken);
      if (user.type !== "access") throw new Error("Access token required");
      await this.auth.validateAccessSession(user);
    } catch { return response.status(401).json({ message: "Invalid or expired image token" }); }
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    const asset = await this.service.get(
      id,
      user.email,
      isAdminRole(user.role),
      user.salonId || null,
    );
    const data=await this.service.bytes(asset);
    if(request.query.thumb==="1"){
      const thumb=await (sharp as any)(data.bytes).resize(320,320,{fit:"inside",withoutEnlargement:true}).webp().toBuffer();
      return response.type("image/webp").send(thumb);
    }
    return response.type(data.mimeType).send(data.bytes);
  }
  @Delete(":id")
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Delete an authorized image asset" })
  remove(
    @Param("id") id: string,
    @Req()
    request: {
      user: { email: string; role: UserRole; salonId?: string | null };
    },
  ) {
    return this.service.remove(
      id,
      request.user.email,
      isAdminRole(request.user.role),
      request.user.salonId || null,
    );
  }
}
