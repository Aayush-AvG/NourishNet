import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  donations,
  donationAllocations,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class CancelOfferError extends Error {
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
    const { userId } = await auth();

    if (!userId) {
      throw new CancelOfferError("Please sign in first.", 401);
    }

    const { allocationId } = await params;

    if (!uuidPattern.test(allocationId)) {
      throw new CancelOfferError("Invalid offer ID.", 400);
    }

    const body = await request.json().catch(() => null);

    const note =
      body && typeof body.note === "string"
        ? body.note.trim()
        : "";

    if (note.length > 500) {
      throw new CancelOfferError(
        "The cancellation note cannot exceed 500 characters.",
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
      throw new CancelOfferError(
        "Your NourishNet account is unavailable.",
        403,
      );
    }

    const result = await db.transaction(async (tx) => {
      // Lock the allocation to prevent simultaneous decisions.
      const [allocation] = await tx
        .select({
          id: donationAllocations.id,
          donationId: donationAllocations.donationId,
          recipientUserId: donationAllocations.recipientUserId,
          status: donationAllocations.status,
          decisionNote: donationAllocations.decisionNote,
        })
        .from(donationAllocations)
        .where(eq(donationAllocations.id, allocationId))
        .for("update");

      if (!allocation) {
        throw new CancelOfferError("Offer not found.", 404);
      }

      // Confirm who owns the original donation.
      const [donation] = await tx
        .select({
          id: donations.id,
          donorUserId: donations.donorUserId,
        })
        .from(donations)
        .where(eq(donations.id, allocation.donationId))
        .limit(1);

      if (!donation) {
        throw new CancelOfferError(
          "The original donation could not be found.",
          404,
        );
      }

      const isDonor = donation.donorUserId === account.id;
      const isRecipient =
        allocation.recipientUserId === account.id;
      const isAdmin = account.role === "admin";

      if (!isDonor && !isRecipient && !isAdmin) {
        throw new CancelOfferError(
          "You are not authorized to cancel this offer.",
          403,
        );
      }

      if (
        !["requested", "accepted"].includes(allocation.status)
      ) {
        throw new CancelOfferError(
          "This offer can no longer be cancelled.",
          409,
        );
      }

      // A pending offer is withdrawn by its donor.
      // The recipient should use Decline instead.
      if (
        allocation.status === "requested" &&
        !isDonor &&
        !isAdmin
      ) {
        throw new CancelOfferError(
          "Use the Decline action to reject a pending offer.",
          409,
        );
      }

      const actor =
        isAdmin
          ? "Administrator cancelled the offer"
          : isDonor
            ? "Donor cancelled the offer"
            : "Recipient cancelled the accepted offer";

      const auditNote = note
        ? `${actor}: ${note}`
        : actor;

      const combinedNote = [
        allocation.decisionNote?.trim(),
        auditNote,
      ]
        .filter(Boolean)
        .join("\n");

      const now = new Date().toISOString();

      const [updated] = await tx
        .update(donationAllocations)
        .set({
          status: "cancelled",
          decisionNote: combinedNote,
          updatedAt: now,
        })
        .where(
          and(
            eq(donationAllocations.id, allocation.id),
            inArray(donationAllocations.status, [
              "requested",
              "accepted",
            ]),
          ),
        )
        .returning({
          id: donationAllocations.id,
          status: donationAllocations.status,
          quantityAllocated:
            donationAllocations.quantityAllocated,
        });

      if (!updated) {
        throw new CancelOfferError(
          "This offer has already been processed.",
          409,
        );
      }

      return updated;
    });

    return NextResponse.json({
      ok: true,
      allocation: result,
      message: "Donation offer cancelled successfully.",
    });
  } catch (error) {
    if (error instanceof CancelOfferError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Donation offer cancellation failed:", error);

    return NextResponse.json(
      { error: "Could not cancel this donation offer." },
      { status: 500 },
    );
  }
}