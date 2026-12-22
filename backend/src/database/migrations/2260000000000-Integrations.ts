import { MigrationInterface, QueryRunner } from "typeorm";
export class Integrations2260000000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
 CREATE TABLE integration_settings(scope text PRIMARY KEY, config jsonb NOT NULL DEFAULT '{}');
 INSERT INTO integration_settings VALUES ('platform','{}');
 CREATE TABLE provider_usage(id bigserial PRIMARY KEY, channel text NOT NULL, cost integer NOT NULL DEFAULT 0, created timestamptz NOT NULL DEFAULT now());
 CREATE INDEX provider_month ON provider_usage(channel,created);
 CREATE TABLE login_codes(identity text PRIMARY KEY,digest text NOT NULL,expires timestamptz NOT NULL,attempts integer NOT NULL DEFAULT 0);
 ALTER TABLE users ADD COLUMN "googleSubject" text UNIQUE, ADD COLUMN "waConsent" timestamptz, ADD COLUMN "waPhone" text;
 ALTER TABLE media_assets ADD COLUMN purpose text NOT NULL DEFAULT 'private';
 CREATE TABLE expo_receipts(ticket text PRIMARY KEY, device uuid NOT NULL, created timestamptz NOT NULL DEFAULT now());
 CREATE TABLE paid_alerts(payment uuid PRIMARY KEY, appointment text NOT NULL, salon uuid NOT NULL);
 CREATE FUNCTION halo_paid_alert() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN
 IF NEW.status='Paid' AND NEW."appointmentId" IS NOT NULL THEN
 INSERT INTO paid_alerts VALUES (NEW.id,NEW."appointmentId",NEW."salonId") ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW; END; $$;
 CREATE TRIGGER paid_alert AFTER INSERT OR UPDATE OF status ON payments FOR EACH ROW EXECUTE FUNCTION halo_paid_alert();
 `);
  }
  async down(db: QueryRunner) {
    await db.query(`DROP TRIGGER paid_alert ON payments; DROP FUNCTION halo_paid_alert();
 DROP TABLE paid_alerts,expo_receipts,login_codes,provider_usage,integration_settings;
 ALTER TABLE users DROP COLUMN "googleSubject", DROP COLUMN "waConsent", DROP COLUMN "waPhone";
 ALTER TABLE media_assets DROP COLUMN purpose`);
  }
}
