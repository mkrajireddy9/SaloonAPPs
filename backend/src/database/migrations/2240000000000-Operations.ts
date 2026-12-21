import { MigrationInterface, QueryRunner } from "typeorm";
export class Operations2240000000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`
 CREATE TABLE shop_settings(salon uuid PRIMARY KEY REFERENCES salons(id),settings jsonb NOT NULL);
 CREATE TABLE shop_suppliers(salon uuid REFERENCES salons(id),name text NOT NULL,contact text NOT NULL DEFAULT '',notes text NOT NULL DEFAULT '',PRIMARY KEY(salon,name));
 CREATE TABLE shop_stock(salon uuid REFERENCES salons(id),name text NOT NULL,units int NOT NULL CHECK(units>=0),threshold int NOT NULL,
 price int NOT NULL,cost int NOT NULL,supplier text NOT NULL,PRIMARY KEY(salon,name));
 CREATE TABLE shop_contacts(salon uuid REFERENCES salons(id),phone text NOT NULL,name text NOT NULL,email text NOT NULL,PRIMARY KEY(salon,phone));
 CREATE TABLE shop_journal(id uuid PRIMARY KEY,salon uuid NOT NULL REFERENCES salons(id),actor uuid NOT NULL,kind text NOT NULL,
 recorded timestamptz NOT NULL DEFAULT now(),day date NOT NULL,ref uuid REFERENCES shop_journal(id),number text,
 details jsonb NOT NULL, fingerprint text NOT NULL, UNIQUE(salon,number));
 CREATE INDEX shop_journal_period ON shop_journal(salon,day,recorded);
 CREATE INDEX shop_journal_ref ON shop_journal(ref);
 CREATE TABLE shop_autopay(id uuid PRIMARY KEY,salon uuid NOT NULL REFERENCES salons(id),actor uuid NOT NULL,plan text NOT NULL REFERENCES halo_plans(name),
 cycle text NOT NULL,amount int NOT NULL,provider text UNIQUE,link text,updated bigint NOT NULL DEFAULT 0,state text NOT NULL,created timestamptz NOT NULL DEFAULT now());
 CREATE UNIQUE INDEX one_mandate ON shop_autopay(salon) WHERE state NOT IN ('cancelled','completed','expired','failed');
 CREATE TABLE shop_delivery(salon uuid NOT NULL REFERENCES salons(id),recipient uuid REFERENCES users(id) ON DELETE CASCADE,
 event text NOT NULL,sent timestamptz,attempts int NOT NULL DEFAULT 1,claimed timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(salon,recipient,event));
 `);
  }
  async down(q: QueryRunner) {
    await q.query(
      "DROP TABLE shop_delivery,shop_autopay,shop_journal,shop_contacts,shop_stock,shop_suppliers,shop_settings",
    );
  }
}
