import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";

import { db } from "@/lib/db";

import {
  appUsers,
  donations,
  donationMedia,
  locations,
  organizations,
  organizationMemberships,
} from "@/drizzle/schema";

export const runtime = "nodejs";

const donationTypes = [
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

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type UploadedAsset = {
  publicId: string;
  secureUrl: string;
};

type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
};

function textValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function nullableText(value: unknown, maxLength = 2000) {
  const valueText = textValue(value);

  if (!valueText) return null;

  if (valueText.length > maxLength) {
    throw new Error("One of the text fields is too long.");
  }

  return valueText;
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

function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  return { cloudName, apiKey, apiSecret };
}

async function uploadToCloudinary(
  file: File,
  config: CloudinaryConfig,
  userId: string,
): Promise<UploadedAsset> {
  const form = new FormData();

  const publicId = `NourishNet/donations/${userId}/${randomUUID()}`;

  form.append("file", file, file.name);
  form.append("public_id", publicId);
  form.append("overwrite", "false");

  const credentials = Buffer.from(
    `${config.apiKey}:${config.apiSecret}`,
  ).toString("base64");

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(
      config.cloudName,
    )}/image/upload`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
      },
      body: form,
    },
  );

  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.public_id) {
    throw new Error(
      result?.error?.message ??
        "A food photograph could not be uploaded.",
    );
  }

return {
  publicId: result.public_id,
  secureUrl: result.secure_url,
};
}

async function deleteCloudinaryAsset(
  publicId: string,
  config: CloudinaryConfig,
) {
  const timestamp = Math.floor(Date.now() / 1000);

  const signature = createHash("sha1")
    .update(
      `public_id=${publicId}&timestamp=${timestamp}${config.apiSecret}`,
    )
    .digest("hex");

  const form = new FormData();

  form.append("public_id", publicId);
  form.append("timestamp", String(timestamp));
  form.append("api_key", config.apiKey);
  form.append("signature", signature);

  const credentials = Buffer.from(
    `${config.apiKey}:${config.apiSecret}`,
  ).toString("base64");

  await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(
      config.cloudName,
    )}/image/destroy`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
      },
      body: form,
    },
  );
}

function invalid(message: string, status = 400) {
  return NextResponse.json(
    { error: message },
    { status },
  );
}

