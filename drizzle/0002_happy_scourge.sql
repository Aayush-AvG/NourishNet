CREATE TYPE "public"."profile_category" AS ENUM('household_donor', 'home_cook', 'individual_donor', 'community_donor', 'individual_family', 'community_helper', 'local_food_coordinator');--> statement-breakpoint
ALTER TYPE "public"."organization_type" ADD VALUE 'caterer' BEFORE 'event_organizer';--> statement-breakpoint
ALTER TYPE "public"."organization_type" ADD VALUE 'ingo' BEFORE 'shelter';--> statement-breakpoint
ALTER TYPE "public"."organization_type" ADD VALUE 'orphanage' BEFORE 'community_kitchen';--> statement-breakpoint
ALTER TYPE "public"."organization_type" ADD VALUE 'community_group' BEFORE 'school';--> statement-breakpoint
ALTER TYPE "public"."organization_type" ADD VALUE 'college' BEFORE 'other';--> statement-breakpoint
ALTER TYPE "public"."organization_type" ADD VALUE 'government_program' BEFORE 'other';--> statement-breakpoint
ALTER TABLE "app_users" ADD COLUMN "profile_category" "profile_category";--> statement-breakpoint
ALTER TABLE "app_users" ADD COLUMN "bio" text;