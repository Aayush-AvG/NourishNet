import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  donations,
  donationAllocations,
  deliveryJobs,
  deliveryEvents,
  foodRequests,
  organizations,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class DecisionError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ allocationId: string }>;
  },
) {
  try {
    /* ======================================================
       AUTHENTICATION
    ====================================================== */

    const { userId } = await auth();

    if (!userId) {
      throw new DecisionError(
        "Please sign in first.",
        401,
      );
    }

    const { allocationId } = await params;

    if (!uuidPattern.test(allocationId)) {
      throw new DecisionError(
        "Invalid offer ID.",
        400,
      );
    }

    const body = await request.json().catch(() => null);

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      throw new DecisionError(
        "Invalid decision details.",
      );
    }

    const decision = body.decision;

    if (
      decision !== "accept" &&
      decision !== "reject"
    ) {
      throw new DecisionError(
        "Choose whether to accept or reject this offer.",
      );
    }

    const decisionNote =
      typeof body.note === "string"
        ? body.note.trim()
        : "";

    if (decisionNote.length > 500) {
      throw new DecisionError(
        "The decision note cannot exceed 500 characters.",
      );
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
      !["food_recipient", "admin"].includes(account.role)
    ) {
      throw new DecisionError(
        "Only active recipient accounts can respond to donation offers.",
        403,
      );
    }

    /* ======================================================
       TRANSACTION
    ====================================================== */

    const result = await db.transaction(async (tx) => {
      // Lock allocation to prevent concurrent decisions.
      const [allocation] = await tx
        .select({
          id: donationAllocations.id,
          donationId: donationAllocations.donationId,
          foodRequestId: donationAllocations.foodRequestId,
          recipientUserId: donationAllocations.recipientUserId,
          recipientOrganizationId:
            donationAllocations.recipientOrganizationId,
          quantityAllocated:
            donationAllocations.quantityAllocated,
          status: donationAllocations.status,
        })
        .from(donationAllocations)
        .where(
          eq(donationAllocations.id, allocationId),
        )
        .for("update");

      if (!allocation) {
        throw new DecisionError(
          "Donation offer not found.",
          404,
        );
      }

      if (
        account.role !== "admin" &&
        allocation.recipientUserId !== account.id
      ) {
        throw new DecisionError(
          "This donation offer does not belong to your account.",
          403,
        );
      }

      if (allocation.status !== "requested") {
        throw new DecisionError(
          "This offer has already been processed.",
          409,
        );
      }

      // Lock the donation because its availability can
      // be affected by other allocations.
      const [donation] = await tx
        .select({
          id: donations.id,
          donorUserId: donations.donorUserId,
          pickupLocationId: donations.pickupLocationId,
          pickupStartsAt: donations.pickupStartsAt,
          status: donations.status,
          pickupDeadlineAt: donations.pickupDeadlineAt,
        })
        .from(donations)
        .where(eq(donations.id, allocation.donationId))
        .for("update");

      if (!donation) {
        throw new DecisionError(
          "The original donation could not be found.",
          404,
        );
      }

      /* ======================================================
         ACCEPTANCE VALIDATION
      ====================================================== */

      if (decision === "accept") {
        if (
          !["published", "partially_allocated"].includes(
            donation.status,
          ) ||
          new Date(donation.pickupDeadlineAt).getTime() <=
            Date.now()
        ) {
          throw new DecisionError(
            "This donation is no longer available for acceptance.",
            409,
          );
        }

        if (
          !Number.isFinite(Number(allocation.quantityAllocated)) ||
          Number(allocation.quantityAllocated) <= 0
        ) {
          throw new DecisionError(
            "This offer has an invalid quantity.",
            409,
          );
        }
      }

      /* ======================================================
         RESOLVE RECIPIENT DELIVERY LOCATION
      ====================================================== */

      let dropoffLocationId: string | null = null;

      if (decision === "accept") {
        // First preference: saved location on linked food request.
        if (allocation.foodRequestId) {
          const [foodRequest] = await tx
            .select({
              id: foodRequests.id,
              deliveryLocationId:
                foodRequests.deliveryLocationId,
              receiverUserId:
                foodRequests.receiverUserId,
              receiverOrganizationId:
                foodRequests.receiverOrganizationId,
              status: foodRequests.status,
              neededBy: foodRequests.neededBy,
            })
            .from(foodRequests)
            .where(
              eq(
                foodRequests.id,
                allocation.foodRequestId,
              ),
            )
            .for("update");

          if (
            !foodRequest ||
            !["open", "partially_fulfilled"].includes(
              foodRequest.status,
            )
          ) {
            throw new DecisionError(
              "The associated food request is no longer active.",
              409,
            );
          }

          if (
            foodRequest.receiverUserId !==
            allocation.recipientUserId
          ) {
            throw new DecisionError(
              "The recipient does not match the associated food request.",
              409,
            );
          }

          if (
            allocation.recipientOrganizationId &&
            foodRequest.receiverOrganizationId !==
              allocation.recipientOrganizationId
          ) {
            throw new DecisionError(
              "The recipient organization does not match the food request.",
              409,
            );
          }

          dropoffLocationId =
            foodRequest.deliveryLocationId;
        }

        // Second preference: recipient organization location.
        if (
          !dropoffLocationId &&
          allocation.recipientOrganizationId
        ) {
          const [organization] = await tx
            .select({
              locationId: organizations.locationId,
            })
            .from(organizations)
            .where(
              eq(
                organizations.id,
                allocation.recipientOrganizationId,
              ),
            )
            .limit(1);

          dropoffLocationId =
            organization?.locationId ?? null;
        }

        // Final fallback: recipient's saved profile location.
        if (!dropoffLocationId) {
          const [recipient] = await tx
            .select({
              defaultLocationId:
                appUsers.defaultLocationId,
            })
            .from(appUsers)
            .where(
              eq(
                appUsers.id,
                allocation.recipientUserId,
              ),
            )
            .limit(1);

          dropoffLocationId =
            recipient?.defaultLocationId ?? null;
        }

        if (!dropoffLocationId) {
          throw new DecisionError(
            "The recipient has no saved delivery location. Please update the food request or profile location before accepting this offer.",
            409,
          );
        }
      }

      /* ======================================================
         UPDATE ALLOCATION
      ====================================================== */

      const now = new Date().toISOString();

      const newStatus =
        decision === "accept"
          ? "accepted"
          : "rejected";

      const [updated] = await tx
        .update(donationAllocations)
        .set({
          status: newStatus,
          decisionNote: decisionNote || null,
          acceptedAt:
            decision === "accept" ? now : null,
          updatedAt: now,
        })
        .where(eq(donationAllocations.id, allocation.id))
        .returning({
          id: donationAllocations.id,
          status: donationAllocations.status,
          quantityAllocated:
            donationAllocations.quantityAllocated,
        });

      if (!updated) {
        throw new Error(
          "Could not update the donation offer.",
        );
      }

      /* ======================================================
         CREATE VOLUNTEER DELIVERY JOB
      ====================================================== */

      let deliveryJobId: string | null = null;

      if (
        decision === "accept" &&
        dropoffLocationId
      ) {
        const [job] = await tx
          .insert(deliveryJobs)
          .values({
            allocationId: allocation.id,
            pickupLocationId: donation.pickupLocationId,
            dropoffLocationId,
            scheduledPickupAt: donation.pickupStartsAt,
            status: "awaiting_volunteer",
            createdAt: now,
            updatedAt: now,
          })
          .returning({
            id: deliveryJobs.id,
          });

        if (!job) {
          throw new Error(
            "Could not create the volunteer delivery job.",
          );
        }

        deliveryJobId = job.id;

        /* ======================================================
           RECORD DELIVERY CREATION EVENT
        ====================================================== */

        await tx
          .insert(deliveryEvents)
          .values({
            deliveryJobId: job.id,
            actorUserId: account.id,
            eventType: "job_created",
            note:
              "Delivery job created after recipient accepted the donation offer.",
            locationId: donation.pickupLocationId,
            metadata: {
              allocationId: allocation.id,
              donationId: donation.id,
              recipientUserId: allocation.recipientUserId,
            },
            occurredAt: now,
          });
      }

      return {
        ...updated,
        deliveryJobId,
      };
    });

    /* ======================================================
       RESPONSE
    ====================================================== */

    return NextResponse.json({
      ok: true,
      allocation: result,
      deliveryJobId: result.deliveryJobId,
      message:
        decision === "accept"
          ? "Donation offer accepted. A volunteer delivery opportunity has been created."
          : "Donation offer declined.",
    });
  } catch (error) {
    if (error instanceof DecisionError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error(
      "Donation offer decision failed:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Could not process this donation offer.",
      },
      { status: 500 },
    );
  }
}