export async function POST(request: Request) {
  const uploadedAssets: UploadedAsset[] = [];
  const cloudinaryConfig = getCloudinaryConfig();

  try {
    const { userId } = await auth();

    if (!userId) {
      return invalid(
        "Please sign in to publish a donation.",
        401,
      );
    }

    const formData = await request.formData();
    const rawData = formData.get("data");

    if (typeof rawData !== "string") {
      return invalid("Donation details are missing.");
    }

    let body: Record<string, unknown>;

    try {
      const parsed: unknown = JSON.parse(rawData);

      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        return invalid("Invalid donation details.");
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return invalid("Donation details contain invalid JSON.");
    }

    const files = formData
      .getAll("photos")
      .filter((entry): entry is File => entry instanceof File);

    if (files.length < 1) {
      return invalid(
        "At least one food photograph is required.",
      );
    }

  if (files.length > 3) {
  return invalid("You can upload a maximum of 3 photographs.");
}

const totalPhotoSize = files.reduce(
  (total, file) => total + file.size,
  0,
);

if (totalPhotoSize > 4 * 1024 * 1024) {
  return invalid("All photographs combined must be 4 MB or smaller.");
}

    const allowedMimeTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
    ]);

    for (const file of files) {
      if (!allowedMimeTypes.has(file.type)) {
        return invalid(
          "Only JPG, PNG and WebP photographs are accepted.",
        );
      }

      if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
        return invalid(
          "Each photograph must be larger than 0 bytes and no more than 5 MB.",
        );
      }
    }

    if (!cloudinaryConfig) {
      return invalid(
        "Photo storage is not configured. Add the Cloudinary server environment variables before publishing donations.",
        503,
      );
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
      return invalid(
        "Your NourishNet account is unavailable.",
        403,
      );
    }

    if (
      account.role !== "food_donor" &&
      account.role !== "admin"
    ) {
      return invalid(
        "Only donor accounts can publish food donations.",
        403,
      );
    }

    const title = textValue(body.title);

    if (!title || title.length > 120) {
      return invalid(
        "Enter a donation title of up to 120 characters.",
      );
    }

    const donationType = textValue(body.donationType);

    if (
      !donationTypes.includes(
        donationType as (typeof donationTypes)[number],
      )
    ) {
      return invalid("Select a valid donation type.");
    }

    const foodCategory = textValue(body.foodCategory);

    if (!foodCategory || foodCategory.length > 80) {
      return invalid("Select a valid food category.");
    }

    const description = nullableText(body.description, 2000);

    const quantityRaw = textValue(body.quantityTotal);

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

    const estimatedServingsRaw = textValue(
      body.estimatedServings,
    );

    let estimatedServings: number | null = null;

    if (estimatedServingsRaw) {
      const parsed = Number(estimatedServingsRaw);

      if (
        !Number.isSafeInteger(parsed) ||
        parsed < 0
      ) {
        return invalid(
          "Estimated servings must be a non-negative whole number.",
        );
      }

      estimatedServings = parsed;
    }

    const preparedAt = dateValue(body.preparedAt);
    const bestBeforeAt = dateValue(body.bestBeforeAt);
    const pickupStartsAt = dateValue(body.pickupStartsAt);
    const pickupDeadlineAt = dateValue(body.pickupDeadlineAt);

    if (!pickupDeadlineAt) {
      return invalid("A pickup deadline is required.");
    }

    if (pickupDeadlineAt.getTime() <= Date.now()) {
      return invalid("The pickup deadline must be in the future.");
    }

    if (
      preparedAt &&
      bestBeforeAt &&
      bestBeforeAt.getTime() < preparedAt.getTime()
    ) {
      return invalid(
        "The best-before time cannot be earlier than the preparation time.",
      );
    }

    if (
      pickupStartsAt &&
      pickupStartsAt.getTime() > pickupDeadlineAt.getTime()
    ) {
      return invalid(
        "Pickup must start before the pickup deadline.",
      );
    }

    if (
      bestBeforeAt &&
      pickupDeadlineAt.getTime() > bestBeforeAt.getTime()
    ) {
      return invalid(
        "The pickup deadline cannot be later than the best-before time.",
      );
    }

    if (body.foodSafetyConfirmed !== true) {
      return invalid(
        "Food safety confirmation is required before publishing.",
      );
    }

    const dietaryTags = tagValues(
      body.dietaryTags,
      dietaryOptions,
    );

    const allergenTags = tagValues(
      body.allergenTags,
      allergenOptions,
    );

    const requiresTemperatureControl =
      body.requiresTemperatureControl === true;

    const storageInstructions = nullableText(
      body.storageInstructions,
      1000,
    );

    const packagingNotes = nullableText(
      body.packagingNotes,
      1000,
    );

    // Verify the organization is an active donor account
    // and that the signed-in user is an active member.
    const organizationIdRaw = textValue(
      body.donorOrganizationId,
    );

    let donorOrganizationId: string | null = null;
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
            eq(organizations.canDonate, true),
          ),
        )
        .limit(1);

      if (!membership) {
        return invalid(
          "You are not an active member of an organization that can donate food.",
          403,
        );
      }

      donorOrganizationId = membership.organizationId;
      organizationLocationId = membership.locationId;
    }

    // Reuse a location only if it is the user's saved location
    // or the selected organization's saved location.
    const savedLocationIdRaw = textValue(
      body.savedLocationId,
    );

    let savedLocationId: string | null = null;

    if (savedLocationIdRaw) {
      if (!uuidPattern.test(savedLocationIdRaw)) {
        return invalid("Invalid saved pickup location.");
      }

      const allowedLocationIds = [
        account.defaultLocationId,
        organizationLocationId,
      ].filter((id): id is string => Boolean(id));

      if (!allowedLocationIds.includes(savedLocationIdRaw)) {
        return invalid(
          "You cannot use that saved pickup location.",
          403,
        );
      }

      savedLocationId = savedLocationIdRaw;
    }

    const locationInput =
      body.location &&
      typeof body.location === "object" &&
      !Array.isArray(body.location)
        ? (body.location as Record<string, unknown>)
        : {};

    const addressLine1 = textValue(
      locationInput.addressLine1,
    );
    const city = textValue(locationInput.city);
    const state = textValue(locationInput.state);

    const latitude =
      locationInput.latitude === null ||
      locationInput.latitude === undefined ||
      locationInput.latitude === ""
        ? null
        : Number(locationInput.latitude);

    const longitude =
      locationInput.longitude === null ||
      locationInput.longitude === undefined ||
      locationInput.longitude === ""
        ? null
        : Number(locationInput.longitude);

    if ((latitude === null) !== (longitude === null)) {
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
          "Enter a valid pickup address, city and state.",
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

    // Upload all images before publishing the database records.
    for (const file of files) {
      const asset = await uploadToCloudinary(
        file,
        cloudinaryConfig,
        account.id,
      );

      uploadedAssets.push(asset);
    }

    const donation = await db.transaction(async (tx) => {
      let pickupLocationId: string;

      if (savedLocationId) {
        pickupLocationId = savedLocationId;
      } else {
        const [newLocation] = await tx
          .insert(locations)
          .values({
            label:
              nullableText(locationInput.label, 100) ??
              "Food donation pickup",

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
          throw new Error("Failed to create pickup location.");
        }

        pickupLocationId = newLocation.id;
      }

      const [createdDonation] = await tx
        .insert(donations)
        .values({
          donorUserId: account.id,
          donorOrganizationId,
          pickupLocationId,

          title,
          description,
          donationType:
            donationType as (typeof donationTypes)[number],
          foodCategory,

          quantityTotal: quantityRaw,
          quantityAvailable: quantityRaw,
          quantityUnit,
          estimatedServings,

          preparedAt: preparedAt?.toISOString() ?? null,
          bestBeforeAt: bestBeforeAt?.toISOString() ?? null,
          pickupStartsAt: pickupStartsAt?.toISOString() ?? null,
          pickupDeadlineAt: pickupDeadlineAt.toISOString(),

          dietaryTags,
          allergenTags,

          requiresTemperatureControl,
          storageInstructions,
          packagingNotes,

          foodSafetyConfirmed: true,
          status: "published",
          publishedAt: new Date().toISOString(),
        })
        .returning({
          id: donations.id,
        });

      if (!createdDonation) {
        throw new Error("Failed to create donation.");
      }

      await tx.insert(donationMedia).values(
        uploadedAssets.map((asset, index) => ({
          donationId: createdDonation.id,
          storageProvider: "cloudinary",
          storageKey: asset.secureUrl,
          altText: `Food donation photograph ${index + 1}`,
          sortOrder: index,
        })),
      );

      return createdDonation;
    });

    return NextResponse.json(
      {
        ok: true,
        donation: {
          id: donation.id,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Donation creation failed:", error);

    // Avoid leaving uploaded images behind if the database
    // transaction fails after the upload succeeds.
    if (cloudinaryConfig && uploadedAssets.length > 0) {
      await Promise.allSettled(
        uploadedAssets.map((asset) =>
          deleteCloudinaryAsset(
            asset.publicId,
            cloudinaryConfig,
          ),
        ),
      );
    }

    const message =
      error instanceof Error ? error.message : "";

    return NextResponse.json(
      {
        error:
          message ||
          "Something went wrong while publishing the donation. Please try again.",
      },
      { status: 500 },
    );
  }
}