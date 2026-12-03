import { pgTable, index, uniqueIndex, foreignKey, unique, check, uuid, smallint, time, boolean, text, timestamp, integer, numeric, char, doublePrecision, jsonb, primaryKey, pgView, bigint, pgEnum } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"
import { geographyPoint } from "../lib/db/custom-types";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

export const accountRole = pgEnum("account_role", ['food_donor', 'food_recipient', 'volunteer', 'admin'])
export const accountStatus = pgEnum("account_status", ['active', 'suspended', 'deleted'])
export const allocationStatus = pgEnum("allocation_status", ['requested', 'accepted', 'rejected', 'cancelled', 'ready_for_pickup', 'in_transit', 'delivered', 'failed'])
export const deliveryStatus = pgEnum("delivery_status", ['awaiting_volunteer', 'assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'in_transit', 'delivered', 'issue_reported', 'cancelled'])
export const donationStatus = pgEnum("donation_status", ['draft', 'published', 'partially_allocated', 'fully_allocated', 'expired', 'cancelled', 'completed'])
export const foodRequestStatus = pgEnum("food_request_status", ['open', 'partially_fulfilled', 'fulfilled', 'cancelled', 'expired'])
export const membershipRole = pgEnum("membership_role", ['owner', 'admin', 'manager', 'member'])
export const membershipStatus = pgEnum("membership_status", ['invited', 'active', 'suspended', 'removed'])
export const notificationChannel = pgEnum("notification_channel", ['in_app', 'email', 'push'])
export const organizationType = pgEnum("organization_type", [
  "restaurant",
  "hotel",
  "hostel",
  "grocery_store",
  "caterer",
  "event_organizer",
  "ngo",
  "ingo",
  "shelter",
  "orphanage",
  "community_kitchen",
  "community_group",
  "school",
  "college",
  "government_program",
  "other",
]);
export const profileCategory = pgEnum("profile_category", [
  "household_donor",
  "home_cook",
  "individual_donor",
  "community_donor",
  "individual_family",
  "community_helper",
  "local_food_coordinator",
]);
export const verificationMethod = pgEnum("verification_method", ['qr', 'otp', 'manual'])
export const verificationStage = pgEnum("verification_stage", ['pickup', 'delivery'])
export const verificationStatus = pgEnum("verification_status", ['unverified', 'pending', 'verified', 'rejected'])
export const profileType = pgEnum("profile_type", [
  "individual",
  "organization",
]);
export const foodRequestPurpose = pgEnum("food_request_purpose", [
  "community_feeding",
  "celebration",
  "daily_meal_support",
  "emergency_assistance",
  "school_community_event",
  "household_support",
  "other",
]);

export const donationType = pgEnum("donation_type", [
  "restaurant_surplus",
  "caterer_surplus",
  "hotel_surplus",
  "event_leftovers",
  "household_extra",
  "grocery_surplus",
  "fresh_produce",
  "bakery_surplus",
  "packaged_food",
  "other",
]);

export const foodRequestAcceptanceStatus = pgEnum(
  "food_request_acceptance_status",
  ["accepted", "fulfilled", "cancelled"],
);


export const organizationCollectionWindows = pgTable("organization_collection_windows", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	organizationId: uuid("organization_id").notNull(),
	weekday: smallint().notNull(),
	opensAt: time("opens_at").notNull(),
	closesAt: time("closes_at").notNull(),
	isActive: boolean("is_active").default(true).notNull(),
}, (table) => [
	index("organization_collection_windows_lookup_idx").using("btree", table.organizationId.asc().nullsLast().op("int2_ops"), table.weekday.asc().nullsLast().op("uuid_ops")).where(sql`(is_active = true)`),
	foreignKey({
			columns: [table.organizationId],
			foreignColumns: [organizations.id],
			name: "organization_collection_windows_organization_id_fkey"
		}).onDelete("cascade"),
	unique("organization_collection_windo_organization_id_weekday_opens_key").on(table.closesAt, table.opensAt, table.organizationId, table.weekday),
	check("organization_collection_windows_weekday_check", sql`(weekday >= 0) AND (weekday <= 6)`),
	check("org_collection_window_valid", sql`opens_at < closes_at`),
]);

export const appUsers = pgTable("app_users", {
  id: uuid().defaultRandom().primaryKey().notNull(),

  clerkUserId: text("clerk_user_id").notNull(),

  email: text(),
  emailVerified: boolean("email_verified").default(false).notNull(),

  firstName: text("first_name"),
  lastName: text("last_name"),
  displayName: text("display_name"),

  phone: text(),
  avatarUrl: text("avatar_url"),

  // Individual or organization representation
  profileType: profileType("profile_type")
    .default("individual")
    .notNull(),

	profileCategory: profileCategory("profile_category"),

bio: text("bio"),

  // Reusable personal pickup/delivery address
 defaultLocationId: uuid("default_location_id").references(
  (): AnyPgColumn => locations.id,
  { onDelete: "set null" },
),

  role: accountRole().notNull(),
  status: accountStatus().default("active").notNull(),

  onboardingCompletedAt: timestamp(
    "onboarding_completed_at",
    { withTimezone: true, mode: "string" },
  ),

  lastSeenAt: timestamp(
    "last_seen_at",
    { withTimezone: true, mode: "string" },
  ),

  createdAt: timestamp(
    "created_at",
    { withTimezone: true, mode: "string" },
  ).defaultNow().notNull(),

  updatedAt: timestamp(
    "updated_at",
    { withTimezone: true, mode: "string" },
  ).defaultNow().notNull(),

  deletedAt: timestamp(
    "deleted_at",
    { withTimezone: true, mode: "string" },
  ),
}, (table) => [
  index("app_users_email_idx")
    .using("btree", sql`lower(email)`),

  index("app_users_role_idx")
    .using(
      "btree",
      table.role.asc().nullsLast().op("enum_ops"),
    ),

  index("app_users_default_location_idx")
    .using(
      "btree",
      table.defaultLocationId.asc().nullsLast().op("uuid_ops"),
    ),

  unique("app_users_clerk_user_id_key")
    .on(table.clerkUserId),


  check(
    "app_users_volunteer_profile_individual",
    sql`role <> 'volunteer' OR profile_type = 'individual'`,
  ),
]);

export const organizations = pgTable("organizations", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
	slug: text().notNull(),
	organizationType: organizationType("organization_type").notNull(),
	description: text(),
	registrationNumber: text("registration_number"),
	websiteUrl: text("website_url"),
	contactEmail: text("contact_email"),
	contactPhone: text("contact_phone"),
	locationId: uuid("location_id"),
	canDonate: boolean("can_donate").default(false).notNull(),
	canReceive: boolean("can_receive").default(false).notNull(),
	dailyServingCapacity: integer("daily_serving_capacity"),
	serviceRadiusKm: numeric("service_radius_km", { precision: 7, scale:  2 }),
	verificationStatus: verificationStatus("verification_status").default('unverified').notNull(),
	verifiedAt: timestamp("verified_at", { withTimezone: true, mode: 'string' }),
	createdByUserId: uuid("created_by_user_id").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("organizations_capabilities_idx").using("btree", table.canDonate.asc().nullsLast().op("bool_ops"), table.canReceive.asc().nullsLast().op("bool_ops")),
	index("organizations_location_idx").using("btree", table.locationId.asc().nullsLast().op("uuid_ops")),
	index("organizations_type_idx").using("btree", table.organizationType.asc().nullsLast().op("enum_ops")),
	index("organizations_verification_idx").using("btree", table.verificationStatus.asc().nullsLast().op("enum_ops")),
	foreignKey({
			columns: [table.locationId],
			foreignColumns: [locations.id],
			name: "organizations_location_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.createdByUserId],
			foreignColumns: [appUsers.id],
			name: "organizations_created_by_user_id_fkey"
		}).onDelete("restrict"),
	unique("organizations_slug_key").on(table.slug),
	check("organizations_has_capability", sql`can_donate OR can_receive`),
	check("organizations_capacity_nonnegative", sql`(daily_serving_capacity IS NULL) OR (daily_serving_capacity >= 0)`),
	check("organizations_service_radius_positive", sql`(service_radius_km IS NULL) OR (service_radius_km > (0)::numeric)`),
]);

