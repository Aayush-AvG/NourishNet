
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

class StartError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      throw new StartError("Please sign in first.", 401);
    }

    const { jobId } = await params;

    if (!uuidPattern.test(jobId)) {
      throw new StartError("Invalid delivery job ID.", 400);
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
      throw new StartError(
        "Only active volunteers can start deliveries.",
        403,
      );
    }

    const result = await db.transaction(async (tx) => {
      const [job] = await tx
        .select({
          id: deliveryJobs.id,
          volunteerUserId: deliveryJobs.volunteerUserId,
          pickupLocationId: deliveryJobs.pickupLocationId,
          status: deliveryJobs.status,
        })
        .from(deliveryJobs)
        .where(eq(deliveryJobs.id, jobId))
        .for("update");

      if (!job) {
        throw new StartError("Delivery job not found.", 404);
      }

      if (job.volunteerUserId !== account.id) {
        throw new StartError(
          "This delivery is not assigned to you.",
          403,
        );
      }

      // Starting an already-active mission is safe and
      // should not create duplicate timeline events.
      if (
        [
          "pickup_in_progress",
          "picked_up",
          "in_transit",
        ].includes(job.status)
      ) {
        return {
          id: job.id,
          status: job.status,
          alreadyStarted: true,
        };
      }

      if (
        job.status !== "accepted" &&
        job.status !== "assigned"
      ) {
        throw new StartError(
          "This delivery cannot be started in its current status.",
          409,
        );
      }

      const now = new Date().toISOString();

      const [updated] = await tx
        .update(deliveryJobs)
        .set({
          status: "pickup_in_progress",
          updatedAt: now,
        })
        .where(
          and(
            eq(deliveryJobs.id, job.id),
            eq(deliveryJobs.volunteerUserId, account.id),
            eq(deliveryJobs.status, job.status),
          ),
        )
        .returning({
          id: deliveryJobs.id,
          status: deliveryJobs.status,
        });

      if (!updated) {
        throw new StartError(
          "The delivery status changed. Refresh and try again.",
          409,
        );
      }

      await tx.insert(deliveryEvents).values({
        deliveryJobId: job.id,
        actorUserId: account.id,
        eventType: "pickup_started",
        note: "Volunteer started the delivery journey.",
        locationId: job.pickupLocationId,
        metadata: {
          volunteerUserId: account.id,
          startedAt: now,
        },
        occurredAt: now,
      });

      return {
        ...updated,
        alreadyStarted: false,
      };
    });

    return NextResponse.json({
      ok: true,
      delivery: result,
      message: result.alreadyStarted
        ? "Your delivery journey is already active."
        : "Journey started. Navigate to the pickup location.",
    });
  } catch (error) {
    if (error instanceof StartError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Starting volunteer delivery failed:", error);

    return NextResponse.json(
      { error: "Could not start this delivery." },
      { status: 500 },
    );
  }
}
