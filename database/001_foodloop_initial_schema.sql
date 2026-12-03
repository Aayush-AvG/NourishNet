-- NourishNetet initial PostgreSQL schema for Neon.
-- Run this ONCE in the Neon SQL Editor on a fresh database.
-- Keep all database credentials on the server; never prefix them with NEXT_PUBLIC_.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- -----------------------------------------------------------------------------
-- ENUMS
-- -----------------------------------------------------------------------------
CREATE TYPE account_role AS ENUM ('food_donor', 'food_recipient', 'volunteer', 'admin');
CREATE TYPE account_status AS ENUM ('active', 'suspended', 'deleted');
CREATE TYPE organization_type AS ENUM (
  'restaurant', 'hotel', 'hostel', 'grocery_store', 'event_organizer',
  'ngo', 'shelter', 'community_kitchen', 'school', 'other'
);
CREATE TYPE verification_status AS ENUM ('unverified', 'pending', 'verified', 'rejected');
CREATE TYPE membership_role AS ENUM ('owner', 'admin', 'manager', 'member');
CREATE TYPE membership_status AS ENUM ('invited', 'active', 'suspended', 'removed');
CREATE TYPE donation_status AS ENUM (
  'draft', 'published', 'partially_allocated', 'fully_allocated',
  'expired', 'cancelled', 'completed'
);
CREATE TYPE food_request_status AS ENUM ('open', 'partially_fulfilled', 'fulfilled', 'cancelled', 'expired');
CREATE TYPE allocation_status AS ENUM (
  'requested', 'accepted', 'rejected', 'cancelled',
  'ready_for_pickup', 'in_transit', 'delivered', 'failed'
);
CREATE TYPE delivery_status AS ENUM (
  'awaiting_volunteer', 'assigned', 'accepted', 'pickup_in_progress',
  'picked_up', 'in_transit', 'delivered', 'issue_reported', 'cancelled'
);
CREATE TYPE verification_stage AS ENUM ('pickup', 'delivery');
CREATE TYPE verification_method AS ENUM ('qr', 'otp', 'manual');
CREATE TYPE notification_channel AS ENUM ('in_app', 'email', 'push');

-- -----------------------------------------------------------------------------
-- COMMON UPDATED_AT TRIGGER
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. APP USERS: identity is owned by Clerk; this table stores NourishNetet data.
-- -----------------------------------------------------------------------------
CREATE TABLE app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_user_id text NOT NULL UNIQUE,
  email text,
  email_verified boolean NOT NULL DEFAULT false,
  first_name text,
  last_name text,
  display_name text,
  phone text,
  avatar_url text,
  role account_role NOT NULL,
  status account_status NOT NULL DEFAULT 'active',
  onboarding_completed_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX app_users_role_idx ON app_users(role);
CREATE INDEX app_users_email_idx ON app_users(lower(email));
CREATE TRIGGER app_users_set_updated_at
BEFORE UPDATE ON app_users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. LOCATIONS: reusable pickup, drop-off, organization and service locations.
-- PostGIS point is derived from latitude/longitude for nearby discovery.
-- -----------------------------------------------------------------------------
CREATE TABLE locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text,
  address_line_1 text NOT NULL,
  address_line_2 text,
  landmark text,
  city text NOT NULL,
  district text,
  state text NOT NULL,
  postal_code text,
  country_code char(2) NOT NULL DEFAULT 'IN',
  latitude double precision,
  longitude double precision,
  geog geography(Point, 4326),
  contact_name text,
  contact_phone text,
  delivery_instructions text,
  created_by_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT locations_latitude_range CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT locations_longitude_range CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  CONSTRAINT locations_coordinates_pair CHECK ((latitude IS NULL) = (longitude IS NULL))
);

CREATE OR REPLACE FUNCTION sync_location_geography()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
    NEW.geog = ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  ELSE
    NEW.geog = NULL;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER locations_sync_geography
BEFORE INSERT OR UPDATE OF latitude, longitude ON locations
FOR EACH ROW EXECUTE FUNCTION sync_location_geography();
CREATE INDEX locations_geog_gix ON locations USING GIST(geog);
CREATE INDEX locations_city_state_idx ON locations(city, state);

