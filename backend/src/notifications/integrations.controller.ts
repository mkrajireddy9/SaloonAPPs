import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { JwtAuthGuard } from "../auth/auth.guard";
import { UserRole } from "../auth/user.entity";
import {
  settings,
  ready,
  defaults,
  localDefaults,
  month,
  mock,
  prices,
} from "../common/integrations";
type Context = { user: { role: UserRole; salonId?: string; sub: string } };
@Controller("integrations")
@UseGuards(JwtAuthGuard)
export class IntegrationsController {
  constructor(private db: DataSource) {}
  private scope({ user }: Context) {
    if (user.role === UserRole.PLATFORM_ADMIN) return "platform";
    if (user.role !== UserRole.ADMIN || !user.salonId)
      throw new ForbiddenException();
    return user.salonId;
  }
  private cache?: { until: number; credits: number };
  private async usage() {
    if (mock() || !ready().cloudinary) return null;
    if (this.cache && this.cache.until > Date.now()) return this.cache.credits;
    try {
      const response = await fetch(
        "https://api.cloudinary.com/v1_1/" +
          process.env.CLOUDINARY_CLOUD_NAME +
          "/usage",
        {
          headers: {
            authorization:
              "Basic " +
              Buffer.from(
                process.env.CLOUDINARY_API_KEY +
                  ":" +
                  process.env.CLOUDINARY_API_SECRET,
              ).toString("base64"),
          },
          signal: AbortSignal.timeout(4000),
        },
      );
      if (!response.ok) return null;
      const credits = (await response.json()).credits?.usage;
      if (!Number.isFinite(credits)) return null;
      this.cache = { credits, until: Date.now() + 900000 };
      return credits;
    } catch {
      return null;
    }
  }
  @Get() async read(@Req() req: Context) {
    const scope = this.scope(req),
      global = scope === "platform",
      args = global ? [] : [scope];
    const where = global ? "" : ' WHERE "salonId"=$1';
    const history = await this.db.query(
      "SELECT channel,CASE WHEN \"providerMessageId\" LIKE 'inbox-%' THEN 'Inbox only' WHEN \"providerMessageId\" LIKE 'mock-%' THEN 'Simulated' ELSE status END AS outcome,split_part(event,'#',1) event,status,\"createdAt\",CASE WHEN status='Failed' THEN 'Check delivery' END AS failure FROM notifications" +
        where +
        ' ORDER BY "createdAt" DESC LIMIT 25',
      args,
    );
    const [storage] = await this.db.query(
      "SELECT coalesce(sum(size),0)::float8 bytes FROM media_assets" + where,
      args,
    );
    const usage = global
      ? await this.db.query(
          `SELECT channel,count(*)::int total,sum(cost)::float8/100 cost FROM provider_usage WHERE created>=${month} GROUP BY channel`,
        )
      : await this.db.query(
          `SELECT channel,count(*)::int total FROM notifications WHERE "salonId"=$1 AND "createdAt">=${month} GROUP BY channel`,
          args,
        );
    return {
      config: await settings(this.db.manager, scope),
      history,
      usage,
      bytes: storage.bytes,
      ...(global
        ? {
            mock: mock(),
            ready: ready(),
            credits: await this.usage(),
            prices: prices(),
          }
        : {}),
    };
  }
  @Put() async write(
    @Req() req: Context,
    @Body() body: Record<string, unknown>,
  ) {
    const scope = this.scope(req);
    const schema: Record<string, unknown> =
      scope === "platform" ? defaults : localDefaults;
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new BadRequestException();
    for (const [key, value] of Object.entries(body)) {
      if (
        !Object.hasOwn(schema, key) ||
        typeof value !== typeof schema[key] ||
        (typeof value === "number" &&
          (!Number.isSafeInteger(value) ||
            value < 0 ||
            value > (key === "mailLimit" ? 3000 : 1000000)))
      )
        throw new BadRequestException("Invalid integration setting");
    }
    await this.db.query(
      "INSERT INTO integration_settings(scope,config) VALUES ($1,$2) ON CONFLICT(scope) DO UPDATE SET config=integration_settings.config || excluded.config",
      [scope, body],
    );
    return this.read(req);
  }
}
