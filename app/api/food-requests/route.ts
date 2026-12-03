
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  foodRequests,
  locations,
  organizations,
  organizationMemberships,
} from "@/drizzle/schema";

export const runtime = "nodejs";

const requestPurposes = [
  "community_feeding",
  "celebration",
  "daily_meal_support",
  "emergency_assistance",
  "school_community_event",
  "household_support",
  "other",
] as const;

const quantityUnits = [
  "portion",
  "kg",
  "g",
  "litre",
  "ml",
  "box",
  "pack",
  "item",
  "tray",
] as const;

const dietaryOptions = new Set([
  "vegetarian",
  "vegan",
  "jain",
  "halal",
  "gluten_free",
  "dairy_free",
  "no_onion_garlic",
]);

const allergenOptions = new Set([
  "peanuts",
  "tree_nuts",
  "milk",
  "eggs",
  "wheat_gluten",
  "soy",
  "sesame",
  "fish",
  "shellfish",
]);

const eventPurposes = new Set([
  "celebration",
  "school_community_event",
]);

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function textValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function nullableText(value: unknown, maxLength = 2000) {
  const valueText = textValue(value);

  if (!valueText) return null;

  return valueText.length <= maxLength
    ? valueText
    : null;
}

function dateValue(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const parsed = new Date(value);

  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function tagValues(value: unknown, allowed: Set<string>) {
  if (!Array.isArray(value)) return [];

  return Array.from(
    new Set(
      value.filter(
        (item): item is string =>
          typeof item === "string" &&
          allowed.has(item),
      ),
    ),
  );
}

function invalid(message: string, status = 400) {
  return NextResponse.json(
    { error: message },
    { status },
  );
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return invalid("Please sign in to create a food request.", 401);
    }

    const body = await request.json().catch(() => null);

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return invalid("Invalid request data.");
    }

    const [account] = await db
      .select({
        id: appUsers.id,
        role: appUsers.role,
        status: appUsers.status,
        defaultLocationId: appUsers.defaultLocationId,
      })
      .from(appUsers)
      .where(
        and(
          eq(appUsers.clerkUserId, userId),
          isNull(appUsers.deletedAt),
        ),
      )
      .limit(1);

    if (!account || account.status !== "active") {
      return invalid("Your NourishNet account is unavailable.", 403);
    }

    if (
      account.role !== "food_recipient" &&
      account.role !== "admin"
    ) {
      return invalid(
        "Only food recipient accounts can publish requests.",
        403,
      );
    }

    const title = textValue(body.title);
    const description = nullableText(body.description, 2000);
    const requestPurpose = textValue(body.requestPurpose);

    if (!title || title.length > 120) {
      return invalid("Enter a request title of up to 120 characters.");
    }

    if (
      !requestPurposes.includes(
        requestPurpose as (typeof requestPurposes)[number],
      )
    ) {
      return invalid("Select a valid request purpose.");
    }

    const isEventPurpose = eventPurposes.has(requestPurpose);

    const eventName = isEventPurpose
      ? textValue(body.eventName)
      : "";

    const eventDate = isEventPurpose
      ? dateValue(body.eventDate)
      : null;

    if (isEventPurpose && (!eventName || !eventDate)) {
      return invalid(
        "Event requests must include an event name and event date.",
      );
    }

    if (eventName.length > 160) {
      return invalid("The event name is too long.");
    }

    const neededBy = dateValue(body.neededBy);

    if (!neededBy || neededBy.getTime() <= Date.now()) {
      return invalid(
        "Select a required date and time in the future.",
      );
    }

    const quantityRaw = textValue(body.quantityRequested);

    if (
      !/^\d{1,9}(?:\.\d{1,3})?$/.test(quantityRaw) ||
      Number(quantityRaw) <= 0
    ) {
      return invalid(
        "Enter a quantity greater than zero with up to three decimal places.",
      );
    }

    const quantityUnit = textValue(body.quantityUnit);

    if (
      !quantityUnits.includes(
        quantityUnit as (typeof quantityUnits)[number],
      )
    ) {
      return invalid("Select a valid quantity unit.");
    }

    const peopleRaw = textValue(body.peopleToFeed);
    let peopleToFeed: number | null = null;

    if (peopleRaw) {
      const parsedPeople = Number(peopleRaw);

      if (
        !Number.isSafeInteger(parsedPeople) ||
        parsedPeople < 1
      ) {
        return invalid(
          "The number of people to feed must be a positive whole number.",
        );
      }

      peopleToFeed = parsedPeople;
    }

    const foodCategory =
      nullableText(body.foodCategory, 80);

    const dietaryTags = tagValues(
      body.dietaryTags,
      dietaryOptions,
    );

    const allergenTags = tagValues(
      body.allergenTags,
      allergenOptions,
    );

    const notes = nullableText(body.notes, 2000);

    // Derive urgency from the required date.
    // The requester never chooses urgency manually.
    const difference =
      neededBy.getTime() - Date.now();

    const fiveDays = 5 * 24 * 60 * 60 * 1000;
    const tenDays = 10 * 24 * 60 * 60 * 1000;

    const urgency =
      difference < fiveDays
        ? "urgent"
        : difference < tenDays
          ? "high"
          : "normal";

    // Verify the selected organization, if any.
    const organizationIdRaw = textValue(
      body.receiverOrganizationId,
    );

    let receiverOrganizationId: string | null = null;
    let organizationLocationId: string | null = null;

    if (organizationIdRaw) {
      if (!uuidPattern.test(organizationIdRaw)) {
        return invalid("Invalid organization selection.");
      }

      const [membership] = await db
        .select({
          organizationId: organizations.id,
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
            eq(
              organizationMemberships.userId,
              account.id,
            ),
            eq(
              organizationMemberships.organizationId,
              organizationIdRaw,
            ),
            eq(
              organizationMemberships.membershipStatus,
              "active",
            ),
            eq(organizations.canReceive, true),
          ),
        )
        .limit(1);

      if (!membership) {
        return invalid(
          "You are not an active member of an organization that can receive food.",
          403,
        );
      }

      receiverOrganizationId = membership.organizationId;
      organizationLocationId = membership.locationId;
    }

    // Reuse a profile location only when it belongs
    // to this user or the selected organization.
    const savedLocationIdRaw = textValue(
      body.savedLocationId,
    );

    let savedLocationId: string | null = null;

    if (savedLocationIdRaw) {
      if (!uuidPattern.test(savedLocationIdRaw)) {
        return invalid("Invalid saved delivery location.");
      }

      const allowedLocationIds = [
        account.defaultLocationId,
        organizationLocationId,
      ].filter((id): id is string => Boolean(id));

      if (!allowedLocationIds.includes(savedLocationIdRaw)) {
        return invalid(
          "You cannot use that saved delivery location.",
          403,
        );
      }

      savedLocationId = savedLocationIdRaw;
    }

    // Validate the request-specific address if a new
    // location needs to be created.
    const locationInput =
      body.location &&
      typeof body.location === "object" &&
      !Array.isArray(body.location)
        ? body.location
        : {};

    const addressLine1 = textValue(
      locationInput.addressLine1,
    );

    const city = textValue(locationInput.city);
    const state = textValue(locationInput.state);

    let latitude: number | null = null;
    let longitude: number | null = null;

    if (locationInput.latitude !== null &&
        locationInput.latitude !== undefined) {
      latitude = Number(locationInput.latitude);
    }

    if (locationInput.longitude !== null &&
        locationInput.longitude !== undefined) {
      longitude = Number(locationInput.longitude);
    }

    const hasLatitude = latitude !== null;
    const hasLongitude = longitude !== null;

    if (hasLatitude !== hasLongitude) {
      return invalid(
        "Both map coordinates must be supplied together.",
      );
    }

    if (
      (latitude !== null &&
        (!Number.isFinite(latitude) ||
          latitude < -90 ||
          latitude > 90)) ||
      (longitude !== null &&
        (!Number.isFinite(longitude) ||
          longitude < -180 ||
          longitude > 180))
    ) {
      return invalid("The map coordinates are invalid.");
    }

    if (!savedLocationId) {
      if (
        !addressLine1 ||
        addressLine1.length > 200 ||
        !city ||
        city.length > 120 ||
        !state ||
        state.length > 120
      ) {
        return invalid(
          "Enter a valid address, city and state for delivery.",
        );
      }
    }

    const addressLine2 = nullableText(
      locationInput.addressLine2,
      200,
    );
    const landmark = nullableText(
      locationInput.landmark,
      200,
    );
    const district = nullableText(
      locationInput.district,
      120,
    );
    const postalCode = nullableText(
      locationInput.postalCode,
      20,
    );
    const contactName = nullableText(
      locationInput.contactName,
      120,
    );
    const contactPhone = nullableText(
      locationInput.contactPhone,
      30,
    );
    const deliveryInstructions = nullableText(
      locationInput.deliveryInstructions,
      1000,
    );

    // Save the address and request together.
    const createdRequest = await db.transaction(async (tx) => {
      let deliveryLocationId: string;

      if (savedLocationId) {
        deliveryLocationId = savedLocationId;
      } else {
        const [newLocation] = await tx
          .insert(locations)
          .values({
            label: nullableText(locationInput.label, 100)
              ?? "Food request delivery",

            addressLine1,
            addressLine2,
            landmark,
            city,
            district,
            state,
            postalCode,
            countryCode: "IN",

            latitude,
            longitude,

            geog:
              latitude !== null && longitude !== null
                ? sql`ST_SetSRID(
                    ST_MakePoint(${longitude}, ${latitude}),
                    4326
                  )::geography`
                : null,

            contactName,
            contactPhone,
            deliveryInstructions,
            createdByUserId: account.id,
          })
          .returning({
            id: locations.id,
          });

        if (!newLocation) {
          throw new Error("Failed to create delivery location.");
        }

        deliveryLocationId = newLocation.id;
      }

      const [created] = await tx
        .insert(foodRequests)
        .values({
          receiverUserId: account.id,
          receiverOrganizationId,

          deliveryLocationId,

          title,
          description,
          requestPurpose:
            requestPurpose as (typeof requestPurposes)[number],

          eventName: isEventPurpose ? eventName : null,
          eventDate: eventDate?.toISOString() ?? null,

          foodCategory,

          quantityRequested: quantityRaw,
          quantityRemaining: quantityRaw,
          quantityUnit,

          peopleToFeed,

          dietaryTags,
          allergenTags,

          urgency,
          neededBy: neededBy.toISOString(),

          notes,

          // status defaults to open in the database.
        })
        .returning({
          id: foodRequests.id,
        });

      if (!created) {
        throw new Error("Failed to create food request.");
      }

      return created;
    });

    return NextResponse.json(
      {
        ok: true,
        request: {
          id: createdRequest.id,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error(
      "Food request creation failed:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Something went wrong while saving your request. Please try again.",
      },
      { status: 500 },
    );
  }
}