export const locations = pgTable("locations", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	label: text(),
	addressLine1: text("address_line_1").notNull(),
	addressLine2: text("address_line_2"),
	landmark: text(),
	city: text().notNull(),
	district: text(),
	state: text().notNull(),
	postalCode: text("postal_code"),
	countryCode: char("country_code", { length: 2 }).default('IN').notNull(),
	latitude: doublePrecision(),
	longitude: doublePrecision(),
	// TODO: failed to parse database type 'geography'
	geog: geographyPoint("geog"),
	contactName: text("contact_name"),
	contactPhone: text("contact_phone"),
	deliveryInstructions: text("delivery_instructions"),
	createdByUserId: uuid("created_by_user_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("locations_city_state_idx").using("btree", table.city.asc().nullsLast().op("text_ops"), table.state.asc().nullsLast().op("text_ops")),
	index("locations_geog_gix").using("gist", table.geog.asc().nullsLast().op("gist_geography_ops")),
	foreignKey({
			columns: [table.createdByUserId],
			foreignColumns: [appUsers.id],
			name: "locations_created_by_user_id_fkey"
		}).onDelete("set null"),
	check("locations_latitude_range", sql`(latitude IS NULL) OR ((latitude >= ('-90'::integer)::double precision) AND (latitude <= (90)::double precision))`),
	check("locations_longitude_range", sql`(longitude IS NULL) OR ((longitude >= ('-180'::integer)::double precision) AND (longitude <= (180)::double precision))`),
	check("locations_coordinates_pair", sql`(latitude IS NULL) = (longitude IS NULL)`),
]);

