
import { NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";

import { db } from "@/lib/db";
import { appUsers } from "@/drizzle/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";

// Roles that a user can select during registration.
// Admin is deliberately excluded from self-service registration.
const selectableRoles = [
  "food_donor",
  "food_recipient",
  "volunteer",
] as const;

type SelectableRole = (typeof selectableRoles)[number];

type StoredRole = SelectableRole | "admin";

function isSelectableRole(value: unknown): value is SelectableRole {
  return (
    typeof value === "string" &&
    selectableRoles.includes(value as SelectableRole)
  );
}

function isStoredRole(value: unknown): value is StoredRole {
  return (
    typeof value === "string" &&
    [...selectableRoles, "admin"].includes(value as StoredRole)
  );
}

export async function POST(request: Request) {
  try {
    // ---------------------------------------
    // 1. Authenticate the current Clerk user
    // ---------------------------------------

    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 }
      );
    }

    // ---------------------------------------
    // 2. Parse the registration request
    // ---------------------------------------

    let body: { role?: unknown };

    try {
      body = (await request.json()) as { role?: unknown };
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request." },
        { status: 400 }
      );
    }

    // ---------------------------------------
    // 3. Retrieve the authenticated Clerk user
    // ---------------------------------------

    const client = await clerkClient();
    const user = await client.users.getUser(userId);

    const primaryEmail = user.primaryEmailAddress;

    const email = primaryEmail?.emailAddress ?? null;

    const emailVerified =
      primaryEmail?.verification?.status === "verified";

    // ---------------------------------------
    // 4. Find an existing NourishNet profile
    // ---------------------------------------

    const existingUsers = await db
      .select({
        id: appUsers.id,
        role: appUsers.role,
      })
      .from(appUsers)
      .where(eq(appUsers.clerkUserId, userId))
      .limit(1);

    let dbUser = existingUsers[0];
    let profileCreated = false;

    // ---------------------------------------
    // 5. Create a profile if one doesn't exist
    // ---------------------------------------

    if (!dbUser) {
      const clerkRole = user.publicMetadata.accountRole;

      let initialRole: StoredRole;

      // Preserve an existing backend-assigned Clerk role.
      if (isStoredRole(clerkRole)) {
        initialRole = clerkRole;
      } else if (
        clerkRole === undefined ||
        clerkRole === null
      ) {
        // First-time registration.
        if (!isSelectableRole(body.role)) {
          return NextResponse.json(
            { error: "Choose a valid account type." },
            { status: 400 }
          );
        }

        initialRole = body.role;
      } else {
        return NextResponse.json(
          { error: "Unrecognised account role. Contact support." },
          { status: 409 }
        );
      }

      const insertedUsers = await db
        .insert(appUsers)
        .values({
          clerkUserId: userId,

          email,
          emailVerified,

          firstName: user.firstName ?? null,
          lastName: user.lastName ?? null,

          displayName:
            user.fullName ??
            user.username ??
            email?.split("@")[0] ??
            null,

          phone: user.primaryPhoneNumber?.phoneNumber ?? null,
          avatarUrl: user.imageUrl || null,

          role: initialRole,
        })
        .onConflictDoNothing({
          target: appUsers.clerkUserId,
        })
        .returning({
          id: appUsers.id,
          role: appUsers.role,
        });

      if (insertedUsers[0]) {
        dbUser = insertedUsers[0];
        profileCreated = true;
      } else {
        // Another simultaneous request may have created the profile.
        // Fetch the already-established role instead of overwriting it.

        const racedUsers = await db
          .select({
            id: appUsers.id,
            role: appUsers.role,
          })
          .from(appUsers)
          .where(eq(appUsers.clerkUserId, userId))
          .limit(1);

        dbUser = racedUsers[0];
      }
    }

    if (!dbUser) {
      throw new Error(
        "Unable to create or retrieve the NourishNet user profile."
      );
    }

    // ---------------------------------------
    // 6. Synchronise Neon role into Clerk
    // ---------------------------------------

    if (user.publicMetadata.accountRole !== dbUser.role) {
      try {
        await client.users.updateUserMetadata(userId, {
          publicMetadata: {
            accountRole: dbUser.role,
          },
        });
      } catch (error) {
        console.error("Clerk metadata synchronization failed:", error);

        return NextResponse.json(
          {
            error:
              "Your NourishNet profile was saved, but account synchronization failed. Please retry.",
            profileCreated,
          },
          { status: 503 }
        );
      }
    }

    // ---------------------------------------
    // 7. Return the established account
    // ---------------------------------------

    return NextResponse.json(
      {
        success: true,

        message: profileCreated
          ? "NourishNet account created successfully."
          : "NourishNet account synchronized successfully.",

        profileId: dbUser.id,
        role: dbUser.role,

        profileCreated,
      },
      {
        status: profileCreated ? 201 : 200,
      }
    );

  } catch (error) {
    console.error("NourishNet onboarding API error:", error);

    return NextResponse.json(
      {
        error: "Unable to complete NourishNet account setup.",
      },
      { status: 500 }
    );
  }
}
