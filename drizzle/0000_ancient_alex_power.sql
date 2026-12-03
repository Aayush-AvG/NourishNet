-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TYPE "public"."account_role" AS ENUM('food_donor', 'food_recipient', 'volunteer', 'admin');--> statement-breakpoint
CREATE TYPE "public"."account_status" AS ENUM('active', 'suspended', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."allocation_status" AS ENUM('requested', 'accepted', 'rejected', 'cancelled', 'ready_for_pickup', 'in_transit', 'delivered', 'failed');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('awaiting_volunteer', 'assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'in_transit', 'delivered', 'issue_reported', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."donation_status" AS ENUM('draft', 'published', 'partially_allocated', 'fully_allocated', 'expired', 'cancelled', 'completed');--> statement-breakpoint
CREATE TYPE "public"."food_request_status" AS ENUM('open', 'partially_fulfilled', 'fulfilled', 'cancelled', 'expired');--> statement-breakpoint
CREATE TYPE "public"."membership_role" AS ENUM('owner', 'admin', 'manager', 'member');--> statement-breakpoint
CREATE TYPE "public"."membership_status" AS ENUM('invited', 'active', 'suspended', 'removed');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('in_app', 'email', 'push');--> statement-breakpoint
CREATE TYPE "public"."organization_type" AS ENUM('restaurant', 'hotel', 'hostel', 'grocery_store', 'event_organizer', 'ngo', 'shelter', 'community_kitchen', 'school', 'other');--> statement-breakpoint
CREATE TYPE "public"."verification_method" AS ENUM('qr', 'otp', 'manual');--> statement-breakpoint
CREATE TYPE "public"."verification_stage" AS ENUM('pickup', 'delivery');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('unverified', 'pending', 'verified', 'rejected');--> statement-breakpoint
CREATE TABLE "organization_collection_windows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"opens_at" time NOT NULL,
	"closes_at" time NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "organization_collection_windo_organization_id_weekday_opens_key" UNIQUE("closes_at","opens_at","organization_id","weekday"),
	CONSTRAINT "organization_collection_windows_weekday_check" CHECK ((weekday >= 0) AND (weekday <= 6)),
	CONSTRAINT "org_collection_window_valid" CHECK (opens_at < closes_at)
);
--> statement-breakpoint
CREATE TABLE "app_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"email" text,
	"email_verified" boolean DEFAULT false NOT NULL,
	"first_name" text,
	"last_name" text,
	"display_name" text,
	"phone" text,
	"avatar_url" text,
	"role" "account_role" NOT NULL,
	"status" "account_status" DEFAULT 'active' NOT NULL,
	"onboarding_completed_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "app_users_clerk_user_id_key" UNIQUE("clerk_user_id")
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"organization_type" "organization_type" NOT NULL,
	"description" text,
	"registration_number" text,
	"website_url" text,
	"contact_email" text,
	"contact_phone" text,
	"location_id" uuid,
	"can_donate" boolean DEFAULT false NOT NULL,
	"can_receive" boolean DEFAULT false NOT NULL,
	"daily_serving_capacity" integer,
	"service_radius_km" numeric(7, 2),
	"verification_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"verified_at" timestamp with time zone,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_slug_key" UNIQUE("slug"),
	CONSTRAINT "organizations_has_capability" CHECK (can_donate OR can_receive),
	CONSTRAINT "organizations_capacity_nonnegative" CHECK ((daily_serving_capacity IS NULL) OR (daily_serving_capacity >= 0)),
	CONSTRAINT "organizations_service_radius_positive" CHECK ((service_radius_km IS NULL) OR (service_radius_km > (0)::numeric))
);
--> statement-breakpoint
CREATE TABLE "locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text,
	"address_line_1" text NOT NULL,
	"address_line_2" text,
	"landmark" text,
	"city" text NOT NULL,
	"district" text,
	"state" text NOT NULL,
	"postal_code" text,
	"country_code" char(2) DEFAULT 'IN' NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"geog" "geography",
	"contact_name" text,
	"contact_phone" text,
	"delivery_instructions" text,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "locations_latitude_range" CHECK ((latitude IS NULL) OR ((latitude >= ('-90'::integer)::double precision) AND (latitude <= (90)::double precision))),
	CONSTRAINT "locations_longitude_range" CHECK ((longitude IS NULL) OR ((longitude >= ('-180'::integer)::double precision) AND (longitude <= (180)::double precision))),
	CONSTRAINT "locations_coordinates_pair" CHECK ((latitude IS NULL) = (longitude IS NULL))
);
--> statement-breakpoint
CREATE TABLE "organization_verification_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"uploaded_by_user_id" uuid NOT NULL,
	"document_type" text NOT NULL,
	"storage_provider" text NOT NULL,
	"storage_key" text NOT NULL,
	"original_filename" text,
	"mime_type" text,
	"review_status" "verification_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by_user_id" uuid,
	"review_note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "volunteer_availability_windows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "volunteer_availability_window_user_id_weekday_starts_at_end_key" UNIQUE("ends_at","starts_at","user_id","weekday"),
	CONSTRAINT "volunteer_availability_windows_weekday_check" CHECK ((weekday >= 0) AND (weekday <= 6)),
	CONSTRAINT "volunteer_availability_window_valid" CHECK (starts_at < ends_at)
);
--> statement-breakpoint
CREATE TABLE "volunteer_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"bio" text,
	"transport_mode" text,
	"carrying_capacity_kg" numeric(8, 2),
	"max_travel_distance_km" numeric(7, 2),
	"service_location_id" uuid,
	"availability" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"skills" text[] DEFAULT '{"RAY"}' NOT NULL,
	"is_available" boolean DEFAULT true NOT NULL,
	"background_check_status" "verification_status" DEFAULT 'unverified' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "volunteer_profiles_transport_mode_check" CHECK (transport_mode = ANY (ARRAY['walking'::text, 'bicycle'::text, 'motorcycle'::text, 'car'::text, 'van'::text, 'other'::text])),
	CONSTRAINT "volunteer_capacity_nonnegative" CHECK ((carrying_capacity_kg IS NULL) OR (carrying_capacity_kg >= (0)::numeric)),
	CONSTRAINT "volunteer_distance_positive" CHECK ((max_travel_distance_km IS NULL) OR (max_travel_distance_km > (0)::numeric))
);
--> statement-breakpoint
CREATE TABLE "donations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"donor_user_id" uuid NOT NULL,
	"donor_organization_id" uuid,
	"pickup_location_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"food_category" text NOT NULL,
	"quantity_total" numeric(12, 3) NOT NULL,
	"quantity_available" numeric(12, 3) NOT NULL,
	"quantity_unit" text NOT NULL,
	"estimated_servings" integer,
	"prepared_at" timestamp with time zone,
	"best_before_at" timestamp with time zone,
	"pickup_starts_at" timestamp with time zone,
	"pickup_deadline_at" timestamp with time zone NOT NULL,
	"dietary_tags" text[] DEFAULT '{"RAY"}' NOT NULL,
	"allergen_tags" text[] DEFAULT '{"RAY"}' NOT NULL,
	"requires_temperature_control" boolean DEFAULT false NOT NULL,
	"storage_instructions" text,
	"packaging_notes" text,
	"food_safety_confirmed" boolean DEFAULT false NOT NULL,
	"status" "donation_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "donations_quantity_unit_check" CHECK (quantity_unit = ANY (ARRAY['portion'::text, 'kg'::text, 'g'::text, 'litre'::text, 'ml'::text, 'box'::text, 'pack'::text, 'item'::text, 'tray'::text])),
	CONSTRAINT "donations_quantity_positive" CHECK (quantity_total > (0)::numeric),
	CONSTRAINT "donations_quantity_available_range" CHECK ((quantity_available >= (0)::numeric) AND (quantity_available <= quantity_total)),
	CONSTRAINT "donations_servings_nonnegative" CHECK ((estimated_servings IS NULL) OR (estimated_servings >= 0)),
	CONSTRAINT "donations_pickup_window" CHECK ((pickup_starts_at IS NULL) OR (pickup_starts_at <= pickup_deadline_at)),
	CONSTRAINT "donations_best_before_after_prepared" CHECK ((best_before_at IS NULL) OR (prepared_at IS NULL) OR (best_before_at >= prepared_at))
);
--> statement-breakpoint
CREATE TABLE "donation_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"donation_id" uuid NOT NULL,
	"storage_provider" text NOT NULL,
	"storage_key" text NOT NULL,
	"alt_text" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "donation_media_sort_order_nonnegative" CHECK (sort_order >= 0)
);
--> statement-breakpoint
CREATE TABLE "food_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receiver_user_id" uuid NOT NULL,
	"receiver_organization_id" uuid,
	"delivery_location_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"food_category" text,
	"quantity_requested" numeric(12, 3) NOT NULL,
	"quantity_remaining" numeric(12, 3) NOT NULL,
	"quantity_unit" text NOT NULL,
	"people_to_feed" integer,
	"dietary_tags" text[] DEFAULT '{"RAY"}' NOT NULL,
	"urgency" text DEFAULT 'normal' NOT NULL,
	"needed_by" timestamp with time zone NOT NULL,
	"status" "food_request_status" DEFAULT 'open' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_requests_quantity_unit_check" CHECK (quantity_unit = ANY (ARRAY['portion'::text, 'kg'::text, 'g'::text, 'litre'::text, 'ml'::text, 'box'::text, 'pack'::text, 'item'::text, 'tray'::text])),
	CONSTRAINT "food_requests_urgency_check" CHECK (urgency = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'urgent'::text])),
	CONSTRAINT "food_requests_quantity_positive" CHECK (quantity_requested > (0)::numeric),
	CONSTRAINT "food_requests_quantity_remaining_range" CHECK ((quantity_remaining >= (0)::numeric) AND (quantity_remaining <= quantity_requested)),
	CONSTRAINT "food_requests_people_nonnegative" CHECK ((people_to_feed IS NULL) OR (people_to_feed >= 0))
);
--> statement-breakpoint
CREATE TABLE "donation_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"donation_id" uuid NOT NULL,
	"food_request_id" uuid,
	"recipient_user_id" uuid NOT NULL,
	"recipient_organization_id" uuid,
	"quantity_allocated" numeric(12, 3) NOT NULL,
	"status" "allocation_status" DEFAULT 'requested' NOT NULL,
	"receiver_message" text,
	"decision_note" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allocations_quantity_positive" CHECK (quantity_allocated > (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "delivery_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"allocation_id" uuid NOT NULL,
	"volunteer_user_id" uuid,
	"pickup_location_id" uuid NOT NULL,
	"dropoff_location_id" uuid NOT NULL,
	"status" "delivery_status" DEFAULT 'awaiting_volunteer' NOT NULL,
	"scheduled_pickup_at" timestamp with time zone,
	"assigned_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"picked_up_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"issue_description" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_jobs_allocation_id_key" UNIQUE("allocation_id")
);
--> statement-breakpoint
CREATE TABLE "delivery_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_job_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"event_type" text NOT NULL,
	"note" text,
	"location_id" uuid,
	"attachment_storage_key" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_events_event_type_check" CHECK (event_type = ANY (ARRAY['job_created'::text, 'volunteer_assigned'::text, 'volunteer_accepted'::text, 'pickup_started'::text, 'pickup_verified'::text, 'food_picked_up'::text, 'in_transit'::text, 'delivery_verified'::text, 'food_delivered'::text, 'issue_reported'::text, 'job_cancelled'::text, 'note_added'::text]))
);
--> statement-breakpoint
CREATE TABLE "handoff_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_job_id" uuid NOT NULL,
	"stage" "verification_stage" NOT NULL,
	"method" "verification_method" NOT NULL,
	"token_hash" text,
	"created_by_user_id" uuid,
	"verified_by_user_id" uuid,
	"expires_at" timestamp with time zone,
	"verified_at" timestamp with time zone,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "handoff_failed_attempts_nonnegative" CHECK (failed_attempts >= 0)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"channel" "notification_channel" DEFAULT 'in_app' NOT NULL,
	"notification_type" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"reason" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_user_id" uuid NOT NULL,
	"reported_user_id" uuid,
	"organization_id" uuid,
	"donation_id" uuid,
	"delivery_job_id" uuid,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"assigned_admin_user_id" uuid,
	"resolution_note" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_reports_category_check" CHECK (category = ANY (ARRAY['food_safety'::text, 'fraud'::text, 'harassment'::text, 'delivery_issue'::text, 'incorrect_listing'::text, 'missing_food'::text, 'other'::text])),
	CONSTRAINT "platform_reports_status_check" CHECK (status = ANY (ARRAY['open'::text, 'investigating'::text, 'resolved'::text, 'dismissed'::text]))
);
--> statement-breakpoint
CREATE TABLE "organization_memberships" (
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"membership_role" "membership_role" DEFAULT 'member' NOT NULL,
	"membership_status" "membership_status" DEFAULT 'active' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_memberships_pkey" PRIMARY KEY("organization_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "organization_collection_windows" ADD CONSTRAINT "organization_collection_windows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_verification_documents" ADD CONSTRAINT "organization_verification_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_verification_documents" ADD CONSTRAINT "organization_verification_documents_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_verification_documents" ADD CONSTRAINT "organization_verification_documents_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volunteer_availability_windows" ADD CONSTRAINT "volunteer_availability_windows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."volunteer_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volunteer_profiles" ADD CONSTRAINT "volunteer_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volunteer_profiles" ADD CONSTRAINT "volunteer_profiles_service_location_id_fkey" FOREIGN KEY ("service_location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_donor_user_id_fkey" FOREIGN KEY ("donor_user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_donor_organization_id_fkey" FOREIGN KEY ("donor_organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_pickup_location_id_fkey" FOREIGN KEY ("pickup_location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donation_media" ADD CONSTRAINT "donation_media_donation_id_fkey" FOREIGN KEY ("donation_id") REFERENCES "public"."donations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_requests" ADD CONSTRAINT "food_requests_receiver_user_id_fkey" FOREIGN KEY ("receiver_user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_requests" ADD CONSTRAINT "food_requests_receiver_organization_id_fkey" FOREIGN KEY ("receiver_organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_requests" ADD CONSTRAINT "food_requests_delivery_location_id_fkey" FOREIGN KEY ("delivery_location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donation_allocations" ADD CONSTRAINT "donation_allocations_donation_id_fkey" FOREIGN KEY ("donation_id") REFERENCES "public"."donations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donation_allocations" ADD CONSTRAINT "donation_allocations_food_request_id_fkey" FOREIGN KEY ("food_request_id") REFERENCES "public"."food_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donation_allocations" ADD CONSTRAINT "donation_allocations_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donation_allocations" ADD CONSTRAINT "donation_allocations_recipient_organization_id_fkey" FOREIGN KEY ("recipient_organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "public"."donation_allocations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_volunteer_user_id_fkey" FOREIGN KEY ("volunteer_user_id") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_pickup_location_id_fkey" FOREIGN KEY ("pickup_location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_dropoff_location_id_fkey" FOREIGN KEY ("dropoff_location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_delivery_job_id_fkey" FOREIGN KEY ("delivery_job_id") REFERENCES "public"."delivery_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handoff_verifications" ADD CONSTRAINT "handoff_verifications_delivery_job_id_fkey" FOREIGN KEY ("delivery_job_id") REFERENCES "public"."delivery_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handoff_verifications" ADD CONSTRAINT "handoff_verifications_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handoff_verifications" ADD CONSTRAINT "handoff_verifications_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_reports" ADD CONSTRAINT "platform_reports_reporter_user_id_fkey" FOREIGN KEY ("reporter_user_id") REFERENCES "public"."app_users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_reports" ADD CONSTRAINT "platform_reports_reported_user_id_fkey" FOREIGN KEY ("reported_user_id") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_reports" ADD CONSTRAINT "platform_reports_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_reports" ADD CONSTRAINT "platform_reports_donation_id_fkey" FOREIGN KEY ("donation_id") REFERENCES "public"."donations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_reports" ADD CONSTRAINT "platform_reports_delivery_job_id_fkey" FOREIGN KEY ("delivery_job_id") REFERENCES "public"."delivery_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_reports" ADD CONSTRAINT "platform_reports_assigned_admin_user_id_fkey" FOREIGN KEY ("assigned_admin_user_id") REFERENCES "public"."app_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organization_collection_windows_lookup_idx" ON "organization_collection_windows" USING btree ("organization_id" int2_ops,"weekday" uuid_ops) WHERE (is_active = true);--> statement-breakpoint
CREATE INDEX "app_users_email_idx" ON "app_users" USING btree (lower(email) text_ops);--> statement-breakpoint
CREATE INDEX "app_users_role_idx" ON "app_users" USING btree ("role" enum_ops);--> statement-breakpoint
CREATE INDEX "organizations_capabilities_idx" ON "organizations" USING btree ("can_donate" bool_ops,"can_receive" bool_ops);--> statement-breakpoint
CREATE INDEX "organizations_location_idx" ON "organizations" USING btree ("location_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "organizations_type_idx" ON "organizations" USING btree ("organization_type" enum_ops);--> statement-breakpoint
CREATE INDEX "organizations_verification_idx" ON "organizations" USING btree ("verification_status" enum_ops);--> statement-breakpoint
CREATE INDEX "locations_city_state_idx" ON "locations" USING btree ("city" text_ops,"state" text_ops);--> statement-breakpoint
CREATE INDEX "locations_geog_gix" ON "locations" USING gist ("geog" gist_geography_ops);--> statement-breakpoint
CREATE INDEX "org_verification_docs_org_idx" ON "organization_verification_documents" USING btree ("organization_id" uuid_ops,"review_status" uuid_ops);--> statement-breakpoint
CREATE INDEX "volunteer_availability_lookup_idx" ON "volunteer_availability_windows" USING btree ("user_id" int2_ops,"weekday" int2_ops) WHERE (is_active = true);--> statement-breakpoint
CREATE INDEX "donations_category_idx" ON "donations" USING btree ("food_category" text_ops);--> statement-breakpoint
CREATE INDEX "donations_donor_idx" ON "donations" USING btree ("donor_user_id" uuid_ops,"created_at" timestamptz_ops);--> statement-breakpoint
CREATE INDEX "donations_feed_idx" ON "donations" USING btree ("status" enum_ops,"pickup_deadline_at" enum_ops) WHERE (status = ANY (ARRAY['published'::donation_status, 'partially_allocated'::donation_status]));--> statement-breakpoint
CREATE INDEX "donations_org_idx" ON "donations" USING btree ("donor_organization_id" timestamptz_ops,"created_at" uuid_ops);--> statement-breakpoint
CREATE INDEX "donations_pickup_location_idx" ON "donations" USING btree ("pickup_location_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "donation_media_donation_idx" ON "donation_media" USING btree ("donation_id" int4_ops,"sort_order" int4_ops);--> statement-breakpoint
CREATE INDEX "food_requests_open_idx" ON "food_requests" USING btree ("status" timestamptz_ops,"needed_by" enum_ops) WHERE (status = ANY (ARRAY['open'::food_request_status, 'partially_fulfilled'::food_request_status]));--> statement-breakpoint
CREATE INDEX "food_requests_org_idx" ON "food_requests" USING btree ("receiver_organization_id" uuid_ops,"created_at" timestamptz_ops);--> statement-breakpoint
CREATE INDEX "food_requests_receiver_idx" ON "food_requests" USING btree ("receiver_user_id" uuid_ops,"created_at" uuid_ops);--> statement-breakpoint
CREATE INDEX "allocations_donation_idx" ON "donation_allocations" USING btree ("donation_id" uuid_ops,"status" uuid_ops);--> statement-breakpoint
CREATE INDEX "allocations_recipient_idx" ON "donation_allocations" USING btree ("recipient_user_id" uuid_ops,"created_at" timestamptz_ops);--> statement-breakpoint
CREATE INDEX "allocations_request_idx" ON "donation_allocations" USING btree ("food_request_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "delivery_jobs_status_idx" ON "delivery_jobs" USING btree ("status" timestamptz_ops,"scheduled_pickup_at" enum_ops);--> statement-breakpoint
CREATE INDEX "delivery_jobs_volunteer_idx" ON "delivery_jobs" USING btree ("volunteer_user_id" uuid_ops,"status" uuid_ops,"created_at" uuid_ops);--> statement-breakpoint
CREATE INDEX "delivery_events_job_timeline_idx" ON "delivery_events" USING btree ("delivery_job_id" timestamptz_ops,"occurred_at" timestamptz_ops);--> statement-breakpoint
CREATE INDEX "handoff_verifications_job_idx" ON "handoff_verifications" USING btree ("delivery_job_id" timestamptz_ops,"stage" enum_ops,"created_at" uuid_ops);--> statement-breakpoint
CREATE INDEX "handoff_verifications_token_hash_idx" ON "handoff_verifications" USING btree ("token_hash" text_ops) WHERE (token_hash IS NOT NULL);--> statement-breakpoint
CREATE INDEX "notifications_unread_idx" ON "notifications" USING btree ("user_id" timestamptz_ops,"created_at" uuid_ops) WHERE (read_at IS NULL);--> statement-breakpoint
CREATE INDEX "notifications_user_inbox_idx" ON "notifications" USING btree ("user_id" uuid_ops,"created_at" timestamptz_ops);--> statement-breakpoint
CREATE INDEX "admin_audit_actor_idx" ON "admin_audit_logs" USING btree ("actor_user_id" timestamptz_ops,"created_at" uuid_ops);--> statement-breakpoint
CREATE INDEX "admin_audit_target_idx" ON "admin_audit_logs" USING btree ("target_type" timestamptz_ops,"target_id" timestamptz_ops,"created_at" text_ops);--> statement-breakpoint
CREATE INDEX "platform_reports_reporter_idx" ON "platform_reports" USING btree ("reporter_user_id" timestamptz_ops,"created_at" uuid_ops);--> statement-breakpoint
CREATE INDEX "platform_reports_status_idx" ON "platform_reports" USING btree ("status" timestamptz_ops,"created_at" text_ops);--> statement-breakpoint
CREATE INDEX "organization_memberships_user_idx" ON "organization_memberships" USING btree ("user_id" uuid_ops,"membership_status" uuid_ops);--> statement-breakpoint
CREATE VIEW "public"."v_monthly_NourishNet_impact" AS (SELECT date_trunc('month'::text, dj.delivered_at) AS month, d.food_category, d.quantity_unit, count(DISTINCT d.id) AS donation_posts_represented, count(DISTINCT da.id) AS completed_allocations, sum(da.quantity_allocated) AS quantity_delivered, sum( CASE WHEN d.estimated_servings IS NOT NULL AND d.quantity_total > 0::numeric THEN round(d.estimated_servings::numeric * da.quantity_allocated / d.quantity_total) ELSE 0::numeric END)::bigint AS estimated_servings_delivered FROM delivery_jobs dj JOIN donation_allocations da ON da.id = dj.allocation_id JOIN donations d ON d.id = da.donation_id WHERE dj.status = 'delivered'::delivery_status AND dj.delivered_at IS NOT NULL GROUP BY (date_trunc('month'::text, dj.delivered_at)), d.food_category, d.quantity_unit);
*/