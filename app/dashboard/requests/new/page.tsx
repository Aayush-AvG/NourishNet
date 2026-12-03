
import { auth } from "@clerk/nextjs/server";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/lib/db";
import {
  appUsers,
  locations,
  organizations,
  organizationMemberships,
} from "@/drizzle/schema";

import DashboardShell, {
  type DashboardProfile,
} from "@/components/dashboard/dashboard-shell";

import FoodRequestForm, {
  type FoodRequestFormInitialData,
  type FoodRequestLocation,
} from "@/components/dashboard/food-request-form";

function unavailableMessage(message: string) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f8f9f4] px-5">
      <div className="w-full max-w-md rounded-2xl border border-[#e6ebdf] bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-[#284b34]">
          NourishNet
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#788579]">
          {message}
        </p>
      </div>
    </main>
  );
}

export default async function NewFoodRequestPage() {
  const { userId } = await auth();

  if (!userId) {
    redirect("/auth");
  }

  const [account] = await db
    .select({
      id: appUsers.id,
      firstName: appUsers.firstName,
      lastName: appUsers.lastName,
      displayName: appUsers.displayName,
      email: appUsers.email,
      phone: appUsers.phone,
      avatarUrl: appUsers.avatarUrl,
      emailVerified: appUsers.emailVerified,
      role: appUsers.role,
      status: appUsers.status,
      profileType: appUsers.profileType,
      defaultLocationId: appUsers.defaultLocationId,
      createdAt: appUsers.createdAt,
      onboardingCompletedAt: appUsers.onboardingCompletedAt,
    })
    .from(appUsers)
    .where(
      and(
        eq(appUsers.clerkUserId, userId),
        isNull(appUsers.deletedAt),
      ),
    )
    .limit(1);

  if (!account) {
    redirect("/");
  }

  if (account.status !== "active") {
    return unavailableMessage(
      "Your NourishNet account is currently not active. Please contact support.",
    );
  }

  const fullName = [
    account.firstName,
    account.lastName,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(" ");

  const displayName =
    account.displayName?.trim() ||
    fullName ||
    account.email?.split("@")[0] ||
    "NourishNet member";

  const profile: DashboardProfile = {
    id: account.id,
    displayName,
    firstName: account.firstName,
    lastName: account.lastName,
    email: account.email,
    phone: account.phone,
    avatarUrl: account.avatarUrl,
    emailVerified: account.emailVerified,
    role: account.role,
    createdAt: account.createdAt,
    onboardingCompletedAt: account.onboardingCompletedAt,
  };

  if (
    account.role !== "food_recipient" &&
    account.role !== "admin"
  ) {
    return (
      <DashboardShell profile={profile}>
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#e6ebdf] bg-white p-8">
          <h1 className="text-xl font-bold text-[#284b34]">
            Food requests are for recipients
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#788579]">
            This feature is available to food recipient accounts.
            Your current account role does not have permission to
            publish food requests.
          </p>
        </div>
      </DashboardShell>
    );
  }

  const [personalLocationRow] = account.defaultLocationId
    ? await db
        .select({
          id: locations.id,
          label: locations.label,
          addressLine1: locations.addressLine1,
          addressLine2: locations.addressLine2,
          landmark: locations.landmark,
          city: locations.city,
          district: locations.district,
          state: locations.state,
          postalCode: locations.postalCode,
          latitude: locations.latitude,
          longitude: locations.longitude,
          contactName: locations.contactName,
          contactPhone: locations.contactPhone,
          deliveryInstructions: locations.deliveryInstructions,
        })
        .from(locations)
        .where(eq(locations.id, account.defaultLocationId))
        .limit(1)
    : [];

  const personalLocation: FoodRequestLocation | null =
    personalLocationRow
      ? {
          ...personalLocationRow,
          countryCode: "IN",
        }
      : null;

  const organizationRows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      membershipRole: organizationMemberships.membershipRole,
      isPrimary: organizationMemberships.isPrimary,

      locationId: locations.id,
      locationLabel: locations.label,
      addressLine1: locations.addressLine1,
      addressLine2: locations.addressLine2,
      landmark: locations.landmark,
      city: locations.city,
      district: locations.district,
      state: locations.state,
      postalCode: locations.postalCode,
      latitude: locations.latitude,
      longitude: locations.longitude,
      contactName: locations.contactName,
      contactPhone: locations.contactPhone,
      deliveryInstructions: locations.deliveryInstructions,
    })
    .from(organizationMemberships)
    .innerJoin(
      organizations,
      eq(
        organizationMemberships.organizationId,
        organizations.id,
      ),
    )
    .leftJoin(
      locations,
      eq(organizations.locationId, locations.id),
    )
    .where(
      and(
        eq(organizationMemberships.userId, account.id),
        eq(organizationMemberships.membershipStatus, "active"),
        eq(organizations.canReceive, true),
      ),
    )
    .orderBy(
      desc(organizationMemberships.isPrimary),
      asc(organizations.name),
    );

  const organizationsForForm =
    organizationRows.map((organization) => ({
      id: organization.id,
      name: organization.name,
      membershipRole: organization.membershipRole,
      isPrimary: organization.isPrimary,

      location: organization.locationId
        ? {
            id: organization.locationId,
            label: organization.locationLabel,
            addressLine1: organization.addressLine1 ?? "",
            addressLine2: organization.addressLine2,
            landmark: organization.landmark,
            city: organization.city ?? "",
            district: organization.district,
            state: organization.state ?? "",
            postalCode: organization.postalCode,
            latitude: organization.latitude,
            longitude: organization.longitude,
            contactName: organization.contactName,
            contactPhone: organization.contactPhone,
            deliveryInstructions:
              organization.deliveryInstructions,
            countryCode: "IN",
          }
        : null,
    }));

  const initialData: FoodRequestFormInitialData = {
    profileType: account.profileType,
    displayName,
    phone: account.phone,
    personalLocation,
    organizations: organizationsForForm,
  };

  return (
    <DashboardShell profile={profile}>
      <FoodRequestForm initialData={initialData} />
    </DashboardShell>
  );
}
