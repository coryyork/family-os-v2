DO $$ BEGIN
  CREATE TYPE "public"."goal_raci_role" AS ENUM('responsible', 'accountable', 'consulted', 'informed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN IF NOT EXISTS "outcome" text;
--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN IF NOT EXISTS "strategies" text[];
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "goal_strategies" (
"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
"goal_id" varchar NOT NULL,
"text" text NOT NULL,
"completed" boolean DEFAULT false NOT NULL,
"position" integer DEFAULT 0 NOT NULL,
"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "goal_raci_assignments" (
"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
"goal_id" varchar NOT NULL,
"user_id" varchar NOT NULL,
"role" "goal_raci_role" NOT NULL,
"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "goal_strategies" ADD CONSTRAINT "goal_strategies_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "goal_raci_assignments" ADD CONSTRAINT "goal_raci_assignments_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "goal_raci_assignments" ADD CONSTRAINT "goal_raci_assignments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "goal_strategies_goal_id_idx" ON "goal_strategies" ("goal_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "goal_raci_goal_id_idx" ON "goal_raci_assignments" ("goal_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "goal_raci_unique_idx" ON "goal_raci_assignments" ("goal_id", "user_id", "role");
