"use client";

import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Leaf,
  Link2,
  MapPin,
  Package,
  Truck,
  Users,
} from "lucide-react";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import HandoffQrCard from "./handoff-qr-card";
import VolunteerOpportunityDialog from "./volunteer-opportunity-dialog";
import CommunityRequestsPanel from "./community-requests-panel";
import DashboardCalendar from "./dashboard-calendar";

import type {
  DashboardData,
  DashboardItem,
} from "@/lib/dashboard/dashboard-data";

import type { DashboardProfile } from "./dashboard-shell";

const roleContent = {
  food_donor: {
    eyebrow: "DONOR WORKSPACE",
    title: "Make your surplus food count.",
    description:
      "Your donations, community connections and the difference you're making.",
  },
  food_recipient: {
    eyebrow: "RECIPIENT WORKSPACE",
    title: "Good food, within reach.",
    description:
      "Explore available food and manage the support your community receives.",
  },
  volunteer: {
    eyebrow: "VOLUNTEER WORKSPACE",
    title: "Be part of the journey.",
    description:
      "Your assignments, delivery opportunities and community impact.",
  },
  admin: {
    eyebrow: "PLATFORM ADMINISTRATION",
    title: "The NourishNet control centre.",
    description:
      "A clearer view of platform activity and community impact.",
  },
} as const;

const icons = [
  Package,
  Clock3,
  Leaf,
  CheckCircle2,
  Link2,
];

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN").format(value);
}

/* ======================================================
   PROFILE CARD
====================================================== */

