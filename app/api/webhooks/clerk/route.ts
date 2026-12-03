
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { type NextRequest } from "next/server";
import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { appUsers } from "@/drizzle/schema";

export const runtime = "nodejs";

type ClerkUserPayload = {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
  image_url?: string | null;
  primary_email_address_id?: string | null;

  email_addresses?: Array<{
    id: string;
    email_address: string;
    verification?: {
      status?: string | null;
    } | null;
  }>;

  updated_at?: number;
};

export async function POST(request: NextRequest) {
  // 1. Verify the Clerk webhook signature.
  let event;

  try {
    event = await verifyWebhook(request);
  } catch (error) {
    console.error("Clerk webhook verification failed:", error);

    return Response.json(
      { error: "Invalid webhook signature." },
      { status: 400 },
    );
  }

  try {
    // 2. Synchronize Clerk identity changes into Neon.
    if (event.type === "user.updated") {
      const user = event.data as ClerkUserPayload;

      const primaryEmail = user.email_addresses?.find(
        (item) => item.id === user.primary_email_address_id,
      );

      // Only synchronize an email address that Clerk
      // confirms is verified.
      const verifiedEmail =
        primaryEmail?.verification?.status === "verified"
          ? primaryEmail.email_address
          : null;

      const firstName = user.first_name ?? null;
      const lastName = user.last_name ?? null;

      const displayName =
        [firstName, lastName].filter(Boolean).join(" ") ||
        user.username ||
        verifiedEmail ||
        null;

      const updateValues = {
        firstName,
        lastName,
        displayName,
        avatarUrl: user.image_url ?? null,
        updatedAt: new Date().toISOString(),

        // Never copy an unverified email into the
        // NourishNet account record.
        ...(verifiedEmail
          ? {
              email: verifiedEmail,
              emailVerified: true,
            }
          : {}),
      };

      const updatedUsers = await db
        .update(appUsers)
        .set(updateValues)
        .where(
          and(
            eq(appUsers.clerkUserId, user.id),
            isNull(appUsers.deletedAt),
          ),
        )
        .returning({
          id: appUsers.id,
        });

      if (updatedUsers.length === 0) {
        console.warn(
          `No active NourishNet profile found for Clerk user ${user.id}`,
        );
      }

      return Response.json({
        success: true,
        event: "user.updated",
        profileFound: updatedUsers.length > 0,
      });
    }

    // 3. Soft-delete the NourishNet account when its
    // corresponding Clerk account is deleted.
    if (event.type === "user.deleted") {
      const user = event.data as { id: string };

      const deletedAt =
        typeof event.timestamp === "number"
          ? new Date(event.timestamp).toISOString()
          : new Date().toISOString();

      await db
        .update(appUsers)
        .set({
          deletedAt,
          updatedAt: deletedAt,
        })
        .where(
          and(
            eq(appUsers.clerkUserId, user.id),
            isNull(appUsers.deletedAt),
          ),
        );

      return Response.json({
        success: true,
        event: "user.deleted",
      });
    }

    // 4. Acknowledge events we don't currently use.
    return Response.json({
      success: true,
      ignored: true,
      event: event.type,
    });
  } catch (error) {
    console.error(
      "NourishNet Clerk webhook database error:",
      error,
    );

    // Clerk can retry failed webhook deliveries.
    return Response.json(
      { error: "Unable to synchronize the NourishNet profile." },
      { status: 500 },
    );
  }
}