-- -----------------------------------------------------------------------------
-- 3. ORGANIZATIONS: a donor or receiver entity. One organization can do both.
-- -----------------------------------------------------------------------------
CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  organization_type organization_type NOT NULL,
  description text,
  registration_number text,
  website_url text,
  contact_email text,
  contact_phone text,
  location_id uuid REFERENCES locations(id) ON DELETE SET NULL,
  can_donate boolean NOT NULL DEFAULT false,
  can_receive boolean NOT NULL DEFAULT false,
  daily_serving_capacity integer,
  service_radius_km numeric(7,2),
  verification_status verification_status NOT NULL DEFAULT 'unverified',
  verified_at timestamptz,
  created_by_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organizations_has_capability CHECK (can_donate OR can_receive),
  CONSTRAINT organizations_capacity_nonnegative CHECK (daily_serving_capacity IS NULL OR daily_serving_capacity >= 0),
  CONSTRAINT organizations_service_radius_positive CHECK (service_radius_km IS NULL OR service_radius_km > 0)
);
CREATE INDEX organizations_type_idx ON organizations(organization_type);
CREATE INDEX organizations_verification_idx ON organizations(verification_status);
CREATE INDEX organizations_capabilities_idx ON organizations(can_donate, can_receive);
CREATE INDEX organizations_location_idx ON organizations(location_id);
CREATE TRIGGER organizations_set_updated_at
BEFORE UPDATE ON organizations FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Weekly collection hours for recipient organisations. Each row is one window.
-- weekday: 0 = Sunday through 6 = Saturday.
CREATE TABLE organization_collection_windows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  opens_at time NOT NULL,
  closes_at time NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  CONSTRAINT org_collection_window_valid CHECK (opens_at < closes_at),
  UNIQUE (organization_id, weekday, opens_at, closes_at)
);
CREATE INDEX organization_collection_windows_lookup_idx
  ON organization_collection_windows(organization_id, weekday) WHERE is_active = true;

-- Users can belong to more than one organization. This is separate from their
-- platform account role (donor/recipient/volunteer/admin).
CREATE TABLE organization_memberships (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  membership_role membership_role NOT NULL DEFAULT 'member',
  membership_status membership_status NOT NULL DEFAULT 'active',
  is_primary boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX organization_memberships_user_idx ON organization_memberships(user_id, membership_status);

-- Store document metadata only. Actual files belong in object storage, not Postgres.
CREATE TABLE organization_verification_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  uploaded_by_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  document_type text NOT NULL,
  storage_provider text NOT NULL,
  storage_key text NOT NULL,
  original_filename text,
  mime_type text,
  review_status verification_status NOT NULL DEFAULT 'pending',
  reviewed_by_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  review_note text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX org_verification_docs_org_idx ON organization_verification_documents(organization_id, review_status);

-- -----------------------------------------------------------------------------
-- 4. VOLUNTEER PROFILES
-- -----------------------------------------------------------------------------
CREATE TABLE volunteer_profiles (
  user_id uuid PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  bio text,
  transport_mode text CHECK (transport_mode IN ('walking', 'bicycle', 'motorcycle', 'car', 'van', 'other')),
  carrying_capacity_kg numeric(8,2),
  max_travel_distance_km numeric(7,2),
  service_location_id uuid REFERENCES locations(id) ON DELETE SET NULL,
  availability jsonb NOT NULL DEFAULT '{}'::jsonb,
  skills text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_available boolean NOT NULL DEFAULT true,
  background_check_status verification_status NOT NULL DEFAULT 'unverified',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT volunteer_capacity_nonnegative CHECK (carrying_capacity_kg IS NULL OR carrying_capacity_kg >= 0),
  CONSTRAINT volunteer_distance_positive CHECK (max_travel_distance_km IS NULL OR max_travel_distance_km > 0)
);
CREATE TRIGGER volunteer_profiles_set_updated_at
BEFORE UPDATE ON volunteer_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Recurring weekly volunteer availability. Use date-specific exceptions in a
-- separate table later if the product needs holiday/one-off scheduling.
CREATE TABLE volunteer_availability_windows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES volunteer_profiles(user_id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  CONSTRAINT volunteer_availability_window_valid CHECK (starts_at < ends_at),
  UNIQUE (user_id, weekday, starts_at, ends_at)
);
CREATE INDEX volunteer_availability_lookup_idx
  ON volunteer_availability_windows(user_id, weekday) WHERE is_active = true;

-- -----------------------------------------------------------------------------
-- 5. DONATIONS: each row is one listing / food lot. Partial allocation is allowed.
-- quantity_available is maintained inside a database transaction by the server.
-- -----------------------------------------------------------------------------
CREATE TABLE donations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  donor_organization_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  pickup_location_id uuid NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text,
  food_category text NOT NULL,
  quantity_total numeric(12,3) NOT NULL,
  quantity_available numeric(12,3) NOT NULL,
  quantity_unit text NOT NULL CHECK (quantity_unit IN ('portion', 'kg', 'g', 'litre', 'ml', 'box', 'pack', 'item', 'tray')),
  estimated_servings integer,
  prepared_at timestamptz,
  best_before_at timestamptz,
  pickup_starts_at timestamptz,
  pickup_deadline_at timestamptz NOT NULL,
  dietary_tags text[] NOT NULL DEFAULT ARRAY[]::text[],
  allergen_tags text[] NOT NULL DEFAULT ARRAY[]::text[],
  requires_temperature_control boolean NOT NULL DEFAULT false,
  storage_instructions text,
  packaging_notes text,
  food_safety_confirmed boolean NOT NULL DEFAULT false,
  status donation_status NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT donations_quantity_positive CHECK (quantity_total > 0),
  CONSTRAINT donations_quantity_available_range CHECK (quantity_available >= 0 AND quantity_available <= quantity_total),
  CONSTRAINT donations_servings_nonnegative CHECK (estimated_servings IS NULL OR estimated_servings >= 0),
  CONSTRAINT donations_pickup_window CHECK (pickup_starts_at IS NULL OR pickup_starts_at <= pickup_deadline_at),
  CONSTRAINT donations_best_before_after_prepared CHECK (best_before_at IS NULL OR prepared_at IS NULL OR best_before_at >= prepared_at)
);
CREATE INDEX donations_feed_idx ON donations(status, pickup_deadline_at) WHERE status IN ('published', 'partially_allocated');
CREATE INDEX donations_donor_idx ON donations(donor_user_id, created_at DESC);
CREATE INDEX donations_org_idx ON donations(donor_organization_id, created_at DESC);
CREATE INDEX donations_category_idx ON donations(food_category);
CREATE INDEX donations_pickup_location_idx ON donations(pickup_location_id);
CREATE TRIGGER donations_set_updated_at
BEFORE UPDATE ON donations FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Food photos are kept in object storage; Postgres stores the object key/metadata.
CREATE TABLE donation_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id uuid NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
  storage_provider text NOT NULL,
  storage_key text NOT NULL,
  alt_text text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT donation_media_sort_order_nonnegative CHECK (sort_order >= 0)
);
CREATE INDEX donation_media_donation_idx ON donation_media(donation_id, sort_order);

