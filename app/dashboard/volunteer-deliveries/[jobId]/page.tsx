
import { auth } from "@clerk/nextjs/server";
import {
  and,
  asc,
  eq,
  isNull,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  notFound,
  redirect,
} from "next/navigation";

import { db } from "@/lib/db";

import {
  appUsers,
  deliveryJobs,
  deliveryEvents,
  donationAllocations,
  donations,
  locations,
  organizations,
} from "@/drizzle/schema";

import VolunteerMissionClient from "@/components/dashboard/volunteer-mission-client";

export const runtime = "nodejs";

function formatAddress(location: {
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  district: string | null;
  state: string;
  postalCode: string | null;
}) {
  return [
    location.addressLine1,
    location.addressLine2,
    location.landmark,
    location.city,
    location.district,
    location.state,
    location.postalCode,
  ]
    .filter(Boolean)
    .join(", ");
}

function displayName(
  organizationName: string | null,
  firstName: string | null,
  lastName: string | null,
  name: string | null,
  fallback: string,
) {
  return (
    organizationName ||
    name ||
    [firstName, lastName].filter(Boolean).join(" ") ||
    fallback
  );
}

function hasArrivalEvent(
  events: {
    metadata: unknown;
    occurredAt: string;
  }[],
  action: string,
  after: string | null,
) {
  const minimumTime = after
    ? new Date(after).getTime()
    : 0;

  return events.some((event) => {
    const metadata =
      event.metadata as Record<string, unknown> | null;

    return (
      metadata?.action === action &&
      new Date(event.occurredAt).getTime() >= minimumTime
    );
  });
}

