import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";

import {
  appUsers,
  donations,
  donationAllocations,
  foodRequests,
  notifications,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class OfferError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ requestId: string }> },
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      throw new OfferError("Please sign in first.", 401);
    }

    const { requestId } = await params;
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      throw new OfferError("Invalid offer details.");
    }

    const donationId =
      typeof body.donationId === "string"
        ? body.donationId
        : "";

    const quantity = String(body.quantity ?? "");

    if (
      !/^\d{1,9}(?:\.\d{1,3})?$/.test(quantity) ||
      Number(quantity) <= 0
    ) {
      throw new OfferError("Enter a valid quantity greater than zero.");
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
      !["food_donor", "admin"].includes(account.role)
    ) {
      throw new OfferError(
        "Only active donor accounts can offer food.",
        403,
      );
    }

    const result = await db.transaction(async (tx) => {
      // Lock the request so another transaction cannot change
      // its remaining requirement while this offer is being checked.
      const [foodRequest] = await tx
        .select({
          id: foodRequests.id,
          receiverUserId: foodRequests.receiverUserId,
          receiverOrganizationId:
            foodRequests.receiverOrganizationId,
          status: foodRequests.status,
          quantityRemaining: foodRequests.quantityRemaining,
          quantityUnit: foodRequests.quantityUnit,
          neededBy: foodRequests.neededBy,
        })
        .from(foodRequests)
        .where(eq(foodRequests.id, requestId))
        .for("update");

      if (
        !foodRequest ||
        !["open", "partially_fulfilled"].includes(foodRequest.status) ||
        new Date(foodRequest.neededBy).getTime() <= Date.now()
      ) {
        throw new OfferError(
          "This food request is no longer available.",
          404,
        );
      }

      // Only allow donations created by this donor account.
      const [donation] = await tx
        .select({
          id: donations.id,
          title: donations.title,
          donorUserId: donations.donorUserId,
          status: donations.status,
          quantityAvailable: donations.quantityAvailable,
          quantityUnit: donations.quantityUnit,
          pickupDeadlineAt: donations.pickupDeadlineAt,
        })
        .from(donations)
        .where(
          and(
            eq(donations.id, donationId),
            eq(donations.donorUserId, account.id),
          ),
        )
        .for("update");

      if (
        !donation ||
        !["published", "partially_allocated"].includes(donation.status) ||
        Number(donation.quantityAvailable) <= 0 ||
        new Date(donation.pickupDeadlineAt).getTime() <= Date.now()
      ) {
        throw new OfferError(
          "That donation is no longer available.",
          404,
        );
      }

      if (donation.quantityUnit !== foodRequest.quantityUnit) {
        throw new OfferError(
          `This request needs ${foodRequest.quantityUnit}. Your selected donation uses ${donation.quantityUnit}.`,
        );
      }

      // Account for pending offers so one donation cannot be
      // promised to multiple requests beyond its available quantity.
      const [donationPending] = await tx
        .select({
          total: sql<string>`
            COALESCE(SUM(${donationAllocations.quantityAllocated}), 0)
          `,
        })
        .from(donationAllocations)
       .where(
  and(
    eq(donationAllocations.donationId, donation.id),
    inArray(donationAllocations.status, [
      "requested",
      "accepted",
      "ready_for_pickup",
      "in_transit",
      "delivered",
      "failed",
    ]),
  ),
);

      const availableAfterOffers =
        Number(donation.quantityAvailable) -
        Number(donationPending?.total ?? 0);

      if (Number(quantity) > availableAfterOffers) {
        throw new OfferError(
          `Only ${Math.max(0, availableAfterOffers)} ${donation.quantityUnit} remain available after your pending offers.`,
        );
      }

      // Also ensure concurrent donor offers do not exceed the
      // recipient's remaining requested quantity.
      const [requestPending] = await tx
        .select({
          total: sql<string>`
            COALESCE(SUM(${donationAllocations.quantityAllocated}), 0)
          `,
        })
        .from(donationAllocations)
        .where(
  and(
    eq(
      donationAllocations.foodRequestId,
      foodRequest.id,
    ),
    inArray(donationAllocations.status, [
      "requested",
      "accepted",
      "ready_for_pickup",
      "in_transit",
      "delivered",
      "failed",
    ]),
  ),
);

      const requestRemainingAfterOffers =
        Number(foodRequest.quantityRemaining) -
        Number(requestPending?.total ?? 0);

      if (Number(quantity) > requestRemainingAfterOffers) {
        throw new OfferError(
          `Only ${Math.max(0, requestRemainingAfterOffers)} ${foodRequest.quantityUnit} remain unoffered for this request.`,
        );
      }

      // Prevent duplicate active offers from the same donation.
      const [existingOffer] = await tx
        .select({
          id: donationAllocations.id,
        })
        .from(donationAllocations)
        .where(
          and(
            eq(donationAllocations.donationId, donation.id),
            eq(
              donationAllocations.foodRequestId,
              foodRequest.id,
            ),
            inArray(donationAllocations.status, [
              "requested",
              "accepted",
              "ready_for_pickup",
              "in_transit",
            ]),
          ),
        )
        .limit(1);

      if (existingOffer) {
        throw new OfferError(
          "You already have an active offer for this request using that donation.",
          409,
        );
      }

      const [allocation] = await tx
        .insert(donationAllocations)
        .values({
          donationId: donation.id,
          foodRequestId: foodRequest.id,
          recipientUserId: foodRequest.receiverUserId,
          recipientOrganizationId:
            foodRequest.receiverOrganizationId,
          quantityAllocated: Number(quantity).toFixed(3),
          status: "requested",
          receiverMessage: `NourishNet fulfilment offer from ${donation.title}.`,
        })
        .returning({
          id: donationAllocations.id,
        });

      if (!allocation) {
        throw new Error("Could not create the fulfilment offer.");
      }

      await tx.insert(notifications).values({
        userId: foodRequest.receiverUserId,
        channel: "in_app",
        notificationType: "donation_offer_received",
        title: "A donor offered food for your request",
        message: `A donor offered ${quantity} ${foodRequest.quantityUnit} for your food request.`,
        payload: {
          foodRequestId: foodRequest.id,
          donationId: donation.id,
          allocationId: allocation.id,
        },
      });

      return allocation;
    });

    return NextResponse.json(
      {
        ok: true,
        allocation: {
          id: result.id,
          status: "requested",
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof OfferError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Community request offer failed:", error);

    return NextResponse.json(
      { error: "Could not send your fulfilment offer." },
      { status: 500 },
    );
  }
}