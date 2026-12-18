import { MigrationInterface, QueryRunner } from "typeorm";
export class SharedRateLimits2200000000000 implements MigrationInterface {
  name = "SharedRateLimits2200000000000";
  async up(runner: QueryRunner) {
    await runner.query(`CREATE TABLE "request_rate_limits" ("key" varchar PRIMARY KEY, "count" integer NOT NULL, "expiresAt" timestamptz NOT NULL)`);
    await runner.query(`CREATE INDEX "request_rate_limits_expiry_idx" ON "request_rate_limits" ("expiresAt")`);
  }
  async down(runner: QueryRunner) { await runner.query(`DROP TABLE "request_rate_limits"`); }
}
