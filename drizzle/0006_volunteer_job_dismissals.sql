CREATE TABLE "delivery_job_dismissals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_job_id" uuid NOT NULL,
	"volunteer_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "delivery_job_dismissals" ADD CONSTRAINT "delivery_job_dismissals_job_fkey" FOREIGN KEY ("delivery_job_id") REFERENCES "public"."delivery_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_job_dismissals" ADD CONSTRAINT "delivery_job_dismissals_volunteer_fkey" FOREIGN KEY ("volunteer_user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_job_dismissals_volunteer_idx" ON "delivery_job_dismissals" USING btree ("volunteer_user_id" uuid_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_job_dismissals_job_volunteer_uidx" ON "delivery_job_dismissals" USING btree ("delivery_job_id","volunteer_user_id");