export const organizationVerificationDocuments = pgTable("organization_verification_documents", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	organizationId: uuid("organization_id").notNull(),
	uploadedByUserId: uuid("uploaded_by_user_id").notNull(),
	documentType: text("document_type").notNull(),
	storageProvider: text("storage_provider").notNull(),
	storageKey: text("storage_key").notNull(),
	originalFilename: text("original_filename"),
	mimeType: text("mime_type"),
	reviewStatus: verificationStatus("review_status").default('pending').notNull(),
	reviewedByUserId: uuid("reviewed_by_user_id"),
	reviewNote: text("review_note"),
	submittedAt: timestamp("submitted_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("org_verification_docs_org_idx").using("btree", table.organizationId.asc().nullsLast().op("uuid_ops"), table.reviewStatus.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.organizationId],
			foreignColumns: [organizations.id],
			name: "organization_verification_documents_organization_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.uploadedByUserId],
			foreignColumns: [appUsers.id],
			name: "organization_verification_documents_uploaded_by_user_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.reviewedByUserId],
			foreignColumns: [appUsers.id],
			name: "organization_verification_documents_reviewed_by_user_id_fkey"
		}).onDelete("set null"),
]);

export const volunteerAvailabilityWindows = pgTable("volunteer_availability_windows", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	weekday: smallint().notNull(),
	startsAt: time("starts_at").notNull(),
	endsAt: time("ends_at").notNull(),
	isActive: boolean("is_active").default(true).notNull(),
}, (table) => [
	index("volunteer_availability_lookup_idx").using("btree", table.userId.asc().nullsLast().op("int2_ops"), table.weekday.asc().nullsLast().op("int2_ops")).where(sql`(is_active = true)`),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [volunteerProfiles.userId],
			name: "volunteer_availability_windows_user_id_fkey"
		}).onDelete("cascade"),
	unique("volunteer_availability_window_user_id_weekday_starts_at_end_key").on(table.endsAt, table.startsAt, table.userId, table.weekday),
	check("volunteer_availability_windows_weekday_check", sql`(weekday >= 0) AND (weekday <= 6)`),
	check("volunteer_availability_window_valid", sql`starts_at < ends_at`),
]);

export const volunteerProfiles = pgTable("volunteer_profiles", {
	userId: uuid("user_id").primaryKey().notNull(),
	bio: text(),
	transportMode: text("transport_mode"),
	carryingCapacityKg: numeric("carrying_capacity_kg", { precision: 8, scale:  2 }),
	maxTravelDistanceKm: numeric("max_travel_distance_km", { precision: 7, scale:  2 }),
	serviceLocationId: uuid("service_location_id"),
	availability: jsonb().default({}).notNull(),
	skills: text().array().default(["RAY"]).notNull(),
	isAvailable: boolean("is_available").default(true).notNull(),
	backgroundCheckStatus: verificationStatus("background_check_status").default('unverified').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [appUsers.id],
			name: "volunteer_profiles_user_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.serviceLocationId],
			foreignColumns: [locations.id],
			name: "volunteer_profiles_service_location_id_fkey"
		}).onDelete("set null"),
	check("volunteer_profiles_transport_mode_check", sql`transport_mode = ANY (ARRAY['walking'::text, 'bicycle'::text, 'motorcycle'::text, 'car'::text, 'van'::text, 'other'::text])`),
	check("volunteer_capacity_nonnegative", sql`(carrying_capacity_kg IS NULL) OR (carrying_capacity_kg >= (0)::numeric)`),
	check("volunteer_distance_positive", sql`(max_travel_distance_km IS NULL) OR (max_travel_distance_km > (0)::numeric)`),
]);

