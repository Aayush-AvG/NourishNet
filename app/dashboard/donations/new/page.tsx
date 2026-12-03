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

import FoodDonationForm, {
  type DonationFormInitialData,
  type DonationLocation,
} from "@/components/dashboard/food-donation-form";

export default async function NewFoodDonationPage() {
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
      profileType: appUsers.profileType,
      avatarUrl: appUsers.avatarUrl,
      emailVerified: appUsers.emailVerified,
      role: appUsers.role,
      status: appUsers.status,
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

  if (account.status !== "active") {
    return (
      <DashboardShell profile={profile}>
        <div className="rounded-2xl border border-[#e6ebdf] bg-white p-8">
          <h1 className="text-xl font-bold text-[#284b34]">
            Account unavailable
          </h1>
          <p className="mt-3 text-sm text-[#788579]">
            Your NourishNet account is not active.
          </p>
        </div>
      </DashboardShell>
    );
  }

  if (
    account.role !== "food_donor" &&
    account.role !== "admin"
  ) {
    return (
      <DashboardShell profile={profile}>
        <div className="rounded-2xl border border-[#e6ebdf] bg-white p-8">
          <h1 className="text-xl font-bold text-[#284b34]">
            Donations are for donor accounts
          </h1>
          <p className="mt-3 text-sm text-[#788579]">
            Your current account role cannot publish food donations.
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

  const personalLocation: DonationLocation | null =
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
        eq(organizations.canDonate, true),
      ),
    )
    .orderBy(
      desc(organizationMemberships.isPrimary),
      asc(organizations.name),
    );

  const initialData: DonationFormInitialData = {
    displayName,
    phone: account.phone,
    profileType: account.profileType,
    personalLocation,
    organizations: organizationRows.map((organization) => ({
      id: organization.id,
      name: organization.name,
      isPrimary: organization.isPrimary,
      location: organization.locationId
        ? {
            id: organization.locationId,
            label: organization.locationLabel,
            addressLine1: organization.addressLine1 ?? "",
            addressLine2: organization.addressLine2,
            landmark: organization.landmark,
            city: organization.city ?? "",
            profileType: account.profileType,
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
    })),
  };

  return (
    <DashboardShell profile={profile}>
      <FoodDonationForm initialData={initialData} />
    </DashboardShell>
  );
}