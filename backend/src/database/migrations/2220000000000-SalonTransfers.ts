import { MigrationInterface, QueryRunner } from "typeorm";

export class SalonTransfers2220000000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`CREATE TABLE salon_transfers (
      "ownerId" uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      "salonId" uuid UNIQUE NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
      "nextEmail" varchar NOT NULL,
      "tokenHash" varchar UNIQUE NOT NULL,
      "expiresAt" timestamptz NOT NULL
    )`);
  }
  async down(db: QueryRunner) {
    await db.query("DROP TABLE salon_transfers");
  }
}