export const donations = pgTable("donations", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	donorUserId: uuid("donor_user_id").notNull(),
	donorOrganizationId: uuid("donor_organization_id"),
	pickupLocationId: uuid("pickup_location_id").notNull(),
	title: text().notNull(),
	donationType: donationType("donation_type")
  .default("other")
  .notNull(),
	description: text(),
	foodCategory: text("food_category").notNull(),
	quantityTotal: numeric("quantity_total", { precision: 12, scale:  3 }).notNull(),
	quantityAvailable: numeric("quantity_available", { precision: 12, scale:  3 }).notNull(),
	quantityUnit: text("quantity_unit").notNull(),
	estimatedServings: integer("estimated_servings"),
	preparedAt: timestamp("prepared_at", { withTimezone: true, mode: 'string' }),
	bestBeforeAt: timestamp("best_before_at", { withTimezone: true, mode: 'string' }),
	pickupStartsAt: timestamp("pickup_starts_at", { withTimezone: true, mode: 'string' }),
	pickupDeadlineAt: timestamp("pickup_deadline_at", { withTimezone: true, mode: 'string' }).notNull(),
	dietaryTags: text("dietary_tags").array().default(["RAY"]).notNull(),
	allergenTags: text("allergen_tags").array().default(["RAY"]).notNull(),
	requiresTemperatureControl: boolean("requires_temperature_control").default(false).notNull(),
	storageInstructions: text("storage_instructions"),
	packagingNotes: text("packaging_notes"),
	foodSafetyConfirmed: boolean("food_safety_confirmed").default(false).notNull(),
	status: donationStatus().default('draft').notNull(),
	publishedAt: timestamp("published_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("donations_category_idx").using("btree", table.foodCategory.asc().nullsLast().op("text_ops")),
	index("donations_donor_idx").using("btree", table.donorUserId.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("donations_feed_idx").using("btree", table.status.asc().nullsLast().op("enum_ops"), table.pickupDeadlineAt.asc().nullsLast().op("enum_ops")).where(sql`(status = ANY (ARRAY['published'::donation_status, 'partially_allocated'::donation_status]))`),
	index("donations_org_idx").using("btree", table.donorOrganizationId.asc().nullsLast().op("timestamptz_ops"), table.createdAt.desc().nullsFirst().op("uuid_ops")),
	index("donations_pickup_location_idx").using("btree", table.pickupLocationId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.donorUserId],
			foreignColumns: [appUsers.id],
			name: "donations_donor_user_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.donorOrganizationId],
			foreignColumns: [organizations.id],
			name: "donations_donor_organization_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.pickupLocationId],
			foreignColumns: [locations.id],
			name: "donations_pickup_location_id_fkey"
		}).onDelete("restrict"),
	check("donations_quantity_unit_check", sql`quantity_unit = ANY (ARRAY['portion'::text, 'kg'::text, 'g'::text, 'litre'::text, 'ml'::text, 'box'::text, 'pack'::text, 'item'::text, 'tray'::text])`),
	check("donations_quantity_positive", sql`quantity_total > (0)::numeric`),
	check("donations_quantity_available_range", sql`(quantity_available >= (0)::numeric) AND (quantity_available <= quantity_total)`),
	check("donations_servings_nonnegative", sql`(estimated_servings IS NULL) OR (estimated_servings >= 0)`),
	check("donations_pickup_window", sql`(pickup_starts_at IS NULL) OR (pickup_starts_at <= pickup_deadline_at)`),
	check("donations_best_before_after_prepared", sql`(best_before_at IS NULL) OR (prepared_at IS NULL) OR (best_before_at >= prepared_at)`),
]);

export const donationMedia = pgTable("donation_media", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	donationId: uuid("donation_id").notNull(),
	storageProvider: text("storage_provider").notNull(),
	storageKey: text("storage_key").notNull(),
	altText: text("alt_text"),
	sortOrder: integer("sort_order").default(0).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("donation_media_donation_idx").using("btree", table.donationId.asc().nullsLast().op("int4_ops"), table.sortOrder.asc().nullsLast().op("int4_ops")),
	foreignKey({
			columns: [table.donationId],
			foreignColumns: [donations.id],
			name: "donation_media_donation_id_fkey"
		}).onDelete("cascade"),
	check("donation_media_sort_order_nonnegative", sql`sort_order >= 0`),
]);

