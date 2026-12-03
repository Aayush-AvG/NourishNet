"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

import {
  ArrowUpRight,
  Check,
  Clock3,
  MapPin,
  Package,
  Search,
  Users,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import type {
  CommunityRequestItem,
  DonorDonationOption,
} from "@/lib/dashboard/community-request-types";

type Props = {
  requests: CommunityRequestItem[];
  hasOrigin: boolean;
  mode?: "dashboard" | "page";

  // Kept optional temporarily so existing dashboard call sites
  // that still pass donationOptions do not break.
  donationOptions?: DonorDonationOption[];
};

const purposeLabels: Record<string, string> = {
  community_feeding: "Community feeding",
  celebration: "Celebration",
  daily_meal_support: "Daily meal support",
  emergency_assistance: "Emergency assistance",
  school_community_event: "School / community event",
  household_support: "Household support",
  other: "Other",
};

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date to be confirmed";
  }

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDistance(distance: number | null) {
  if (distance === null || !Number.isFinite(distance)) {
    return "Distance unavailable";
  }

  if (distance < 1) {
    return `${Math.round(distance * 1000)} m away`;
  }

  return `${distance.toFixed(1)} km away`;
}

function purposeLabel(value: string) {
  return purposeLabels[value] ?? "Other";
}

function humanize(value: string) {
  return value.replaceAll("_", " ");
}

