import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  and,
  eq,
  isNotNull,
  isNull,
} from "drizzle-orm";
import {
  createHash,
  randomBytes,
} from "node:crypto";

import { db } from "@/lib/db";

import {
  appUsers,
  deliveryJobs,
  donationAllocations,
  donations,
  handoffVerifications,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class HandoffTokenError extends Error {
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
      throw new HandoffTokenError("Please sign in first.", 401);
    }

    const { jobId } = await params;

    if (!uuidPattern.test(jobId)) {
      throw new HandoffTokenError("Invalid delivery job ID.", 400);
    }

    const body = await request.json().catch(() => null);
    const stage = body?.stage;

    if (stage !== "pickup" && stage !== "delivery") {
      throw new HandoffTokenError(
        "Choose pickup or delivery verification.",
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

    if (!account || account.status !== "active") {
      throw new HandoffTokenError(
        "Your NourishNet account is not active.",
        403,
      );
    }

    const result = await db.transaction(async (tx) => {
      // Serialise token generation and verification by locking the job.
      const [job] = await tx
        .select({
          id: deliveryJobs.id,
          allocationId: deliveryJobs.allocationId,
          volunteerUserId: deliveryJobs.volunteerUserId,
          status: deliveryJobs.status,
        })
        .from(deliveryJobs)
        .where(eq(deliveryJobs.id, jobId))
        .for("update");

      if (!job) {
        throw new HandoffTokenError(
          "Delivery job not found.",
          404,
        );
      }

      const [allocation] = await tx
        .select({
          id: donationAllocations.id,
          donationId: donationAllocations.donationId,
          recipientUserId: donationAllocations.recipientUserId,
        })
        .from(donationAllocations)
        .where(
          eq(donationAllocations.id, job.allocationId),
        )
        .for("update");

      if (!allocation) {
        throw new HandoffTokenError(
          "Delivery allocation not found.",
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
        throw new HandoffTokenError(
          "Original donation not found.",
          404,
        );
      }

      if (stage === "pickup") {
        if (
          account.role !== "food_donor" ||
          donation.donorUserId !== account.id
        ) {
          throw new HandoffTokenError(
            "Only the donor who owns this donation can generate its pickup QR.",
            403,
          );
        }

        if (
          !job.volunteerUserId ||
          !["accepted", "pickup_in_progress"].includes(job.status)
        ) {
          throw new HandoffTokenError(
            "The pickup QR becomes available after a volunteer accepts the delivery.",
            409,
          );
        }
      }

      if (stage === "delivery") {
        if (
          account.role !== "food_recipient" ||
          allocation.recipientUserId !== account.id
        ) {
          throw new HandoffTokenError(
            "Only the recipient assigned to this delivery can generate its delivery QR.",
            403,
          );
        }

        if (
          !job.volunteerUserId ||
          job.status !== "in_transit"
        ) {
          throw new HandoffTokenError(
            "The delivery QR becomes available after the volunteer verifies pickup.",
            409,
          );
        }
      }

      // Once a handoff is verified, it cannot be re-issued.
      const [verified] = await tx
        .select({
          id: handoffVerifications.id,
        })
        .from(handoffVerifications)
        .where(
          and(
            eq(handoffVerifications.deliveryJobId, job.id),
            eq(handoffVerifications.stage, stage),
            isNotNull(handoffVerifications.verifiedAt),
          ),
        )
        .limit(1);

      if (verified) {
        throw new HandoffTokenError(
          "This handoff has already been verified.",
          409,
        );
      }

      const now = new Date();
      const nowIso = now.toISOString();

      // Expire any previously issued, unused code for this stage.
      await tx
        .update(handoffVerifications)
        .set({ expiresAt: nowIso })
        .where(
          and(
            eq(handoffVerifications.deliveryJobId, job.id),
            eq(handoffVerifications.stage, stage),
            isNull(handoffVerifications.verifiedAt),
          ),
        );

      const token = randomBytes(32).toString("base64url");

      const expiresAt = new Date(
        now.getTime() + 10 * 60 * 1000,
      ).toISOString();

      await tx
        .insert(handoffVerifications)
        .values({
          deliveryJobId: job.id,
          stage,
          method: "qr",
          tokenHash: hashToken(token),
          createdByUserId: account.id,
          expiresAt,
          failedAttempts: 0,
          createdAt: nowIso,
        });

      return {
        token,
        expiresAt,
        stage,
      };
    });

    return NextResponse.json({
      ok: true,
      token: result.token,
      stage: result.stage,
      expiresAt: result.expiresAt,
      message:
        stage === "pickup"
          ? "Pickup QR created. Show it to the assigned volunteer."
          : "Delivery QR created. Show it to the assigned volunteer.",
    });
  } catch (error) {
    if (error instanceof HandoffTokenError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Handoff QR generation failed:", error);

    return NextResponse.json(
      { error: "Could not generate the handoff QR." },
      { status: 500 },
    );
  }
}