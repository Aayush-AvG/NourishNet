import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  and,
  eq,
  isNull,
} from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  deliveryJobs,
  deliveryEvents,
  donationAllocations,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class PickupError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  _request: Request,
  {
    params,
  }: {
    params: Promise<{ jobId: string }>;
  },
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      throw new PickupError("Please sign in first.", 401);
    }

    const { jobId } = await params;

    if (!uuidPattern.test(jobId)) {
      throw new PickupError("Invalid delivery job ID.", 400);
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
      throw new PickupError(
        "Only an active volunteer can confirm pickup.",
        403,
      );
    }

    const result = await db.transaction(async (tx) => {
      const [job] = await tx
        .select({
          id: deliveryJobs.id,
          allocationId: deliveryJobs.allocationId,
          volunteerUserId: deliveryJobs.volunteerUserId,
          status: deliveryJobs.status,
          pickedUpAt: deliveryJobs.pickedUpAt,
          pickupLocationId: deliveryJobs.pickupLocationId,
        })
        .from(deliveryJobs)
        .where(eq(deliveryJobs.id, jobId))
        .for("update");

      if (!job) {
        throw new PickupError("Delivery job not found.", 404);
      }

      if (job.volunteerUserId !== account.id) {
        throw new PickupError(
          "This delivery is not assigned to you.",
          403,
        );
      }

      // Repeated requests are safe and do not create duplicate events.
      if (job.status === "in_transit") {
        return {
          status: "in_transit" as const,
          pickedUpAt: job.pickedUpAt,
        };
      }

      if (
        job.status !== "pickup_in_progress" &&
        job.status !== "picked_up"
      ) {
        throw new PickupError(
          "Start the journey before confirming food collection.",
          409,
        );
      }

      const [allocation] = await tx
        .select({
          id: donationAllocations.id,
          status: donationAllocations.status,
        })
        .from(donationAllocations)
        .where(
          eq(donationAllocations.id, job.allocationId),
        )
        .for("update");

      if (!allocation) {
        throw new PickupError(
          "Delivery allocation not found.",
          404,
        );
      }

      if (
        allocation.status !== "accepted" &&
        allocation.status !== "ready_for_pickup" &&
        allocation.status !== "in_transit"
      ) {
        throw new PickupError(
          "This allocation is not ready for collection.",
          409,
        );
      }

      const now = new Date().toISOString();
      const pickedUpAt = job.pickedUpAt ?? now;

      await tx
        .update(deliveryJobs)
        .set({
          status: "in_transit",
          pickedUpAt,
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
          eventType: "food_picked_up",
          note: "Volunteer confirmed collection of the donated food.",
          locationId: job.pickupLocationId,
          metadata: {
            volunteerUserId: account.id,
            manuallyConfirmed: true,
          },
          occurredAt: now,
        },
        {
          deliveryJobId: job.id,
          actorUserId: account.id,
          eventType: "in_transit",
          note: "Volunteer is travelling to the recipient.",
          locationId: job.pickupLocationId,
          metadata: {
            volunteerUserId: account.id,
          },
          occurredAt: now,
        },
      ]);

      return {
        status: "in_transit" as const,
        pickedUpAt,
      };
    });

    return NextResponse.json({
      ok: true,
      status: result.status,
      pickedUpAt: result.pickedUpAt,
      message:
        "Food collection confirmed. Continue to the recipient.",
    });
  } catch (error) {
    if (error instanceof PickupError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Volunteer pickup confirmation failed:", error);

    return NextResponse.json(
      { error: "Could not confirm food collection." },
      { status: 500 },
    );
  }
}