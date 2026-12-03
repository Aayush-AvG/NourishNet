
import "server-only";

import {
  and,
  asc,
  eq,
  gt,
  gte,
  inArray,
  notExists,
  sql,
} from "drizzle-orm";

import { alias } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";

import {
  appUsers,
  donations,
  donationAllocations,
   foodRequestAcceptances,
  foodRequestDismissals,
  foodRequests,
  locations,
  organizationMemberships,
  organizations,
} from "@/drizzle/schema";

import type {
  CommunityRequestItem,
  DonorDonationOption,
} from "./community-request-types";

type Coordinates = {
  latitude: number;
  longitude: number;
};

async function getDonorCoordinates(
  userId: string,
): Promise<Coordinates | null> {
  const [account] = await db
    .select({
      profileType: appUsers.profileType,
      defaultLocationId: appUsers.defaultLocationId,
    })
    .from(appUsers)
    .where(eq(appUsers.id, userId))
    .limit(1);

  if (!account) return null;

  let locationId: string | null = null;

  // Organization profiles use their primary organization's
  // location first. Individual profiles use their own location.
  if (account.profileType === "organization") {
    const [primaryOrganization] = await db
      .select({
        locationId: organizations.locationId,
      })
      .from(organizationMemberships)
      .innerJoin(
        organizations,
        eq(
          organizationMemberships.organizationId,
          organizations.id,
        ),
      )
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.membershipStatus, "active"),
          eq(organizationMemberships.isPrimary, true),
          eq(organizations.canDonate, true),
        ),
      )
      .limit(1);

    locationId = primaryOrganization?.locationId ?? null;
  }

  locationId ??= account.defaultLocationId;

  if (!locationId) return null;

  const [location] = await db
    .select({
      latitude: locations.latitude,
      longitude: locations.longitude,
    })
    .from(locations)
    .where(eq(locations.id, locationId))
    .limit(1);

  if (
    location?.latitude == null ||
    location.longitude == null
  ) {
    return null;
  }

  return {
    latitude: location.latitude,
    longitude: location.longitude,
  };
}

async function getDonationOptions(
  userId: string,
): Promise<DonorDonationOption[]> {
  const now = new Date().toISOString();

  return db
    .select({
      id: donations.id,
      title: donations.title,
      quantityAvailable: donations.quantityAvailable,
      quantityUnit: donations.quantityUnit,
      foodCategory: donations.foodCategory,
      pickupDeadlineAt: donations.pickupDeadlineAt,
    })
    .from(donations)
    .where(
      and(
        eq(donations.donorUserId, userId),
        inArray(donations.status, [
          "published",
          "partially_allocated",
        ]),
        gt(donations.quantityAvailable, "0"),
        gte(donations.pickupDeadlineAt, now),
      ),
    )
    .orderBy(asc(donations.pickupDeadlineAt))
    .limit(50);
}

