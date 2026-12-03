"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { LoaderCircle, Leaf } from "lucide-react";

import "./sso-callback.css";

type AccountRole = "food_donor" | "food_recipient" | "volunteer";
const PENDING_ROLE_KEY = "NourishNet-pending-account-role";

function isAccountRole(value: string | null): value is AccountRole {
  return (
    value === "food_donor" ||
    value === "food_recipient" ||
    value === "volunteer"
  );
}

export default function SSOCallbackPage() {
  const router = useRouter();

  return (
    <main className="sso-waiting">
      <div className="sso-waiting__grain" aria-hidden="true" />

      <section className="sso-waiting__glass" aria-live="polite">
        <div className="sso-waiting__brand">
          <span className="sso-waiting__mark">
            <Leaf size={19} strokeWidth={1.6} />
          </span>
          <span>Nourish<span className="sso-waiting__accent">Net.</span></span>
        </div>

        <div className="sso-waiting__illustration" aria-hidden="true">
          <div className="sso-waiting__orbit sso-waiting__orbit--one" />
          <div className="sso-waiting__orbit sso-waiting__orbit--two" />
          <span className="sso-waiting__leaf"><Leaf size={28} strokeWidth={1.35} /></span>
        </div>

        <LoaderCircle className="sso-waiting__spinner" size={19} />
        <p className="sso-waiting__eyebrow">JUST A MOMENT</p>
        <h1>Setting your place.</h1>
        <p className="sso-waiting__copy">
          Finishing your sign-in and getting your NourishNet account ready.
        </p>

        <HandleSSOCallback
          navigateToApp={async ({ decorateUrl }) => {
            const storedRole = window.sessionStorage.getItem(PENDING_ROLE_KEY);

            if (isAccountRole(storedRole)) {
              const response = await fetch("/api/onboarding/role", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ role: storedRole }),
              });

              if (!response.ok) {
                // Keep the selected role in sessionStorage so the user can retry.
                router.replace("/auth?mode=register&roleError=1");
                return;
              }

              window.sessionStorage.removeItem(PENDING_ROLE_KEY);
            }

            const destination = decorateUrl("/dashboard");
            if (destination.startsWith("http")) {
              window.location.href = destination;
            } else {
              router.replace(destination);
            }
          }}
          navigateToSignIn={() => router.replace("/auth")}
          navigateToSignUp={() => router.replace("/auth?mode=register")}
        />
      </section>

      <p className="sso-waiting__foot">GOOD FOOD. BETTER TOMORROW.</p>
    </main>
  );
}
