
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Leaf } from "lucide-react";

import ProfileManager from "@/components/dashboard/profile-manager";

export default async function DashboardProfilePage() {
  const { userId } = await auth();

  if (!userId) {
    redirect("/sign-in");
  }

  return (
    <main className="min-h-screen bg-[#f7f8f3] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">

        <Link
          href="/dashboard"
          className="mb-8 inline-flex items-center gap-2 text-xs font-bold text-[#66816b] transition hover:text-[#284b34]"
        >
          <ArrowLeft size={15} />
          Back to dashboard
        </Link>

        <header className="mb-8">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e8f0e6] text-[#426b4c]">
            <Leaf size={21} />
          </div>

          <p className="text-[10px] font-extrabold uppercase tracking-[2px] text-[#8b9b88]">
            NourishNet ACCOUNT
          </p>

          <h1 className="mt-2 font-[family-name:var(--font-playfair)] text-3xl font-semibold text-[#284b34] sm:text-4xl">
            Manage your profile
          </h1>

          <p className="mt-2 text-sm leading-6 text-[#899589]">
            Keep your contact information up to date for smooth
            food donations and collection coordination.
          </p>
        </header>

        <ProfileManager />

      </div>
    </main>
  );
}
