import { MigrationInterface, QueryRunner } from "typeorm";

export class AccountDeletion2190000000000 implements MigrationInterface {
  name = "AccountDeletion2190000000000";
  async up(runner: QueryRunner) {
    await runner.query(`CREATE TABLE "media_deletion_tasks" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "storageProvider" varchar NOT NULL,
      "storagePath" varchar NOT NULL,
      "publicId" varchar NULL,
      "attempts" integer NOT NULL DEFAULT 0,
      "nextAttemptAt" timestamptz NOT NULL DEFAULT now(),
      "createdAt" timestamptz NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE INDEX "media_deletion_tasks_due_idx" ON "media_deletion_tasks" ("nextAttemptAt")`);
  }
  async down(runner: QueryRunner) {
    await runner.query(`DROP TABLE "media_deletion_tasks"`);
  }
}
