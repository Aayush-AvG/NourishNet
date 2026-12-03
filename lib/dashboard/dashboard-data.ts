
import "server-only";

import {
  and,
  asc,
  count,
  eq,
  gte,
  gt,
  inArray,
  isNull,
  lt,
  notExists,
  sql,
} from "drizzle-orm";

import { alias } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";

import {
  appUsers,
  donations,
  donationAllocations,
  deliveryJobs,
  deliveryJobDismissals,
  foodRequestAcceptances,
  foodRequests,
  locations,
  organizations,
  platformReports,
} from "@/drizzle/schema";

import { getDonorCommunityData } from "@/lib/dashboard/community-requests";

import type {
  CommunityRequestItem,
  DonorDonationOption,
} from "@/lib/dashboard/community-request-types";

export type DashboardRole =
  | "food_donor"
  | "food_recipient"
  | "volunteer"
  | "admin";

export type DashboardMetric = {
  label: string;
  value: number;
  detail: string;
};

export type DashboardActivityPoint = {
  month: string;
  primary: number;
  secondary: number;
};

export type VolunteerLocationPreview = {
  label: string | null;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  district: string | null;
  state: string;
  postalCode: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
};

export type VolunteerDeliveryPreview = {
  donationTitle: string;
  donationDescription: string | null;
  foodCategory: string;
  quantityAllocated: string;
  quantityUnit: string;
  estimatedServings: number | null;
  pickupDeadlineAt: string;
  pickupStartsAt: string | null;
  requiresTemperatureControl: boolean;
  storageInstructions: string | null;
  packagingNotes: string | null;
  dietaryTags: string[];
  allergenTags: string[];

  donorName: string;
  recipientName: string;

  pickupLocation: VolunteerLocationPreview;
  dropoffLocation: VolunteerLocationPreview;
};

export type DashboardItem = {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  status: string;

  kind?:
    | "donation"
    | "community_acceptance"
    | "incoming_offer"
    | "outgoing_offer"
    | "volunteer_job"
    | "volunteer_assignment"
    | "recipient_order";

  requestId?: string;
  allocationId?: string;
  deliveryJobId?: string;
deliveryJobStatus?: string | null;

  // Full preview data for an unassigned volunteer opportunity.
  volunteerPreview?: VolunteerDeliveryPreview;
};

export type DashboardCalendarEvent = {
  id: string;
  startsAt: string;
  title: string;
  detail: string;
  status: string;
  kind: "booking" | "deadline";
};

export type DashboardSection = {
  id: string;
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  items: DashboardItem[];
};

export type DashboardData = {
  role: DashboardRole;
  metrics: DashboardMetric[];
  chartTitle: string;
  primaryLabel: string;
  secondaryLabel: string;
  activity: DashboardActivityPoint[];
  sections: DashboardSection[];
  calendarEvents: DashboardCalendarEvent[];

  communityRequests: CommunityRequestItem[];
  donorDonationOptions: DonorDonationOption[];
  communityRequestsHasOrigin: boolean;
};

type MonthlyCount = {
  month: string;
  total: number;
};

