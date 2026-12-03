CREATE TYPE "public"."profile_type" AS ENUM('individual', 'organization');--> statement-breakpoint
ALTER TABLE "app_users" ADD COLUMN "profile_type" "profile_type" DEFAULT 'individual' NOT NULL;--> statement-breakpoint
ALTER TABLE "app_users" ADD COLUMN "default_location_id" uuid;--> statement-breakpoint
ALTER TABLE "app_users" ADD CONSTRAINT "app_users_default_location_id_locations_id_fk" FOREIGN KEY ("default_location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "app_users_default_location_idx" ON "app_users" USING btree ("default_location_id" uuid_ops);--> statement-breakpoint
ALTER TABLE "app_users" ADD CONSTRAINT "app_users_volunteer_profile_individual" CHECK (role <> 'volunteer' OR profile_type = 'individual');