export const foodRequests = pgTable("food_requests", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	receiverUserId: uuid("receiver_user_id").notNull(),
	receiverOrganizationId: uuid("receiver_organization_id"),
	deliveryLocationId: uuid("delivery_location_id").notNull(),
	title: text().notNull(),
	requestPurpose: foodRequestPurpose("request_purpose")
  .default("other")
  .notNull(),
eventName: text("event_name"),
eventDate: timestamp("event_date", {
  withTimezone: true,
  mode: "string",
}),
	description: text(),
	foodCategory: text("food_category"),
	quantityRequested: numeric("quantity_requested", { precision: 12, scale:  3 }).notNull(),
	quantityRemaining: numeric("quantity_remaining", { precision: 12, scale:  3 }).notNull(),
	quantityUnit: text("quantity_unit").notNull(),
	peopleToFeed: integer("people_to_feed"),
	dietaryTags: text("dietary_tags").array().default(["RAY"]).notNull(),
	allergenTags: text("allergen_tags")
  .array()
  .default([])
  .notNull(),
	urgency: text().default('normal').notNull(),
	neededBy: timestamp("needed_by", { withTimezone: true, mode: 'string' }).notNull(),
	status: foodRequestStatus().default('open').notNull(),
	notes: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("food_requests_open_idx").using("btree", table.status.asc().nullsLast().op("timestamptz_ops"), table.neededBy.asc().nullsLast().op("enum_ops")).where(sql`(status = ANY (ARRAY['open'::food_request_status, 'partially_fulfilled'::food_request_status]))`),
	index("food_requests_org_idx").using("btree", table.receiverOrganizationId.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("food_requests_receiver_idx").using("btree", table.receiverUserId.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("uuid_ops")),
	foreignKey({
			columns: [table.receiverUserId],
			foreignColumns: [appUsers.id],
			name: "food_requests_receiver_user_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.receiverOrganizationId],
			foreignColumns: [organizations.id],
			name: "food_requests_receiver_organization_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.deliveryLocationId],
			foreignColumns: [locations.id],
			name: "food_requests_delivery_location_id_fkey"
		}).onDelete("restrict"),
	check("food_requests_quantity_unit_check", sql`quantity_unit = ANY (ARRAY['portion'::text, 'kg'::text, 'g'::text, 'litre'::text, 'ml'::text, 'box'::text, 'pack'::text, 'item'::text, 'tray'::text])`),
	check("food_requests_urgency_check", sql`urgency = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'urgent'::text])`),
	check("food_requests_quantity_positive", sql`quantity_requested > (0)::numeric`),
	check("food_requests_quantity_remaining_range", sql`(quantity_remaining >= (0)::numeric) AND (quantity_remaining <= quantity_requested)`),
	check("food_requests_people_nonnegative", sql`(people_to_feed IS NULL) OR (people_to_feed >= 0)`),
	check(
  "food_requests_event_details_check",
  sql`request_purpose NOT IN ('celebration', 'school_community_event')
      OR (event_name IS NOT NULL AND event_date IS NOT NULL)`,
),
]);



export const foodRequestAcceptances = pgTable(
  "food_request_acceptances",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),

    foodRequestId: uuid("food_request_id").notNull(),

    donorUserId: uuid("donor_user_id").notNull(),

    // Linked later when an actual donation is created.
    donationId: uuid("donation_id"),

    // Quantity committed when the donor accepts.
    quantityCommitted: numeric("quantity_committed", {
      precision: 12,
      scale: 3,
    }).notNull(),

    status: foodRequestAcceptanceStatus("status")
      .default("accepted")
      .notNull(),

    donorMessage: text("donor_message"),

    cancellationReason: text("cancellation_reason"),

    acceptedAt: timestamp("accepted_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),

    cancelledAt: timestamp("cancelled_at", {
      withTimezone: true,
      mode: "string",
    }),

    fulfilledAt: timestamp("fulfilled_at", {
      withTimezone: true,
      mode: "string",
    }),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    // Donor's acceptance history.
    index("food_request_acceptances_donor_idx").using(
      "btree",
      table.donorUserId.asc().nullsLast().op("uuid_ops"),
    ),

    // CRITICAL: only one active acceptance per request.
    // Cancelled acceptances remain in history, and the
    // request can subsequently be accepted by another donor.
    uniqueIndex(
      "food_request_acceptances_one_active_per_request",
    )
      .on(table.foodRequestId)
      .where(sql`${table.status} = 'accepted'`),

    foreignKey({
      columns: [table.foodRequestId],
      foreignColumns: [foodRequests.id],
      name: "food_request_acceptances_request_fkey",
    }).onDelete("cascade"),

    foreignKey({
      columns: [table.donorUserId],
      foreignColumns: [appUsers.id],
      name: "food_request_acceptances_donor_fkey",
    }).onDelete("cascade"),

    foreignKey({
      columns: [table.donationId],
      foreignColumns: [donations.id],
      name: "food_request_acceptances_donation_fkey",
    }).onDelete("set null"),

    check(
      "food_request_acceptances_quantity_positive",
      sql`${table.quantityCommitted} > 0`,
    ),
  ],
);


