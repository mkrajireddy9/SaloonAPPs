import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { DataSource } from "typeorm";
import { sharedRateLimit } from "./common/rate-limit";
import { randomUUID } from "crypto";
import { HttpExceptionFilter } from "./common/http-exception.filter";

const json = require("express").json;

const requestBuckets = new Map<string, { startedAt: number; count: number }>();

function requestObservabilityMiddleware(
  request: any,
  response: any,
  next: () => void,
) {
  const started = process.hrtime.bigint();
  const requestId = String(request.headers["x-request-id"] || randomUUID());
  request.requestId = requestId;
  response.setHeader("X-Request-Id", requestId);
  response.on("finish", () => {
    const responseTimeMs =
      Number(process.hrtime.bigint() - started) / 1_000_000;
    process.stdout.write(
      `${JSON.stringify({ timestamp: new Date().toISOString(), level: response.statusCode >= 500 ? "error" : response.statusCode >= 400 ? "warn" : "info", requestId, method: request.method, route: request.path, statusCode: response.statusCode, responseTimeMs: Math.round(responseTimeMs * 100) / 100, message: "request completed" })}\n`,
    );
  });
  next();
}

async function requestSecurityMiddleware(
  request: any,
  response: any,
  next: () => void,
) {
  const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000);
  const maxRequests = Number(process.env.RATE_LIMIT_MAX || 120);
  const clientKey = String(
    request.ip || "unknown",
  )
    .split(",")[0]
    .trim();
  const now = Date.now();
  if (requestBuckets.size > 1000) for (const [key, bucket] of requestBuckets)
    if (now - bucket.startedAt >= windowMs) requestBuckets.delete(key);
  const bucket = requestBuckets.get(clientKey);
  const current =
    !bucket || now - bucket.startedAt >= windowMs
      ? { startedAt: now, count: 0 }
      : bucket;
  current.count += 1;
  if (process.env.NODE_ENV !== "production") requestBuckets.set(clientKey, current);

  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  response.setHeader("RateLimit-Limit", String(maxRequests));
  response.setHeader(
    "RateLimit-Remaining",
    String(Math.max(0, maxRequests - current.count)),
  );

  if (process.env.NODE_ENV === "production") {
    response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    try {
      const db = request.app.get("haloDataSource") as DataSource;
      const result = await sharedRateLimit((sql, parameters) => db.query(sql, parameters), `global:${clientKey}`, maxRequests, windowMs);
      response.setHeader("RateLimit-Remaining", String(result.remaining));
      if (!result.allowed) { response.setHeader("Retry-After", String(result.retryAfter)); return response.status(429).json({ message: "Too many requests. Please try again shortly." }); }
      return next();
    } catch { return response.status(503).json({ message: "Request protection is temporarily unavailable" }); }
  }
  if (current.count > maxRequests) {
    response.setHeader(
      "Retry-After",
      String(Math.ceil((current.startedAt + windowMs - now) / 1000)),
    );
    return response
      .status(429)
      .json({ message: "Too many requests. Please try again shortly." });
  }
  next();
}

export async function createApplication() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.set("haloDataSource", app.get(DataSource));
  const proxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
  if (Number.isInteger(proxyHops) && proxyHops > 0) expressApp.set("trust proxy", proxyHops);
  const cleanupTimer = setInterval(() => {
    void app.get(DataSource).query(`DELETE FROM "request_rate_limits" WHERE "expiresAt" < now()`).catch(() => undefined);
  }, 60_000);
  cleanupTimer.unref();
  app.enableShutdownHooks();
  app.use(requestObservabilityMiddleware);
  app.use(requestSecurityMiddleware);
  app.use(json({ limit: process.env.JSON_BODY_LIMIT || "10mb", verify(req: any, _res: unknown, bytes: Buffer) { if (req.url.includes("webhook")) req.rawBody = bytes; } }));
  const origins = (process.env.CORS_ORIGINS || "http://localhost:5173")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  const swaggerConfig = new DocumentBuilder()
    .setTitle("Halo Salon API")
    .setDescription("Consultations, appointments, and salon workspace APIs.")
    .setVersion("1.0")
    .addTag("consultations")
    .addTag("appointments")
    .build();
  if (process.env.NODE_ENV !== "production") SwaggerModule.setup(
    "docs",
    app as any,
    SwaggerModule.createDocument(app as any, swaggerConfig),
  );
  return app;
}

if (require.main === module) {
  void createApplication().then(app => app.listen(process.env.PORT || 3000));
}
