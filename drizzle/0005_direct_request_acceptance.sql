CREATE TYPE "public"."food_request_acceptance_status" AS ENUM('accepted', 'fulfilled', 'cancelled');--> statement-breakpoint
CREATE TABLE "food_request_acceptances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"food_request_id" uuid NOT NULL,
	"donor_user_id" uuid NOT NULL,
	"donation_id" uuid,
	"quantity_committed" numeric(12, 3) NOT NULL,
	"status" "food_request_acceptance_status" DEFAULT 'accepted' NOT NULL,
	"donor_message" text,
	"cancellation_reason" text,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	"fulfilled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_request_acceptances_quantity_positive" CHECK ("food_request_acceptances"."quantity_committed" > 0)
);
--> statement-breakpoint
ALTER TABLE "food_request_acceptances" ADD CONSTRAINT "food_request_acceptances_request_fkey" FOREIGN KEY ("food_request_id") REFERENCES "public"."food_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_request_acceptances" ADD CONSTRAINT "food_request_acceptances_donor_fkey" FOREIGN KEY ("donor_user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_request_acceptances" ADD CONSTRAINT "food_request_acceptances_donation_fkey" FOREIGN KEY ("donation_id") REFERENCES "public"."donations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_request_acceptances_donor_idx" ON "food_request_acceptances" USING btree ("donor_user_id" uuid_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "food_request_acceptances_one_active_per_request" ON "food_request_acceptances" USING btree ("food_request_id") WHERE "food_request_acceptances"."status" = 'accepted';