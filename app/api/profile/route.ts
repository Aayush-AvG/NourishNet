
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import {
  appUsers,
  locations,
  organizations,
  organizationMemberships,
   profileCategory as profileCategoryEnum,
} from "@/drizzle/schema";

export const runtime = "nodejs";

type ProfileType = "individual" | "organization";

type LocationInput = {
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  district?: string;
  state: string;
  postalCode?: string;
  latitude: number | null;
  longitude: number | null;
  deliveryInstructions?: string;
};

type OrganizationInput = {
  name: string;
  organizationType: string;
  contactPhone: string;
  contactEmail?: string;
  websiteUrl?: string;
  description?: string;
  location: LocationInput;
};

const organizationTypes = [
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
] as const;

const editableMembershipRoles = [
  "owner",
  "admin",
  "manager",
] as const;

class ProfileInputError extends Error {}

function cleanString(value: unknown, maxLength = 200): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function normalizePhone(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;

  let phone = value.trim();

  if (!/^[+\d\s().-]+$/.test(phone)) {
    throw new ProfileInputError("Enter a valid contact number.");
  }

  phone = phone.replace(/[\s().-]/g, "");

  if (/^[6-9]\d{9}$/.test(phone)) {
    phone = `+91${phone}`;
  } else if (/^91[6-9]\d{9}$/.test(phone)) {
    phone = `+${phone}`;
  }

  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    throw new ProfileInputError(
      "Enter a valid mobile number, including the country code.",
    );
  }

  return phone;
}

function parseLocation(value: unknown): LocationInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const raw = value as Record<string, unknown>;

  const location: LocationInput = {
    addressLine1: cleanString(raw.addressLine1, 200),
    addressLine2: cleanString(raw.addressLine2, 200),
    landmark: cleanString(raw.landmark, 200),
    city: cleanString(raw.city, 100),
    district: cleanString(raw.district, 100),
    state: cleanString(raw.state, 100),
    postalCode: cleanString(raw.postalCode, 12),
    latitude:
      typeof raw.latitude === "number" ? raw.latitude : null,
    longitude:
      typeof raw.longitude === "number" ? raw.longitude : null,
    deliveryInstructions: cleanString(
      raw.deliveryInstructions,
      500,
    ),
  };

  const hasAddress = Boolean(
    location.addressLine1 ||
      location.addressLine2 ||
      location.landmark ||
      location.city ||
      location.district ||
      location.state ||
      location.postalCode ||
      location.latitude !== null ||
      location.longitude !== null,
  );

  if (!hasAddress) return null;

  if (
    !location.addressLine1 ||
    !location.city ||
    !location.state
  ) {
    throw new ProfileInputError(
      "Complete address line 1, city and state.",
    );
  }

  const hasLatitude = location.latitude !== null;
  const hasLongitude = location.longitude !== null;

  if (hasLatitude !== hasLongitude) {
    throw new ProfileInputError(
      "Select a complete map location.",
    );
  }

  if (
    hasLatitude &&
    (
      location.latitude! < -90 ||
      location.latitude! > 90 ||
      location.longitude! < -180 ||
      location.longitude! > 180
    )
  ) {
    throw new ProfileInputError(
      "The selected map coordinates are invalid.",
    );
  }

  return location;
}

function makeSlug(name: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);

  return `${base || "NourishNet-organization"}-${randomUUID().slice(0, 8)}`;
}

function isProfileType(value: unknown): value is ProfileType {
  return value === "individual" || value === "organization";
}

function isOrganizationType(value: string) {
  return (organizationTypes as readonly string[]).includes(value);
}

async function getActiveAccount(clerkUserId: string) {
  const [account] = await db
    .select({
      id: appUsers.id,
      firstName: appUsers.firstName,
      lastName: appUsers.lastName,
      displayName: appUsers.displayName,
      email: appUsers.email,
      emailVerified: appUsers.emailVerified,
      phone: appUsers.phone,
      avatarUrl: appUsers.avatarUrl,
      profileType: appUsers.profileType,
      profileCategory: appUsers.profileCategory,
bio: appUsers.bio,
      defaultLocationId: appUsers.defaultLocationId,
      role: appUsers.role,
    })
    .from(appUsers)
    .where(
      and(
        eq(appUsers.clerkUserId, clerkUserId),
        eq(appUsers.status, "active"),
        isNull(appUsers.deletedAt),
      ),
    )
    .limit(1);

  return account ?? null;
}

