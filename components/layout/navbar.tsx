"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";

type NavItem = {
  href: string;
  label: string;
};

const publicLinks: NavItem[] = [
  { href: "/#home", label: "Home" },
  { href: "/#roles", label: "Get involved" },
  { href: "/#how", label: "How it works" },
  { href: "/#impact", label: "Our impact" },
];

const roleLabels: Record<string, string> = {
  food_donor: "FOOD DONOR",
  donor: "FOOD DONOR",
  food_recipient: "RECIPIENT",
  recipient: "RECIPIENT",
  volunteer: "VOLUNTEER",
  admin: "ADMIN",
};

function getMemberLinks(role: string | null): NavItem[] {
  const common: NavItem[] = [
    { href: "/dashboard", label: "Dashboard" },
  ];

  switch (role) {
    case "food_donor":
    case "donor":
      return [
        ...common,
        { href: "/donor", label: "My donations" },
        { href: "/notifications", label: "Notifications" },
      ];

    case "food_recipient":
    case "recipient":
      return [
        ...common,
        { href: "/recipient", label: "Find food" },
        { href: "/notifications", label: "Notifications" },
      ];

    case "volunteer":
      return [
        ...common,
        { href: "/volunteer", label: "Opportunities" },
        { href: "/notifications", label: "Notifications" },
      ];

    case "admin":
      return [
        ...common,
        { href: "/admin", label: "Administration" },
        { href: "/notifications", label: "Notifications" },
      ];

    default:
      return [
        ...common,
        { href: "/onboarding", label: "Complete setup" },
      ];
  }
}

export default function Navbar() {
  const pathname = usePathname();
  const { isLoaded, isSignedIn, user } = useUser();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Keep authentication and OAuth callback screens distraction-free.
  const isAuthRoute =
    pathname === "/auth" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/sso-callback");

const isDashboardRoute =
  pathname === "/dashboard" ||
  pathname.startsWith("/dashboard/");

if (isAuthRoute || isDashboardRoute) return null;

  const rawRole = user?.publicMetadata?.accountRole;
  const role = typeof rawRole === "string" ? rawRole : null;
  const navLinks = isSignedIn ? getMemberLinks(role) : publicLinks;
  const roleLabel = role ? roleLabels[role] : undefined;
  const isLandingPage = pathname === "/";

  return (
    <div className={isLandingPage ? "md:pl-[78px]" : undefined}>
      <nav
        aria-label="Main navigation"
        className="sticky top-3 z-[900] mx-auto mt-3.5 flex w-[92%] max-w-[1120px] items-center justify-between rounded-[18px] border border-white/75 bg-white/45 px-4 py-3 shadow-[0_12px_35px_rgba(45,75,49,0.07)] backdrop-blur-[18px] sm:w-[90%] sm:px-[22px]"
      >
        <Link
          href="/"
          className="shrink-0 text-[21px] font-extrabold text-[#284b34]"
          aria-label="NourishNet home"
        >
          Nourish<span className="text-[#d58a52]">Net.</span>
        </Link>

        <div
          className={`${
            menuOpen ? "flex" : "hidden"
          } absolute left-0 right-0 top-[58px] flex-col items-stretch gap-4 rounded-2xl border border-white/75 bg-[#f8f9f4]/95 p-5 text-[13px] font-semibold text-[#607064] shadow-[0_12px_35px_rgba(45,75,49,0.09)] backdrop-blur-xl md:static md:flex md:flex-row md:items-center md:gap-7 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none`}
        >
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className="whitespace-nowrap transition-colors hover:text-[#426b4c]"
            >
              {item.label}
            </Link>
          ))}

          {isLoaded && isSignedIn && roleLabel && (
            <span className="w-fit rounded-full bg-[#e6f0e4] px-3 py-1 text-[10px] font-extrabold tracking-[0.5px] text-[#426b4c]">
              {roleLabel}
            </span>
          )}
        </div>

        <div className="ml-3 flex shrink-0 items-center gap-3">
          {!isLoaded ? (
            <div
              aria-hidden="true"
              className="h-10 w-10 animate-pulse rounded-full bg-[#e6f0e4]"
            />
          ) : isSignedIn ? (
            <UserButton
              appearance={{
                variables: {
                  colorPrimary: "#426b4c",
                  colorBackground: "#f8f9f4",
                //   colorText: "#26382b",
                  borderRadius: "14px",
                },
                elements: {
                  avatarBox: "h-10 w-10 ring-2 ring-white/80",
                },
              }}
            />
          ) : (
            <>
              <Link
                href="/auth"
                className="hidden whitespace-nowrap text-sm font-bold text-[#426b4c] transition hover:text-[#284b34] sm:block"
              >
                Sign in
              </Link>
              <Link
                href="/auth?mode=register"
                className="whitespace-nowrap rounded-[14px] border border-[#426b4c] bg-[#426b4c] px-4 py-3 text-[13px] font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#284b34] sm:px-5"
              >
                Join the Chain +
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="ml-2 text-[25px] leading-none text-[#284b34] md:hidden"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? "×" : "☰"}
        </button>
      </nav>
    </div>
  );
}
