
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  and,
  desc,
  eq,
  gt,
  isNull,
} from "drizzle-orm";
import { createHash } from "node:crypto";

import { db } from "@/lib/db";

import {
  appUsers,
  deliveryJobs,
  deliveryEvents,
  donationAllocations,
  donations,
  foodRequests,
  handoffVerifications,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class VerificationError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hashToken(token: string) {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

export async function POST(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ jobId: string }>;
  },
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      throw new VerificationError(
        "Please sign in first.",
        401,
      );
    }

    const { jobId } = await params;

    if (!uuidPattern.test(jobId)) {
      throw new VerificationError(
        "Invalid delivery job ID.",
        400,
      );
    }

    const body = await request.json().catch(() => null);

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      throw new VerificationError(
        "Invalid QR verification request.",
      );
    }

    const stage = body.stage;
    const token =
      typeof body.token === "string"
        ? body.token.trim()
        : "";

    if (stage !== "pickup" && stage !== "delivery") {
      throw new VerificationError(
        "Invalid verification stage.",
      );
    }

    if (token.length < 20 || token.length > 200) {
      throw new VerificationError(
        "The QR code is invalid or unreadable.",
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
      account.role !== "volunteer"
    ) {
      throw new VerificationError(
        "Only an active volunteer can verify a delivery.",
        403,
      );
    }

    const tokenHash = hashToken(token);
    const now = new Date().toISOString();

    const result = await db.transaction(async (tx) => {
      const [job] = await tx
        .select({
          id: deliveryJobs.id,
          allocationId: deliveryJobs.allocationId,
          volunteerUserId: deliveryJobs.volunteerUserId,
          status: deliveryJobs.status,
          assignedAt: deliveryJobs.assignedAt,
          pickedUpAt: deliveryJobs.pickedUpAt,
          pickupLocationId: deliveryJobs.pickupLocationId,
          dropoffLocationId: deliveryJobs.dropoffLocationId,
        })
        .from(deliveryJobs)
        .where(eq(deliveryJobs.id, jobId))
        .for("update");

      if (!job) {
        throw new VerificationError(
          "Delivery job not found.",
          404,
        );
      }

      if (job.volunteerUserId !== account.id) {
        throw new VerificationError(
          "This delivery is not assigned to you.",
          403,
        );
      }

      const [allocation] = await tx
        .select({
          id: donationAllocations.id,
          donationId: donationAllocations.donationId,
          foodRequestId: donationAllocations.foodRequestId,
          recipientUserId: donationAllocations.recipientUserId,
          quantityAllocated: donationAllocations.quantityAllocated,
          status: donationAllocations.status,
        })
        .from(donationAllocations)
        .where(
          eq(donationAllocations.id, job.allocationId),
        )
        .for("update");

      if (!allocation) {
        throw new VerificationError(
          "Donation allocation not found.",
          404,
        );
      }

      const [donation] = await tx
        .select({
          donorUserId: donations.donorUserId,
        })
        .from(donations)
        .where(eq(donations.id, allocation.donationId))
        .limit(1);

      if (!donation) {
        throw new VerificationError(
          "Original donation not found.",
          404,
        );
      }

      /* ======================================================
         RECOGNISE A QR THAT BELONGS TO THIS JOB

         This must happen before the normal stage checks.
         Otherwise, scanning a pickup QR in delivery mode
         looks like an expired QR and can consume attempts
         against the recipient's actual delivery QR.
      ====================================================== */

      const [matchedToken] = await tx
        .select({
          id: handoffVerifications.id,
          stage: handoffVerifications.stage,
          verifiedAt: handoffVerifications.verifiedAt,
        })
        .from(handoffVerifications)
        .where(
          and(
            eq(
              handoffVerifications.deliveryJobId,
              job.id,
            ),
            eq(handoffVerifications.method, "qr"),
            eq(handoffVerifications.tokenHash, tokenHash),
          ),
        )
        .orderBy(
          desc(handoffVerifications.createdAt),
        )
        .limit(1);

      /*
       * The volunteer scanned a QR from the wrong stage.
       * Give a useful message instead of recording a failed
       * attempt against the correct stage's pending QR.
       */
      if (matchedToken && matchedToken.stage !== stage) {
        if (matchedToken.stage === "pickup") {
          return {
            ok: false as const,
            message:
              "This is the donor's pickup QR, not the recipient's delivery QR. Pickup has already been verified. Ask the recipient to display their Delivery Verification QR.",
          };
        }

        return {
          ok: false as const,
          message:
            "This is the recipient's delivery QR. You selected pickup scanning. Switch to delivery verification and scan this code there.",
        };
      }

      /*
       * The exact same QR was already consumed.
       *
       * Return the current completed stage rather than
       * misleading the volunteer with an expired message.
       */
      if (matchedToken?.verifiedAt) {
        if (
          stage === "pickup" &&
          job.pickedUpAt &&
          (
            job.status === "in_transit" ||
            job.status === "delivered"
          ) &&
          (
            allocation.status === "in_transit" ||
            allocation.status === "delivered"
          )
        ) {
          const currentStatus =
            job.status === "delivered"
              ? "delivered" as const
              : "in_transit" as const;

          return {
            ok: true as const,
            stage: "pickup" as const,
            status: currentStatus,
            message:
              currentStatus === "delivered"
                ? "Pickup and delivery have already been verified. This mission is complete."
                : "Pickup was already verified. Food is in transit. Continue to the recipient and scan their delivery QR.",
          };
        }

        if (
          stage === "delivery" &&
          job.status === "delivered" &&
          allocation.status === "delivered"
        ) {
          return {
            ok: true as const,
            stage: "delivery" as const,
            status: "delivered" as const,
            message:
              "Delivery was already verified. This mission is complete.",
          };
        }

        return {
          ok: false as const,
          message:
            "This QR code has already been used. Check the current delivery stage before scanning again.",
        };
      }

      /* ======================================================
         CHECK EXPECTED DELIVERY STAGE
      ====================================================== */

      if (stage === "pickup") {
        if (
          job.status !== "pickup_in_progress" ||
          allocation.status !== "accepted"
        ) {
          throw new VerificationError(
            "Pickup has already been processed or is not valid at the current delivery stage. Check the mission status and use the recipient's delivery QR when the food is in transit.",
            409,
          );
        }
      }

      if (stage === "delivery") {
        if (
          job.status !== "in_transit" ||
          allocation.status !== "in_transit" ||
          !job.pickedUpAt
        ) {
          throw new VerificationError(
            "Delivery verification is available only after pickup has been verified.",
            409,
          );
        }
      }

      /* ======================================================
         REQUIRE RECORDED ARRIVAL
      ====================================================== */

      const requiredArrivalAction =
        stage === "pickup"
          ? "arrived_at_pickup"
          : "arrived_at_delivery";

      const arrivalEvents = await tx
        .select({
          metadata: deliveryEvents.metadata,
          occurredAt: deliveryEvents.occurredAt,
        })
        .from(deliveryEvents)
        .where(
          and(
            eq(deliveryEvents.deliveryJobId, job.id),
            eq(deliveryEvents.eventType, "note_added"),
          ),
        )
        .orderBy(desc(deliveryEvents.occurredAt))
        .limit(50);

      const arrivalConfirmed = arrivalEvents.some((event) => {
        const metadata =
          event.metadata as Record<string, unknown>;

        if (
          metadata?.action !== requiredArrivalAction ||
          metadata?.volunteerUserId !== account.id
        ) {
          return false;
        }

        const eventTime =
          new Date(event.occurredAt).getTime();

        if (stage === "pickup") {
          return (
            !job.assignedAt ||
            eventTime >= new Date(job.assignedAt).getTime()
          );
        }

        return (
          Boolean(job.pickedUpAt) &&
          eventTime >= new Date(job.pickedUpAt!).getTime()
        );
      });

      if (!arrivalConfirmed) {
        throw new VerificationError(
          stage === "pickup"
            ? "Confirm that you have arrived at the donor pickup location before scanning the pickup QR."
            : "Confirm that you have arrived at the recipient location before scanning the delivery QR.",
          409,
        );
      }

      /* ======================================================
         FIND VALID, UNUSED QR TOKEN
      ====================================================== */

      const [verification] = await tx
        .select({
          id: handoffVerifications.id,
          createdByUserId:
            handoffVerifications.createdByUserId,
        })
        .from(handoffVerifications)
        .where(
          and(
            eq(
              handoffVerifications.deliveryJobId,
              job.id,
            ),
            eq(handoffVerifications.stage, stage),
            eq(handoffVerifications.method, "qr"),
            eq(handoffVerifications.tokenHash, tokenHash),
            isNull(handoffVerifications.verifiedAt),
            gt(handoffVerifications.expiresAt, now),
          ),
        )
        .limit(1);

      if (!verification) {
        const [pending] = await tx
          .select({
            id: handoffVerifications.id,
            failedAttempts:
              handoffVerifications.failedAttempts,
          })
          .from(handoffVerifications)
          .where(
            and(
              eq(
                handoffVerifications.deliveryJobId,
                job.id,
              ),
              eq(handoffVerifications.stage, stage),
              eq(handoffVerifications.method, "qr"),
              isNull(handoffVerifications.verifiedAt),
              gt(handoffVerifications.expiresAt, now),
            ),
          )
          .orderBy(
            desc(handoffVerifications.createdAt),
          )
          .limit(1);

        if (pending) {
          const attempts = pending.failedAttempts + 1;

          await tx
            .update(handoffVerifications)
            .set(
              attempts >= 5
                ? {
                    failedAttempts: attempts,
                    expiresAt: now,
                  }
                : {
                    failedAttempts: attempts,
                  },
            )
            .where(
              eq(handoffVerifications.id, pending.id),
            );

          return {
            ok: false as const,
            message:
              attempts >= 5
                ? "Too many failed scans. Ask for a new QR code."
                : "Invalid QR code. Please scan the current code.",
          };
        }

        return {
          ok: false as const,
          message:
            "This QR code has expired or has already been used. Ask for a fresh code.",
        };
      }

      /* ======================================================
         CONFIRM QR ISSUER
      ====================================================== */

      if (
        stage === "pickup" &&
        verification.createdByUserId !== donation.donorUserId
      ) {
        throw new VerificationError(
          "This pickup QR was not issued by the donation owner.",
          403,
        );
      }

      if (
        stage === "delivery" &&
        verification.createdByUserId !==
          allocation.recipientUserId
      ) {
        throw new VerificationError(
          "This delivery QR was not issued by the assigned recipient.",
          403,
        );
      }

      /* ======================================================
         CONSUME TOKEN
      ====================================================== */

      const [consumedToken] = await tx
        .update(handoffVerifications)
        .set({
          verifiedAt: now,
          verifiedByUserId: account.id,
        })
        .where(
          and(
            eq(handoffVerifications.id, verification.id),
            isNull(handoffVerifications.verifiedAt),
          ),
        )
        .returning({
          id: handoffVerifications.id,
        });

      if (!consumedToken) {
        throw new VerificationError(
          "This QR code has already been used.",
          409,
        );
      }

      /* ======================================================
         PICKUP VERIFIED
      ====================================================== */

      if (stage === "pickup") {
        await tx
          .update(deliveryJobs)
          .set({
            status: "in_transit",
            pickedUpAt: now,
            updatedAt: now,
          })
          .where(eq(deliveryJobs.id, job.id));

        await tx
          .update(donationAllocations)
          .set({
            status: "in_transit",
            updatedAt: now,
          })
          .where(
            eq(donationAllocations.id, allocation.id),
          );

        await tx.insert(deliveryEvents).values([
          {
            deliveryJobId: job.id,
            actorUserId: account.id,
            eventType: "pickup_verified",
            note: "Donor pickup QR successfully verified.",
            locationId: job.pickupLocationId,
            metadata: {
              verificationId: verification.id,
              stage: "pickup",
            },
            occurredAt: now,
          },
          {
            deliveryJobId: job.id,
            actorUserId: account.id,
            eventType: "food_picked_up",
            note: "Food handed over to the assigned volunteer.",
            locationId: job.pickupLocationId,
            metadata: {
              volunteerUserId: account.id,
            },
            occurredAt: now,
          },
          {
            deliveryJobId: job.id,
            actorUserId: account.id,
            eventType: "in_transit",
            note: "Volunteer is travelling to the recipient.",
            locationId: job.pickupLocationId,
            metadata: {},
            occurredAt: now,
          },
        ]);

        return {
          ok: true as const,
          stage: "pickup" as const,
          status: "in_transit" as const,
          message:
            "Pickup verified. Food collected. Your route has switched to the recipient.",
        };
      }

      /* ======================================================
         DELIVERY VERIFIED
      ====================================================== */

      await tx
        .update(deliveryJobs)
        .set({
          status: "delivered",
          deliveredAt: now,
          updatedAt: now,
        })
        .where(eq(deliveryJobs.id, job.id));

      await tx
        .update(donationAllocations)
        .set({
          status: "delivered",
          deliveredAt: now,
          updatedAt: now,
        })
        .where(
          eq(donationAllocations.id, allocation.id),
        );

      if (allocation.foodRequestId) {
        const [foodRequest] = await tx
          .select({
            id: foodRequests.id,
            quantityRemaining:
              foodRequests.quantityRemaining,
            status: foodRequests.status,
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
          foodRequest &&
          ["open", "partially_fulfilled"].includes(
            foodRequest.status,
          )
        ) {
          const remaining = Number(
            foodRequest.quantityRemaining,
          );

          const delivered = Number(
            allocation.quantityAllocated,
          );

          const nextRemaining = Math.max(
            0,
            remaining - delivered,
          );

          await tx
            .update(foodRequests)
            .set({
              quantityRemaining: String(nextRemaining),
              status:
                nextRemaining <= 0
                  ? "fulfilled"
                  : "partially_fulfilled",
              updatedAt: now,
            })
            .where(
              eq(foodRequests.id, foodRequest.id),
            );
        }
      }

      await tx.insert(deliveryEvents).values([
        {
          deliveryJobId: job.id,
          actorUserId: account.id,
          eventType: "delivery_verified",
          note: "Recipient delivery QR successfully verified.",
          locationId: job.dropoffLocationId,
          metadata: {
            verificationId: verification.id,
            stage: "delivery",
          },
          occurredAt: now,
        },
        {
          deliveryJobId: job.id,
          actorUserId: account.id,
          eventType: "food_delivered",
          note: "Food successfully handed over to the recipient.",
          locationId: job.dropoffLocationId,
          metadata: {
            volunteerUserId: account.id,
            allocationId: allocation.id,
          },
          occurredAt: now,
        },
      ]);

      return {
        ok: true as const,
        stage: "delivery" as const,
        status: "delivered" as const,
        message:
          "Delivery verified. The food handoff is complete. Thank you for supporting NourishNet.",
      };
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.message },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      stage: result.stage,
      status: result.status,
      message: result.message,
    });
  } catch (error) {
    if (error instanceof VerificationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error(
      "Delivery QR verification failed:",
      error,
    );

    return NextResponse.json(
      { error: "Could not verify this handoff." },
      { status: 500 },
    );
  }
}