export async function GET() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 },
      );
    }

    const account = await getActiveAccount(userId);

    if (!account) {
      return NextResponse.json(
        { error: "Your active NourishNet profile was not found." },
        { status: 404 },
      );
    }

    let defaultLocation = null;

    if (account.defaultLocationId) {
      const [location] = await db
        .select({
          id: locations.id,
          addressLine1: locations.addressLine1,
          addressLine2: locations.addressLine2,
          landmark: locations.landmark,
          city: locations.city,
          district: locations.district,
          state: locations.state,
          postalCode: locations.postalCode,
          latitude: locations.latitude,
          longitude: locations.longitude,
          deliveryInstructions: locations.deliveryInstructions,
        })
        .from(locations)
        .where(eq(locations.id, account.defaultLocationId))
        .limit(1);

      defaultLocation = location ?? null;
    }

    const [membership] = await db
      .select({
        organizationId: organizationMemberships.organizationId,
        membershipRole: organizationMemberships.membershipRole,
      })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.userId, account.id),
          eq(organizationMemberships.isPrimary, true),
          eq(organizationMemberships.membershipStatus, "active"),
        ),
      )
      .limit(1);

    let organization = null;
    let organizationLocation = null;

    if (membership) {
      const [org] = await db
        .select({
          id: organizations.id,
          name: organizations.name,
          organizationType: organizations.organizationType,
          description: organizations.description,
          contactEmail: organizations.contactEmail,
          contactPhone: organizations.contactPhone,
          websiteUrl: organizations.websiteUrl,
          locationId: organizations.locationId,
          verificationStatus: organizations.verificationStatus,
          canDonate: organizations.canDonate,
          canReceive: organizations.canReceive,
        })
        .from(organizations)
        .where(eq(organizations.id, membership.organizationId))
        .limit(1);

      organization = org ?? null;

      if (org?.locationId) {
        const [orgLocation] = await db
          .select({
            id: locations.id,
            addressLine1: locations.addressLine1,
            addressLine2: locations.addressLine2,
            landmark: locations.landmark,
            city: locations.city,
            district: locations.district,
            state: locations.state,
            postalCode: locations.postalCode,
            latitude: locations.latitude,
            longitude: locations.longitude,
            deliveryInstructions: locations.deliveryInstructions,
          })
          .from(locations)
          .where(eq(locations.id, org.locationId))
          .limit(1);

        organizationLocation = orgLocation ?? null;
      }
    }

    const canEditOrganization =
      !membership ||
      (editableMembershipRoles as readonly string[]).includes(
        membership.membershipRole,
      );

    return NextResponse.json({
      profile: {
        ...account,
        defaultLocation,
        organization: organization
          ? {
              ...organization,
              location: organizationLocation,
            }
          : null,
        organizationMembershipRole:
          membership?.membershipRole ?? null,
        canEditOrganization,
      },
    });
  } catch (error) {
    console.error("Profile GET error:", error);

    return NextResponse.json(
      { error: "Unable to load your profile." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 },
      );
    }

    let body: Record<string, unknown>;

    try {
      const parsed: unknown = await request.json();

      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        throw new Error("Invalid body");
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request." },
        { status: 400 },
      );
    }
        const account = await getActiveAccount(userId);

          if (!account) {
      return NextResponse.json(
        { error: "Your active NourishNet profile was not found." },
        { status: 404 },
      );
    }

    const phone = normalizePhone(body.phone);

   const requestedProfileType =
  body.profileType === undefined
    ? account.profileType
    : body.profileType;

if (!isProfileType(requestedProfileType)) {
  throw new ProfileInputError("Invalid profile type.");
}

const requestedProfileCategory =
  cleanString(body.profileCategory, 50) || null;

const rawBio =
  typeof body.bio === "string" ? body.bio.trim() : "";

if (rawBio.length > 500) {
  throw new ProfileInputError(
    "Profile description must be 500 characters or fewer.",
  );
}

const requestedBio = rawBio || null;

const donorCategories = [
  "household_donor",
  "home_cook",
  "individual_donor",
  "community_donor",
] as const;

const recipientCategories = [
  "individual_family",
  "community_helper",
  "local_food_coordinator",
] as const;

