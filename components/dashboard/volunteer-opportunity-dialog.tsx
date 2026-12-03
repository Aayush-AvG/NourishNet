"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

import {
  AlertTriangle,
  CalendarClock,
  Check,
  Clock3,
  MapPin,
  Package,
  ShieldCheck,
  Thermometer,
  Users,
  X,
} from "lucide-react";

import type {
  VolunteerDeliveryPreview,
} from "@/lib/dashboard/dashboard-data";

type Props = {
  preview: VolunteerDeliveryPreview;
  busy: boolean;
  error: string;
  onClose: () => void;
  onDecision: (
    decision: "accept" | "reject",
  ) => Promise<boolean>;
};

function formatDate(value: string | null) {
  if (!value) return "Not specified";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not specified";
  }

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAddress(
  location: VolunteerDeliveryPreview["pickupLocation"],
) {
  return [
    location.label,
    location.addressLine1,
    location.addressLine2,
    location.landmark,
    location.city,
    location.district,
    location.state,
    location.postalCode,
    location.countryCode === "IN"
      ? "India"
      : location.countryCode,
  ]
    .filter(Boolean)
    .join(", ");
}

function humanize(value: string) {
  return value.replaceAll("_", " ");
}

export default function VolunteerOpportunityDialog({
  preview,
  busy,
  error,
  onClose,
  onDecision,
}: Props) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [busy, onClose]);

  async function handleDecision(
    decision: "accept" | "reject",
  ) {
    if (busy) return;

    const success = await onDecision(decision);

    if (success) {
      onClose();
    }
  }

  const pickupAddress = formatAddress(
    preview.pickupLocation,
  );

  const dropoffAddress = formatAddress(
    preview.dropoffLocation,
  );

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#1d2e22]/50 p-3 backdrop-blur-md sm:p-6"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !busy
        ) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="volunteer-opportunity-title"
        className="relative flex h-[88vh] max-h-[88vh] w-[94vw] max-w-none flex-col overflow-hidden rounded-[26px] border border-white/70 bg-[#fbfcf8]/95 shadow-[0_25px_90px_rgba(17,38,22,0.28)] backdrop-blur-2xl sm:h-[75vh] sm:max-h-[75vh] sm:w-[75vw]"
      >
        <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[#dcebd9]/45 blur-3xl" />

        {/* HEADER */}
        <div className="relative flex shrink-0 items-start justify-between gap-4 border-b border-[#e7ecdf] px-5 py-5 sm:px-7">
          <div className="min-w-0">
            <p className="text-[9px] font-extrabold uppercase tracking-[1.7px] text-[#9aa58f]">
              VOLUNTEER DELIVERY OPPORTUNITY
            </p>

            <h2
              id="volunteer-opportunity-title"
              className="mt-2 truncate font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#284b34]"
            >
              {preview.donationTitle}
            </h2>

            <p className="mt-1 text-xs leading-5 text-[#778675]">
              Review the pickup and delivery points before accepting.
            </p>
          </div>

          <button
            type="button"
            aria-label="Close delivery preview"
            disabled={busy}
            onClick={onClose}
            className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#e4e9df] bg-white/80 text-[#60715f] transition hover:bg-[#edf3e9] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY */}
        <div className="relative min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">

          {/* QUICK BADGES */}
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-[#edf4e9] px-3 py-1.5 text-[10px] font-bold capitalize text-[#426b4c]">
              {humanize(preview.foodCategory)}
            </span>

            <span className="rounded-full bg-[#fff2e5] px-3 py-1.5 text-[10px] font-bold text-[#a36a40]">
              Awaiting volunteer
            </span>

            {preview.requiresTemperatureControl && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#eaf3f9] px-3 py-1.5 text-[10px] font-bold text-[#47718d]">
                <Thermometer size={11}/>
                Temperature controlled
              </span>
            )}
          </div>

          {/* KEY INFORMATION */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              {
                label: "Allocated quantity",
                value: `${preview.quantityAllocated} ${preview.quantityUnit}`,
              },
              {
                label: "Estimated servings",
                value:
                  preview.estimatedServings === null
                    ? "Not specified"
                    : String(preview.estimatedServings),
              },
              {
                label: "Pickup deadline",
                value: formatDate(preview.pickupDeadlineAt),
              },
            ].map((item) => (
              <div
                key={item.label}
                className="min-w-0 rounded-2xl border border-white bg-white/75 p-3"
              >
                <p className="text-[9px] font-bold uppercase tracking-wide text-[#98a28f]">
                  {item.label}
                </p>

                <p className="mt-2 break-words text-xs font-bold leading-5 text-[#35533b]">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {/* ROUTE OVERVIEW */}
          <div>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-[#718170]">
              Delivery route
            </h3>

            <div className="rounded-2xl border border-[#e5ebdf] bg-white/75 p-4">
              <div className="flex items-stretch gap-3">
                <div className="flex flex-col items-center pt-1">
                  <span className="grid size-8 place-items-center rounded-xl bg-[#e8f0e6] text-[#426b4c]">
                    <MapPin size={16}/>
                  </span>

                  <span className="my-1 min-h-8 w-px flex-1 border-l-2 border-dashed border-[#cbdcc5]"/>

                  <span className="grid size-8 place-items-center rounded-xl bg-[#fff0e2] text-[#c17b40]">
                    <MapPin size={16}/>
                  </span>
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-5">
                  <div>
                    <p className="text-[9px] font-extrabold uppercase tracking-wide text-[#648064]">
                      1 · PICKUP POINT — DONOR
                    </p>

                    <p className="mt-1 text-sm font-bold text-[#35533b]">
                      {preview.donorName}
                    </p>

                    <p className="mt-1 break-words text-[11px] leading-5 text-[#718170]">
                      {pickupAddress}
                    </p>
                  </div>

                  <div>
                    <p className="text-[9px] font-extrabold uppercase tracking-wide text-[#b17c4c]">
                      2 · DELIVERY POINT — RECIPIENT
                    </p>

                    <p className="mt-1 text-sm font-bold text-[#35533b]">
                      {preview.recipientName}
                    </p>

                    <p className="mt-1 break-words text-[11px] leading-5 text-[#718170]">
                      {dropoffAddress}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SCHEDULE */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-white bg-white/75 p-3">
              <div className="flex items-center gap-2 text-[#718170]">
                <CalendarClock size={14}/>
                <p className="text-[9px] font-bold uppercase tracking-wide">
                  Scheduled pickup
                </p>
              </div>

              <p className="mt-2 text-xs font-bold text-[#35533b]">
                {formatDate(preview.pickupStartsAt)}
              </p>
            </div>

            <div className="rounded-2xl border border-white bg-white/75 p-3">
              <div className="flex items-center gap-2 text-[#718170]">
                <Clock3 size={14}/>
                <p className="text-[9px] font-bold uppercase tracking-wide">
                  Collect before
                </p>
              </div>

              <p className="mt-2 text-xs font-bold text-[#35533b]">
                {formatDate(preview.pickupDeadlineAt)}
              </p>
            </div>
          </div>

          {/* DESCRIPTION */}
          {preview.donationDescription && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#718170]">
                Food details
              </h3>

              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#596b58]">
                {preview.donationDescription}
              </p>
            </div>
          )}

          {/* DIETARY / ALLERGENS */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#718170]">
                Dietary information
              </h3>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {preview.dietaryTags.length ? (
                  preview.dietaryTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg bg-[#edf4e9] px-2.5 py-1.5 text-[10px] font-semibold capitalize text-[#55715a]"
                    >
                      {humanize(tag)}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#899589]">
                    Not specified
                  </span>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#718170]">
                Allergens
              </h3>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {preview.allergenTags.length ? (
                  preview.allergenTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg bg-[#fff0ed] px-2.5 py-1.5 text-[10px] font-semibold capitalize text-[#a34d41]"
                    >
                      {humanize(tag)}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#899589]">
                    None listed
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* HANDLING INFORMATION */}
          {(preview.storageInstructions ||
            preview.packagingNotes ||
            preview.requiresTemperatureControl) && (
            <div className="rounded-2xl border border-[#f0e3ce] bg-[#fffaf2] p-4">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  size={15}
                  className="text-[#a77c43]"
                />

                <h3 className="text-xs font-bold text-[#80653e]">
                  Handling instructions
                </h3>
              </div>

              {preview.requiresTemperatureControl && (
                <p className="mt-2 text-[11px] leading-5 text-[#92764e]">
                  This donation requires temperature control during transport.
                </p>
              )}

              {preview.storageInstructions && (
                <p className="mt-2 text-[11px] leading-5 text-[#92764e]">
                  Storage: {preview.storageInstructions}
                </p>
              )}

              {preview.packagingNotes && (
                <p className="mt-2 text-[11px] leading-5 text-[#92764e]">
                  Packaging: {preview.packagingNotes}
                </p>
              )}
            </div>
          )}

          {/* PRIVACY / MISSION NOTICE */}
          <div className="rounded-2xl border border-[#dce8d7] bg-[#f1f7ed] p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck
                size={16}
                className="text-[#426b4c]"
              />

              <h3 className="text-xs font-bold text-[#35533b]">
                Before accepting
              </h3>
            </div>

            <p className="mt-2 text-[11px] leading-5 text-[#60745e]">
              Review both locations and the food-handling instructions.
              Accepting assigns this delivery to you. You will then enter
              mission mode, where navigation, contact details and QR
              handoff verification will be available.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#f0c9c2] bg-[#fff3f0] px-3 py-2 text-xs leading-5 text-[#a23f32]"
            >
              {error}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e7ecdf] bg-white/65 px-5 py-4 sm:px-7">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDecision("reject")}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#efcfca] bg-[#fff1ef] px-4 py-3 text-xs font-bold text-[#ac4d43] transition hover:bg-[#ffe4e0] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X size={14}/>
            {busy ? "Processing..." : "Decline"}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDecision("accept")}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#315c3d] px-5 py-3 text-xs font-bold text-white shadow-[0_5px_14px_rgba(49,92,61,0.18)] transition hover:bg-[#274b32] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check size={15}/>
            {busy ? "Processing..." : "Accept delivery"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}