export default async function VolunteerDeliveryPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { userId } = await auth();

  if (!userId) {
    redirect("/sign-in");
  }

  const { jobId } = await params;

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

  const donor = alias(appUsers, "mission_donor");
  const recipient = alias(appUsers, "mission_recipient");

  const donorOrganization = alias(
    organizations,
    "mission_donor_organization",
  );

  const recipientOrganization = alias(
    organizations,
    "mission_recipient_organization",
  );

  const pickup = alias(locations, "mission_pickup");
  const dropoff = alias(locations, "mission_dropoff");

  const [row] = await db
    .select({
      jobId: deliveryJobs.id,
      status: deliveryJobs.status,
      scheduledPickupAt: deliveryJobs.scheduledPickupAt,
      assignedAt: deliveryJobs.assignedAt,
      acceptedAt: deliveryJobs.acceptedAt,
      pickedUpAt: deliveryJobs.pickedUpAt,
      deliveredAt: deliveryJobs.deliveredAt,

      donationTitle: donations.title,
      foodCategory: donations.foodCategory,
      quantity: donationAllocations.quantityAllocated,
      quantityUnit: donations.quantityUnit,
      estimatedServings: donations.estimatedServings,
      requiresTemperatureControl:
        donations.requiresTemperatureControl,
      storageInstructions: donations.storageInstructions,
      packagingNotes: donations.packagingNotes,
      pickupDeadlineAt: donations.pickupDeadlineAt,

      donorFirstName: donor.firstName,
      donorLastName: donor.lastName,
      donorDisplayName: donor.displayName,
      donorPhone: donor.phone,
      donorOrganizationName: donorOrganization.name,
      donorOrganizationPhone:
        donorOrganization.contactPhone,

      recipientFirstName: recipient.firstName,
      recipientLastName: recipient.lastName,
      recipientDisplayName: recipient.displayName,
      recipientPhone: recipient.phone,
      recipientOrganizationName:
        recipientOrganization.name,
      recipientOrganizationPhone:
        recipientOrganization.contactPhone,

      pickupLabel: pickup.label,
      pickupAddressLine1: pickup.addressLine1,
      pickupAddressLine2: pickup.addressLine2,
      pickupLandmark: pickup.landmark,
      pickupCity: pickup.city,
      pickupDistrict: pickup.district,
      pickupState: pickup.state,
      pickupPostalCode: pickup.postalCode,
      pickupLatitude: pickup.latitude,
      pickupLongitude: pickup.longitude,
      pickupInstructions: pickup.deliveryInstructions,

      dropoffLabel: dropoff.label,
      dropoffAddressLine1: dropoff.addressLine1,
      dropoffAddressLine2: dropoff.addressLine2,
      dropoffLandmark: dropoff.landmark,
      dropoffCity: dropoff.city,
      dropoffDistrict: dropoff.district,
      dropoffState: dropoff.state,
      dropoffPostalCode: dropoff.postalCode,
      dropoffLatitude: dropoff.latitude,
      dropoffLongitude: dropoff.longitude,
      dropoffInstructions: dropoff.deliveryInstructions,
    })
    .from(deliveryJobs)
    .innerJoin(
      donationAllocations,
      eq(
        deliveryJobs.allocationId,
        donationAllocations.id,
      ),
    )
    .innerJoin(
      donations,
      eq(
        donationAllocations.donationId,
        donations.id,
      ),
    )
    .innerJoin(
      donor,
      eq(donations.donorUserId, donor.id),
    )
    .innerJoin(
      recipient,
      eq(
        donationAllocations.recipientUserId,
        recipient.id,
      ),
    )
    .leftJoin(
      donorOrganization,
      eq(
        donations.donorOrganizationId,
        donorOrganization.id,
      ),
    )
    .leftJoin(
      recipientOrganization,
      eq(
        donationAllocations.recipientOrganizationId,
        recipientOrganization.id,
      ),
    )
    .innerJoin(
      pickup,
      eq(deliveryJobs.pickupLocationId, pickup.id),
    )
    .innerJoin(
      dropoff,
      eq(deliveryJobs.dropoffLocationId, dropoff.id),
    )
    .where(
      and(
        eq(deliveryJobs.id, jobId),
        eq(deliveryJobs.volunteerUserId, account.id),
      ),
    )
    .limit(1);

  if (!row) {
    notFound();
  }

  // Load persisted arrival confirmations.
  const events = await db
    .select({
      eventType: deliveryEvents.eventType,
      metadata: deliveryEvents.metadata,
      occurredAt: deliveryEvents.occurredAt,
    })
    .from(deliveryEvents)
    .where(
      eq(deliveryEvents.deliveryJobId, row.jobId),
    )
    .orderBy(asc(deliveryEvents.occurredAt));

  const pickupArrived = hasArrivalEvent(
    events,
    "arrived_at_pickup",
    row.assignedAt,
  );

  const deliveryArrived = hasArrivalEvent(
    events,
    "arrived_at_delivery",
    row.pickedUpAt,
  );

  const donorName = displayName(
    row.donorOrganizationName,
    row.donorFirstName,
    row.donorLastName,
    row.donorDisplayName,
    "Food donor",
  );

  const recipientName = displayName(
    row.recipientOrganizationName,
    row.recipientFirstName,
    row.recipientLastName,
    row.recipientDisplayName,
    "Food recipient",
  );

  const mission = {
    jobId: row.jobId,
    status: row.status,
    scheduledPickupAt: row.scheduledPickupAt,
    assignedAt: row.assignedAt,
    acceptedAt: row.acceptedAt,
    pickedUpAt: row.pickedUpAt,
    deliveredAt: row.deliveredAt,

    pickupArrived,
    deliveryArrived,

    donation: {
      title: row.donationTitle,
      category: row.foodCategory,
      quantity: row.quantity,
      unit: row.quantityUnit,
      estimatedServings: row.estimatedServings,
      requiresTemperatureControl:
        row.requiresTemperatureControl,
      storageInstructions: row.storageInstructions,
      packagingNotes: row.packagingNotes,
      pickupDeadlineAt: row.pickupDeadlineAt,
    },

    pickup: {
      name: row.pickupLabel || donorName,
      latitude: row.pickupLatitude,
      longitude: row.pickupLongitude,
      address: formatAddress({
        addressLine1: row.pickupAddressLine1,
        addressLine2: row.pickupAddressLine2,
        landmark: row.pickupLandmark,
        city: row.pickupCity,
        district: row.pickupDistrict,
        state: row.pickupState,
        postalCode: row.pickupPostalCode,
      }),
      phone:
        row.donorOrganizationPhone || row.donorPhone,
      instructions: row.pickupInstructions,
    },

    dropoff: {
      name: row.dropoffLabel || recipientName,
      latitude: row.dropoffLatitude,
      longitude: row.dropoffLongitude,
      address: formatAddress({
        addressLine1: row.dropoffAddressLine1,
        addressLine2: row.dropoffAddressLine2,
        landmark: row.dropoffLandmark,
        city: row.dropoffCity,
        district: row.dropoffDistrict,
        state: row.dropoffState,
        postalCode: row.dropoffPostalCode,
      }),
      phone:
        row.recipientOrganizationPhone ||
        row.recipientPhone,
      instructions: row.dropoffInstructions,
    },
  };

  return <VolunteerMissionClient mission={mission} />;
}
