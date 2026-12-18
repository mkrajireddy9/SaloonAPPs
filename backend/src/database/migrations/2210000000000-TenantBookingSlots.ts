import { MigrationInterface, QueryRunner } from "typeorm";
export class TenantBookingSlots2210000000000 implements MigrationInterface {
  name = "TenantBookingSlots2210000000000";
  async up(runner: QueryRunner) {
    await runner.query(`DROP INDEX IF EXISTS "appointments_active_slot_uidx"`);
    await runner.query(`CREATE UNIQUE INDEX "appointments_active_slot_uidx" ON "appointments" ("salonId", "date", "time", "stylist", "branchId") WHERE "status" IN ('Requested', 'Confirmed')`);
  }
  async down(runner: QueryRunner) {
    await runner.query(`DROP INDEX IF EXISTS "appointments_active_slot_uidx"`);
    await runner.query(`CREATE UNIQUE INDEX "appointments_active_slot_uidx" ON "appointments" ("date", "time", "stylist", "branchId") WHERE "status" IN ('Requested', 'Confirmed')`);
  }
}