-- -----------------------------------------------------------------------------
-- 6. FOOD REQUESTS: recipient demand that donations can fulfil in whole or part.
-- quantity_remaining is maintained transactionally alongside allocations.
-- -----------------------------------------------------------------------------
CREATE TABLE food_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receiver_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  receiver_organization_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  delivery_location_id uuid NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text,
  food_category text,
  quantity_requested numeric(12,3) NOT NULL,
  quantity_remaining numeric(12,3) NOT NULL,
  quantity_unit text NOT NULL CHECK (quantity_unit IN ('portion', 'kg', 'g', 'litre', 'ml', 'box', 'pack', 'item', 'tray')),
  people_to_feed integer,
  dietary_tags text[] NOT NULL DEFAULT ARRAY[]::text[],
  urgency text NOT NULL DEFAULT 'normal' CHECK (urgency IN ('low', 'normal', 'high', 'urgent')),
  needed_by timestamptz NOT NULL,
  status food_request_status NOT NULL DEFAULT 'open',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT food_requests_quantity_positive CHECK (quantity_requested > 0),
  CONSTRAINT food_requests_quantity_remaining_range CHECK (quantity_remaining >= 0 AND quantity_remaining <= quantity_requested),
  CONSTRAINT food_requests_people_nonnegative CHECK (people_to_feed IS NULL OR people_to_feed >= 0)
);
CREATE INDEX food_requests_open_idx ON food_requests(status, needed_by) WHERE status IN ('open', 'partially_fulfilled');
CREATE INDEX food_requests_receiver_idx ON food_requests(receiver_user_id, created_at DESC);
CREATE INDEX food_requests_org_idx ON food_requests(receiver_organization_id, created_at DESC);
CREATE TRIGGER food_requests_set_updated_at
BEFORE UPDATE ON food_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. DONATION ALLOCATIONS: joins one donation to a receiver/request.
-- A donation can have many allocations, enabling partial quantities.
-- -----------------------------------------------------------------------------
CREATE TABLE donation_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id uuid NOT NULL REFERENCES donations(id) ON DELETE RESTRICT,
  food_request_id uuid REFERENCES food_requests(id) ON DELETE SET NULL,
  recipient_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  recipient_organization_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  quantity_allocated numeric(12,3) NOT NULL,
  status allocation_status NOT NULL DEFAULT 'requested',
  receiver_message text,
  decision_note text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT allocations_quantity_positive CHECK (quantity_allocated > 0)
);
CREATE INDEX allocations_donation_idx ON donation_allocations(donation_id, status);
CREATE INDEX allocations_recipient_idx ON donation_allocations(recipient_user_id, created_at DESC);
CREATE INDEX allocations_request_idx ON donation_allocations(food_request_id);
CREATE TRIGGER donation_allocations_set_updated_at
BEFORE UPDATE ON donation_allocations FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. DELIVERY JOBS: one fulfilment run per accepted allocation.
-- -----------------------------------------------------------------------------
CREATE TABLE delivery_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id uuid NOT NULL UNIQUE REFERENCES donation_allocations(id) ON DELETE RESTRICT,
  volunteer_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  pickup_location_id uuid NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  dropoff_location_id uuid NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  status delivery_status NOT NULL DEFAULT 'awaiting_volunteer',
  scheduled_pickup_at timestamptz,
  assigned_at timestamptz,
  accepted_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  issue_description text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX delivery_jobs_volunteer_idx ON delivery_jobs(volunteer_user_id, status, created_at DESC);
