CREATE TABLE IF NOT EXISTS "team_issue_settings" (
  "team_id" varchar PRIMARY KEY NOT NULL,
  "notify_on_issue_created" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "team_issue_notification_recipients" (
  "id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "team_id" varchar NOT NULL,
  "user_id" varchar NOT NULL,
  "created_at" timestamp DEFAULT now(),
  CONSTRAINT "team_issue_notification_recipients_team_id_user_id_unique" UNIQUE("team_id","user_id")
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "team_issue_settings" ADD CONSTRAINT "team_issue_settings_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "team_issue_notification_recipients" ADD CONSTRAINT "team_issue_notification_recipients_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "team_issue_notification_recipients" ADD CONSTRAINT "team_issue_notification_recipients_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "team_issue_notification_recipients_team_id_idx" ON "team_issue_notification_recipients" ("team_id");
