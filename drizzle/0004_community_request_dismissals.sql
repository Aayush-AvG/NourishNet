CREATE TABLE "food_request_dismissals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"donor_user_id" uuid NOT NULL,
	"food_request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_request_dismissals_donor_request_key" UNIQUE("donor_user_id","food_request_id")
);
--> statement-breakpoint
ALTER TABLE "food_request_dismissals" ADD CONSTRAINT "food_request_dismissals_donor_user_id_fkey" FOREIGN KEY ("donor_user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_request_dismissals" ADD CONSTRAINT "food_request_dismissals_food_request_id_fkey" FOREIGN KEY ("food_request_id") REFERENCES "public"."food_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_request_dismissals_donor_idx" ON "food_request_dismissals" USING btree ("donor_user_id" uuid_ops);