CREATE INDEX delivery_jobs_status_idx ON delivery_jobs(status, scheduled_pickup_at);
CREATE TRIGGER delivery_jobs_set_updated_at
BEFORE UPDATE ON delivery_jobs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Append-only timeline of delivery activity.
CREATE TABLE delivery_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_job_id uuid NOT NULL REFERENCES delivery_jobs(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN (
    'job_created', 'volunteer_assigned', 'volunteer_accepted', 'pickup_started',
    'pickup_verified', 'food_picked_up', 'in_transit', 'delivery_verified',
    'food_delivered', 'issue_reported', 'job_cancelled', 'note_added'
  )),
  note text,
  location_id uuid REFERENCES locations(id) ON DELETE SET NULL,
  attachment_storage_key text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX delivery_events_job_timeline_idx ON delivery_events(delivery_job_id, occurred_at);

-- Store only hashes of QR/OTP secrets, never the raw verification token.
CREATE TABLE handoff_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_job_id uuid NOT NULL REFERENCES delivery_jobs(id) ON DELETE CASCADE,
  stage verification_stage NOT NULL,
  method verification_method NOT NULL,
  token_hash text,
  created_by_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  verified_by_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  expires_at timestamptz,
  verified_at timestamptz,
  failed_attempts integer NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT handoff_failed_attempts_nonnegative CHECK (failed_attempts >= 0)
);
CREATE INDEX handoff_verifications_job_idx ON handoff_verifications(delivery_job_id, stage, created_at DESC);
CREATE INDEX handoff_verifications_token_hash_idx ON handoff_verifications(token_hash) WHERE token_hash IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 9. NOTIFICATIONS: in-app inbox; email/push delivery can be handled separately.
-- -----------------------------------------------------------------------------
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  channel notification_channel NOT NULL DEFAULT 'in_app',
  notification_type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_inbox_idx ON notifications(user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON notifications(user_id, created_at DESC) WHERE read_at IS NULL;

-- -----------------------------------------------------------------------------
-- 10. ADMIN AUDIT LOG: record sensitive moderation and administrative actions.
-- -----------------------------------------------------------------------------
CREATE TABLE admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_target_idx ON admin_audit_logs(target_type, target_id, created_at DESC);
CREATE INDEX admin_audit_actor_idx ON admin_audit_logs(actor_user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 11. PLATFORM REPORTS: user-submitted safety, listing, delivery or conduct issues.
-- -----------------------------------------------------------------------------
CREATE TABLE platform_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  reported_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  organization_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  donation_id uuid REFERENCES donations(id) ON DELETE SET NULL,
  delivery_job_id uuid REFERENCES delivery_jobs(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN (
    'food_safety', 'fraud', 'harassment', 'delivery_issue',
    'incorrect_listing', 'missing_food', 'other'
  )),
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  assigned_admin_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  resolution_note text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX platform_reports_status_idx ON platform_reports(status, created_at DESC);
CREATE INDEX platform_reports_reporter_idx ON platform_reports(reporter_user_id, created_at DESC);
CREATE TRIGGER platform_reports_set_updated_at
BEFORE UPDATE ON platform_reports FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- IMPACT VIEW: derive impact from delivered allocations, not client counters.
-- Quantity is grouped by unit because 10 kg cannot be meaningfully added to 10 boxes.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_monthly_NourishNetet_impact AS
SELECT
  date_trunc('month', dj.delivered_at) AS month,
  d.food_category,
  d.quantity_unit,
  count(DISTINCT d.id) AS donation_posts_represented,
  count(DISTINCT da.id) AS completed_allocations,
  sum(da.quantity_allocated) AS quantity_delivered,
  sum(
    CASE
      WHEN d.estimated_servings IS NOT NULL AND d.quantity_total > 0
      THEN round(d.estimated_servings::numeric * da.quantity_allocated / d.quantity_total)
      ELSE 0
    END
  )::bigint AS estimated_servings_delivered
FROM delivery_jobs dj
JOIN donation_allocations da ON da.id = dj.allocation_id
JOIN donations d ON d.id = da.donation_id
WHERE dj.status = 'delivered' AND dj.delivered_at IS NOT NULL
GROUP BY date_trunc('month', dj.delivered_at), d.food_category, d.quantity_unit;

-- Quick verification after applying:
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' ORDER BY table_name;
-- SELECT extname FROM pg_extension WHERE extname = 'postgis';