export const foodRequestDismissals = pgTable(
  "food_request_dismissals",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),

    donorUserId: uuid("donor_user_id").notNull(),

    foodRequestId: uuid("food_request_id").notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("food_request_dismissals_donor_idx").using(
      "btree",
      table.donorUserId.asc().nullsLast().op("uuid_ops"),
    ),

    foreignKey({
      columns: [table.donorUserId],
      foreignColumns: [appUsers.id],
      name: "food_request_dismissals_donor_user_id_fkey",
    }).onDelete("cascade"),

    foreignKey({
      columns: [table.foodRequestId],
      foreignColumns: [foodRequests.id],
      name: "food_request_dismissals_food_request_id_fkey",
    }).onDelete("cascade"),

    unique("food_request_dismissals_donor_request_key").on(
      table.donorUserId,
      table.foodRequestId,
    ),
  ],
);


export const donationAllocations = pgTable("donation_allocations", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	donationId: uuid("donation_id").notNull(),
	foodRequestId: uuid("food_request_id"),
	recipientUserId: uuid("recipient_user_id").notNull(),
	recipientOrganizationId: uuid("recipient_organization_id"),
	quantityAllocated: numeric("quantity_allocated", { precision: 12, scale:  3 }).notNull(),
	status: allocationStatus().default('requested').notNull(),
	receiverMessage: text("receiver_message"),
	decisionNote: text("decision_note"),
	requestedAt: timestamp("requested_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: 'string' }),
	deliveredAt: timestamp("delivered_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("allocations_donation_idx").using("btree", table.donationId.asc().nullsLast().op("uuid_ops"), table.status.asc().nullsLast().op("uuid_ops")),
	index("allocations_recipient_idx").using("btree", table.recipientUserId.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("allocations_request_idx").using("btree", table.foodRequestId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.donationId],
			foreignColumns: [donations.id],
			name: "donation_allocations_donation_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.foodRequestId],
			foreignColumns: [foodRequests.id],
			name: "donation_allocations_food_request_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.recipientUserId],
			foreignColumns: [appUsers.id],
			name: "donation_allocations_recipient_user_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.recipientOrganizationId],
			foreignColumns: [organizations.id],
			name: "donation_allocations_recipient_organization_id_fkey"
		}).onDelete("set null"),
	check("allocations_quantity_positive", sql`quantity_allocated > (0)::numeric`),
]);

export const deliveryJobs = pgTable("delivery_jobs", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	allocationId: uuid("allocation_id").notNull(),
	volunteerUserId: uuid("volunteer_user_id"),
	pickupLocationId: uuid("pickup_location_id").notNull(),
	dropoffLocationId: uuid("dropoff_location_id").notNull(),
	status: deliveryStatus().default('awaiting_volunteer').notNull(),
	scheduledPickupAt: timestamp("scheduled_pickup_at", { withTimezone: true, mode: 'string' }),
	assignedAt: timestamp("assigned_at", { withTimezone: true, mode: 'string' }),
	acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: 'string' }),
	pickedUpAt: timestamp("picked_up_at", { withTimezone: true, mode: 'string' }),
	deliveredAt: timestamp("delivered_at", { withTimezone: true, mode: 'string' }),
	issueDescription: text("issue_description"),
	notes: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("delivery_jobs_status_idx").using("btree", table.status.asc().nullsLast().op("timestamptz_ops"), table.scheduledPickupAt.asc().nullsLast().op("enum_ops")),
	index("delivery_jobs_volunteer_idx").using("btree", table.volunteerUserId.asc().nullsLast().op("uuid_ops"), table.status.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("uuid_ops")),
	foreignKey({
			columns: [table.allocationId],
			foreignColumns: [donationAllocations.id],
			name: "delivery_jobs_allocation_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.volunteerUserId],
			foreignColumns: [appUsers.id],
			name: "delivery_jobs_volunteer_user_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.pickupLocationId],
			foreignColumns: [locations.id],
			name: "delivery_jobs_pickup_location_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.dropoffLocationId],
			foreignColumns: [locations.id],
			name: "delivery_jobs_dropoff_location_id_fkey"
		}).onDelete("restrict"),
	unique("delivery_jobs_allocation_id_key").on(table.allocationId),
]);