export default function CommunityRequestsPanel({
  requests,
  hasOrigin,
  mode = "dashboard",
}: Props) {
  const compact = mode === "dashboard";

  const [visibleRequests, setVisibleRequests] =
    useState(requests);

  const [selectedRequest, setSelectedRequest] =
    useState<CommunityRequestItem | null>(null);

  const [busyRequestId, setBusyRequestId] =
    useState<string | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [purposeFilter, setPurposeFilter] = useState("all");

  const selectedRequestBusy =
    selectedRequest !== null &&
    busyRequestId === selectedRequest.id;

  const dialogBusy = selectedRequestBusy;

  useEffect(() => {
    setVisibleRequests(requests);
  }, [requests]);

  // Close the dialog with Escape and lock background scrolling.
  useEffect(() => {
    if (!selectedRequest) return;

    const requestId = selectedRequest.id;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        busyRequestId !== requestId
      ) {
        setSelectedRequest(null);
        setError("");
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedRequest?.id, busyRequestId]);

  const filteredRequests = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    return visibleRequests.filter((request) => {
      const matchesSearch =
        !searchTerm ||
        [
          request.organizationName,
          request.requesterName,
          request.title,
          request.city,
          request.state,
          request.foodCategory,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(searchTerm),
          );

      const matchesPurpose =
        purposeFilter === "all" ||
        request.requestPurpose === purposeFilter;

      return matchesSearch && matchesPurpose;
    });
  }, [visibleRequests, search, purposeFilter]);

  function openRequest(request: CommunityRequestItem) {
    setError("");
    setNotice("");
    setSelectedRequest(request);
  }

  function closeDialog() {
    if (dialogBusy) return;

    setSelectedRequest(null);
    setError("");
  }

  // Declining hides the request only for this donor.
  async function dismissRequest(requestId: string) {
    if (busyRequestId) return;

    setBusyRequestId(requestId);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/community-requests/${requestId}/dismiss`,
        {
          method: "POST",
        },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Could not decline this request.",
        );
      }

      setVisibleRequests((current) =>
        current.filter((item) => item.id !== requestId),
      );

      setSelectedRequest((current) =>
        current?.id === requestId ? null : current,
      );

      setNotice(
        "Request declined. It has been hidden from your suggestions only.",
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not decline this request.",
      );
    } finally {
      setBusyRequestId(null);
    }
  }

  // Directly accept the request. No donation needs to exist first.
  async function acceptRequest() {
    if (!selectedRequest || busyRequestId) return;

    const requestId = selectedRequest.id;

    setBusyRequestId(requestId);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/community-requests/${requestId}/accept`,
        {
          method: "POST",
        },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Could not accept this request.",
        );
      }

      setVisibleRequests((current) =>
        current.filter((item) => item.id !== requestId),
      );

      setSelectedRequest(null);

      setNotice(
        result?.message ??
          "Request accepted. It will appear in your upcoming commitments.",
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not accept this request.",
      );
    } finally {
      setBusyRequestId(null);
    }
  }

  return (
    <>
      {/* COMMUNITY REQUESTS CARD */}
      <section
        className={`relative mx-auto flex min-h-0 w-full flex-col overflow-hidden rounded-[23px] border border-white/80 bg-white/75 shadow-[0_10px_35px_rgba(43,75,49,0.06)] backdrop-blur-2xl ${
          compact
            ? "h-full p-4"
            : "min-h-[320px] p-4 sm:p-6"
        }`}
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-[#dcebd9]/40 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-24 -left-14 h-48 w-48 rounded-full bg-[#f3e5d3]/35 blur-3xl" />

        <div className="relative flex min-h-0 flex-1 flex-col">
          {/* HEADER */}
          <div className={compact ? "mb-3" : "mb-5"}>
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#e9f2e6] text-[#426b4c]">
                <Users size={16} />
              </span>

              <span className="text-[9px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
                DONOR COMMUNITY
              </span>
            </div>

            <div className="mt-2 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-[family-name:var(--font-playfair)] text-xl font-semibold leading-tight text-[#284b34]">
                  Community requests
                </h2>

                <p className="mt-1 text-[10px] leading-4 text-[#839082]">
                  {compact
                    ? "Nearby food requirements waiting for support."
                    : "Open food requirements from people and organizations looking for support."}
                </p>
              </div>

              {compact && (
                <Link
                  href="/dashboard/community-requests"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#dce7d8] bg-white/75 px-2.5 py-2 text-[9px] font-bold text-[#426b4c] transition hover:bg-[#edf4e9]"
                >
                  View all
                  <ArrowUpRight size={12} />
                </Link>
              )}
            </div>
          </div>

          {/* COUNT AND SORTING */}
          <div className="relative mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[9px] text-[#899589]">
              {compact
                ? `${visibleRequests.length} requests`
                : `${filteredRequests.length} matching requests`}
            </p>

            <span className="inline-flex items-center gap-1 rounded-full border border-[#dfebdc] bg-[#f4f8f1]/80 px-2.5 py-1.5 text-[8px] font-semibold text-[#55715a]">
              <MapPin size={10} />

              {hasOrigin
                ? "By distance"
                : "By required date"}
            </span>
          </div>

          {/* DISTANCE NOTICE — FULL PAGE ONLY */}
          {!hasOrigin && !compact && (
            <p className="mb-4 rounded-xl border border-[#eee5d6] bg-[#fffaf1]/80 px-3 py-2 text-[10px] leading-5 text-[#8d785b]">
              Add a map pin to your saved profile location to see
              requests ranked by distance. Requests are currently
              sorted by required date.
            </p>
          )}

          {/* SEARCH AND FILTERS — FULL PAGE ONLY */}
          {!compact && (
            <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#93a18f]"
                />

                <Input
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  placeholder="Search organization, request or city..."
                  className="h-11 rounded-xl border-[#e2e9de] bg-white/80 pl-9 text-sm"
                />
              </div>

              <select
                value={purposeFilter}
                onChange={(event) =>
                  setPurposeFilter(event.target.value)
                }
                className="h-11 rounded-xl border border-[#e2e9de] bg-white/80 px-3 text-sm text-[#405343] outline-none"
              >
                <option value="all">All purposes</option>

                {Object.entries(purposeLabels).map(
                  ([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ),
                )}
              </select>
            </div>
          )}

          {/* SUCCESS MESSAGE */}
          {notice && (
            <div className="mb-3 rounded-xl border border-[#d7e8d2] bg-[#f0f7ed] px-3 py-2 text-xs text-[#426b4c]">
              {notice}
            </div>
          )}

          {/* ERROR MESSAGE */}
          {error && !selectedRequest && (
            <div
              role="alert"
              className="mb-3 rounded-xl border border-[#f0c9c2] bg-[#fff3f0] px-3 py-2 text-xs text-[#a23f32]"
            >
              {error}
            </div>
          )}

          {/* REQUEST LIST */}
          {filteredRequests.length === 0 ? (
            <div
              className={`relative flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#dce6d8] bg-white/45 text-center ${
                compact
                  ? "min-h-0 flex-1 px-3 py-3"
                  : "px-5 py-10"
              }`}
            >
              <Package
                size={compact ? 22 : 25}
                className="mb-2 text-[#91a38c]"
              />

              <p className="text-xs font-semibold text-[#45654a]">
                {search || purposeFilter !== "all"
                  ? "No matching requests"
                  : "No open community requests"}
              </p>

              <p className="mt-1 max-w-xs text-[9px] leading-4 text-[#899589]">
                {search || purposeFilter !== "all"
                  ? "Try another search or purpose filter."
                  : "New food requests will appear here when recipients publish them."}
              </p>
            </div>
          ) : (
            <div
              className={
                compact
                  ? "min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1"
                  : "space-y-3"
              }
            >
              {filteredRequests.map((request) => (
                <article
                  key={request.id}
                  className={`group rounded-2xl border border-white/90 bg-white/75 shadow-[0_3px_14px_rgba(47,73,48,0.035)] backdrop-blur-xl transition hover:border-[#cddfc9] hover:bg-white/95 ${
                    compact ? "p-3" : "p-4"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openRequest(request)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left focus:outline-none focus:ring-2 focus:ring-[#719274]/40"
                    >
                      <span
                        className={`grid shrink-0 place-items-center rounded-xl bg-[#edf3e9] font-bold text-[#426b4c] ${
                          compact
                            ? "size-8 text-xs"
                            : "size-10 text-sm"
                        }`}
                      >
                        {(request.organizationName ??
                          request.requesterName)
                          .slice(0, 1)
                          .toUpperCase()}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-bold text-[#35533b]">
                          {request.organizationName ??
                            request.requesterName}
                        </span>

                        <span className="mt-0.5 block truncate text-[10px] text-[#7d8b7b]">
                          {request.title}
                        </span>
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Review ${request.title}`}
                        title="View request details"
                        onClick={() => openRequest(request)}
                        className="grid size-8 place-items-center rounded-lg border border-[#d9e9d5] bg-[#edf6e9] text-[#397344] transition hover:bg-[#dcefd7]"
                      >
                        <Check size={15} strokeWidth={2.7} />
                      </button>

                      <button
                        type="button"
                        aria-label={`Decline ${request.title}`}
                        title="Decline for me"
                        disabled={busyRequestId !== null}
                        onClick={() =>
                          void dismissRequest(request.id)
                        }
                        className="grid size-8 place-items-center rounded-lg border border-[#f1d9d5] bg-[#fff1ef] text-[#b44c41] transition hover:bg-[#ffe1dc] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busyRequestId === request.id ? (
                          <span className="size-3 animate-spin rounded-full border-2 border-[#b44c41]/30 border-t-[#b44c41]" />
                        ) : (
                          <X size={15} />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openRequest(request)}
                    className="mt-2 block w-full rounded-lg text-left focus:outline-none focus:ring-2 focus:ring-[#719274]/40"
                  >
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-[#788879]">
                      <span className="inline-flex items-center gap-1">
                        <Users size={10} />
                        {request.peopleToFeed ?? "—"} people
                      </span>

                      <span className="inline-flex items-center gap-1">
                        <Package size={10} />
                        {request.quantityRemaining}{" "}
                        {request.quantityUnit}
                      </span>

                      <span className="inline-flex items-center gap-1">
                        <MapPin size={10} />
                        {formatDistance(request.distanceKm)}
                      </span>
                    </span>

                    <span className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#edf0e9] pt-2">
                      <span className="text-[8px] font-semibold text-[#8a9886]">
                        {purposeLabel(request.requestPurpose)}
                      </span>

                      <span className="inline-flex items-center gap-1 text-[8px] font-semibold text-[#8a9886]">
                        <Clock3 size={10} />
                        {formatDate(request.neededBy)}
                      </span>
                    </span>
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* REQUEST DETAILS POPUP */}
      {selectedRequest &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#1d2e22]/50 p-3 backdrop-blur-md sm:p-6"
            onMouseDown={(event) => {
              if (
                event.target === event.currentTarget &&
                !dialogBusy
              ) {
                closeDialog();
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="community-request-dialog-title"
              className="relative flex h-[88vh] max-h-[88vh] w-[94vw] max-w-none flex-col overflow-hidden rounded-[26px] border border-white/70 bg-[#fbfcf8]/95 shadow-[0_25px_90px_rgba(17,38,22,0.28)] backdrop-blur-2xl sm:h-[75vh] sm:max-h-[75vh] sm:w-[75vw]"
            >
              <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[#dcebd9]/45 blur-3xl" />

              {/* POPUP HEADER */}
              <div className="relative flex shrink-0 items-start justify-between gap-4 border-b border-[#e7ecdf] px-5 py-5 sm:px-7">
                <div className="min-w-0">
                  <p className="text-[9px] font-extrabold uppercase tracking-[1.7px] text-[#9aa58f]">
                    COMMUNITY FOOD REQUEST
                  </p>

                  <h2
                    id="community-request-dialog-title"
                    className="mt-2 truncate font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#284b34]"
                  >
                    {selectedRequest.organizationName ??
                      selectedRequest.requesterName}
                  </h2>

                  <p className="mt-1 text-xs leading-5 text-[#778675]">
                    {selectedRequest.title}
                  </p>
                </div>

                <button
                  type="button"
                  aria-label="Close request details"
                  disabled={dialogBusy}
                  onClick={closeDialog}
                  className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#e4e9df] bg-white/80 text-[#60715f] transition hover:bg-[#edf3e9] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X size={18} />
                </button>
              </div>

              {/* POPUP BODY */}
              <div className="relative min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-[#edf4e9] px-3 py-1.5 text-[10px] font-bold text-[#426b4c]">
                    {purposeLabel(selectedRequest.requestPurpose)}
                  </span>

                  <span className="rounded-full bg-[#fff2e5] px-3 py-1.5 text-[10px] font-bold text-[#a36a40]">
                    {humanize(selectedRequest.urgency)}
                  </span>

                  <span className="rounded-full bg-white px-3 py-1.5 text-[10px] font-semibold text-[#7d8978]">
                    {formatDistance(selectedRequest.distanceKm)}
                  </span>
                </div>

                {/* KEY INFORMATION */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    {
                      label: "Still needed",
                      value: `${selectedRequest.quantityRemaining} ${selectedRequest.quantityUnit}`,
                    },
                    {
                      label: "People to feed",
                      value: String(
                        selectedRequest.peopleToFeed ??
                          "Not specified",
                      ),
                    },
                    {
                      label: "Required by",
                      value: formatDate(selectedRequest.neededBy),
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

                {/* DESCRIPTION */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#718170]">
                    About this request
                  </h3>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#596b58]">
                    {selectedRequest.description ||
                      "No additional description was provided."}
                  </p>
                </div>

                {/* EVENT DETAILS */}
                {selectedRequest.eventName && (
                  <div className="rounded-2xl border border-[#f0e3ce] bg-[#fffaf2] p-4">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-[#a0835c]">
                      Event details
                    </p>

                    <p className="mt-1 text-sm font-semibold text-[#725b3b]">
                      {selectedRequest.eventName}
                    </p>

                    {selectedRequest.eventDate && (
                      <p className="mt-1 text-xs text-[#927d60]">
                        {formatDate(selectedRequest.eventDate)}
                      </p>
                    )}
                  </div>
                )}

                {/* FOOD AND DELIVERY AREA */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#718170]">
                      Food required
                    </h3>

                    <p className="mt-2 text-sm text-[#596b58]">
                      {selectedRequest.foodCategory
                        ? humanize(selectedRequest.foodCategory)
                        : "Category not specified"}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#718170]">
                      Delivery area
                    </h3>

                    <p className="mt-2 text-sm text-[#596b58]">
                      {[
                        selectedRequest.landmark,
                        selectedRequest.city,
                        selectedRequest.district,
                        selectedRequest.state,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                </div>

                {/* DIETARY AND ALLERGEN INFORMATION */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#718170]">
                      Dietary preferences
                    </h3>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedRequest.dietaryTags.length ? (
                        selectedRequest.dietaryTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-lg bg-[#edf4e9] px-2.5 py-1.5 text-[10px] font-semibold capitalize text-[#55715a]"
                          >
                            {humanize(tag)}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[#899589]">
                          No preferences specified
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#718170]">
                      Allergens to avoid
                    </h3>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedRequest.allergenTags.length ? (
                        selectedRequest.allergenTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-lg bg-[#fff0ed] px-2.5 py-1.5 text-[10px] font-semibold capitalize text-[#a34d41]"
                          >
                            {humanize(tag)}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[#899589]">
                          No allergens listed
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* ADDITIONAL NOTES */}
                {selectedRequest.notes && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#718170]">
                      Additional notes
                    </h3>

                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#596b58]">
                      {selectedRequest.notes}
                    </p>
                  </div>
                )}

                {/* ACCEPTANCE EXPLANATION */}
                <div className="rounded-2xl border border-[#dce8d7] bg-[#f1f7ed] p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#deecd8] text-[#426b4c]">
                      <Check size={15} />
                    </span>

                    <h3 className="text-xs font-bold text-[#35533b]">
                      What accepting means
                    </h3>
                  </div>

                  <p className="mt-2 text-[11px] leading-5 text-[#60745e]">
                    You are committing to support the full remaining
                    quantity shown above. The recipient will be
                    notified of your commitment. Accepting does not
                    mark the food as delivered or the request as
                    fulfilled.
                  </p>
                </div>

                {/* PRIVACY NOTICE */}
                <div className="rounded-xl border border-[#e6eadf] bg-[#f4f7f0]/80 p-3">
                  <p className="text-[10px] leading-5 text-[#738270]">
                    This preview shows the recipient's general
                    delivery area. Coordinate exact delivery details
                    with the recipient after accepting.
                  </p>
                </div>

                {/* DIALOG ERROR */}
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#f0c9c2] bg-[#fff3f0] px-3 py-2 text-xs leading-5 text-[#a23f32]"
                  >
                    {error}
                  </div>
                )}
              </div>

              {/* FIXED POPUP FOOTER */}
              <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e7ecdf] bg-white/65 px-5 py-4 sm:px-7">
                <Button
                  type="button"
                  disabled={dialogBusy}
                  onClick={() => {
                    const requestId = selectedRequest?.id;

                    if (requestId) {
                      void dismissRequest(requestId);
                    }
                  }}
                  className="rounded-xl border border-[#efcfca] bg-[#fff1ef] text-xs font-bold text-[#ac4d43] shadow-none hover:bg-[#ffe4e0] disabled:opacity-50"
                >
                  <X size={14} className="mr-1.5" />
                  {selectedRequestBusy
                    ? "Declining..."
                    : "Decline"}
                </Button>

                <Button
                  type="button"
                  disabled={dialogBusy}
                  onClick={() => void acceptRequest()}
                  className="rounded-xl bg-[#315c3d] px-5 text-xs font-bold text-white shadow-[0_5px_14px_rgba(49,92,61,0.18)] hover:bg-[#274b32] disabled:opacity-50"
                >
                  {selectedRequestBusy ? (
                    "Processing..."
                  ) : (
                    <>
                      <Check size={15} className="mr-1.5" />
                      Accept request
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}