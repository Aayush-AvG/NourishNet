import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  deliveryJobs,
  deliveryJobDismissals,
  deliveryEvents,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class VolunteerDecisionError extends Error {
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
    params: Promise<{ jobId: string }>;
  },
) {
  try {
    /* ======================================================
       AUTHENTICATION
    ====================================================== */

    const { userId } = await auth();

    if (!userId) {
      throw new VolunteerDecisionError(
        "Please sign in first.",
        401,
      );
    }

    const { jobId } = await params;

    if (!uuidPattern.test(jobId)) {
      throw new VolunteerDecisionError(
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
      throw new VolunteerDecisionError(
        "Invalid delivery decision.",
      );
    }

    const decision = body.decision;

    if (
      decision !== "accept" &&
      decision !== "reject"
    ) {
      throw new VolunteerDecisionError(
        "Choose accept or decline.",
      );
    }

    /* ======================================================
       VERIFY VOLUNTEER ACCOUNT
    ====================================================== */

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
      throw new VolunteerDecisionError(
        "Only active volunteer accounts can respond to delivery jobs.",
        403,
      );
    }

    /* ======================================================
       TRANSACTION
    ====================================================== */

    const result = await db.transaction(async (tx) => {
      // Lock the job to prevent two volunteers
      // from accepting the same opportunity.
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
        throw new VolunteerDecisionError(
          "Delivery opportunity not found.",
          404,
        );
      }

      if (
        job.status !== "awaiting_volunteer" ||
        job.volunteerUserId !== null
      ) {
        throw new VolunteerDecisionError(
          "This delivery has already been claimed or is no longer available.",
          409,
        );
      }

      // Check whether this volunteer previously declined.
      const [previousDismissal] = await tx
        .select({
          id: deliveryJobDismissals.id,
        })
        .from(deliveryJobDismissals)
        .where(
          and(
            eq(
              deliveryJobDismissals.deliveryJobId,
              job.id,
            ),
            eq(
              deliveryJobDismissals.volunteerUserId,
              account.id,
            ),
          ),
        )
        .limit(1);

      /* ======================================================
         ACCEPT DELIVERY
      ====================================================== */

      if (decision === "accept") {
        if (previousDismissal) {
          throw new VolunteerDecisionError(
            "You previously declined this delivery opportunity.",
            409,
          );
        }

        const now = new Date().toISOString();

        // Assign the delivery to this volunteer.
        const [updatedJob] = await tx
          .update(deliveryJobs)
          .set({
            volunteerUserId: account.id,
            status: "accepted",
            assignedAt: now,
            acceptedAt: now,
            updatedAt: now,
          })
          .where(
            and(
              eq(deliveryJobs.id, job.id),
              eq(
                deliveryJobs.status,
                "awaiting_volunteer",
              ),
              isNull(deliveryJobs.volunteerUserId),
            ),
          )
          .returning({
            id: deliveryJobs.id,
            status: deliveryJobs.status,
            volunteerUserId:
              deliveryJobs.volunteerUserId,
            assignedAt: deliveryJobs.assignedAt,
            acceptedAt: deliveryJobs.acceptedAt,
          });

        if (!updatedJob) {
          throw new VolunteerDecisionError(
            "Another volunteer has already accepted this job.",
            409,
          );
        }

        /* ======================================================
           RECORD ASSIGNMENT EVENT
        ====================================================== */

        await tx
          .insert(deliveryEvents)
          .values({
            deliveryJobId: job.id,
            actorUserId: account.id,
            eventType: "volunteer_assigned",
            note: "Delivery assigned to volunteer.",
            locationId: job.pickupLocationId,
            metadata: {
              volunteerUserId: account.id,
              status: "accepted",
            },
            occurredAt: now,
          });

        /* ======================================================
           RECORD ACCEPTANCE EVENT
        ====================================================== */

        await tx
          .insert(deliveryEvents)
          .values({
            deliveryJobId: job.id,
            actorUserId: account.id,
            eventType: "volunteer_accepted",
            note: "Volunteer accepted the delivery assignment.",
            locationId: job.pickupLocationId,
            metadata: {
              volunteerUserId: account.id,
              acceptedAt: now,
            },
            occurredAt: now,
          });

        return {
          ...updatedJob,
          decision: "accepted" as const,
        };
      }

      /* ======================================================
         DECLINE DELIVERY
      ====================================================== */

      // Declining hides the opportunity only for this volunteer.
      // The job remains available to other volunteers.
      await tx
        .insert(deliveryJobDismissals)
        .values({
          deliveryJobId: job.id,
          volunteerUserId: account.id,
        })
        .onConflictDoNothing();

      return {
        id: job.id,
        status: job.status,
        decision: "rejected" as const,
      };
    });

    /* ======================================================
       RESPONSE
    ====================================================== */

    return NextResponse.json({
      ok: true,
      delivery: result,
      message:
        decision === "accept"
          ? "Delivery accepted. It has been assigned to you."
          : "Delivery declined. It has been hidden from your opportunities.",
    });
  } catch (error) {
    if (error instanceof VolunteerDecisionError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error(
      "Volunteer delivery decision failed:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Could not process this delivery decision.",
      },
      { status: 500 },
    );
  }
}