export const deliveryJobDismissals = pgTable(
  "delivery_job_dismissals",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),

    deliveryJobId: uuid("delivery_job_id").notNull(),

    volunteerUserId: uuid("volunteer_user_id").notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("delivery_job_dismissals_volunteer_idx").using(
      "btree",
      table.volunteerUserId.asc().nullsLast().op("uuid_ops"),
    ),

    uniqueIndex("delivery_job_dismissals_job_volunteer_uidx")
      .on(table.deliveryJobId, table.volunteerUserId),

    foreignKey({
      columns: [table.deliveryJobId],
      foreignColumns: [deliveryJobs.id],
      name: "delivery_job_dismissals_job_fkey",
    }).onDelete("cascade"),

    foreignKey({
      columns: [table.volunteerUserId],
      foreignColumns: [appUsers.id],
      name: "delivery_job_dismissals_volunteer_fkey",
    }).onDelete("cascade"),
  ],
);


export const deliveryEvents = pgTable("delivery_events", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	deliveryJobId: uuid("delivery_job_id").notNull(),
	actorUserId: uuid("actor_user_id"),
	eventType: text("event_type").notNull(),
	note: text(),
	locationId: uuid("location_id"),
	attachmentStorageKey: text("attachment_storage_key"),
	metadata: jsonb().default({}).notNull(),
	occurredAt: timestamp("occurred_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("delivery_events_job_timeline_idx").using("btree", table.deliveryJobId.asc().nullsLast().op("timestamptz_ops"), table.occurredAt.asc().nullsLast().op("timestamptz_ops")),
	foreignKey({
			columns: [table.deliveryJobId],
			foreignColumns: [deliveryJobs.id],
			name: "delivery_events_delivery_job_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.actorUserId],
			foreignColumns: [appUsers.id],
			name: "delivery_events_actor_user_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.locationId],
			foreignColumns: [locations.id],
			name: "delivery_events_location_id_fkey"
		}).onDelete("set null"),
	check("delivery_events_event_type_check", sql`event_type = ANY (ARRAY['job_created'::text, 'volunteer_assigned'::text, 'volunteer_accepted'::text, 'pickup_started'::text, 'pickup_verified'::text, 'food_picked_up'::text, 'in_transit'::text, 'delivery_verified'::text, 'food_delivered'::text, 'issue_reported'::text, 'job_cancelled'::text, 'note_added'::text])`),
]);

export const handoffVerifications = pgTable("handoff_verifications", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	deliveryJobId: uuid("delivery_job_id").notNull(),
	stage: verificationStage().notNull(),
	method: verificationMethod().notNull(),
	tokenHash: text("token_hash"),
	createdByUserId: uuid("created_by_user_id"),
	verifiedByUserId: uuid("verified_by_user_id"),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }),
	verifiedAt: timestamp("verified_at", { withTimezone: true, mode: 'string' }),
	failedAttempts: integer("failed_attempts").default(0).notNull(),
	notes: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("handoff_verifications_job_idx").using("btree", table.deliveryJobId.asc().nullsLast().op("timestamptz_ops"), table.stage.asc().nullsLast().op("enum_ops"), table.createdAt.desc().nullsFirst().op("uuid_ops")),
	index("handoff_verifications_token_hash_idx").using("btree", table.tokenHash.asc().nullsLast().op("text_ops")).where(sql`(token_hash IS NOT NULL)`),
	foreignKey({
			columns: [table.deliveryJobId],
			foreignColumns: [deliveryJobs.id],
			name: "handoff_verifications_delivery_job_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.createdByUserId],
			foreignColumns: [appUsers.id],
			name: "handoff_verifications_created_by_user_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.verifiedByUserId],
			foreignColumns: [appUsers.id],
			name: "handoff_verifications_verified_by_user_id_fkey"
		}).onDelete("set null"),
	check("handoff_failed_attempts_nonnegative", sql`failed_attempts >= 0`),
]);

export const notifications = pgTable("notifications", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	channel: notificationChannel().default('in_app').notNull(),
	notificationType: text("notification_type").notNull(),
	title: text().notNull(),
	message: text().notNull(),
	payload: jsonb().default({}).notNull(),
	readAt: timestamp("read_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("notifications_unread_idx").using("btree", table.userId.asc().nullsLast().op("timestamptz_ops"), table.createdAt.desc().nullsFirst().op("uuid_ops")).where(sql`(read_at IS NULL)`),
	index("notifications_user_inbox_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [appUsers.id],
			name: "notifications_user_id_fkey"
		}).onDelete("cascade"),
]);

export const adminAuditLogs = pgTable("admin_audit_logs", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	actorUserId: uuid("actor_user_id"),
	action: text().notNull(),
	targetType: text("target_type").notNull(),
	targetId: text("target_id").notNull(),
	reason: text(),
	metadata: jsonb().default({}).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("admin_audit_actor_idx").using("btree", table.actorUserId.asc().nullsLast().op("timestamptz_ops"), table.createdAt.desc().nullsFirst().op("uuid_ops")),
	index("admin_audit_target_idx").using("btree", table.targetType.asc().nullsLast().op("timestamptz_ops"), table.targetId.asc().nullsLast().op("timestamptz_ops"), table.createdAt.desc().nullsFirst().op("text_ops")),
	foreignKey({
			columns: [table.actorUserId],
			foreignColumns: [appUsers.id],
			name: "admin_audit_logs_actor_user_id_fkey"
		}).onDelete("set null"),
]);

