CREATE TYPE "public"."donation_type" AS ENUM('restaurant_surplus', 'caterer_surplus', 'hotel_surplus', 'event_leftovers', 'household_extra', 'grocery_surplus', 'fresh_produce', 'bakery_surplus', 'packaged_food', 'other');--> statement-breakpoint
CREATE TYPE "public"."food_request_purpose" AS ENUM('community_feeding', 'celebration', 'daily_meal_support', 'emergency_assistance', 'school_community_event', 'household_support', 'other');--> statement-breakpoint
ALTER TABLE "donations" ADD COLUMN "donation_type" "donation_type" DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "food_requests" ADD COLUMN "request_purpose" "food_request_purpose" DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "food_requests" ADD COLUMN "event_name" text;--> statement-breakpoint
ALTER TABLE "food_requests" ADD COLUMN "event_date" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "food_requests" ADD COLUMN "allergen_tags" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "food_requests" ADD CONSTRAINT "food_requests_event_details_check" CHECK (request_purpose NOT IN ('celebration', 'school_community_event')
      OR (event_name IS NOT NULL AND event_date IS NOT NULL));