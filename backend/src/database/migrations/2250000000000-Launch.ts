import { MigrationInterface, QueryRunner } from "typeorm";
export class Launch2250000000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
 ALTER TABLE users ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
 CREATE TABLE halo_devices(id uuid PRIMARY KEY, account uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, device text NOT NULL, digest text NOT NULL, seen timestamptz DEFAULT now(), expires timestamptz NOT NULL);
 CREATE INDEX halo_devices_account ON halo_devices(account);
 CREATE TABLE halo_challenges(account uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,digest text NOT NULL,expires timestamptz NOT NULL,tries integer DEFAULT 0);
 CREATE FUNCTION halo_revoke() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN
 DELETE FROM halo_devices WHERE account=NEW.id;
 DELETE FROM halo_challenges WHERE account=NEW.id;
 RETURN NEW;
 END $$;
 CREATE TRIGGER revoke_sessions AFTER UPDATE ON users FOR EACH ROW WHEN
 (OLD."passwordHash" IS DISTINCT FROM NEW."passwordHash" OR OLD.active IS DISTINCT FROM NEW.active OR OLD."salonId" IS DISTINCT FROM NEW."salonId" OR OLD.role IS DISTINCT FROM NEW.role OR OLD.email IS DISTINCT FROM NEW.email)
 EXECUTE FUNCTION halo_revoke();
 CREATE TABLE halo_limits(plan text PRIMARY KEY REFERENCES halo_plans(name), branches int NOT NULL, staff int NOT NULL, memberships boolean NOT NULL,reports boolean NOT NULL,whatsapp boolean NOT NULL,branding boolean NOT NULL,ai boolean NOT NULL);
 WITH added AS (INSERT INTO halo_plans VALUES ('Starter',499,5988,true),('Professional',999,11988,true),('Enterprise',1999,23988,true) ON CONFLICT DO NOTHING RETURNING name)
 INSERT INTO halo_limits SELECT name,CASE name WHEN 'Starter' THEN 1 WHEN 'Professional' THEN 3 ELSE 10 END,CASE name WHEN 'Starter' THEN 3 WHEN 'Professional' THEN 10 ELSE 30 END,name!='Starter',name!='Starter',name!='Starter',name='Enterprise',false FROM added;
 CREATE TABLE halo_cases(id uuid PRIMARY KEY,salon uuid REFERENCES salons(id),sender text NOT NULL,subject text NOT NULL,message text NOT NULL,reply text,created timestamptz DEFAULT now());
 CREATE TABLE halo_changes(id uuid PRIMARY KEY,salon uuid NOT NULL REFERENCES salons(id),owner uuid NOT NULL,plan text NOT NULL REFERENCES halo_plans(name),cycle text NOT NULL,amount integer NOT NULL,state text NOT NULL DEFAULT 'requested',created timestamptz DEFAULT now());
 CREATE UNIQUE INDEX one_change ON halo_changes(salon) WHERE state='requested';
 CREATE TABLE halo_exit(salon uuid PRIMARY KEY REFERENCES salons(id),actor uuid NOT NULL,recorded timestamptz DEFAULT now());
 ALTER TABLE payments ADD COLUMN "refundPending" boolean NOT NULL DEFAULT false, ADD COLUMN "refundReason" varchar, ADD COLUMN received int NOT NULL DEFAULT 0, ADD COLUMN "orderAmount" int;
 UPDATE payments SET received=total WHERE status='Paid';
 CREATE TABLE halo_entries(id uuid PRIMARY KEY,payment uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,actor uuid,amount integer NOT NULL,reason text NOT NULL,recorded timestamptz DEFAULT now());
 CREATE FUNCTION halo_credit() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN
 IF OLD.status='Refunded' AND NEW.status!='Refunded' THEN RAISE EXCEPTION 'Refund already posted'; END IF;
 IF NEW.status='Refunded' AND OLD.status!='Refunded' THEN
 INSERT INTO halo_entries(id,payment,amount,reason) VALUES(gen_random_uuid(),NEW.id,-OLD.received,coalesce(NEW."refundReason",'Refund'));
 END IF;
 RETURN NEW;
 END $$;
 CREATE TRIGGER credit_entry BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION halo_credit();
 CREATE INDEX halo_entries_payment ON halo_entries(payment);
 ALTER TABLE notifications ADD COLUMN lease timestamptz;
 `);
  }
  async down(db: QueryRunner) {
    await db.query(`ALTER TABLE notifications DROP COLUMN lease; DROP TRIGGER credit_entry ON payments; DROP FUNCTION halo_credit(); DROP TABLE halo_changes,halo_entries,halo_cases,halo_exit,halo_limits;
 ALTER TABLE payments DROP COLUMN "refundPending",DROP COLUMN "refundReason",DROP COLUMN received,DROP COLUMN "orderAmount";
 DROP TRIGGER revoke_sessions ON users; DROP FUNCTION halo_revoke(); DROP TABLE halo_challenges,halo_devices;`);
  }
}
