import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  deliveryJobs,
  deliveryEvents,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class CancelError extends Error {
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
      throw new CancelError("Please sign in first.", 401);
    }

    const { jobId } = await params;

    if (!uuidPattern.test(jobId)) {
      throw new CancelError("Invalid delivery job ID.", 400);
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
      throw new CancelError(
        "Only active volunteers can cancel their assignments.",
        403,
      );
    }

    const result = await db.transaction(async (tx) => {
      const [job] = await tx
        .select({
          id: deliveryJobs.id,
          volunteerUserId: deliveryJobs.volunteerUserId,
          status: deliveryJobs.status,
          pickedUpAt: deliveryJobs.pickedUpAt,
          pickupLocationId: deliveryJobs.pickupLocationId,
        })
        .from(deliveryJobs)
        .where(eq(deliveryJobs.id, jobId))
        .for("update");

      if (!job) {
        throw new CancelError("Delivery job not found.", 404);
      }

      if (job.volunteerUserId !== account.id) {
        throw new CancelError(
          "This delivery is not assigned to you.",
          403,
        );
      }

      if (job.pickedUpAt) {
        throw new CancelError(
          "You cannot cancel after collecting the food. Please report a delivery issue instead.",
          409,
        );
      }

      if (
        job.status !== "accepted" &&
        job.status !== "pickup_in_progress"
      ) {
        throw new CancelError(
          "This assignment can no longer be cancelled.",
          409,
        );
      }

      const now = new Date().toISOString();

      const [updated] = await tx
        .update(deliveryJobs)
        .set({
          volunteerUserId: null,
          status: "awaiting_volunteer",
          assignedAt: null,
          acceptedAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(deliveryJobs.id, job.id),
            eq(deliveryJobs.volunteerUserId, account.id),
          ),
        )
        .returning({
          id: deliveryJobs.id,
          status: deliveryJobs.status,
        });

      if (!updated) {
        throw new CancelError(
          "Could not release this assignment.",
          409,
        );
      }

      await tx.insert(deliveryEvents).values({
        deliveryJobId: job.id,
        actorUserId: account.id,
        eventType: "note_added",
        note:
          "Volunteer cancelled the assignment before food pickup. Delivery returned to available opportunities.",
        locationId: job.pickupLocationId,
        metadata: {
          action: "volunteer_cancelled_assignment",
          volunteerUserId: account.id,
          previousStatus: job.status,
          newStatus: "awaiting_volunteer",
          cancelledAt: now,
        },
        occurredAt: now,
      });

      return updated;
    });

    return NextResponse.json({
      ok: true,
      status: result.status,
      message:
        "Assignment cancelled. The delivery is available to other volunteers again.",
    });
  } catch (error) {
    if (error instanceof CancelError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Volunteer assignment cancellation failed:", error);

    return NextResponse.json(
      {
        error: "Could not cancel this volunteer assignment.",
      },
      { status: 500 },
    );
  }
}
