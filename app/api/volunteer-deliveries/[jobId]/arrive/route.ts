
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull, desc } from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  deliveryJobs,
  deliveryEvents,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class ArrivalError extends Error {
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
  request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      throw new ArrivalError("Please sign in first.", 401);
    }

    const { jobId } = await params;

    if (!uuidPattern.test(jobId)) {
      throw new ArrivalError("Invalid delivery job ID.", 400);
    }

    const body = await request.json().catch(() => null);

    const stage = body?.stage;

    if (stage !== "pickup" && stage !== "delivery") {
      throw new ArrivalError("Invalid arrival stage.");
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
      throw new ArrivalError(
        "Only active volunteers can confirm arrival.",
        403,
      );
    }

    const result = await db.transaction(async (tx) => {
      const [job] = await tx
        .select({
          id: deliveryJobs.id,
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
        throw new ArrivalError("Delivery job not found.", 404);
      }

      if (job.volunteerUserId !== account.id) {
        throw new ArrivalError(
          "This delivery is not assigned to you.",
          403,
        );
      }

      if (stage === "pickup") {
        if (job.status !== "pickup_in_progress") {
          throw new ArrivalError(
            "Start your delivery journey before confirming pickup arrival.",
            409,
          );
        }
      }

      if (stage === "delivery") {
        if (
          job.status !== "in_transit" ||
          !job.pickedUpAt
        ) {
          throw new ArrivalError(
            "Pickup must be verified before confirming delivery arrival.",
            409,
          );
        }
      }

      const action =
        stage === "pickup"
          ? "arrived_at_pickup"
          : "arrived_at_delivery";

      // Repeated taps are safe. Return success if the same
      // stage has already been confirmed.
      const recentEvents = await tx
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

      const alreadyArrived = recentEvents.some((event) => {
        const metadata =
          event.metadata as Record<string, unknown>;

        if (metadata?.action !== action) {
          return false;
        }

        if (
          stage === "delivery" &&
          job.pickedUpAt &&
          new Date(event.occurredAt).getTime() <
            new Date(job.pickedUpAt).getTime()
        ) {
          return false;
        }

        return true;
      });

      if (alreadyArrived) {
        return {
          arrived: true,
          alreadyArrived: true,
          stage,
        };
      }

      const now = new Date().toISOString();

      await tx.insert(deliveryEvents).values({
        deliveryJobId: job.id,
        actorUserId: account.id,
        eventType: "note_added",
        note:
          stage === "pickup"
            ? "Volunteer confirmed arrival at the donor pickup location."
            : "Volunteer confirmed arrival at the recipient delivery location.",
        locationId:
          stage === "pickup"
            ? job.pickupLocationId
            : job.dropoffLocationId,
        metadata: {
          action,
          stage,
          volunteerUserId: account.id,
          arrivedAt: now,
          manuallyConfirmed: true,
        },
        occurredAt: now,
      });

      return {
        arrived: true,
        alreadyArrived: false,
        stage,
      };
    });

    return NextResponse.json({
      ok: true,
      ...result,
      message:
        stage === "pickup"
          ? "Pickup arrival recorded. You can now verify the donor handoff."
          : "Delivery arrival recorded. You can now verify the recipient handoff.",
    });
  } catch (error) {
    if (error instanceof ArrivalError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Volunteer arrival confirmation failed:", error);

    return NextResponse.json(
      { error: "Could not record your arrival." },
      { status: 500 },
    );
  }
}
