import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";

import { db } from "@/lib/db";

import {
  appUsers,
  deliveryJobs,
  donationAllocations,
  donations,
  locations,
  organizations,
} from "@/drizzle/schema";

import VolunteerMissionClient, {
  type VolunteerMissionData,
} from "@/components/dashboard/volunteer-mission-client";

export const runtime = "nodejs";

function displayName(user: {
  displayName: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
} | undefined, fallback: string) {
  if (!user) return fallback;

  const fullName = [
    user.firstName,
    user.lastName,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(" ");

  return (
    user.displayName?.trim() ||
    fullName ||
    user.email ||
    fallback
  );
}

function formatAddress(location: {
  label: string | null;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  district: string | null;
  state: string;
  postalCode: string | null;
  countryCode: string;
}) {
  return [
    location.label,
    location.addressLine1,
    location.addressLine2,
    location.landmark,
    location.city,
    location.district,
    location.state,
    location.postalCode,
    location.countryCode === "IN"
      ? "India"
      : location.countryCode,
  ]
    .filter(Boolean)
    .join(", ");
}

export default async function VolunteerDeliveryPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  /* ======================================================
     AUTHENTICATION
  ====================================================== */

  const { userId } = await auth();

  if (!userId) {
    redirect("/auth");
  }

  const { jobId } = await params;

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(jobId)) {
    notFound();
  }

  const [account] = await db
    .select({
      id: appUsers.id,
      role: appUsers.role,
      status: appUsers.status,
    })
    .from(appUsers)
    .where(
      and(
        eq(appUsers.clerkUserId, userId),
        isNull(appUsers.deletedAt),
      ),
    )
    .limit(1);

  if (
    !account ||
    account.status !== "active" ||
    account.role !== "volunteer"
  ) {
    redirect("/dashboard");
  }

  /* ======================================================
     VERIFY ASSIGNED JOB
  ====================================================== */

  const [job] = await db
    .select({
      id: deliveryJobs.id,
      allocationId: deliveryJobs.allocationId,
      volunteerUserId: deliveryJobs.volunteerUserId,
      status: deliveryJobs.status,
      scheduledPickupAt: deliveryJobs.scheduledPickupAt,
      assignedAt: deliveryJobs.assignedAt,
      acceptedAt: deliveryJobs.acceptedAt,
      pickedUpAt: deliveryJobs.pickedUpAt,
      deliveredAt: deliveryJobs.deliveredAt,
      pickupLocationId: deliveryJobs.pickupLocationId,
      dropoffLocationId: deliveryJobs.dropoffLocationId,
    })
    .from(deliveryJobs)
    .where(
      and(
        eq(deliveryJobs.id, jobId),
        eq(deliveryJobs.volunteerUserId, account.id),
      ),
    )
    .limit(1);

  if (!job) {
    notFound();
  }

  /* ======================================================
     LOAD DONATION ALLOCATION
  ====================================================== */

  const [allocation] = await db
    .select({
      id: donationAllocations.id,
      donationId: donationAllocations.donationId,
      recipientUserId: donationAllocations.recipientUserId,
      recipientOrganizationId:
        donationAllocations.recipientOrganizationId,
      quantityAllocated:
        donationAllocations.quantityAllocated,
    })
    .from(donationAllocations)
    .where(
      eq(donationAllocations.id, job.allocationId),
    )
    .limit(1);

  if (!allocation) {
    notFound();
  }

  /* ======================================================
     LOAD DONATION
  ====================================================== */

  const [donation] = await db
    .select({
      id: donations.id,
      donorUserId: donations.donorUserId,
      donorOrganizationId:
        donations.donorOrganizationId,
      title: donations.title,
      foodCategory: donations.foodCategory,
      quantityUnit: donations.quantityUnit,
      estimatedServings: donations.estimatedServings,
      requiresTemperatureControl:
        donations.requiresTemperatureControl,
      storageInstructions: donations.storageInstructions,
      packagingNotes: donations.packagingNotes,
      pickupDeadlineAt: donations.pickupDeadlineAt,
    })
    .from(donations)
    .where(
      eq(donations.id, allocation.donationId),
    )
    .limit(1);

  if (!donation) {
    notFound();
  }

  /* ======================================================
     LOAD PICKUP AND DELIVERY LOCATIONS
  ====================================================== */

  const [pickupLocation] = await db
    .select()
    .from(locations)
    .where(
      eq(locations.id, job.pickupLocationId),
    )
    .limit(1);

  const [dropoffLocation] = await db
    .select()
    .from(locations)
    .where(
      eq(locations.id, job.dropoffLocationId),
    )
    .limit(1);

  if (!pickupLocation || !dropoffLocation) {
    notFound();
  }

  /* ======================================================
     LOAD DONOR AND RECIPIENT ACCOUNTS
  ====================================================== */

  const [donorUser] = await db
    .select({
      displayName: appUsers.displayName,
      firstName: appUsers.firstName,
      lastName: appUsers.lastName,
      email: appUsers.email,
      phone: appUsers.phone,
    })
    .from(appUsers)
    .where(
      eq(appUsers.id, donation.donorUserId),
    )
    .limit(1);

  const [recipientUser] = await db
    .select({
      displayName: appUsers.displayName,
      firstName: appUsers.firstName,
      lastName: appUsers.lastName,
      email: appUsers.email,
      phone: appUsers.phone,
    })
    .from(appUsers)
    .where(
      eq(appUsers.id, allocation.recipientUserId),
    )
    .limit(1);

  /* ======================================================
     LOAD ORGANIZATION NAMES AND CONTACTS
  ====================================================== */

  let donorOrganization: {
    name: string;
    phone: string | null;
  } | null = null;

  if (donation.donorOrganizationId) {
    const [organization] = await db
      .select({
        name: organizations.name,
        phone: organizations.contactPhone,
      })
      .from(organizations)
      .where(
        eq(
          organizations.id,
          donation.donorOrganizationId,
        ),
      )
      .limit(1);

    donorOrganization = organization ?? null;
  }

  let recipientOrganization: {
    name: string;
    phone: string | null;
  } | null = null;

  if (allocation.recipientOrganizationId) {
    const [organization] = await db
      .select({
        name: organizations.name,
        phone: organizations.contactPhone,
      })
      .from(organizations)
      .where(
        eq(
          organizations.id,
          allocation.recipientOrganizationId,
        ),
      )
      .limit(1);

    recipientOrganization = organization ?? null;
  }

  /* ======================================================
     PREPARE MISSION DATA
  ====================================================== */

  const pickupName =
    donorOrganization?.name ||
    displayName(donorUser, "Food donor");

  const dropoffName =
    recipientOrganization?.name ||
    displayName(recipientUser, "Food recipient");

  const mission: VolunteerMissionData = {
    jobId: job.id,
    status: job.status,

    scheduledPickupAt: job.scheduledPickupAt,
    assignedAt: job.assignedAt,
    acceptedAt: job.acceptedAt,
    pickedUpAt: job.pickedUpAt,
    deliveredAt: job.deliveredAt,

    donation: {
      title: donation.title,
      category: donation.foodCategory,
      quantity: allocation.quantityAllocated,
      unit: donation.quantityUnit,
      estimatedServings: donation.estimatedServings,
      requiresTemperatureControl:
        donation.requiresTemperatureControl,
      storageInstructions: donation.storageInstructions,
      packagingNotes: donation.packagingNotes,
      pickupDeadlineAt: donation.pickupDeadlineAt,
    },

    pickup: {
      name: pickupName,
      address: formatAddress(pickupLocation),
      latitude: pickupLocation.latitude,
      longitude: pickupLocation.longitude,
      phone:
        pickupLocation.contactPhone ||
        donorOrganization?.phone ||
        donorUser?.phone ||
        null,
      instructions:
        pickupLocation.deliveryInstructions,
    },

    dropoff: {
      name: dropoffName,
      address: formatAddress(dropoffLocation),
      latitude: dropoffLocation.latitude,
      longitude: dropoffLocation.longitude,
      phone:
        dropoffLocation.contactPhone ||
        recipientOrganization?.phone ||
        recipientUser?.phone ||
        null,
      instructions:
        dropoffLocation.deliveryInstructions,
    },
  };

  return (
    <VolunteerMissionClient mission={mission} />
  );
}