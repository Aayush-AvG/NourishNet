import Link from "next/link";

import { auth } from "@clerk/nextjs/server";
import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  sql,
} from "drizzle-orm";

import { redirect } from "next/navigation";

import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Leaf,
  QrCode,
} from "lucide-react";

import { db } from "@/lib/db";

import {
  appUsers,
  donations,
  donationAllocations,
  deliveryJobs,
  locations,
  organizations,
} from "@/drizzle/schema";

import HandoffQrCard from "@/components/dashboard/handoff-qr-card";

export const runtime = "nodejs";

function formatAddress(location: {
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  district: string | null;
  state: string;
  postalCode: string | null;
}) {
  return [
    location.addressLine1,
    location.addressLine2,
    location.landmark,
    location.city,
    location.district,
    location.state,
    location.postalCode,
    "India",
  ]
    .filter(Boolean)
    .join(", ");
}

export default async function HandoffsPage() {
  const { userId } = await auth();

  if (!userId) redirect("/auth");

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
    !["food_donor", "food_recipient"].includes(account.role)
  ) {
    redirect("/dashboard");
  }

  const handoffs: {
    jobId: string;
    stage: "pickup" | "delivery";
    title: string;
    locationLabel: string;
    locationAddress: string;
    quantityLabel: string;
    status: string;
    sortAt: string;
  }[] = [];

  /* ======================================================
     DONOR — PICKUP QR CODES
  ====================================================== */

  if (account.role === "food_donor") {
    const pickupLocation = locations;

    const donorJobs = await db
      .select({
        jobId: deliveryJobs.id,
        status: deliveryJobs.status,
        title: donations.title,
        quantity: donationAllocations.quantityAllocated,
        unit: donations.quantityUnit,
        deadline: donations.pickupDeadlineAt,
        pickupName: sql<string>`
          COALESCE(
            NULLIF(${pickupLocation.label}, ''),
            NULLIF(${pickupLocation.addressLine1}, ''),
            'Pickup location'
          )
        `,
        addressLine1: pickupLocation.addressLine1,
        addressLine2: pickupLocation.addressLine2,
        landmark: pickupLocation.landmark,
        city: pickupLocation.city,
        district: pickupLocation.district,
        state: pickupLocation.state,
        postalCode: pickupLocation.postalCode,
      })
      .from(deliveryJobs)
      .innerJoin(
        donationAllocations,
        eq(deliveryJobs.allocationId, donationAllocations.id),
      )
      .innerJoin(
        donations,
        eq(donationAllocations.donationId, donations.id),
      )
      .innerJoin(
        pickupLocation,
        eq(deliveryJobs.pickupLocationId, pickupLocation.id),
      )
      .where(
        and(
          eq(donations.donorUserId, account.id),
          inArray(deliveryJobs.status, [
            "accepted",
            "pickup_in_progress",
          ]),
        ),
      )
      .orderBy(asc(deliveryJobs.createdAt))
      .limit(50);

    for (const item of donorJobs) {
      handoffs.push({
        jobId: item.jobId,
        stage: "pickup",
        title: item.title,
        locationLabel: item.pickupName,
        locationAddress: formatAddress(item),
        quantityLabel: `${item.quantity} ${item.unit} · Pickup by ${new Date(item.deadline).toLocaleString("en-IN")}`,
        status: item.status,
        sortAt: item.deadline,
      });
    }
  }

  /* ======================================================
     RECIPIENT — DELIVERY QR CODES
  ====================================================== */

  if (account.role === "food_recipient") {
    const dropoffLocation = locations;

    const recipientJobs = await db
      .select({
        jobId: deliveryJobs.id,
        status: deliveryJobs.status,
        title: donations.title,
        quantity: donationAllocations.quantityAllocated,
        unit: donations.quantityUnit,
        dropoffName: sql<string>`
          COALESCE(
            NULLIF(${dropoffLocation.label}, ''),
            NULLIF(${dropoffLocation.addressLine1}, ''),
            'Delivery location'
          )
        `,
        addressLine1: dropoffLocation.addressLine1,
        addressLine2: dropoffLocation.addressLine2,
        landmark: dropoffLocation.landmark,
        city: dropoffLocation.city,
        district: dropoffLocation.district,
        state: dropoffLocation.state,
        postalCode: dropoffLocation.postalCode,
      })
      .from(deliveryJobs)
      .innerJoin(
        donationAllocations,
        eq(deliveryJobs.allocationId, donationAllocations.id),
      )
      .innerJoin(
        donations,
        eq(donationAllocations.donationId, donations.id),
      )
      .innerJoin(
        dropoffLocation,
        eq(deliveryJobs.dropoffLocationId, dropoffLocation.id),
      )
      .where(
        and(
          eq(donationAllocations.recipientUserId, account.id),
          eq(deliveryJobs.status, "in_transit"),
        ),
      )
      .orderBy(asc(deliveryJobs.createdAt))
      .limit(50);

    for (const item of recipientJobs) {
      handoffs.push({
        jobId: item.jobId,
        stage: "delivery",
        title: item.title,
        locationLabel: item.dropoffName,
        locationAddress: formatAddress(item),
        quantityLabel: `${item.quantity} ${item.unit}`,
        status: item.status,
        sortAt: item.jobId,
      });
    }
  }

  return (
    <main className="min-h-screen bg-[#f8f9f4] px-4 py-7 sm:px-6">
      <div className="mx-auto max-w-[1100px]">

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-xl border border-[#e6ebdf] bg-white px-4 py-2.5 text-[11px] font-bold text-[#55715a] transition hover:bg-[#edf3e9]"
        >
          <ArrowLeft size={14}/>
          Dashboard
        </Link>

        <header className="mt-7">
          <p className="text-[10px] font-extrabold uppercase tracking-[1.7px] text-[#8b9b88]">
            NourishNet HANDOFFS
          </p>

          <h1 className="mt-2 font-[family-name:var(--font-playfair)] text-3xl font-semibold text-[#284b34] sm:text-4xl">
            {account.role === "food_donor"
              ? "Pickup verification"
              : "Delivery verification"}
          </h1>

          <p className="mt-2 max-w-xl text-[12px] leading-6 text-[#859184]">
            {account.role === "food_donor"
              ? "Generate the pickup QR when your assigned volunteer arrives to collect the food."
              : "Generate the delivery QR when your volunteer arrives with the food."}
          </p>
        </header>

        <section className="mt-6 flex items-start gap-3 rounded-2xl border border-[#dce8d7] bg-[#f1f7ed] p-4">
          <ShieldCheckIcon />

          <p className="text-[11px] leading-5 text-[#60745e]">
            QR codes are private, expire after ten minutes and can
            only be used once by the volunteer assigned to the
            delivery. Generate the code when the volunteer is
            physically present.
          </p>
        </section>

        {handoffs.length === 0 ? (
          <div className="mt-7 rounded-[24px] border border-[#e6ebdf] bg-white p-9 text-center">
            {account.role === "food_donor" ? (
              <Clock3
                size={29}
                className="mx-auto text-[#8da187]"
              />
            ) : (
              <CheckCircle2
                size={29}
                className="mx-auto text-[#8da187]"
              />
            )}

            <h2 className="mt-3 text-sm font-bold text-[#45654a]">
              {account.role === "food_donor"
                ? "No pickup handoffs ready"
                : "No deliveries awaiting verification"}
            </h2>

            <p className="mx-auto mt-2 max-w-sm text-[11px] leading-5 text-[#899589]">
              {account.role === "food_donor"
                ? "When a volunteer accepts one of your delivery jobs, its pickup verification will appear here."
                : "When a volunteer verifies pickup, the delivery verification will appear here."}
            </p>
          </div>
        ) : (
          <section className="mt-7 grid gap-4 md:grid-cols-2">
            {handoffs.map((item) => (
              <HandoffQrCard
                key={item.jobId}
                jobId={item.jobId}
                stage={item.stage}
                title={item.title}
                locationLabel={item.locationLabel}
                locationAddress={item.locationAddress}
                quantityLabel={item.quantityLabel}
                initialStatus={item.status}
              />
            ))}
          </section>
        )}

        <footer className="mt-10 flex items-center justify-center gap-2 border-t border-[#e6ebdf] pt-5 text-[10px] text-[#9aa498]">
          <Leaf size={13}/>
          NourishNet · Secure food handoffs
        </footer>
      </div>
    </main>
  );
}

function ShieldCheckIcon() {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#deecd8] text-[#426b4c]">
      <QrCode size={16}/>
    </span>
  );
}