export const platformReports = pgTable("platform_reports", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	reporterUserId: uuid("reporter_user_id").notNull(),
	reportedUserId: uuid("reported_user_id"),
	organizationId: uuid("organization_id"),
	donationId: uuid("donation_id"),
	deliveryJobId: uuid("delivery_job_id"),
	category: text().notNull(),
	description: text().notNull(),
	status: text().default('open').notNull(),
	assignedAdminUserId: uuid("assigned_admin_user_id"),
	resolutionNote: text("resolution_note"),
	resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("platform_reports_reporter_idx").using("btree", table.reporterUserId.asc().nullsLast().op("timestamptz_ops"), table.createdAt.desc().nullsFirst().op("uuid_ops")),
	index("platform_reports_status_idx").using("btree", table.status.asc().nullsLast().op("timestamptz_ops"), table.createdAt.desc().nullsFirst().op("text_ops")),
	foreignKey({
			columns: [table.reporterUserId],
			foreignColumns: [appUsers.id],
			name: "platform_reports_reporter_user_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.reportedUserId],
			foreignColumns: [appUsers.id],
			name: "platform_reports_reported_user_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.organizationId],
			foreignColumns: [organizations.id],
			name: "platform_reports_organization_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.donationId],
			foreignColumns: [donations.id],
			name: "platform_reports_donation_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.deliveryJobId],
			foreignColumns: [deliveryJobs.id],
			name: "platform_reports_delivery_job_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.assignedAdminUserId],
			foreignColumns: [appUsers.id],
			name: "platform_reports_assigned_admin_user_id_fkey"
		}).onDelete("set null"),
	check("platform_reports_category_check", sql`category = ANY (ARRAY['food_safety'::text, 'fraud'::text, 'harassment'::text, 'delivery_issue'::text, 'incorrect_listing'::text, 'missing_food'::text, 'other'::text])`),
	check("platform_reports_status_check", sql`status = ANY (ARRAY['open'::text, 'investigating'::text, 'resolved'::text, 'dismissed'::text])`),
]);

export const organizationMemberships = pgTable("organization_memberships", {
	organizationId: uuid("organization_id").notNull(),
	userId: uuid("user_id").notNull(),
	membershipRole: membershipRole("membership_role").default('member').notNull(),
	membershipStatus: membershipStatus("membership_status").default('active').notNull(),
	isPrimary: boolean("is_primary").default(false).notNull(),
	joinedAt: timestamp("joined_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("organization_memberships_user_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops"), table.membershipStatus.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.organizationId],
			foreignColumns: [organizations.id],
			name: "organization_memberships_organization_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [appUsers.id],
			name: "organization_memberships_user_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.organizationId, table.userId], name: "organization_memberships_pkey"}),
]);
export const vMonthlyNourishNetImpact = pgView("v_monthly_NourishNet_impact", {	month: timestamp({ withTimezone: true, mode: 'string' }),
	foodCategory: text("food_category"),
	quantityUnit: text("quantity_unit"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	donationPostsRepresented: bigint("donation_posts_represented", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	completedAllocations: bigint("completed_allocations", { mode: "number" }),
	quantityDelivered: numeric("quantity_delivered"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	estimatedServingsDelivered: bigint("estimated_servings_delivered", { mode: "number" }),
}).as(sql`SELECT date_trunc('month'::text, dj.delivered_at) AS month, d.food_category, d.quantity_unit, count(DISTINCT d.id) AS donation_posts_represented, count(DISTINCT da.id) AS completed_allocations, sum(da.quantity_allocated) AS quantity_delivered, sum( CASE WHEN d.estimated_servings IS NOT NULL AND d.quantity_total > 0::numeric THEN round(d.estimated_servings::numeric * da.quantity_allocated / d.quantity_total) ELSE 0::numeric END)::bigint AS estimated_servings_delivered FROM delivery_jobs dj JOIN donation_allocations da ON da.id = dj.allocation_id JOIN donations d ON d.id = da.donation_id WHERE dj.status = 'delivered'::delivery_status AND dj.delivered_at IS NOT NULL GROUP BY (date_trunc('month'::text, dj.delivered_at)), d.food_category, d.quantity_unit`);