const allowedCategories: readonly string[] =
  account.role === "food_donor"
    ? donorCategories
    : account.role === "food_recipient"
      ? recipientCategories
      : [];

if (
  requestedProfileType === "individual" &&
  requestedProfileCategory &&
  !allowedCategories.includes(requestedProfileCategory)
) {
  throw new ProfileInputError(
    "Invalid profile category for your account role.",
  );
}

const savedProfileCategory =
  requestedProfileType === "individual" &&
  requestedProfileCategory
    ? (requestedProfileCategory as (typeof profileCategoryEnum.enumValues)[number])
    : null;

const savedBio =
  requestedProfileType === "individual"
    ? requestedBio
    : null;

    const personalLocation = parseLocation(body.defaultLocation);

    const rawOrganization =
      body.organization &&
      typeof body.organization === "object" &&
      !Array.isArray(body.organization)
        ? (body.organization as Record<string, unknown>)
        : null;
        

  

    if (
      account.role === "volunteer" &&
      requestedProfileType !== "individual"
    ) {
      throw new ProfileInputError(
        "Volunteer accounts must use an individual profile.",
      );
    }

    if (
      requestedProfileType === "organization" &&
      account.role !== "food_donor" &&
      account.role !== "food_recipient"
    ) {
      throw new ProfileInputError(
        "Only donors and recipients can use organization profiles.",
      );
    }

    const result = await db.transaction(async (tx) => {
      // All location creation and organization changes happen
      // within this transaction.

      async function saveLocation(
        input: LocationInput,
        existingLocationId: string | null,
        contactName: string | null,
        contactPhone: string | null,
      ) {
        const geog =
          input.latitude !== null && input.longitude !== null
            ? sql`ST_SetSRID(
                ST_MakePoint(
                  ${input.longitude},
                  ${input.latitude}
                ),
                4326
              )::geography`
            : null;

        const values = {
          addressLine1: input.addressLine1,
          addressLine2: input.addressLine2 || null,
          landmark: input.landmark || null,
          city: input.city,
          district: input.district || null,
          state: input.state,
          postalCode: input.postalCode || null,
          countryCode: "IN",
          latitude: input.latitude,
          longitude: input.longitude,
          geog,
          contactName,
          contactPhone,
          deliveryInstructions:
            input.deliveryInstructions || null,
          createdByUserId: account.id,
        };

        if (existingLocationId) {
          const [updated] = await tx
            .update(locations)
            .set(values)
            .where(eq(locations.id, existingLocationId))
            .returning({ id: locations.id });

          if (!updated) {
            throw new ProfileInputError(
              "The saved address could not be found.",
            );
          }

          return updated.id;
        }

        const [created] = await tx
          .insert(locations)
          .values(values)
          .returning({ id: locations.id });

        return created.id;
      }

      let defaultLocationId = account.defaultLocationId;

      if (personalLocation) {
        defaultLocationId = await saveLocation(
          personalLocation,
          account.defaultLocationId,
          account.displayName,
          phone,
        );
      }

      const [currentMembership] = await tx
        .select({
          organizationId: organizationMemberships.organizationId,
          membershipRole: organizationMemberships.membershipRole,
        })
        .from(organizationMemberships)
        .where(
          and(
            eq(organizationMemberships.userId, account.id),
            eq(organizationMemberships.isPrimary, true),
            eq(organizationMemberships.membershipStatus, "active"),
          ),
        )
        .limit(1);

      let organizationId: string | null =
        currentMembership?.organizationId ?? null;

      if (requestedProfileType === "organization") {
        if (rawOrganization) {
          const name = cleanString(rawOrganization.name, 150);
          const type = cleanString(
            rawOrganization.organizationType,
            50,
          );

          const organizationPhone = normalizePhone(
            rawOrganization.contactPhone,
          );

          const contactEmail = cleanString(
            rawOrganization.contactEmail,
            200,
          ).toLowerCase();

          const websiteUrl = cleanString(
            rawOrganization.websiteUrl,
            300,
          );

          const description = cleanString(
            rawOrganization.description,
            700,
          );

          const organizationLocation = parseLocation(
            rawOrganization.location,
          );

          if (!name) {
            throw new ProfileInputError(
              "Enter your organization name.",
            );
          }

          if (!isOrganizationType(type)) {
            throw new ProfileInputError(
              "Select a valid organization type.",
            );
          }

          if (!organizationPhone) {
            throw new ProfileInputError(
              "Enter your organization's contact number.",
            );
          }

          if (!organizationLocation) {
            throw new ProfileInputError(
              "Complete your organization's address.",
            );
          }

          if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
            throw new ProfileInputError(
              "Enter a valid organization email address.",
            );
          }

          if (websiteUrl) {
            try {
              const parsedUrl = new URL(websiteUrl);
              if (!["http:", "https:"].includes(parsedUrl.protocol)) {
                throw new Error("Invalid protocol");
              }
            } catch {
              throw new ProfileInputError(
                "Enter a valid organization website URL.",
              );
            }
          }

          if (currentMembership) {
            if (
              !(editableMembershipRoles as readonly string[]).includes(
                currentMembership.membershipRole,
              )
            ) {
              throw new ProfileInputError(
                "Only an organization owner, admin or manager can edit organization details.",
              );
            }

            const [existingOrg] = await tx
              .select({
                locationId: organizations.locationId,
              })
              .from(organizations)
              .where(
                eq(
                  organizations.id,
                  currentMembership.organizationId,
                ),
              )
              .limit(1);

            if (!existingOrg) {
              throw new ProfileInputError(
                "Your linked organization could not be found.",
              );
            }

            const organizationLocationId = await saveLocation(
              organizationLocation,
              existingOrg.locationId,
              name,
              organizationPhone,
            );

            await tx
              .update(organizations)
              .set({
                name,
                organizationType: type as (typeof organizationTypes)[number],
                description: description || null,
                contactEmail: contactEmail || null,
                contactPhone: organizationPhone,
                websiteUrl: websiteUrl || null,
                locationId: organizationLocationId,
                canDonate: account.role === "food_donor",
                canReceive: account.role === "food_recipient",
                updatedAt: new Date().toISOString(),
              })
              .where(
                eq(
                  organizations.id,
                  currentMembership.organizationId,
                ),
              );
          } else {
            const organizationLocationId = await saveLocation(
              organizationLocation,
              null,
              name,
              organizationPhone,
            );

            const [createdOrg] = await tx
              .insert(organizations)
              .values({
                name,
                slug: makeSlug(name),
                organizationType:
                  type as typeof organizations.$inferInsert.organizationType,
                description: description || null,
                contactEmail: contactEmail || null,
                contactPhone: organizationPhone,
                websiteUrl: websiteUrl || null,
                locationId: organizationLocationId,
                canDonate: account.role === "food_donor",
                canReceive: account.role === "food_recipient",
                createdByUserId: account.id,
              })
              .returning({ id: organizations.id });

            organizationId = createdOrg.id;

            await tx
              .update(organizationMemberships)
              .set({ isPrimary: false })
              .where(eq(organizationMemberships.userId, account.id));

            await tx.insert(organizationMemberships).values({
              organizationId,
              userId: account.id,
              membershipRole: "owner",
              membershipStatus: "active",
              isPrimary: true,
            });
          }
        } else if (!currentMembership) {
          throw new ProfileInputError(
            "Complete your organization details before selecting an organization profile.",
          );
        }
      }

      const [updatedUser] = await tx
       .update(appUsers)
.set({
  phone,
  profileType: requestedProfileType,
  profileCategory: savedProfileCategory,
  bio: savedBio,
  defaultLocationId,
  updatedAt: new Date().toISOString(),
})
        .where(
          and(
            eq(appUsers.id, account.id),
            eq(appUsers.status, "active"),
            isNull(appUsers.deletedAt),
          ),
        )
        .returning({
          id: appUsers.id,
          phone: appUsers.phone,
          profileType: appUsers.profileType,
          defaultLocationId: appUsers.defaultLocationId,
          profileCategory: appUsers.profileCategory,
bio: appUsers.bio,
        });

      if (!updatedUser) {
        throw new ProfileInputError(
          "Your NourishNet profile could not be updated.",
        );
      }

      return {
        ...updatedUser,
        organizationId,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Your NourishNet profile has been saved.",
      profile: result,
    });
  } catch (error) {
    if (error instanceof ProfileInputError) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 },
      );
    }

    console.error("Profile PATCH error:", error);

    return NextResponse.json(
      { error: "Unable to save your profile." },
      { status: 500 },
    );
  }
}
