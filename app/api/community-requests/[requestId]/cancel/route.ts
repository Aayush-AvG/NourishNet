import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  foodRequests,
  foodRequestAcceptances,
  notifications,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class CancelError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ requestId: string }> },
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      throw new CancelError("Please sign in first.", 401);
    }

    const { requestId } = await params;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        requestId,
      )
    ) {
      throw new CancelError("Invalid request ID.", 400);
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
      throw new CancelError(
        "You cannot cancel this commitment.",
        403,
      );
    }

    const cancelled = await db.transaction(async (tx) => {
      // Lock the request while checking and cancelling its acceptance.
      const [foodRequest] = await tx
        .select({
          id: foodRequests.id,
          title: foodRequests.title,
          receiverUserId: foodRequests.receiverUserId,
          status: foodRequests.status,
        })
        .from(foodRequests)
        .where(eq(foodRequests.id, requestId))
        .for("update");

      if (!foodRequest) {
        throw new CancelError("Food request not found.", 404);
      }

      if (foodRequest.status === "fulfilled") {
        throw new CancelError(
          "This request has already been fulfilled and cannot be cancelled.",
          409,
        );
      }

      // Find the active acceptance and lock it as well.
      const [acceptance] = await tx
        .select({
          id: foodRequestAcceptances.id,
          donorUserId: foodRequestAcceptances.donorUserId,
          quantityCommitted:
            foodRequestAcceptances.quantityCommitted,
        })
        .from(foodRequestAcceptances)
        .where(
          and(
            eq(
              foodRequestAcceptances.foodRequestId,
              foodRequest.id,
            ),
            eq(foodRequestAcceptances.status, "accepted"),
          ),
        )
        .for("update");

      if (!acceptance) {
        throw new CancelError(
          "There is no active acceptance for this request.",
          404,
        );
      }

      // Only the accepting donor or an administrator can cancel it.
      if (
        acceptance.donorUserId !== account.id &&
        account.role !== "admin"
      ) {
        throw new CancelError(
          "Only the donor who accepted this request can cancel it.",
          403,
        );
      }

      const now = new Date().toISOString();

      await tx
        .update(foodRequestAcceptances)
        .set({
          status: "cancelled",
          cancelledAt: now,
          updatedAt: now,
        })
        .where(eq(foodRequestAcceptances.id, acceptance.id));

      // Preserve the food request's status.
      // The community request query will show it again only
      // if it remains open/partially fulfilled and hasn't expired.

      await tx.insert(notifications).values({
        userId: foodRequest.receiverUserId,
        channel: "in_app",
        notificationType: "community_request_acceptance_cancelled",
        title: "A donor cancelled their commitment",
        message: `The donor who committed ${acceptance.quantityCommitted} for "${foodRequest.title}" has cancelled. Your request may be available to other donors again.`,
        payload: {
          foodRequestId: foodRequest.id,
          acceptanceId: acceptance.id,
        },
      });

      return {
        acceptanceId: acceptance.id,
        quantityCommitted: acceptance.quantityCommitted,
      };
    });

    return NextResponse.json({
      ok: true,
      cancelled,
      message:
        "Your commitment has been cancelled. The request can become available to other donors again if it is still open.",
    });
  } catch (error) {
    if (error instanceof CancelError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Community request cancellation failed:", error);

    return NextResponse.json(
      { error: "Could not cancel this commitment." },
      { status: 500 },
    );
  }
}