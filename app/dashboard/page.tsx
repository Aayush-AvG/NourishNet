
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/lib/db";
import { appUsers } from "@/drizzle/schema";
import { getDashboardData } from "@/lib/dashboard/dashboard-data";

import DashboardShell, {
  type DashboardProfile,
} from "@/components/dashboard/dashboard-shell";

import DashboardOverview from "@/components/dashboard/dashboard-overview";

async function DashboardContent() {
  const { userId } = await auth();

  if (!userId) {
    redirect("/auth");
  }

  // Always resolve the user's application profile from Neon.
  const [account] = await db
    .select({
      id: appUsers.id,
      firstName: appUsers.firstName,
      lastName: appUsers.lastName,
      displayName: appUsers.displayName,
      email: appUsers.email,
      phone: appUsers.phone,
      avatarUrl: appUsers.avatarUrl,
      emailVerified: appUsers.emailVerified,
      role: appUsers.role,
      status: appUsers.status,
      createdAt: appUsers.createdAt,
      onboardingCompletedAt: appUsers.onboardingCompletedAt,
    })
    .from(appUsers)
    .where(
      and(
        eq(appUsers.clerkUserId, userId),
        isNull(appUsers.deletedAt),
      ),
    )
    .limit(1);

  if (!account) {
    redirect("/");
  }

  if (account.status !== "active") {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f8f9f4] px-5">
        <div className="rounded-2xl border border-[#e6ebdf] bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-[#284b34]">
            Account unavailable
          </h1>
          <p className="mt-3 text-sm text-[#788579]">
            Your NourishNet account is currently not active.
            Please contact support.
          </p>
        </div>
      </main>
    );
  }

  const fullName = [
    account.firstName,
    account.lastName,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(" ");

  const displayName =
    account.displayName?.trim() ||
    fullName ||
    account.email?.split("@")[0] ||
    "NourishNet member";

  const profile: DashboardProfile = {
    id: account.id,
    displayName,
    firstName: account.firstName,
    lastName: account.lastName,
    email: account.email,
    phone: account.phone,
    avatarUrl: account.avatarUrl,
    emailVerified: account.emailVerified,
    role: account.role,
    createdAt: account.createdAt,
    onboardingCompletedAt: account.onboardingCompletedAt,
  };

  // All metrics and activity are retrieved using this Neon user ID.
  const dashboardData = await getDashboardData(
    account.id,
    account.role,
  );

  return (
    <DashboardShell profile={profile}>
      <DashboardOverview
        profile={profile}
        data={dashboardData}
      />
    </DashboardShell>
  );
}

function DashboardFallback() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#f8f9f4]">
      <p className="text-sm font-semibold text-[#426b4c]">
        Preparing your NourishNet workspace...
      </p>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardContent />
    </Suspense>
  );
}