function getMonthWindow() {
  const now = new Date();

  const dates = Array.from({ length: 12 }, (_, index) => {
    return new Date(
      now.getFullYear(),
      now.getMonth() - 11 + index,
      1,
    );
  });

  return {
    dates,
    from: dates[0].toISOString(),
  };
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1,
  ).padStart(2, "0")}`;
}

function buildActivity(
  primaryRows: MonthlyCount[],
  secondaryRows: MonthlyCount[],
): DashboardActivityPoint[] {
  const primaryMap = new Map(
    primaryRows.map((row) => [row.month, Number(row.total)]),
  );

  const secondaryMap = new Map(
    secondaryRows.map((row) => [row.month, Number(row.total)]),
  );

  return getMonthWindow().dates.map((date) => {
    const key = monthKey(date);

    return {
      month: new Intl.DateTimeFormat("en-IN", {
        month: "short",
      }).format(date),
      primary: primaryMap.get(key) ?? 0,
      secondary: secondaryMap.get(key) ?? 0,
    };
  });
}

function formatDate(value: string | Date | null) {
  if (!value) return "Schedule to be confirmed";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Schedule to be confirmed";
  }

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function place(city: string, state: string) {
  return [city, state].filter(Boolean).join(", ");
}

// ======================================================
// CALENDAR EVENTS
// ======================================================

function getCalendarWindow() {
  const now = new Date();

  return {
    from: new Date(
      now.getFullYear(),
      now.getMonth() - 6,
      1,
    ).toISOString(),

    to: new Date(
      now.getFullYear(),
      now.getMonth() + 13,
      1,
    ).toISOString(),
  };
}

function createCalendarEvent(
  id: string,
  startsAt: string | null,
  title: string,
  detail: string,
  status: string,
  kind: "booking" | "deadline",
): DashboardCalendarEvent | null {
  if (!startsAt) return null;

  const date = new Date(startsAt);

  if (Number.isNaN(date.getTime())) return null;

  return {
    id,
    startsAt,
    title,
    detail,
    status,
    kind,
  };
}

function sortCalendarEvents(
  events: (DashboardCalendarEvent | null)[],
): DashboardCalendarEvent[] {
  return events
    .filter(
      (event): event is DashboardCalendarEvent => event !== null,
    )
    .sort(
      (a, b) =>
        new Date(a.startsAt).getTime() -
        new Date(b.startsAt).getTime(),
    );
}

const scheduledDeliveryStatuses = [
  "assigned",
  "accepted",
  "pickup_in_progress",
  "picked_up",
  "in_transit",
  "delivered",
  "issue_reported",
] as const;

async function getCalendarEvents(
  userId: string,
  role: DashboardRole,
): Promise<DashboardCalendarEvent[]> {
  const { from, to } = getCalendarWindow();

  // DONOR
  if (role === "food_donor") {
    const [deadlines, bookings] = await Promise.all([
      db
        .select({
          id: donations.id,
          title: donations.title,
          startsAt: donations.pickupDeadlineAt,
          status: donations.status,
        })
        .from(donations)
        .where(
          and(
            eq(donations.donorUserId, userId),
            inArray(donations.status, [
              "published",
              "partially_allocated",
              "fully_allocated",
              "completed",
              "expired",
            ]),
            gte(donations.pickupDeadlineAt, from),
            lt(donations.pickupDeadlineAt, to),
          ),
        )
        .orderBy(asc(donations.pickupDeadlineAt))
        .limit(100),

      db
        .select({
          id: deliveryJobs.id,
          title: donations.title,
          startsAt: deliveryJobs.scheduledPickupAt,
          status: deliveryJobs.status,
        })
        .from(deliveryJobs)
        .innerJoin(
          donationAllocations,
          eq(deliveryJobs.allocationId, donationAllocations.id),
        )
        .innerJoin(
          donations,
          eq(donationAllocations.donationId, donations.id),
        )
        .where(
          and(
            eq(donations.donorUserId, userId),
            inArray(
              deliveryJobs.status,
              scheduledDeliveryStatuses,
            ),
            gte(deliveryJobs.scheduledPickupAt, from),
            lt(deliveryJobs.scheduledPickupAt, to),
          ),
        )
        .orderBy(asc(deliveryJobs.scheduledPickupAt))
        .limit(100),
    ]);

    return sortCalendarEvents([
      ...deadlines.map((item) =>
        createCalendarEvent(
          `donation-deadline-${item.id}`,
          item.startsAt,
          item.title,
          "Donation pickup deadline",
          item.status,
          "deadline",
        ),
      ),

      ...bookings.map((item) =>
        createCalendarEvent(
          `donor-booking-${item.id}`,
          item.startsAt,
          item.title,
          "Scheduled collection for your donation",
          item.status,
          "booking",
        ),
      ),
    ]);
  }

  // RECIPIENT
  if (role === "food_recipient") {
    const [deadlines, bookings] = await Promise.all([
      db
        .select({
          id: foodRequests.id,
          title: foodRequests.title,
          startsAt: foodRequests.neededBy,
          status: foodRequests.status,
        })
        .from(foodRequests)
        .where(
          and(
            eq(foodRequests.receiverUserId, userId),
            inArray(foodRequests.status, [
              "open",
              "partially_fulfilled",
              "fulfilled",
            ]),
            gte(foodRequests.neededBy, from),
            lt(foodRequests.neededBy, to),
          ),
        )
        .orderBy(asc(foodRequests.neededBy))
        .limit(100),

      db
        .select({
          id: deliveryJobs.id,
          startsAt: deliveryJobs.scheduledPickupAt,
          status: deliveryJobs.status,
        })
        .from(deliveryJobs)
        .innerJoin(
          donationAllocations,
          eq(deliveryJobs.allocationId, donationAllocations.id),
        )
        .where(
          and(
            eq(donationAllocations.recipientUserId, userId),
            inArray(
              deliveryJobs.status,
              scheduledDeliveryStatuses,
            ),
            gte(deliveryJobs.scheduledPickupAt, from),
            lt(deliveryJobs.scheduledPickupAt, to),
          ),
        )
        .orderBy(asc(deliveryJobs.scheduledPickupAt))
        .limit(100),
    ]);

    return sortCalendarEvents([
      ...deadlines.map((item) =>
        createCalendarEvent(
          `request-deadline-${item.id}`,
          item.startsAt,
          item.title,
          "Food request needed-by deadline",
          item.status,
          "deadline",
        ),
      ),

      ...bookings.map((item) =>
        createCalendarEvent(
          `recipient-booking-${item.id}`,
          item.startsAt,
          "Food collection scheduled",
          "Collection scheduled for an allocated donation",
          item.status,
          "booking",
        ),
      ),
    ]);
  }

  // VOLUNTEER
  if (role === "volunteer") {
    const jobs = await db
      .select({
        id: deliveryJobs.id,
        startsAt: deliveryJobs.scheduledPickupAt,
        status: deliveryJobs.status,
      })
      .from(deliveryJobs)
      .where(
        and(
          eq(deliveryJobs.volunteerUserId, userId),
          inArray(
            deliveryJobs.status,
            scheduledDeliveryStatuses,
          ),
          gte(deliveryJobs.scheduledPickupAt, from),
          lt(deliveryJobs.scheduledPickupAt, to),
        ),
      )
      .orderBy(asc(deliveryJobs.scheduledPickupAt))
      .limit(100);

    return sortCalendarEvents(
      jobs.map((item) =>
        createCalendarEvent(
          `volunteer-job-${item.id}`,
          item.startsAt,
          "Assigned pickup and delivery",
          "Your scheduled volunteer assignment",
          item.status,
          "booking",
        ),
      ),
    );
  }

  // ADMIN
  const jobs = await db
    .select({
      id: deliveryJobs.id,
      startsAt: deliveryJobs.scheduledPickupAt,
      status: deliveryJobs.status,
    })
    .from(deliveryJobs)
    .where(
      and(
        inArray(
          deliveryJobs.status,
          scheduledDeliveryStatuses,
        ),
        gte(deliveryJobs.scheduledPickupAt, from),
        lt(deliveryJobs.scheduledPickupAt, to),
      ),
    )
    .orderBy(asc(deliveryJobs.scheduledPickupAt))
    .limit(100);

  return sortCalendarEvents(
    jobs.map((item) =>
      createCalendarEvent(
        `admin-job-${item.id}`,
        item.startsAt,
        "Platform delivery schedule",
        "Scheduled NourishNet delivery",
        item.status,
        "booking",
      ),
    ),
  );
}

// ======================================================
// DONOR DASHBOARD
// ======================================================

async function getDonorDashboard(
  userId: string,
): Promise<DashboardData> {
  const now = new Date().toISOString();
  const { from } = getMonthWindow();

  const [stats] = await db
    .select({
      total: count(),
      active: sql<number>`
        count(*) filter (
          where ${donations.status} in ('published', 'partially_allocated')
        )::int
      `,
      servings: sql<number>`
        coalesce(sum(${donations.estimatedServings}), 0)::int
      `,
    })
    .from(donations)
    .where(eq(donations.donorUserId, userId));

  const [completed] = await db
    .select({ total: count() })
    .from(donationAllocations)
    .innerJoin(
      donations,
      eq(donationAllocations.donationId, donations.id),
    )
    .where(
      and(
        eq(donations.donorUserId, userId),
        eq(donationAllocations.status, "delivered"),
      ),
    );

  const donationMonth = sql<string>`
    to_char(date_trunc('month', ${donations.createdAt}), 'YYYY-MM')
  `;

  const deliveryMonth = sql<string>`
    to_char(date_trunc('month', ${donationAllocations.deliveredAt}), 'YYYY-MM')
  `;

  const [monthlyDonations, monthlyDelivered] = await Promise.all([
    db
      .select({
        month: donationMonth,
        total: count(),
      })
      .from(donations)
      .where(
        and(
          eq(donations.donorUserId, userId),
          gte(donations.createdAt, from),
        ),
      )
      .groupBy(donationMonth)
      .orderBy(donationMonth),

    db
      .select({
        month: deliveryMonth,
        total: count(),
      })
      .from(donationAllocations)
      .innerJoin(
        donations,
        eq(donationAllocations.donationId, donations.id),
      )
      .where(
        and(
          eq(donations.donorUserId, userId),
          eq(donationAllocations.status, "delivered"),
          gte(donationAllocations.deliveredAt, from),
        ),
      )
      .groupBy(deliveryMonth)
      .orderBy(deliveryMonth),
  ]);

  const pickupLocation = alias(
    locations,
    "donor_pickup_location",
  );

  const donorCommittedQuantity = sql<string>`
    COALESCE(
      (
        SELECT SUM(${donationAllocations.quantityAllocated})
        FROM ${donationAllocations}
        WHERE ${donationAllocations.donationId} = ${donations.id}
          AND ${donationAllocations.status} IN (
            'requested',
            'accepted',
            'ready_for_pickup',
            'in_transit',
            'delivered',
            'failed'
          )
      ),
      0
    )
  `;

  const donorAvailableQuantity = sql<string>`
    GREATEST(
      ${donations.quantityAvailable} -
      (${donorCommittedQuantity}),
      0
    )
  `;

  const upcomingDonations = await db
    .select({
      id: donations.id,
      title: donations.title,
      status: donations.status,
      quantity: donorAvailableQuantity,
      unit: donations.quantityUnit,
      deadline: donations.pickupDeadlineAt,
      city: pickupLocation.city,
      state: pickupLocation.state,
    })
    .from(donations)
    .innerJoin(
      pickupLocation,
      eq(donations.pickupLocationId, pickupLocation.id),
    )
    .where(
      and(
        eq(donations.donorUserId, userId),
        inArray(donations.status, [
          "published",
          "partially_allocated",
        ]),
        sql`${donorAvailableQuantity} > 0`,
        gte(donations.pickupDeadlineAt, now),
      ),
    )
    .orderBy(asc(donations.pickupDeadlineAt))
    .limit(5);

  // Accepted community request commitments.
  const acceptedRequestLocation = alias(
    locations,
    "donor_accepted_request_location",
  );

  const acceptedCommitments = await db
    .select({
      id: foodRequestAcceptances.id,
      requestId: foodRequestAcceptances.foodRequestId,
      title: foodRequests.title,
      quantity: foodRequestAcceptances.quantityCommitted,
      unit: foodRequests.quantityUnit,
      neededBy: foodRequests.neededBy,
      city: acceptedRequestLocation.city,
      state: acceptedRequestLocation.state,
    })
    .from(foodRequestAcceptances)
    .innerJoin(
      foodRequests,
      eq(
        foodRequestAcceptances.foodRequestId,
        foodRequests.id,
      ),
    )
    .innerJoin(
      acceptedRequestLocation,
      eq(
        foodRequests.deliveryLocationId,
        acceptedRequestLocation.id,
      ),
    )
    .where(
      and(
        eq(foodRequestAcceptances.donorUserId, userId),
        eq(foodRequestAcceptances.status, "accepted"),
        inArray(foodRequests.status, [
          "open",
          "partially_fulfilled",
        ]),
      ),
    )
    .orderBy(asc(foodRequests.neededBy))
    .limit(20);

  // Outgoing offers, including their associated delivery job.
  const outgoingRecipient = alias(
    appUsers,
    "donor_outgoing_offer_recipient",
  );

  const outgoingRecipientOrganization = alias(
    organizations,
    "donor_outgoing_offer_recipient_organization",
  );

  const outgoingPickupLocation = alias(
    locations,
    "donor_outgoing_offer_pickup_location",
  );

  const outgoingOffers = await db
    .select({
      id: donationAllocations.id,
      deliveryJobId: deliveryJobs.id,
      deliveryJobStatus: deliveryJobs.status,
      title: donations.title,
      status: donationAllocations.status,
      quantity: donationAllocations.quantityAllocated,
      unit: donations.quantityUnit,
      pickupDeadlineAt: donations.pickupDeadlineAt,

      recipientName: sql<string>`
        COALESCE(
          NULLIF(${outgoingRecipientOrganization.name}, ''),
          NULLIF(${outgoingRecipient.displayName}, ''),
          NULLIF(
            concat_ws(
              ' ',
              ${outgoingRecipient.firstName},
              ${outgoingRecipient.lastName}
            ),
            ''
          ),
          'NourishNet recipient'
        )
      `,

      city: outgoingPickupLocation.city,
      state: outgoingPickupLocation.state,
    })
    .from(donationAllocations)
    .innerJoin(
      donations,
      eq(
        donationAllocations.donationId,
        donations.id,
      ),
    )
    .innerJoin(
      outgoingRecipient,
      eq(
        donationAllocations.recipientUserId,
        outgoingRecipient.id,
      ),
    )
    .leftJoin(
      outgoingRecipientOrganization,
      eq(
        donationAllocations.recipientOrganizationId,
        outgoingRecipientOrganization.id,
      ),
    )
    .innerJoin(
      outgoingPickupLocation,
      eq(
        donations.pickupLocationId,
        outgoingPickupLocation.id,
      ),
    )
    .leftJoin(
      deliveryJobs,
      eq(
        deliveryJobs.allocationId,
        donationAllocations.id,
      ),
    )
    .where(
      and(
        eq(donations.donorUserId, userId),
        inArray(donationAllocations.status, [
          "requested",
          "accepted",
          "ready_for_pickup",
          "in_transit",
        ]),
      ),
    )
    .orderBy(asc(donationAllocations.requestedAt))
    .limit(20);

  const {
    requests: communityRequests,
    donationOptions,
    hasOrigin,
  } = await getDonorCommunityData(userId, 5);

  // Merge all donor activity.
  const upcomingItems: DashboardItem[] = [
    ...upcomingDonations.map((item) => ({
      sortAt: item.deadline,
      item: {
        id: item.id,
        title: item.title,
        subtitle: place(item.city, item.state),
        detail: `${item.quantity} ${item.unit} available · Pickup by ${formatDate(item.deadline)}`,
        status: item.status,
        kind: "donation" as const,
      },
    })),

    ...acceptedCommitments.map((item) => ({
      sortAt: item.neededBy,
      item: {
        id: `acceptance-${item.id}`,
        requestId: item.requestId,
        title: item.title,
        subtitle: place(item.city, item.state),
        detail: `${item.quantity} ${item.unit} committed · Needed by ${formatDate(item.neededBy)}`,
        status: "accepted",
        kind: "community_acceptance" as const,
      },
    })),

    ...outgoingOffers.map((item) => ({
      sortAt: item.pickupDeadlineAt,
      item: {
        id: `outgoing-offer-${item.id}`,
        allocationId: item.id,
        deliveryJobId: item.deliveryJobId ?? undefined,
        deliveryJobStatus: item.deliveryJobStatus,
        title: item.title,
        subtitle: `Offered to ${item.recipientName} · ${place(item.city, item.state)}`,
        detail: `${item.quantity} ${item.unit} offered · Pickup by ${formatDate(item.pickupDeadlineAt)}`,
        status: item.status,
        kind: "outgoing_offer" as const,
      },
    })),
  ]
    .sort(
      (a, b) =>
        new Date(a.sortAt).getTime() -
        new Date(b.sortAt).getTime(),
    )
    .map(({ item }) => item);

  return {
    role: "food_donor",

    metrics: [
      {
        label: "Donations posted",
        value: Number(stats?.total ?? 0),
        detail: "Your total donation listings",
      },
      {
        label: "Active listings",
        value: Number(stats?.active ?? 0),
        detail: "Published and partially allocated",
      },
      {
        label: "Estimated servings",
        value: Number(stats?.servings ?? 0),
        detail: "Estimated servings across your listings",
      },
      {
        label: "Completed hand-offs",
        value: Number(completed?.total ?? 0),
        detail: "Allocations marked as delivered",
      },
    ],

    chartTitle: "Your food-sharing activity",
    primaryLabel: "Donations posted",
    secondaryLabel: "Hand-offs completed",

    activity: buildActivity(
      monthlyDonations,
      monthlyDelivered,
    ),

    sections: [
      {
        id: "upcoming",
        title: "Your upcoming pickups",
        description:
          "Track your active donations, accepted community commitments and outgoing offers.",
        emptyTitle: "Nothing upcoming yet",
        emptyDescription:
          "Your active food listings and community activity will appear here.",
        items: upcomingItems,
      },
    ],

    calendarEvents: await getCalendarEvents(
      userId,
      "food_donor",
    ),

    communityRequests,
    donorDonationOptions: donationOptions,
    communityRequestsHasOrigin: hasOrigin,
  };
}

// ======================================================
// RECIPIENT DASHBOARD
// ======================================================

async function getRecipientDashboard(
  userId: string,
): Promise<DashboardData> {
  const { from } = getMonthWindow();

  const [requestStats] = await db
    .select({
      total: count(),

      active: sql<number>`
        count(*) filter (
          where ${foodRequests.status} in ('open', 'partially_fulfilled')
        )::int
      `,

      people: sql<number>`
        coalesce(sum(${foodRequests.peopleToFeed}), 0)::int
      `,
    })
    .from(foodRequests)
    .where(eq(foodRequests.receiverUserId, userId));

  // This count increases when the recipient's QR is verified,
  // because the verification route marks the allocation delivered.
  const [receivedStats] = await db
    .select({ total: count() })
    .from(donationAllocations)
    .where(
      and(
        eq(donationAllocations.recipientUserId, userId),
        eq(donationAllocations.status, "delivered"),
      ),
    );

  const requestMonth = sql<string>`
    to_char(date_trunc('month', ${foodRequests.createdAt}), 'YYYY-MM')
  `;

  const receivedMonth = sql<string>`
    to_char(date_trunc('month', ${donationAllocations.deliveredAt}), 'YYYY-MM')
  `;

  const [monthlyRequests, monthlyReceived] = await Promise.all([
    db
      .select({
        month: requestMonth,
        total: count(),
      })
      .from(foodRequests)
      .where(
        and(
          eq(foodRequests.receiverUserId, userId),
          gte(foodRequests.createdAt, from),
        ),
      )
      .groupBy(requestMonth)
      .orderBy(requestMonth),

    db
      .select({
        month: receivedMonth,
        total: count(),
      })
      .from(donationAllocations)
      .where(
        and(
          eq(donationAllocations.recipientUserId, userId),
          eq(donationAllocations.status, "delivered"),
          gte(donationAllocations.deliveredAt, from),
        ),
      )
      .groupBy(receivedMonth)
      .orderBy(receivedMonth),
  ]);

  // ======================================================
  // AVAILABLE FOOD — OFFERS MADE DIRECTLY BY DONORS
  // ======================================================

  const offerLocation = alias(
    locations,
    "recipient_incoming_offer_location",
  );

  const offerDonor = alias(
    appUsers,
    "recipient_incoming_offer_donor",
  );

  const incomingOffers = await db
    .select({
      id: donationAllocations.id,
      title: donations.title,
      quantity: donationAllocations.quantityAllocated,
      unit: donations.quantityUnit,
      pickupDeadlineAt: donations.pickupDeadlineAt,

      donorName: sql<string>`
        COALESCE(
          NULLIF(${offerDonor.displayName}, ''),
          NULLIF(
            concat_ws(
              ' ',
              ${offerDonor.firstName},
              ${offerDonor.lastName}
            ),
            ''
          ),
          'NourishNet donor'
        )
      `,

      city: offerLocation.city,
      state: offerLocation.state,
    })
    .from(donationAllocations)
    .innerJoin(
      donations,
      eq(
        donationAllocations.donationId,
        donations.id,
      ),
    )
    .innerJoin(
      offerDonor,
      eq(
        donations.donorUserId,
        offerDonor.id,
      ),
    )
    .innerJoin(
      offerLocation,
      eq(
        donations.pickupLocationId,
        offerLocation.id,
      ),
    )
    .where(
      and(
        eq(donationAllocations.recipientUserId, userId),
        eq(donationAllocations.status, "requested"),
        inArray(donations.status, [
          "published",
          "partially_allocated",
        ]),
      ),
    )
    .orderBy(asc(donationAllocations.requestedAt))
    .limit(20);

  // ======================================================
  // UPCOMING ACCEPTED ORDERS
  // Delivered jobs are excluded, so a verified delivery
  // disappears from this list after the dashboard refreshes.
  // ======================================================

  const orderDropoffLocation = alias(
    locations,
    "recipient_upcoming_order_dropoff",
  );

  const upcomingOrders = await db
    .select({
      jobId: deliveryJobs.id,
      status: deliveryJobs.status,
      scheduled: deliveryJobs.scheduledPickupAt,
      title: donations.title,
      quantity: donationAllocations.quantityAllocated,
      unit: donations.quantityUnit,
      city: orderDropoffLocation.city,
      state: orderDropoffLocation.state,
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
      orderDropoffLocation,
      eq(
        deliveryJobs.dropoffLocationId,
        orderDropoffLocation.id,
      ),
    )
    .where(
      and(
        eq(donationAllocations.recipientUserId, userId),

        inArray(donationAllocations.status, [
          "accepted",
          "ready_for_pickup",
          "in_transit",
        ]),

        inArray(deliveryJobs.status, [
          "awaiting_volunteer",
          "assigned",
          "accepted",
          "pickup_in_progress",
          "picked_up",
          "in_transit",
          "issue_reported",
        ]),
      ),
    )
    .orderBy(asc(deliveryJobs.scheduledPickupAt))
    .limit(20);

  // ======================================================
  // RECIPIENT'S ACTIVE FOOD REQUESTS
  // ======================================================

  const requestLocation = alias(
    locations,
    "recipient_my_request_location",
  );

  const myRequests = await db
    .select({
      id: foodRequests.id,
      title: foodRequests.title,
      status: foodRequests.status,
      quantity: foodRequests.quantityRemaining,
      unit: foodRequests.quantityUnit,
      neededBy: foodRequests.neededBy,
      city: requestLocation.city,
      state: requestLocation.state,
    })
    .from(foodRequests)
    .innerJoin(
      requestLocation,
      eq(
        foodRequests.deliveryLocationId,
        requestLocation.id,
      ),
    )
    .where(
      and(
        eq(foodRequests.receiverUserId, userId),
        inArray(foodRequests.status, [
          "open",
          "partially_fulfilled",
        ]),
      ),
    )
    .orderBy(asc(foodRequests.neededBy))
    .limit(5);

  return {
    role: "food_recipient",

    metrics: [
      {
        label: "Requests submitted",
        value: Number(requestStats?.total ?? 0),
        detail: "Your total food requests",
      },
      {
        label: "Active requests",
        value: Number(requestStats?.active ?? 0),
        detail: "Requests awaiting fulfilment",
      },
      {
        label: "Food received",
        value: Number(receivedStats?.total ?? 0),
        detail: "Successfully delivered orders",
      },
      {
        label: "People to feed",
        value: Number(requestStats?.people ?? 0),
        detail: "People across your requests",
      },
    ],

    chartTitle: "Your food-support activity",
    primaryLabel: "Requests submitted",
    secondaryLabel: "Deliveries received",

    activity: buildActivity(
      monthlyRequests,
      monthlyReceived,
    ),

    sections: [
      {
        id: "available-food",
        title: "Available Food",
        description:
          "Offers made directly by food donors. Accept an offer to add it to your upcoming orders.",
        emptyTitle: "No food offers yet",
        emptyDescription:
          "New donation offers from donors will appear here.",
        items: incomingOffers.map((item) => ({
          id: `offer-${item.id}`,
          allocationId: item.id,
          title: item.title,
          subtitle: `From ${item.donorName} · ${place(item.city, item.state)}`,
          detail: `${item.quantity} ${item.unit} offered · Pickup by ${formatDate(item.pickupDeadlineAt)}`,
          status: "requested",
          kind: "incoming_offer" as const,
        })),
      },

      {
        id: "upcoming-deliveries",
        title: "Upcoming Accepted Orders",
        description:
          "Track accepted orders here. The delivery QR becomes available after the volunteer verifies pickup.",
        emptyTitle: "No upcoming accepted orders",
        emptyDescription:
          "Offers you accept will appear here until delivery is completed.",
        items: upcomingOrders.map((item) => ({
          id: item.jobId,
          deliveryJobId: item.jobId,
          title: item.title,
          subtitle: `${place(item.city, item.state)} · ${item.quantity} ${item.unit}`,
          detail: `${
            item.status === "awaiting_volunteer"
              ? "Waiting for a volunteer"
              : item.status.replaceAll("_", " ")
          } · Scheduled pickup: ${formatDate(item.scheduled)}`,
          status: item.status,
          kind: "recipient_order" as const,
        })),
      },

      {
        id: "my-requests",
        title: "Your active requests",
        description:
          "Monitor your outstanding food requirements and deadlines.",
        emptyTitle: "No active requests",
        emptyDescription:
          "Your open and partially fulfilled food requests will appear here.",
        items: myRequests.map((item) => ({
          id: item.id,
          title: item.title,
          subtitle: place(item.city, item.state),
          detail: `${item.quantity} ${item.unit} remaining · Needed by ${formatDate(item.neededBy)}`,
          status: item.status,
        })),
      },
    ],

    calendarEvents: await getCalendarEvents(
      userId,
      "food_recipient",
    ),

    communityRequests: [],
    donorDonationOptions: [],
    communityRequestsHasOrigin: false,
  };
}

// ======================================================
// VOLUNTEER DASHBOARD
// ======================================================

async function getVolunteerDashboard(
  userId: string,
): Promise<DashboardData> {
  const { from } = getMonthWindow();

  // Return a correlated query for jobs dismissed by this volunteer.
  // The dismissal is not global: other volunteers can still see the job.
  const dismissedByVolunteer = () =>
    db
      .select({
        id: deliveryJobDismissals.id,
      })
      .from(deliveryJobDismissals)
      .where(
        and(
          eq(
            deliveryJobDismissals.deliveryJobId,
            deliveryJobs.id,
          ),
          eq(
            deliveryJobDismissals.volunteerUserId,
            userId,
          ),
        ),
      );

  const [assignedStats] = await db
    .select({
      total: count(),

      active: sql<number>`
        count(*) filter (
          where ${deliveryJobs.status} in (
            'assigned',
            'accepted',
            'pickup_in_progress',
            'picked_up',
            'in_transit',
            'issue_reported'
          )
        )::int
      `,

      completed: sql<number>`
        count(*) filter (
          where ${deliveryJobs.status} = 'delivered'
        )::int
      `,
    })
    .from(deliveryJobs)
    .where(eq(deliveryJobs.volunteerUserId, userId));

  // Count only opportunities actually visible to this volunteer.
  const [availableStats] = await db
    .select({ total: count() })
    .from(deliveryJobs)
    .where(
      and(
        isNull(deliveryJobs.volunteerUserId),
        eq(deliveryJobs.status, "awaiting_volunteer"),
        notExists(dismissedByVolunteer()),
      ),
    );

  const assignmentMonth = sql<string>`
    to_char(date_trunc('month', ${deliveryJobs.createdAt}), 'YYYY-MM')
  `;

  const completedMonth = sql<string>`
    to_char(date_trunc('month', ${deliveryJobs.deliveredAt}), 'YYYY-MM')
  `;

  const [monthlyAssignments, monthlyCompleted] = await Promise.all([
    db
      .select({
        month: assignmentMonth,
        total: count(),
      })
      .from(deliveryJobs)
      .where(
        and(
          eq(deliveryJobs.volunteerUserId, userId),
          gte(deliveryJobs.createdAt, from),
        ),
      )
      .groupBy(assignmentMonth)
      .orderBy(assignmentMonth),

    db
      .select({
        month: completedMonth,
        total: count(),
      })
      .from(deliveryJobs)
      .where(
        and(
          eq(deliveryJobs.volunteerUserId, userId),
          eq(deliveryJobs.status, "delivered"),
          gte(deliveryJobs.deliveredAt, from),
        ),
      )
      .groupBy(completedMonth)
      .orderBy(completedMonth),
  ]);

  // Assigned jobs belonging to this volunteer.
  const assignedPickup = alias(
    locations,
    "volunteer_assigned_pickup",
  );

  const assignedDropoff = alias(
    locations,
    "volunteer_assigned_dropoff",
  );

  const assignedJobs = await db
    .select({
      id: deliveryJobs.id,
      status: deliveryJobs.status,
      scheduled: deliveryJobs.scheduledPickupAt,
      pickupCity: assignedPickup.city,
      pickupState: assignedPickup.state,
      dropoffCity: assignedDropoff.city,
      dropoffState: assignedDropoff.state,
    })
    .from(deliveryJobs)
    .innerJoin(
      assignedPickup,
      eq(deliveryJobs.pickupLocationId, assignedPickup.id),
    )
    .innerJoin(
      assignedDropoff,
      eq(deliveryJobs.dropoffLocationId, assignedDropoff.id),
    )
    .where(
      and(
        eq(deliveryJobs.volunteerUserId, userId),
        inArray(deliveryJobs.status, [
          "assigned",
          "accepted",
          "pickup_in_progress",
          "picked_up",
          "in_transit",
          "issue_reported",
        ]),
      ),
    )
    .orderBy(asc(deliveryJobs.scheduledPickupAt))
    .limit(5);

// Available pickup and delivery opportunities.
// Load donor, recipient, food and both location details
// so the volunteer can inspect the job before accepting.
const availablePickup = alias(
  locations,
  "volunteer_available_pickup",
);

const availableDropoff = alias(
  locations,
  "volunteer_available_dropoff",
);

const availableDonation = alias(
  donations,
  "volunteer_available_donation",
);

const availableDonorUser = alias(
  appUsers,
  "volunteer_available_donor_user",
);

const availableRecipientUser = alias(
  appUsers,
  "volunteer_available_recipient_user",
);

const availableDonorOrganization = alias(
  organizations,
  "volunteer_available_donor_organization",
);

const availableRecipientOrganization = alias(
  organizations,
  "volunteer_available_recipient_organization",
);

const availableJobs = await db
  .select({
    id: deliveryJobs.id,
    scheduled: deliveryJobs.scheduledPickupAt,

    donationTitle: availableDonation.title,
    donationDescription: availableDonation.description,
    foodCategory: availableDonation.foodCategory,
    quantityAllocated: donationAllocations.quantityAllocated,
    quantityUnit: availableDonation.quantityUnit,
    estimatedServings: availableDonation.estimatedServings,
    pickupDeadlineAt: availableDonation.pickupDeadlineAt,
    pickupStartsAt: availableDonation.pickupStartsAt,
    requiresTemperatureControl:
      availableDonation.requiresTemperatureControl,
    storageInstructions: availableDonation.storageInstructions,
    packagingNotes: availableDonation.packagingNotes,
    dietaryTags: availableDonation.dietaryTags,
    allergenTags: availableDonation.allergenTags,

    donorName: sql<string>`
      COALESCE(
        NULLIF(${availableDonorOrganization.name}, ''),
        NULLIF(${availableDonorUser.displayName}, ''),
        NULLIF(
          concat_ws(
            ' ',
            ${availableDonorUser.firstName},
            ${availableDonorUser.lastName}
          ),
          ''
        ),
        NULLIF(${availableDonorUser.email}, ''),
        'Food donor'
      )
    `,

    recipientName: sql<string>`
      COALESCE(
        NULLIF(${availableRecipientOrganization.name}, ''),
        NULLIF(${availableRecipientUser.displayName}, ''),
        NULLIF(
          concat_ws(
            ' ',
            ${availableRecipientUser.firstName},
            ${availableRecipientUser.lastName}
          ),
          ''
        ),
        NULLIF(${availableRecipientUser.email}, ''),
        'Food recipient'
      )
    `,

    pickupLocation: {
      label: availablePickup.label,
      addressLine1: availablePickup.addressLine1,
      addressLine2: availablePickup.addressLine2,
      landmark: availablePickup.landmark,
      city: availablePickup.city,
      district: availablePickup.district,
      state: availablePickup.state,
      postalCode: availablePickup.postalCode,
      countryCode: availablePickup.countryCode,
      latitude: availablePickup.latitude,
      longitude: availablePickup.longitude,
    },

    dropoffLocation: {
      label: availableDropoff.label,
      addressLine1: availableDropoff.addressLine1,
      addressLine2: availableDropoff.addressLine2,
      landmark: availableDropoff.landmark,
      city: availableDropoff.city,
      district: availableDropoff.district,
      state: availableDropoff.state,
      postalCode: availableDropoff.postalCode,
      countryCode: availableDropoff.countryCode,
      latitude: availableDropoff.latitude,
      longitude: availableDropoff.longitude,
    },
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
    availableDonation,
    eq(
      donationAllocations.donationId,
      availableDonation.id,
    ),
  )
  .innerJoin(
    availableDonorUser,
    eq(
      availableDonation.donorUserId,
      availableDonorUser.id,
    ),
  )
  .leftJoin(
    availableDonorOrganization,
    eq(
      availableDonation.donorOrganizationId,
      availableDonorOrganization.id,
    ),
  )
  .innerJoin(
    availableRecipientUser,
    eq(
      donationAllocations.recipientUserId,
      availableRecipientUser.id,
    ),
  )
  .leftJoin(
    availableRecipientOrganization,
    eq(
      donationAllocations.recipientOrganizationId,
      availableRecipientOrganization.id,
    ),
  )
  .innerJoin(
    availablePickup,
    eq(
      deliveryJobs.pickupLocationId,
      availablePickup.id,
    ),
  )
  .innerJoin(
    availableDropoff,
    eq(
      deliveryJobs.dropoffLocationId,
      availableDropoff.id,
    ),
  )
  .where(
    and(
      isNull(deliveryJobs.volunteerUserId),
      eq(deliveryJobs.status, "awaiting_volunteer"),
      notExists(dismissedByVolunteer()),
    ),
  )
  .orderBy(asc(deliveryJobs.scheduledPickupAt))
  .limit(6);

  return {
    role: "volunteer",

    metrics: [
      {
        label: "Assigned deliveries",
        value: Number(assignedStats?.total ?? 0),
        detail: "Total jobs assigned to you",
      },
      {
        label: "Active deliveries",
        value: Number(assignedStats?.active ?? 0),
        detail: "Your ongoing delivery jobs",
      },
      {
        label: "Completed deliveries",
        value: Number(assignedStats?.completed ?? 0),
        detail: "Jobs marked as delivered",
      },
      {
        label: "Available opportunities",
        value: Number(availableStats?.total ?? 0),
        detail: "Delivery jobs available to you",
      },
    ],

    chartTitle: "Your volunteer activity",
    primaryLabel: "Jobs assigned",
    secondaryLabel: "Deliveries completed",

    activity: buildActivity(
      monthlyAssignments,
      monthlyCompleted,
    ),

    sections: [
      {
        id: "assigned-deliveries",
        title: "Your assigned deliveries",
        description:
          "Pickups and drop-offs you are currently responsible for.",
        emptyTitle: "No assigned deliveries",
        emptyDescription:
          "When you accept a delivery opportunity, it will appear here.",
        items: assignedJobs.map((item) => ({
          id: item.id,
          deliveryJobId: item.id,
          title: "Food collection and delivery",
          subtitle: `${place(item.pickupCity, item.pickupState)} → ${place(item.dropoffCity, item.dropoffState)}`,
          detail: `Scheduled pickup: ${formatDate(item.scheduled)}`,
          status: item.status,
          kind: "volunteer_assignment" as const,
        })),
      },

      {
        id: "available-deliveries",
        title: "Available pickup opportunities",
        description:
          "Unassigned delivery jobs currently awaiting volunteer support.",
        emptyTitle: "No available delivery jobs",
        emptyDescription:
          "New pickup and delivery opportunities will appear here.",
       items: availableJobs.map((item) => ({
  id: item.id,
  deliveryJobId: item.id,

  title: item.donationTitle,

  subtitle: `${item.donorName} → ${item.recipientName}`,

  detail: `${item.quantityAllocated} ${item.quantityUnit} · Pickup by ${formatDate(item.pickupDeadlineAt)}`,

  status: "awaiting_volunteer",
  kind: "volunteer_job" as const,

  volunteerPreview: {
    donationTitle: item.donationTitle,
    donationDescription: item.donationDescription,
    foodCategory: item.foodCategory,
    quantityAllocated: item.quantityAllocated,
    quantityUnit: item.quantityUnit,
    estimatedServings: item.estimatedServings,
    pickupDeadlineAt: item.pickupDeadlineAt,
    pickupStartsAt: item.pickupStartsAt,
    requiresTemperatureControl:
      item.requiresTemperatureControl,
    storageInstructions: item.storageInstructions,
    packagingNotes: item.packagingNotes,
    dietaryTags: item.dietaryTags,
    allergenTags: item.allergenTags,

    donorName: item.donorName,
    recipientName: item.recipientName,

    pickupLocation: item.pickupLocation,
    dropoffLocation: item.dropoffLocation,
  },
})),
      },
    ],

    calendarEvents: await getCalendarEvents(
      userId,
      "volunteer",
    ),

    communityRequests: [],
    donorDonationOptions: [],
    communityRequestsHasOrigin: false,
  };
}

// ======================================================
// ADMIN DASHBOARD
// ======================================================

async function getAdminDashboard(): Promise<DashboardData> {
  const { from } = getMonthWindow();

  const [userStats] = await db
    .select({ total: count() })
    .from(appUsers)
    .where(
      and(
        eq(appUsers.status, "active"),
        isNull(appUsers.deletedAt),
      ),
    );

  const [donationStats] = await db
    .select({ total: count() })
    .from(donations);

  const [deliveryStats] = await db
    .select({
      total: count(),
      completed: sql<number>`
        count(*) filter (
          where ${deliveryJobs.status} = 'delivered'
        )::int
      `,
    })
    .from(deliveryJobs);

  const [reportStats] = await db
    .select({ total: count() })
    .from(platformReports)
    .where(
      inArray(platformReports.status, [
        "open",
        "investigating",
      ]),
    );

  const donationMonth = sql<string>`
    to_char(date_trunc('month', ${donations.createdAt}), 'YYYY-MM')
  `;

  const deliveryMonth = sql<string>`
    to_char(date_trunc('month', ${deliveryJobs.deliveredAt}), 'YYYY-MM')
  `;

  const [monthlyDonations, monthlyDeliveries] = await Promise.all([
    db
      .select({ month: donationMonth, total: count() })
      .from(donations)
      .where(gte(donations.createdAt, from))
      .groupBy(donationMonth)
      .orderBy(donationMonth),

    db
      .select({ month: deliveryMonth, total: count() })
      .from(deliveryJobs)
      .where(
        and(
          eq(deliveryJobs.status, "delivered"),
          gte(deliveryJobs.deliveredAt, from),
        ),
      )
      .groupBy(deliveryMonth)
      .orderBy(deliveryMonth),
  ]);

  return {
    role: "admin",

    metrics: [
      {
        label: "Active users",
        value: Number(userStats?.total ?? 0),
        detail: "Active NourishNet accounts",
      },
      {
        label: "Donations",
        value: Number(donationStats?.total ?? 0),
        detail: "Total platform donation listings",
      },
      {
        label: "Completed deliveries",
        value: Number(deliveryStats?.completed ?? 0),
        detail: "Jobs marked as delivered",
      },
      {
        label: "Open reports",
        value: Number(reportStats?.total ?? 0),
        detail: "Reports awaiting resolution",
      },
    ],

    chartTitle: "NourishNet platform activity",
    primaryLabel: "Donations posted",
    secondaryLabel: "Deliveries completed",

    activity: buildActivity(
      monthlyDonations,
      monthlyDeliveries,
    ),

    sections: [],

    calendarEvents: await getCalendarEvents(
      "",
      "admin",
    ),

    communityRequests: [],
    donorDonationOptions: [],
    communityRequestsHasOrigin: false,
  };
}

// ======================================================
// PUBLIC ENTRY POINT
// ======================================================

export async function getDashboardData(
  userId: string,
  role: DashboardRole,
): Promise<DashboardData> {
  switch (role) {
    case "food_donor":
      return getDonorDashboard(userId);

    case "food_recipient":
      return getRecipientDashboard(userId);

    case "volunteer":
      return getVolunteerDashboard(userId);

    case "admin":
      return getAdminDashboard();

    default: {
      const impossibleRole: never = role;
      throw new Error(
        `Unsupported NourishNet role: ${impossibleRole}`,
      );
    }
  }
}
