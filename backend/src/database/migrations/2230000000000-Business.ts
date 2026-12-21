import { MigrationInterface, QueryRunner } from "typeorm";

export class Business2230000000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`CREATE TABLE halo_team (
   id uuid PRIMARY KEY,salon uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,name text NOT NULL,email text NOT NULL,
   enabled boolean NOT NULL DEFAULT true,job text NOT NULL,commission int NOT NULL,
   link_hash text UNIQUE,link_until timestamptz,session_hash text UNIQUE,session_until timestamptz, UNIQUE(salon,email)
   );
   CREATE TABLE team_hours(id bigserial PRIMARY KEY,member uuid NOT NULL REFERENCES halo_team(id) ON DELETE CASCADE,started timestamptz NOT NULL DEFAULT now(),ended timestamptz);
   CREATE UNIQUE INDEX team_one_shift ON team_hours(member) WHERE ended IS NULL;
   CREATE TABLE halo_plans (
    name text PRIMARY KEY, monthly int NOT NULL CHECK(monthly>0), annual int NOT NULL CHECK(annual>0),
    enabled boolean NOT NULL DEFAULT true
   );
   CREATE TABLE halo_terms (
    id uuid PRIMARY KEY, salon uuid NOT NULL REFERENCES salons(id), plan text NOT NULL REFERENCES halo_plans(name),
    cycle text NOT NULL CHECK(cycle IN ('trial','monthly','annual')), amount int NOT NULL CHECK(amount>=0),
    reference text UNIQUE, operator uuid NOT NULL, recorded timestamptz NOT NULL DEFAULT now(),
    starts date NOT NULL, ends date NOT NULL, grace int NOT NULL, CHECK(ends>starts)
   );
   CREATE INDEX halo_term_dates ON halo_terms(salon,ends DESC);
   CREATE UNIQUE INDEX halo_trial_once ON halo_terms(salon) WHERE cycle='trial';
   CREATE VIEW halo_current_terms AS
     SELECT DISTINCT ON (salon) salon,plan,cycle,starts,ends,grace,amount,
       CASE WHEN ends>(now() AT TIME ZONE 'Asia/Kolkata')::date THEN
         CASE WHEN cycle='trial' THEN 'Trial' ELSE 'Active' END
       WHEN ends+grace>(now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'Grace' ELSE 'Expired' END AS status
     FROM halo_terms WHERE starts<=(now() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY salon,starts DESC,ends DESC;`);
  }
  async down(db: QueryRunner) {
    await db.query(
      "DROP TABLE team_hours; DROP TABLE halo_team; DROP VIEW halo_current_terms; DROP TABLE halo_terms; DROP TABLE halo_plans",
    );
  }
}