export async function getDonorCommunityData(
  userId: string,
  requestedLimit = 5,
): Promise<{
  requests: CommunityRequestItem[];
  donationOptions: DonorDonationOption[];
  hasOrigin: boolean;
}> {
  const limit = Math.max(1, Math.min(requestedLimit, 200));

  const [origin, donationOptions] = await Promise.all([
    getDonorCoordinates(userId),
    getDonationOptions(userId),
  ]);

  const requestLocation = alias(
    locations,
    "community_request_delivery_location",
  );

  const requestOrganization = alias(
    organizations,
    "community_request_receiver_organization",
  );

  const requestReceiver = alias(
    appUsers,
    "community_request_receiver_user",
  );

  const distanceKm = origin
    ? sql<number | null>`
        CASE
          WHEN ${requestLocation.latitude} IS NOT NULL
            AND ${requestLocation.longitude} IS NOT NULL
          THEN ST_Distance(
            ST_SetSRID(
              ST_MakePoint(
                ${requestLocation.longitude},
                ${requestLocation.latitude}
              ),
              4326
            )::geography,
            ST_SetSRID(
              ST_MakePoint(
                ${origin.longitude},
                ${origin.latitude}
              ),
              4326
            )::geography
          ) / 1000.0
          ELSE NULL
        END
      `
    : sql<number | null>`NULL`;
  // A request accepted by any donor must disappear from
  // every donor's available Community Requests list.
  const activelyAccepted = db
    .select({
      id: foodRequestAcceptances.id,
    })
    .from(foodRequestAcceptances)
    .where(
      and(
        eq(
          foodRequestAcceptances.foodRequestId,
          foodRequests.id,
        ),
        eq(foodRequestAcceptances.status, "accepted"),
      ),
    );
  // Requests already dismissed by this donor are hidden only for them.
  const dismissedByDonor = db
    .select({
      id: foodRequestDismissals.id,
    })
    .from(foodRequestDismissals)
    .where(
      and(
        eq(
          foodRequestDismissals.foodRequestId,
          foodRequests.id,
        ),
        eq(foodRequestDismissals.donorUserId, userId),
      ),
    );

  // A request with an active offer from this donor should not
  // keep appearing as a fresh opportunity.
  const alreadyOfferedByDonor = db
    .select({
      id: donationAllocations.id,
    })
    .from(donationAllocations)
    .innerJoin(
      donations,
      eq(
        donationAllocations.donationId,
        donations.id,
      ),
    )
    .where(
      and(
        eq(
          donationAllocations.foodRequestId,
          foodRequests.id,
        ),
        eq(donations.donorUserId, userId),
        inArray(donationAllocations.status, [
          "requested",
          "accepted",
          "ready_for_pickup",
          "in_transit",
        ]),
      ),
    );

  const query = db
    .select({
      id: foodRequests.id,

      organizationName: requestOrganization.name,

      requesterName: sql<string>`
        COALESCE(
          NULLIF(${requestReceiver.displayName}, ''),
          NULLIF(
            concat_ws(
              ' ',
              ${requestReceiver.firstName},
              ${requestReceiver.lastName}
            ),
            ''
          ),
          'Community member'
        )
      `,

      title: foodRequests.title,
      description: foodRequests.description,
      requestPurpose: foodRequests.requestPurpose,
      eventName: foodRequests.eventName,
      eventDate: foodRequests.eventDate,
      foodCategory: foodRequests.foodCategory,

      quantityRemaining: foodRequests.quantityRemaining,
      quantityUnit: foodRequests.quantityUnit,
      peopleToFeed: foodRequests.peopleToFeed,

      dietaryTags: foodRequests.dietaryTags,
      allergenTags: foodRequests.allergenTags,

      urgency: foodRequests.urgency,
      neededBy: foodRequests.neededBy,
      notes: foodRequests.notes,

      city: requestLocation.city,
      district: requestLocation.district,
      state: requestLocation.state,
      landmark: requestLocation.landmark,

      distanceKm,
    })
    .from(foodRequests)
    .innerJoin(
      requestLocation,
      eq(
        foodRequests.deliveryLocationId,
        requestLocation.id,
      ),
    )
    .leftJoin(
      requestOrganization,
      eq(
        foodRequests.receiverOrganizationId,
        requestOrganization.id,
      ),
    )
    .innerJoin(
      requestReceiver,
      eq(
        foodRequests.receiverUserId,
        requestReceiver.id,
      ),
    )
    .where(
      and(
        inArray(foodRequests.status, [
          "open",
          "partially_fulfilled",
        ]),
        gte(foodRequests.neededBy, new Date().toISOString()),
        notExists(activelyAccepted),
        notExists(dismissedByDonor),
        notExists(alreadyOfferedByDonor),
      ),
    );

  const rows = origin
    ? await query
        .orderBy(
          sql`${distanceKm} ASC NULLS LAST`,
          asc(foodRequests.neededBy),
        )
        .limit(limit)
    : await query
        .orderBy(asc(foodRequests.neededBy))
        .limit(limit);

  const requests: CommunityRequestItem[] = rows.map((row) => ({
    ...row,
    distanceKm:
      row.distanceKm == null
        ? null
        : Number(row.distanceKm),
    dietaryTags: row.dietaryTags ?? [],
    allergenTags: row.allergenTags ?? [],
  }));

  return {
    requests,
    donationOptions,
    hasOrigin: origin !== null,
  };
}