function ProfileCard({
  profile,
  role,
  compact = false,
}: {
  profile: DashboardProfile;
  role: DashboardData["role"];
  compact?: boolean;
}) {
  if (compact) {
    return (
      <article
        id="account"
        className="flex h-full min-h-[130px] w-full items-center justify-between gap-3 rounded-[23px] border border-[#e6ebdf] bg-[#edece1] p-4"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/75 text-[#426b4c]">
            <Users size={19} />
          </div>

          <div className="min-w-0">
            <p className="text-[9px] font-extrabold uppercase tracking-[1.3px] text-[#84927f]">
              YOUR NourishNet
            </p>

            <h3 className="mt-1 truncate font-[family-name:var(--font-playfair)] text-lg font-semibold text-[#35533b]">
              {profile.displayName}
            </h3>

            <p className="truncate text-[10px] text-[#849083]">
              {profile.email ?? "Email not added"}
            </p>

            <p className="mt-1 text-[9px] font-bold capitalize text-[#55715a]">
              {role.replaceAll("_", " ")}
            </p>
          </div>
        </div>

        <Link
          href="/dashboard/profile"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/75 px-3 py-2.5 text-[10px] font-bold text-[#426b4c] transition hover:bg-white"
        >
          <span className="hidden sm:inline">Manage</span>
          <ArrowUpRight size={15} />
        </Link>
      </article>
    );
  }

  return (
    <article
      id="account"
      className="flex h-full min-h-0 min-w-0 flex-col rounded-[23px] border border-[#e6ebdf] bg-[#edece1] p-5"
    >
      <div className="mb-5 flex items-center justify-between">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/75 text-[#426b4c]">
          <Users size={19} />
        </div>

        <Leaf size={18} className="text-[#9aab91]" />
      </div>

      <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#84927f]">
        YOUR NourishNet
      </p>

      <h3 className="mt-2 truncate font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#35533b]">
        {profile.displayName}
      </h3>

      <p className="mt-2 break-all text-[11px] text-[#849083]">
        {profile.email ?? "Email not added"}
      </p>

      <div className="mt-5 border-t border-[#dce1d4] pt-4">
        <p className="text-[9px] font-semibold text-[#929d90]">
          Account type
        </p>

        <p className="mt-1 text-[11px] font-bold capitalize text-[#426b4c]">
          {role.replaceAll("_", " ")}
        </p>
      </div>

      <Link
        href="/dashboard/profile"
        className="mt-auto flex items-center justify-between gap-2 rounded-xl bg-white/75 px-4 py-3 text-[11px] font-bold text-[#426b4c] transition hover:bg-white"
      >
        Manage profile
        <ArrowUpRight size={15} />
      </Link>
    </article>
  );
}

/* ======================================================
   ACTIVITY CHART
====================================================== */

function ActivityChart({
  data,
  primaryLabel,
  secondaryLabel,
}: {
  data: DashboardData["activity"];
  primaryLabel: string;
  secondaryLabel: string;
}) {
  const max = Math.max(
    1,
    ...data.map((item) =>
      Math.max(item.primary, item.secondary),
    ),
  );

  const hasData = data.some(
    (item) => item.primary > 0 || item.secondary > 0,
  );

  const chartHeight = 115;
  const baseline = 144;
  const barWidth = 12;
  const groupWidth = 55;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-5">
        {[
          { label: primaryLabel, color: "#426b4c" },
          { label: secondaryLabel, color: "#d58a52" },
        ].map((item) => (
          <span
            key={item.label}
            className="flex items-center gap-2 text-[10px] font-semibold text-[#748274]"
          >
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ background: item.color }}
            />
            {item.label}
          </span>
        ))}
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox="0 0 710 185"
          className="h-auto min-w-[480px] w-full"
          role="img"
          aria-label="Monthly NourishNet activity"
        >
          {[0, 1, 2, 3].map((line) => (
            <line
              key={line}
              x1="12"
              x2="700"
              y1={20 + line * 40}
              y2={20 + line * 40}
              stroke="#e9eee5"
              strokeDasharray="4 5"
            />
          ))}

          {data.map((item, index) => {
            const x = 20 + index * groupWidth;

            const primaryHeight =
              (item.primary / max) * chartHeight;

            const secondaryHeight =
              (item.secondary / max) * chartHeight;

            return (
              <g key={`${item.month}-${index}`}>
                <rect
                  x={x}
                  y={baseline - primaryHeight}
                  width={barWidth}
                  height={primaryHeight}
                  rx="4"
                  fill="#426b4c"
                >
                  <title>
                    {`${item.month}: ${item.primary} ${primaryLabel}`}
                  </title>
                </rect>

                <rect
                  x={x + barWidth + 5}
                  y={baseline - secondaryHeight}
                  width={barWidth}
                  height={secondaryHeight}
                  rx="4"
                  fill="#d58a52"
                >
                  <title>
                    {`${item.month}: ${item.secondary} ${secondaryLabel}`}
                  </title>
                </rect>

                <text
                  x={x + 14}
                  y="168"
                  textAnchor="middle"
                  fill="#899589"
                  fontSize="10"
                >
                  {item.month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {!hasData && (
        <p className="mt-2 text-center text-xs text-[#899589]">
          Your activity will appear here as you use NourishNet.
        </p>
      )}

      <p className="mt-3 text-[10px] text-[#9aa498]">
        Rolling 12 months · Neon PostgreSQL
      </p>
    </div>
  );
}

/* ======================================================
   OPERATION CARD
====================================================== */

function OperationCard({
  section,
  donorLayout = false,
  onCancelCommitment,
  busyRequestId,
  hiddenAcceptanceIds,
  onDecideIncomingOffer,
  busyAllocationId,
  hiddenOfferIds,
  onCancelOutgoingOffer,
  onDecideVolunteerJob,
  busyVolunteerJobId,
  hiddenVolunteerJobIds,
  volunteerDecisionError,
  onStartVolunteerJob,
  startingVolunteerJobId,
}: {
  section: DashboardData["sections"][number];
  donorLayout?: boolean;

  onCancelCommitment?: (
    requestId: string,
    acceptanceId: string,
  ) => void;

  busyRequestId?: string | null;
  hiddenAcceptanceIds: string[];

  onDecideIncomingOffer?: (
    allocationId: string,
    decision: "accept" | "reject",
    offerItemId: string,
  ) => void;

  busyAllocationId?: string | null;
  hiddenOfferIds: string[];

  onCancelOutgoingOffer?: (
    allocationId: string,
    offerItemId: string,
  ) => void;

  onDecideVolunteerJob?: (
    jobId: string,
    decision: "accept" | "reject",
    itemId: string,
  ) => Promise<boolean>;

  busyVolunteerJobId?: string | null;
  hiddenVolunteerJobIds: string[];
  volunteerDecisionError?: string;

  onStartVolunteerJob?: (jobId: string) => void;
  startingVolunteerJobId?: string | null;
}) {
  const [
    selectedVolunteerItem,
    setSelectedVolunteerItem,
  ] = useState<DashboardItem | null>(null);

  const [
    selectedRecipientOrderId,
    setSelectedRecipientOrderId,
  ] = useState<string | null>(null);

  const [
    selectedDonorOfferId,
    setSelectedDonorOfferId,
  ] = useState<string | null>(null);

  const selectedRecipientOrder =
    section.items.find(
      (item) =>
        item.id === selectedRecipientOrderId &&
        item.kind === "recipient_order",
    ) ?? null;

  const selectedDonorOffer =
    section.items.find(
      (item) =>
        item.id === selectedDonorOfferId &&
        item.kind === "outgoing_offer",
    ) ?? null;

  const visibleItems = section.items.filter(
    (item) =>
      !(
        (item.kind === "community_acceptance" &&
          hiddenAcceptanceIds.includes(item.id)) ||

        ((item.kind === "incoming_offer" ||
          item.kind === "outgoing_offer") &&
          hiddenOfferIds.includes(item.id)) ||

        (item.kind === "volunteer_job" &&
          hiddenVolunteerJobIds.includes(item.id))
      ),
  );

  return (
    <>
      <article
        id={section.id}
        className={`flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[23px] border border-[#e6ebdf] bg-white/85 ${
          donorLayout ? "h-[320px] p-5" : "p-5"
        }`}
      >
        <div className="mb-4 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-extrabold uppercase tracking-[1.4px] text-[#95a18f]">
              NourishNet ACTIVITY
            </p>

            <h3 className="mt-1 font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#35533b]">
              {section.title}
            </h3>
          </div>

          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#edf3e9] text-[#426b4c]">
            {section.id.includes("deliver") ? (
              <Truck size={17} />
            ) : section.id.includes("request") ? (
              <CalendarClock size={17} />
            ) : (
              <Package size={17} />
            )}
          </span>
        </div>

        <p className="mb-4 text-[10px] leading-5 text-[#8c998a]">
          {section.description}
        </p>

        {visibleItems.length === 0 ? (
          <div
            className={`flex min-h-0 flex-1 flex-col items-center justify-center rounded-2xl bg-[#f5f7f1] p-4 text-center ${
              donorLayout ? "my-auto" : "min-h-[170px]"
            }`}
          >
            <Leaf
              size={23}
              className="mb-3 text-[#8da187]"
            />

            <p className="text-xs font-bold text-[#45654a]">
              {section.emptyTitle}
            </p>

            <p className="mt-2 max-w-xs text-[10px] leading-5 text-[#929d90]">
              {section.emptyDescription}
            </p>
          </div>
        ) : (
          <div
            className={`min-h-0 space-y-2 ${
              donorLayout ? "flex-1 overflow-y-auto pr-1" : ""
            }`}
          >
            {visibleItems.map((item) => {
              const isCommitment =
                item.kind === "community_acceptance";

              const isIncomingOffer =
                item.kind === "incoming_offer";

              const isOutgoingOffer =
                item.kind === "outgoing_offer";

              const isVolunteerJob =
                item.kind === "volunteer_job";

              const isVolunteerAssignment =
                item.kind === "volunteer_assignment";

              const isRecipientOrder =
                item.kind === "recipient_order";

              const isClickableOrder =
                isRecipientOrder || isOutgoingOffer;

              const canStartJourney =
                item.status === "accepted" ||
                item.status === "assigned" ||
                item.status === "pickup_in_progress" ||
                item.status === "picked_up" ||
                item.status === "in_transit";

              function openOrderDetails() {
                if (isRecipientOrder) {
                  setSelectedRecipientOrderId(item.id);
                }

                if (isOutgoingOffer) {
                  setSelectedDonorOfferId(item.id);
                }
              }

              return (
                <div
                  key={item.id}
                  role={isClickableOrder ? "button" : undefined}
                  tabIndex={isClickableOrder ? 0 : undefined}
                  aria-label={
                    isRecipientOrder
                      ? `View order details and delivery QR for ${item.title}`
                      : isOutgoingOffer
                        ? `View donation details and pickup QR for ${item.title}`
                        : undefined
                  }
                  onClick={(event) => {
                    if (!isClickableOrder) return;

                    const target = event.target;

                    if (
                      target instanceof Element &&
                      target.closest("button, a")
                    ) {
                      return;
                    }

                    openOrderDetails();
                  }}
                  onKeyDown={(event) => {
                    if (
                      !isClickableOrder ||
                      event.target !== event.currentTarget
                    ) {
                      return;
                    }

                    if (
                      event.key === "Enter" ||
                      event.key === " "
                    ) {
                      event.preventDefault();
                      openOrderDetails();
                    }
                  }}
                  className={`rounded-[16px] bg-[#f5f7f1] p-3.5 transition hover:bg-[#edf3e9] ${
                    isClickableOrder
                      ? "cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#426b4c] focus:ring-offset-2"
                      : ""
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h4 className="min-w-0 flex-1 text-xs font-bold leading-5 text-[#35533b]">
                      {item.title}
                    </h4>

                    <span className="rounded-full bg-white px-2 py-1 text-[8px] font-extrabold capitalize text-[#55715a]">
                      {isCommitment
                        ? "Community commitment"
                        : isOutgoingOffer &&
                            item.status === "requested"
                          ? "Awaiting recipient"
                          : isVolunteerJob
                            ? "Available delivery"
                            : isVolunteerAssignment
                              ? item.status === "issue_reported"
                                ? "Issue reported"
                                : "Your reservation"
                              : isRecipientOrder
                                ? item.status === "in_transit"
                                  ? "Delivery in transit"
                                  : item.status.replaceAll("_", " ")
                                : item.status.replaceAll("_", " ")}
                    </span>
                  </div>

                  <p className="mt-1 text-[10px] leading-5 text-[#829080]">
                    {item.subtitle}
                  </p>

                  <p className="mt-2 flex items-start gap-1.5 text-[9px] leading-5 text-[#899589]">
                    <Clock3
                      size={12}
                      className="mt-0.5 shrink-0"
                    />
                    {item.detail}
                  </p>

                  {/* RECIPIENT: ACCEPT OR DECLINE INCOMING OFFER */}

                  {isIncomingOffer && item.allocationId && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e3eadd] pt-3">
                      <span className="text-[9px] font-semibold text-[#648064]">
                        Food offer received
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            busyAllocationId != null ||
                            !onDecideIncomingOffer
                          }
                          onClick={() =>
                            onDecideIncomingOffer?.(
                              item.allocationId!,
                              "reject",
                              item.id,
                            )
                          }
                          className="rounded-lg border border-[#efcfca] bg-white px-3 py-2 text-[9px] font-bold text-[#ac4d43] transition hover:bg-[#fff1ef] disabled:opacity-50"
                        >
                          {busyAllocationId === item.allocationId
                            ? "Processing..."
                            : "Decline"}
                        </button>

                        <button
                          type="button"
                          disabled={
                            busyAllocationId != null ||
                            !onDecideIncomingOffer
                          }
                          onClick={() =>
                            onDecideIncomingOffer?.(
                              item.allocationId!,
                              "accept",
                              item.id,
                            )
                          }
                          className="rounded-lg bg-[#315c3d] px-3 py-2 text-[9px] font-bold text-white transition hover:bg-[#274b32] disabled:opacity-50"
                        >
                          {busyAllocationId === item.allocationId
                            ? "Processing..."
                            : "Accept"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* RECIPIENT: ORDER DETAILS ENTRY */}

                  {isRecipientOrder && (
                    <div className="mt-3 border-t border-[#e3eadd] pt-3">
                      <span className="inline-flex items-center gap-1.5 text-[9px] font-bold text-[#315c3d]">
                        View order details and delivery QR
                        <ArrowUpRight size={12} />
                      </span>
                    </div>
                  )}

                  {/* DONOR: ORDER DETAILS ENTRY */}

                  {isOutgoingOffer && (
                    <div className="mt-3 border-t border-[#e3eadd] pt-3">
                      <span className="inline-flex items-center gap-1.5 text-[9px] font-bold text-[#315c3d]">
                        View order details and pickup QR
                        <ArrowUpRight size={12} />
                      </span>
                    </div>
                  )}

                  {/* DONOR: WITHDRAW OR CANCEL OUTGOING OFFER */}

                  {isOutgoingOffer &&
                    item.allocationId &&
                    (item.status === "requested" ||
                      item.status === "accepted") && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[9px] font-semibold text-[#648064]">
                          {item.status === "accepted"
                            ? "Recipient accepted your offer"
                            : "Waiting for recipient"}
                        </span>

                        <button
                          type="button"
                          disabled={
                            busyAllocationId != null ||
                            !onCancelOutgoingOffer
                          }
                          onClick={() =>
                            onCancelOutgoingOffer?.(
                              item.allocationId!,
                              item.id,
                            )
                          }
                          className="shrink-0 rounded-lg border border-[#efcfca] bg-white px-3 py-2 text-[9px] font-bold text-[#ac4d43] transition hover:bg-[#fff1ef] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {busyAllocationId === item.allocationId
                            ? "Cancelling..."
                            : item.status === "accepted"
                              ? "Cancel offer"
                              : "Withdraw offer"}
                        </button>
                      </div>
                    )}

                  {/* DONOR: CANCEL ACCEPTED COMMUNITY COMMITMENT */}

                  {isCommitment && item.requestId && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e3eadd] pt-3">
                      <span className="text-[9px] font-semibold text-[#648064]">
                        You've accepted this request
                      </span>

                      <button
                        type="button"
                        disabled={
                          busyRequestId === item.requestId ||
                          !onCancelCommitment
                        }
                        onClick={() =>
                          onCancelCommitment?.(
                            item.requestId!,
                            item.id,
                          )
                        }
                        className="shrink-0 rounded-lg border border-[#efcfca] bg-white px-3 py-2 text-[9px] font-bold text-[#ac4d43] transition hover:bg-[#fff1ef] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busyRequestId === item.requestId
                          ? "Cancelling..."
                          : "Cancel commitment"}
                      </button>
                    </div>
                  )}

                  {/* VOLUNTEER: REVIEW DELIVERY BEFORE ACCEPTING */}

                  {isVolunteerJob && item.deliveryJobId && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e3eadd] pt-3">
                      <span className="text-[9px] font-semibold text-[#648064]">
                        Review both locations before accepting
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setSelectedVolunteerItem(item)
                        }
                        disabled={
                          !item.volunteerPreview ||
                          !onDecideVolunteerJob
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#315c3d] px-3 py-2 text-[9px] font-bold text-white transition hover:bg-[#274b32] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <MapPin size={12} />
                        Review delivery
                        <ArrowUpRight size={12} />
                      </button>
                    </div>
                  )}

                  {/* VOLUNTEER: RESERVED DELIVERY */}

                  {isVolunteerAssignment &&
                    item.deliveryJobId &&
                    (canStartJourney ||
                      item.status === "issue_reported") && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e3eadd] pt-3">
                        <span className="text-[9px] font-semibold text-[#648064]">
                          {item.status === "issue_reported"
                            ? "Delivery needs attention"
                            : "Your upcoming delivery"}
                        </span>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/dashboard/volunteer-deliveries/${item.deliveryJobId}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce8d7] bg-white px-3 py-2 text-[9px] font-bold text-[#426b4c] transition hover:bg-[#edf3e9]"
                          >
                            Check Details
                            <ArrowUpRight size={12} />
                          </Link>

                          {canStartJourney && (
                            <button
                              type="button"
                              disabled={
                                startingVolunteerJobId != null ||
                                !onStartVolunteerJob
                              }
                              onClick={() =>
                                onStartVolunteerJob?.(
                                  item.deliveryJobId!,
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#315c3d] px-3 py-2 text-[9px] font-bold text-white transition hover:bg-[#274b32] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {startingVolunteerJobId ===
                              item.deliveryJobId
                                ? "Starting..."
                                : item.status === "accepted" ||
                                    item.status === "assigned"
                                  ? "Start Journey"
                                  : "Continue Journey"}

                              <ArrowUpRight size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        )}

        {/* VOLUNTEER DELIVERY PREVIEW DIALOG */}

        {selectedVolunteerItem?.volunteerPreview &&
          selectedVolunteerItem.deliveryJobId &&
          onDecideVolunteerJob && (
            <VolunteerOpportunityDialog
              preview={selectedVolunteerItem.volunteerPreview}
              busy={
                busyVolunteerJobId ===
                selectedVolunteerItem.deliveryJobId
              }
              error={volunteerDecisionError ?? ""}
              onClose={() =>
                setSelectedVolunteerItem(null)
              }
              onDecision={(decision) =>
                onDecideVolunteerJob(
                  selectedVolunteerItem.deliveryJobId!,
                  decision,
                  selectedVolunteerItem.id,
                )
              }
            />
          )}
      </article>

      {/* RECIPIENT ORDER DETAILS + DELIVERY QR DIALOG */}

      {selectedRecipientOrder && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() =>
            setSelectedRecipientOrderId(null)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="recipient-order-dialog-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[26px] border border-[#e6ebdf] bg-[#fffefa] p-5 shadow-2xl sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
                  YOUR NourishNet ORDER
                </p>

                <h2
                  id="recipient-order-dialog-title"
                  className="mt-2 font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#284b34]"
                >
                  {selectedRecipientOrder.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() =>
                  setSelectedRecipientOrderId(null)
                }
                aria-label="Close order details"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-[#edf3e9] text-[#426b4c] transition hover:bg-[#dfeadb]"
              >
                <span className="text-xl leading-none">×</span>
              </button>
            </div>

            <div className="mt-5 space-y-3 rounded-2xl bg-[#f5f7f1] p-4">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#899589]">
                  Delivery location and quantity
                </p>

                <p className="mt-1 text-sm font-semibold text-[#35533b]">
                  {selectedRecipientOrder.subtitle}
                </p>
              </div>

              <div className="border-t border-[#e3eadd] pt-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#899589]">
                  Order status
                </p>

                <p className="mt-1 text-sm font-semibold capitalize text-[#426b4c]">
                  {selectedRecipientOrder.status.replaceAll(
                    "_",
                    " ",
                  )}
                </p>
              </div>

              <div className="border-t border-[#e3eadd] pt-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#899589]">
                  Schedule
                </p>

                <p className="mt-1 text-xs leading-5 text-[#647461]">
                  {selectedRecipientOrder.detail}
                </p>
              </div>
            </div>

            {selectedRecipientOrder.status === "in_transit" &&
            selectedRecipientOrder.deliveryJobId ? (
              <div className="mt-5">
                <h3 className="font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#35533b]">
                  Your delivery QR code
                </h3>

                <p className="mt-1 mb-3 text-[11px] leading-5 text-[#829080]">
                  Show this code to the assigned volunteer to
                  confirm that you have received the food.
                </p>

                <HandoffQrCard
                  jobId={selectedRecipientOrder.deliveryJobId}
                  stage="delivery"
                  title={selectedRecipientOrder.title}
                  locationLabel="Delivery location"
                  locationAddress={selectedRecipientOrder.subtitle}
                  quantityLabel={selectedRecipientOrder.detail}
                  initialStatus={selectedRecipientOrder.status}
                />
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-[#e6ebdf] bg-[#f5f7f1] p-4">
                <div className="flex items-start gap-3">
                  <Clock3
                    size={19}
                    className="mt-0.5 shrink-0 text-[#648064]"
                  />

                  <div>
                    <p className="text-xs font-bold text-[#35533b]">
                      Delivery QR not ready yet
                    </p>

                    <p className="mt-1 text-[10px] leading-5 text-[#829080]">
                      The volunteer must first collect the food
                      and verify the donor's pickup QR.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                setSelectedRecipientOrderId(null)
              }
              className="mt-5 w-full rounded-xl border border-[#dce8d7] bg-white px-4 py-3 text-xs font-bold text-[#426b4c] transition hover:bg-[#edf3e9]"
            >
              Close
            </button>
          </section>
        </div>
      )}

      {/* DONOR ORDER DETAILS + PICKUP QR DIALOG */}

      {selectedDonorOffer && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setSelectedDonorOfferId(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="donor-order-dialog-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[26px] border border-[#e6ebdf] bg-[#fffefa] p-5 shadow-2xl sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
                  YOUR DONATION ORDER
                </p>

                <h2
                  id="donor-order-dialog-title"
                  className="mt-2 font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#284b34]"
                >
                  {selectedDonorOffer.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDonorOfferId(null)}
                aria-label="Close donor order details"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-[#edf3e9] text-[#426b4c] transition hover:bg-[#dfeadb]"
              >
                <span className="text-xl leading-none">×</span>
              </button>
            </div>

            <div className="mt-5 space-y-3 rounded-2xl bg-[#f5f7f1] p-4">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#899589]">
                  Recipient and pickup location
                </p>

                <p className="mt-1 text-sm font-semibold text-[#35533b]">
                  {selectedDonorOffer.subtitle}
                </p>
              </div>

              <div className="border-t border-[#e3eadd] pt-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#899589]">
                  Offer status
                </p>

                <p className="mt-1 text-sm font-semibold capitalize text-[#426b4c]">
                  {selectedDonorOffer.status.replaceAll(
                    "_",
                    " ",
                  )}
                </p>
              </div>

              <div className="border-t border-[#e3eadd] pt-3">
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#899589]">
                  Pickup details
                </p>

                <p className="mt-1 text-xs leading-5 text-[#647461]">
                  {selectedDonorOffer.detail}
                </p>
              </div>
            </div>

            {selectedDonorOffer.deliveryJobId &&
            (
              selectedDonorOffer.deliveryJobStatus === "accepted" ||
              selectedDonorOffer.deliveryJobStatus === "pickup_in_progress"
            ) ? (
              <div className="mt-5">
                <h3 className="font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#35533b]">
                  Your pickup QR code
                </h3>

                <p className="mt-1 mb-3 text-[11px] leading-5 text-[#829080]">
                  Show this code to your assigned volunteer.
                  They will scan it to confirm collection of
                  your donated food.
                </p>

                <HandoffQrCard
                  jobId={selectedDonorOffer.deliveryJobId}
                  stage="pickup"
                  title={selectedDonorOffer.title}
                  locationLabel="Pickup location"
                  locationAddress={selectedDonorOffer.subtitle}
                  quantityLabel={selectedDonorOffer.detail}
                  initialStatus={
                    selectedDonorOffer.deliveryJobStatus
                  }
                />
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-[#e6ebdf] bg-[#f5f7f1] p-4">
                <div className="flex items-start gap-3">
                  <Clock3
                    size={19}
                    className="mt-0.5 shrink-0 text-[#648064]"
                  />

                  <div>
                    <p className="text-xs font-bold text-[#35533b]">
                      {selectedDonorOffer.deliveryJobStatus === "in_transit"
                        ? "Pickup already verified"
                        : "Pickup QR not ready yet"}
                    </p>

                    <p className="mt-1 text-[10px] leading-5 text-[#829080]">
                      {selectedDonorOffer.deliveryJobStatus === "in_transit"
                        ? "The volunteer has collected the food. The delivery is now in transit."
                        : selectedDonorOffer.status === "requested"
                          ? "The recipient must accept your offer before the delivery can be arranged."
                          : "Your pickup QR becomes available when the volunteer accepts the delivery assignment."}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedDonorOfferId(null)}
              className="mt-5 w-full rounded-xl border border-[#dce8d7] bg-white px-4 py-3 text-xs font-bold text-[#426b4c] transition hover:bg-[#edf3e9]"
            >
              Close
            </button>
          </section>
        </div>
      )}
    </>
  );
}

/* ======================================================
   DASHBOARD OVERVIEW
====================================================== */

export default function DashboardOverview({
  profile,
  data,
}: {
  profile: DashboardProfile;
  data: DashboardData;
}) {
  const content = roleContent[data.role];
  const isDonor = data.role === "food_donor";

  const router = useRouter();

  // Keep the recipient dashboard current while the volunteer
  // completes delivery verification on another device.
  useEffect(() => {
    if (data.role !== "food_recipient") return;

    const interval = window.setInterval(() => {
      router.refresh();
    }, 8000);

    return () => {
      window.clearInterval(interval);
    };
  }, [data.role, router]);

  /* COMMUNITY REQUEST STATE */

  const [cancelBusyRequestId, setCancelBusyRequestId] =
    useState<string | null>(null);

  const [hiddenAcceptanceIds, setHiddenAcceptanceIds] =
    useState<string[]>([]);

  const [commitmentNotice, setCommitmentNotice] =
    useState("");

  const [commitmentError, setCommitmentError] =
    useState("");

  /* DONATION OFFER STATE */

  const [decisionBusyAllocationId, setDecisionBusyAllocationId] =
    useState<string | null>(null);

  const [hiddenOfferIds, setHiddenOfferIds] =
    useState<string[]>([]);

  const [offerNotice, setOfferNotice] = useState("");
  const [offerError, setOfferError] = useState("");

  /* VOLUNTEER DELIVERY STATE */

  const [busyVolunteerJobId, setBusyVolunteerJobId] =
    useState<string | null>(null);

  const [hiddenVolunteerJobIds, setHiddenVolunteerJobIds] =
    useState<string[]>([]);

  const [volunteerNotice, setVolunteerNotice] =
    useState("");

  const [volunteerError, setVolunteerError] =
    useState("");

  const [startingVolunteerJobId, setStartingVolunteerJobId] =
    useState<string | null>(null);

  /* ======================================================
     CANCEL COMMUNITY COMMITMENT
  ====================================================== */

  async function cancelCommitment(
    requestId: string,
    acceptanceId: string,
  ) {
    if (cancelBusyRequestId) return;

    const confirmed = window.confirm(
      "Are you sure you want to cancel this commitment? The request may become available to other donors again.",
    );

    if (!confirmed) return;

    setCancelBusyRequestId(requestId);
    setCommitmentNotice("");
    setCommitmentError("");

    try {
      const response = await fetch(
        `/api/community-requests/${requestId}/cancel`,
        { method: "POST" },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ??
            "Could not cancel this commitment.",
        );
      }

      setHiddenAcceptanceIds((current) =>
        current.includes(acceptanceId)
          ? current
          : [...current, acceptanceId],
      );

      setCommitmentNotice(
        result?.message ??
          "Your commitment was cancelled.",
      );

      router.refresh();
    } catch (error) {
      setCommitmentError(
        error instanceof Error
          ? error.message
          : "Could not cancel this commitment.",
      );
    } finally {
      setCancelBusyRequestId(null);
    }
  }

  /* ======================================================
     RECIPIENT: ACCEPT OR DECLINE INCOMING OFFER
  ====================================================== */

  async function decideIncomingOffer(
    allocationId: string,
    decision: "accept" | "reject",
    offerItemId: string,
  ) {
    if (decisionBusyAllocationId) return;

    setDecisionBusyAllocationId(allocationId);
    setOfferNotice("");
    setOfferError("");

    try {
      const response = await fetch(
        `/api/donation-offers/${allocationId}/decision`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ decision }),
        },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Could not process this offer.",
        );
      }

      setHiddenOfferIds((current) =>
        current.includes(offerItemId)
          ? current
          : [...current, offerItemId],
      );

      setOfferNotice(
        result?.message ??
          (decision === "accept"
            ? "Donation offer accepted."
            : "Donation offer declined."),
      );

      router.refresh();
    } catch (error) {
      setOfferError(
        error instanceof Error
          ? error.message
          : "Could not process this offer.",
      );
    } finally {
      setDecisionBusyAllocationId(null);
    }
  }

  /* ======================================================
     DONOR: CANCEL OUTGOING OFFER
  ====================================================== */

  async function cancelOutgoingOffer(
    allocationId: string,
    offerItemId: string,
  ) {
    if (decisionBusyAllocationId) return;

    const confirmed = window.confirm(
      "Are you sure you want to withdraw or cancel this donation offer?",
    );

    if (!confirmed) return;

    setDecisionBusyAllocationId(allocationId);
    setOfferNotice("");
    setOfferError("");

    try {
      const response = await fetch(
        `/api/donation-offers/${allocationId}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            note: "Cancelled by donor.",
          }),
        },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Could not cancel this offer.",
        );
      }

      setHiddenOfferIds((current) =>
        current.includes(offerItemId)
          ? current
          : [...current, offerItemId],
      );

      setOfferNotice(
        result?.message ??
          "Donation offer cancelled successfully.",
      );

      router.refresh();
    } catch (error) {
      setOfferError(
        error instanceof Error
          ? error.message
          : "Could not cancel this offer.",
      );
    } finally {
      setDecisionBusyAllocationId(null);
    }
  }

  /* ======================================================
     VOLUNTEER: ACCEPT OR DECLINE DELIVERY JOB
  ====================================================== */

  async function decideVolunteerJob(
    jobId: string,
    decision: "accept" | "reject",
    itemId: string,
  ): Promise<boolean> {
    if (busyVolunteerJobId) return false;

    setBusyVolunteerJobId(jobId);
    setVolunteerNotice("");
    setVolunteerError("");

    try {
      const response = await fetch(
        `/api/volunteer-deliveries/${jobId}/decision`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ decision }),
        },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ??
            "Could not process this delivery opportunity.",
        );
      }

      setHiddenVolunteerJobIds((current) =>
        current.includes(itemId)
          ? current
          : [...current, itemId],
      );

      setVolunteerNotice(
        result?.message ??
          (decision === "accept"
            ? "Delivery reserved successfully. Find it under Your Upcoming Deliveries."
            : "Delivery opportunity declined."),
      );

      router.refresh();

      return true;
    } catch (error) {
      setVolunteerError(
        error instanceof Error
          ? error.message
          : "Could not process this delivery.",
      );

      return false;
    } finally {
      setBusyVolunteerJobId(null);
    }
  }

  /* ======================================================
     VOLUNTEER: START OR CONTINUE RESERVED DELIVERY
  ====================================================== */

  async function startVolunteerJob(jobId: string) {
    if (startingVolunteerJobId) return;

    setStartingVolunteerJobId(jobId);
    setVolunteerError("");
    setVolunteerNotice("");

    try {
      const response = await fetch(
        `/api/volunteer-deliveries/${jobId}/start`,
        { method: "POST" },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Could not start this journey.",
        );
      }

      router.push(
        `/dashboard/volunteer-deliveries/${jobId}`,
      );
    } catch (error) {
      setVolunteerError(
        error instanceof Error
          ? error.message
          : "Could not start this journey.",
      );
    } finally {
      setStartingVolunteerJobId(null);
    }
  }

  /* ======================================================
     DASHBOARD UI
  ====================================================== */

  return (
    <div className="space-y-7">
      {/* INTRO */}

      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[2px] text-[#8b9b88]">
            {content.eyebrow}
          </p>

          <h1 className="mt-2 font-[family-name:var(--font-playfair)] text-[clamp(29px,4vw,41px)] font-semibold leading-tight text-[#284b34]">
            Welcome back, {profile.displayName}.
          </h1>

          <p className="mt-2 max-w-xl text-[12px] leading-6 text-[#859184]">
            {content.description}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start rounded-full border border-[#e4ebdf] bg-white/70 px-3 py-2 sm:self-auto">
          <span className="h-2 w-2 rounded-full bg-[#5c9662]" />

          <span className="text-[10px] font-bold uppercase tracking-wide text-[#55715a]">
            Active account
          </span>
        </div>
      </section>

            {/* PRIMARY DASHBOARD ACTION */}

      {(data.role === "food_donor" ||
        data.role === "food_recipient") && (
        <section className="flex flex-wrap items-center gap-3">
          {data.role === "food_donor" && (
            <Link
              href="/dashboard/donations/new"
              className="inline-flex items-center gap-2 rounded-xl bg-[#315c3d] px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#274b32]"
            >
              <Package size={16} />
              Create a donation
              <ArrowUpRight size={15} />
            </Link>
          )}

          {data.role === "food_recipient" && (
            <Link
              href="/dashboard/requests/new"
              className="inline-flex items-center gap-2 rounded-xl bg-[#315c3d] px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#274b32]"
            >
              <CalendarClock size={16} />
              Create a food request
              <ArrowUpRight size={15} />
            </Link>
          )}
        </section>
      )}

      {/* IMPACT METRICS */}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-[1.5px] text-[#718170]">
            Your impact at a glance
          </h2>

          <span className="text-[10px] text-[#9ba699]">
            Live database totals
          </span>
        </div>

        <div className="grid auto-rows-[136px] grid-cols-2 gap-3 md:grid-cols-4">
          {data.metrics.map((metric, index) => {
            const Icon = icons[index] ?? Leaf;
            const featured = index === 0;

            return (
              <article
                key={metric.label}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-[23px] p-4 transition duration-300 hover:-translate-y-1 ${
                  featured
                    ? "col-span-2 row-span-1 bg-[#355e3e] p-5 text-white shadow-[0_12px_30px_rgba(53,94,62,0.12)] md:row-span-2"
                    : index === 3
                      ? "bg-[#f1e8dc]"
                      : "border border-[#e6ebdf] bg-white/80"
                }`}
              >
                {featured && (
                  <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full border-[24px] border-white/[0.06]" />
                )}

                <div className="relative flex items-start justify-between">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-[1px] ${
                      featured
                        ? "text-white/65"
                        : "text-[#8c998a]"
                    }`}
                  >
                    {metric.label}
                  </span>

                  <span
                    className={`grid h-9 w-9 place-items-center rounded-xl ${
                      featured
                        ? "bg-white/10 text-[#e1eddc]"
                        : "bg-[#e8f0e6] text-[#426b4c]"
                    }`}
                  >
                    <Icon size={17} />
                  </span>
                </div>

                <div className="relative">
                  <p
                    className={`font-extrabold tracking-tight ${
                      featured
                        ? "text-[clamp(34px,5vw,51px)] text-white"
                        : "text-[30px] text-[#355e3e]"
                    }`}
                  >
                    {formatNumber(metric.value)}
                  </p>

                  <p
                    className={`mt-1 text-[10px] leading-5 ${
                      featured
                        ? "text-white/65"
                        : "text-[#929d90]"
                    }`}
                  >
                    {metric.detail}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ACTIVITY + CALENDAR */}

      <section className="grid grid-cols-1 items-stretch gap-3 xl:grid-cols-[minmax(0,1.65fr)_minmax(310px,0.95fr)]">
        <article className="flex h-[420px] min-w-0 flex-col overflow-hidden rounded-[23px] border border-[#e6ebdf] bg-white/85 p-5 sm:p-6">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
                ACTIVITY & GROWTH
              </p>

              <h2 className="mt-1 font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#284b34]">
                {data.chartTitle}
              </h2>
            </div>

            <span className="rounded-full bg-[#edf3e9] px-3 py-1.5 text-[9px] font-bold text-[#426b4c]">
              LAST 12 MONTHS
            </span>
          </div>

          <div className="min-h-0 flex-1">
            <ActivityChart
              data={data.activity}
              primaryLabel={data.primaryLabel}
              secondaryLabel={data.secondaryLabel}
            />
          </div>
        </article>

        <div className="h-[420px] min-h-0 min-w-0">
          <DashboardCalendar events={data.calendarEvents} />
        </div>
      </section>

      {/* OPERATIONS */}

      <section>
        <div
          className={`mb-4 ${
            isDonor ? "mx-auto max-w-[1300px]" : ""
          }`}
        >
          <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
            YOUR OPERATIONS
          </p>

          <h2 className="mt-1 font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#284b34]">
            What's happening
          </h2>

          <p className="mt-1 text-[11px] text-[#899589]">
            Your upcoming tasks, available opportunities and community activity.
          </p>

          {commitmentNotice && (
            <p className="mt-3 rounded-xl border border-[#d7e8d2] bg-[#f0f7ed] px-3 py-2 text-xs text-[#426b4c]">
              {commitmentNotice}
            </p>
          )}

          {commitmentError && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-[#f0c9c2] bg-[#fff3f0] px-3 py-2 text-xs text-[#a23f32]"
            >
              {commitmentError}
            </p>
          )}

          {offerNotice && (
            <p className="mt-3 rounded-xl border border-[#d7e8d2] bg-[#f0f7ed] px-3 py-2 text-xs text-[#426b4c]">
              {offerNotice}
            </p>
          )}

          {offerError && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-[#f0c9c2] bg-[#fff3f0] px-3 py-2 text-xs text-[#a23f32]"
            >
              {offerError}
            </p>
          )}

          {volunteerNotice && (
            <p className="mt-3 rounded-xl border border-[#d7e8d2] bg-[#f0f7ed] px-3 py-2 text-xs text-[#426b4c]">
              {volunteerNotice}
            </p>
          )}

          {volunteerError && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-[#f0c9c2] bg-[#fff3f0] px-3 py-2 text-xs text-[#a23f32]"
            >
              {volunteerError}
            </p>
          )}
        </div>

        <div
          className={
            isDonor
              ? "mx-auto w-full max-w-[1300px]"
              : "w-full"
          }
        >
          <div
            className={`grid grid-cols-1 items-stretch gap-4 ${
              isDonor
                ? "md:grid-cols-2"
                : "md:grid-cols-2 xl:grid-cols-3"
            }`}
          >
            {data.sections.map((section) => (
              <OperationCard
                key={section.id}
                section={section}
                donorLayout={isDonor}
                onCancelCommitment={
                  isDonor ? cancelCommitment : undefined
                }
                busyRequestId={cancelBusyRequestId}
                hiddenAcceptanceIds={hiddenAcceptanceIds}
                onDecideIncomingOffer={
                  data.role === "food_recipient"
                    ? decideIncomingOffer
                    : undefined
                }
                busyAllocationId={decisionBusyAllocationId}
                hiddenOfferIds={hiddenOfferIds}
                onCancelOutgoingOffer={
                  isDonor ? cancelOutgoingOffer : undefined
                }
                onDecideVolunteerJob={
                  data.role === "volunteer"
                    ? decideVolunteerJob
                    : undefined
                }
                busyVolunteerJobId={busyVolunteerJobId}
                hiddenVolunteerJobIds={hiddenVolunteerJobIds}
                volunteerDecisionError={volunteerError}
                onStartVolunteerJob={
                  data.role === "volunteer"
                    ? startVolunteerJob
                    : undefined
                }
                startingVolunteerJobId={startingVolunteerJobId}
              />
            ))}

            {/* COMMUNITY REQUESTS */}

            {isDonor && (
              <div
                id="community-requests"
                className="h-[320px] min-h-[320px] min-w-0 scroll-mt-28"
              >
                <CommunityRequestsPanel
                  requests={data.communityRequests}
                  donationOptions={data.donorDonationOptions}
                  hasOrigin={data.communityRequestsHasOrigin}
                  mode="dashboard"
                />
              </div>
            )}
          </div>

          {/* DONOR PROFILE */}

          {isDonor && (
            <div className="ml-auto mt-4 h-[130px] w-full md:w-[32.3%]">
              <ProfileCard
                profile={profile}
                role={data.role}
                compact
              />
            </div>
          )}
        </div>
      </section>

      {/* FOOTER */}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e6ebdf] pt-5">
        <p className="flex items-center gap-2 text-[10px] text-[#8c998a]">
          <Leaf size={13} />
          Good food. Better tomorrow.
        </p>

        <p className="text-[9px] text-[#a0aa9e]">
          NourishNet · Personal workspace
        </p>
      </footer>
    </div>
  );
}