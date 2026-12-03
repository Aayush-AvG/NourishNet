
"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import {
  LayoutDashboard,
  Package,
  HandHeart,
  Truck,
  Building2,
  ClipboardList,
  UserRound,
  Menu,
  X,
  Leaf,
} from "lucide-react";

export type DashboardRole =
  | "food_donor"
  | "food_recipient"
  | "volunteer"
  | "admin";

export type DashboardProfile = {
  id: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  role: DashboardRole;
  createdAt: string;
  onboardingCompletedAt: string | null;
};

const roleLabels: Record<DashboardRole, string> = {
  food_donor: "Food donor",
  food_recipient: "Food recipient",
  volunteer: "Volunteer",
  admin: "Administrator",
};

const roleNavigation = {
  food_donor: [
    { label: "Upcoming pickups", href: "#upcoming", icon: Package },
    { label: "Community requests", href: "#community-requests", icon: ClipboardList },
  ],

  food_recipient: [
    { label: "Available food", href: "#available-food", icon: HandHeart },
    { label: "My requests", href: "#my-requests", icon: ClipboardList },
  ],

  volunteer: [
    { label: "Assigned deliveries", href: "#assigned-deliveries", icon: Truck },
    { label: "Available pickups", href: "#available-deliveries", icon: Truck },
  ],

  admin: [
    { label: "Platform overview", href: "#workspace", icon: LayoutDashboard },
    { label: "Account details", href: "#account", icon: UserRound },
  ],
} satisfies Record<
  DashboardRole,
  { label: string; href: string; icon: typeof LayoutDashboard }[]
>;

export default function DashboardShell({
  profile,
  children,
}: {
  profile: DashboardProfile;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const links = [
    {
      label: "Overview",
      href: "/dashboard",
      icon: LayoutDashboard,
    },
    ...roleNavigation[profile.role],
    {
      label: "My profile",
      href: "#account",
      icon: UserRound,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f8f9f4] text-[#26382b]">
      {/* Mobile overlay */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-[#17251b]/40 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-[#e5eadf] bg-[#fffefa] px-5 py-6 transition-transform duration-300 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
      >
        <div className="mb-10 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#426b4c] text-white">
              <Leaf size={21} />
            </span>
            <span className="text-[22px] font-extrabold tracking-tight text-[#284b34]">
              Nourish<span className="text-[#d58a52]">Net.</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-2 text-[#607064] hover:bg-[#edf2e9] lg:hidden"
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="mb-3 px-3 text-[10px] font-extrabold uppercase tracking-[1.8px] text-[#93a092]">
          Workspace
        </div>

        <nav className="flex-1 space-y-1">
          {links.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/dashboard" && pathname === "/dashboard";

            return (
              <Link
                key={`${item.label}-${item.href}`}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-[13px] font-semibold transition ${
                  active
                    ? "bg-[#e8f0e6] text-[#355e3e]"
                    : "text-[#718073] hover:bg-[#f0f4ed] hover:text-[#355e3e]"
                }`}
              >
                <Icon size={18} strokeWidth={1.9} />
                {item.label}
                {active && (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#426b4c]" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="rounded-2xl bg-[#edf3e9] p-4">
          <div className="mb-2 flex items-center gap-2 text-[#426b4c]">
            <Leaf size={16} />
            <span className="text-xs font-extrabold">Our mission</span>
          </div>
          <p className="text-[11px] leading-[1.8] text-[#718073]">
            Good food deserves a better destination. Every action counts.
          </p>
        </div>

        <div className="mt-5 border-t border-[#e8ede4] pt-4">
          <p className="text-[10px] font-semibold text-[#a0aa9e]">
            NourishNet COMMUNITY
          </p>
          <p className="mt-1 text-[10px] text-[#a0aa9e]">
            Good food. Better tomorrow.
          </p>
        </div>
      </aside>

      {/* Main area */}
      <div className="min-h-screen lg:pl-[264px]">
        <header className="sticky top-0 z-30 flex min-h-[76px] items-center justify-between border-b border-[#e8ede4] bg-[#f8f9f4]/90 px-5 backdrop-blur-xl sm:px-8 lg:px-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-[#e4eadd] bg-white p-2.5 text-[#426b4c] lg:hidden"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
            >
              <Menu size={20} />
            </button>

            <div>
              <p className="text-[11px] font-semibold text-[#92a092]">
                NourishNet / WORKSPACE
              </p>
              <h1 className="text-sm font-extrabold text-[#284b34]">
                Dashboard
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="hidden text-right sm:block">
              <p className="max-w-[180px] truncate text-xs font-bold text-[#35533b]">
                {profile.displayName}
              </p>
              <p className="mt-0.5 text-[10px] font-semibold text-[#8a988b]">
                {roleLabels[profile.role]}
              </p>
            </div>

            <UserButton
              appearance={{
                variables: {
                  colorPrimary: "#426b4c",
                  colorBackground: "#fffefa",
                  borderRadius: "14px",
                },
                elements: {
                  avatarBox: "h-10 w-10 ring-2 ring-white shadow-sm",
                },
              }}
            />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1450px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
