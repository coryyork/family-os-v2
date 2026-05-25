CREATE TABLE IF NOT EXISTS "headline_team_status" (
	"headline_id" varchar NOT NULL,
	"team_id" varchar NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "headline_team_status_pk" PRIMARY KEY ("headline_id","team_id")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "headline_team_status" ADD CONSTRAINT "headline_team_status_headline_id_headlines_id_fk" FOREIGN KEY ("headline_id") REFERENCES "public"."headlines"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "headline_team_status" ADD CONSTRAINT "headline_team_status_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "headline_team_status_team_idx" ON "headline_team_status" USING btree ("team_id");
--> statement-breakpoint
INSERT INTO "headline_team_status" ("headline_id", "team_id", "status", "updated_at")
SELECT h.id, t.team_id, COALESCE(h.status, 'active'), COALESCE(h.updated_at, now())
FROM "headlines" h
CROSS JOIN LATERAL unnest(h.team_ids) AS t(team_id)
WHERE h.team_ids IS NOT NULL
  AND array_length(h.team_ids, 1) > 0
  AND EXISTS (SELECT 1 FROM "teams" WHERE "teams"."id" = t.team_id)
ON CONFLICT ("headline_id", "team_id") DO NOTHING;
