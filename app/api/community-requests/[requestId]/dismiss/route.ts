import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  foodRequestDismissals,
  foodRequests,
} from "@/drizzle/schema";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ requestId: string }> },
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      );
    }

    const { requestId } = await params;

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
      return NextResponse.json(
        { error: "You cannot dismiss community requests." },
        { status: 403 },
      );
    }

    const [foodRequest] = await db
      .select({
        id: foodRequests.id,
        status: foodRequests.status,
        neededBy: foodRequests.neededBy,
      })
      .from(foodRequests)
      .where(eq(foodRequests.id, requestId))
      .limit(1);

    if (
      !foodRequest ||
      !["open", "partially_fulfilled"].includes(foodRequest.status) ||
      new Date(foodRequest.neededBy).getTime() <= Date.now()
    ) {
      return NextResponse.json(
        { error: "This request is no longer available." },
        { status: 404 },
      );
    }

    await db
      .insert(foodRequestDismissals)
      .values({
        donorUserId: account.id,
        foodRequestId: foodRequest.id,
      })
      .onConflictDoNothing();

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Community request dismissal failed:", error);

    return NextResponse.json(
      { error: "Could not dismiss this request." },
      { status: 500 },
    );
  }
}