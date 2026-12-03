
import { auth } from "@clerk/nextjs/server";
import { and, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/lib/db";

import { appUsers } from "@/drizzle/schema";

import { getDonorCommunityData } from "@/lib/dashboard/community-requests";

import DashboardShell, {
  type DashboardProfile,
} from "@/components/dashboard/dashboard-shell";

import CommunityRequestsPanel from "@/components/dashboard/community-requests-panel";

export default async function CommunityRequestsPage() {
  const { userId } = await auth();

  if (!userId) {
    redirect("/auth");
  }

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

  if (
    account.status !== "active" ||
    account.role !== "food_donor"
  ) {
    return (
      <DashboardShell profile={profile}>
        <div className="rounded-2xl border border-[#e6ebdf] bg-white p-8">
          <h1 className="text-xl font-bold text-[#284b34]">
            Community requests
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#788579]">
            This section is available to active food donor accounts.
          </p>
        </div>
      </DashboardShell>
    );
  }

  const communityData = await getDonorCommunityData(
    account.id,
    200,
  );

  return (
    <DashboardShell profile={profile}>
      <div className="mx-auto max-w-6xl space-y-5 pb-12">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[2px] text-[#8b9b88]">
            NourishNet · COMMUNITY
          </p>

          <h1 className="mt-2 font-[family-name:var(--font-playfair)] text-3xl font-semibold text-[#284b34]">
            Requests around you
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#859184]">
            Discover food requirements from nearby households,
            community groups and organizations. Offer available food
            to help fulfil their needs.
          </p>
        </div>

        <CommunityRequestsPanel
          requests={communityData.requests}
          donationOptions={communityData.donationOptions}
          hasOrigin={communityData.hasOrigin}
          mode="page"
        />
      </div>
    </DashboardShell>
  );
}
