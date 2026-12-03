
"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Crosshair,
  LoaderCircle,
  MapPin,
  Package,
  Phone,
  Signal,
  SignalZero,
  ShieldCheck,
  Truck,
  XCircle,
} from "lucide-react";

import VolunteerQrScanner from "./volunteer-qr-scanner";

import type {
  MissionCoordinate,
  MissionMapPoint,
  MissionRouteMetrics,
} from "./volunteer-mission-map";

const MissionMap = dynamic(
  () => import("./volunteer-mission-map"),
  {
    ssr: false,
    loading: () => (
      <div className="absolute inset-0 grid place-items-center bg-[#e8eee5] text-sm font-semibold text-[#426b4c]">
        Preparing mission map...
      </div>
    ),
  },
);

export type VolunteerMissionData = {
  jobId: string;
  status: string;
  scheduledPickupAt: string | null;
  assignedAt: string | null;
  acceptedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;

  pickupArrived?: boolean;
  deliveryArrived?: boolean;

  donation: {
    title: string;
    category: string;
    quantity: string;
    unit: string;
    estimatedServings: number | null;
    requiresTemperatureControl: boolean;
    storageInstructions: string | null;
    packagingNotes: string | null;
    pickupDeadlineAt: string;
  };

  pickup: MissionMapPoint & {
    address: string;
    phone: string | null;
    instructions: string | null;
  };

  dropoff: MissionMapPoint & {
    address: string;
    phone: string | null;
    instructions: string | null;
  };
};

type Props = {
  mission: VolunteerMissionData;
};

type GpsState =
  | "searching"
  | "ready"
  | "denied"
  | "unavailable"
  | "unsupported";

type HandoffStage = "pickup" | "delivery";

function formatDistance(value: number | null) {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  if (value < 1) {
    return `${Math.round(value * 1000)} m`;
  }

  return `${value.toFixed(1)} km`;
}

function formatDuration(value: number | null) {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  if (value < 60) {
    return `${Math.max(1, Math.round(value))} min`;
  }

  const hours = Math.floor(value / 60);
  const minutes = Math.round(value % 60);

  return minutes > 0
    ? `${hours} hr ${minutes} min`
    : `${hours} hr`;
}

function formatDate(value: string | null) {
  if (!value) return "Not scheduled";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not scheduled";
  }

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function VolunteerMissionClient({
  mission,
}: Props) {
  const router = useRouter();

  const [currentStatus, setCurrentStatus] =
    useState(mission.status);

  const [pickedUpAt, setPickedUpAt] =
    useState(mission.pickedUpAt);

  const [pickupArrived, setPickupArrived] =
    useState(Boolean(mission.pickupArrived));

  const [deliveryArrived, setDeliveryArrived] =
    useState(Boolean(mission.deliveryArrived));

  const [detailsOpen, setDetailsOpen] =
    useState(false);

  const [actionBusy, setActionBusy] =
    useState(false);

  const [cancelBusy, setCancelBusy] =
    useState(false);

  const [actionError, setActionError] =
    useState("");

  const [cancelError, setCancelError] =
    useState("");

  const [verificationNotice, setVerificationNotice] =
    useState("");

  const [scannerStage, setScannerStage] =
    useState<HandoffStage | null>(null);

  const [currentLocation, setCurrentLocation] =
    useState<MissionCoordinate | null>(null);

  const [gpsState, setGpsState] =
    useState<GpsState>("searching");

  const [gpsAccuracy, setGpsAccuracy] =
    useState<number | null>(null);

  const [routeMetrics, setRouteMetrics] =
    useState<MissionRouteMetrics>({
      distanceKm: null,
      durationMinutes: null,
      loading: false,
      error: null,
    });

  /*
   * IMPORTANT:
   * Next.js can reuse this component when navigating from one
   * volunteer mission to another. Reset every piece of
   * ride-specific state when the mission changes.
   */
  useEffect(() => {
    setCurrentStatus(mission.status);
    setPickedUpAt(mission.pickedUpAt);
    setPickupArrived(Boolean(mission.pickupArrived));
    setDeliveryArrived(Boolean(mission.deliveryArrived));

    setDetailsOpen(false);
    setScannerStage(null);

    setActionBusy(false);
    setCancelBusy(false);

    setActionError("");
    setCancelError("");
    setVerificationNotice("");
  }, [
    mission.jobId,
    mission.status,
    mission.pickedUpAt,
    mission.pickupArrived,
    mission.deliveryArrived,
  ]);

  const completed = currentStatus === "delivered";
  const cancelled = currentStatus === "cancelled";

  const isPickupStage =
    currentStatus === "pickup_in_progress";

  const isDeliveryStage =
    currentStatus === "in_transit" ||
    (currentStatus === "issue_reported" &&
      Boolean(pickedUpAt));

  const activeDestination =
    isDeliveryStage ? "delivery" : "pickup";

  const target = isDeliveryStage
    ? mission.dropoff
    : mission.pickup;

  const canStartJourney =
    currentStatus === "accepted" ||
    currentStatus === "assigned";

  // Cancellation is available only before food pickup.
  const canCancelAssignment =
    !completed &&
    !cancelled &&
    !pickedUpAt &&
    (
      currentStatus === "accepted" ||
      currentStatus === "assigned" ||
      currentStatus === "pickup_in_progress"
    );

  const onMetricsChange = useCallback(
    (metrics: MissionRouteMetrics) => {
      setRouteMetrics(metrics);
    },
    [],
  );

  /* ======================================================
     GPS
  ====================================================== */

  useEffect(() => {
    if (completed || cancelled) {
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.geolocation
    ) {
      setGpsState("unsupported");
      return;
    }

    let active = true;

    const watchId =
      navigator.geolocation.watchPosition(
        (position) => {
          if (!active) return;

          const latitude = position.coords.latitude;
          const longitude = position.coords.longitude;

          if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude)
          ) {
            setGpsState("unavailable");
            return;
          }

          setCurrentLocation({
            latitude,
            longitude,
          });

          setGpsAccuracy(position.coords.accuracy);
          setGpsState("ready");
        },
        (error) => {
          if (!active) return;

          if (error.code === error.PERMISSION_DENIED) {
            setGpsState("denied");
          } else if (
            error.code === error.POSITION_UNAVAILABLE
          ) {
            setGpsState("unavailable");
          } else {
            setGpsState("searching");
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 20000,
        },
      );

    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [completed, cancelled]);

  const gpsLabel = useMemo(() => {
    switch (gpsState) {
      case "ready":
        return "Live GPS";
      case "denied":
        return "Location blocked";
      case "unavailable":
        return "GPS unavailable";
      case "unsupported":
        return "GPS unsupported";
      default:
        return "Finding location";
    }
  }, [gpsState]);

  const gpsMessage = useMemo(() => {
    switch (gpsState) {
      case "denied":
        return "Allow location permission in your browser settings to get live navigation.";
      case "unavailable":
        return "Your device location is temporarily unavailable. Check GPS and try again.";
      case "unsupported":
        return "This browser does not provide location access.";
      default:
        return "Waiting for your device location.";
    }
  }, [gpsState]);

  /* ======================================================
     START JOURNEY
  ====================================================== */

  async function startJourney() {
    if (actionBusy) return;

    setActionBusy(true);
    setActionError("");
    setVerificationNotice("");

    try {
      const response = await fetch(
        `/api/volunteer-deliveries/${mission.jobId}/start`,
        { method: "POST" },
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error ?? "Could not start this journey.",
        );
      }

      setCurrentStatus(
        typeof data?.status === "string"
          ? data.status
          : "pickup_in_progress",
      );

      setPickupArrived(false);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not start this journey.",
      );
    } finally {
      setActionBusy(false);
    }
  }

  /* ======================================================
     CONFIRM ARRIVAL AT PICKUP OR DELIVERY
  ====================================================== */

  async function confirmArrival(stage: HandoffStage) {
    if (actionBusy) return;

    setActionBusy(true);
    setActionError("");
    setVerificationNotice("");

    try {
      const response = await fetch(
        `/api/volunteer-deliveries/${mission.jobId}/arrive`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ stage }),
        },
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error ?? "Could not confirm your arrival.",
        );
      }

      if (stage === "pickup") {
        setPickupArrived(true);
      } else {
        setDeliveryArrived(true);
      }

      setVerificationNotice(
        data?.message ??
          "Your arrival has been recorded.",
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not confirm your arrival.",
      );
    } finally {
      setActionBusy(false);
    }
  }

  /* ======================================================
     VOLUNTEER SCANNER SUCCESS
  ====================================================== */

  const handleVerified = useCallback(
    (status: string, message: string) => {
      setCurrentStatus(status);
      setVerificationNotice(message);
      setScannerStage(null);

      if (status === "in_transit") {
        setPickedUpAt(new Date().toISOString());
        setDeliveryArrived(false);
        setPickupArrived(false);
      }

      if (status === "delivered") {
        setPickedUpAt(
          mission.pickedUpAt ?? new Date().toISOString(),
        );
        setDeliveryArrived(false);
      }

      router.refresh();
    },
    [mission.pickedUpAt, router],
  );

  /* ======================================================
     CANCEL / REMOVE VOLUNTEER ASSIGNMENT
  ====================================================== */

  async function cancelAssignment() {
    if (cancelBusy || !canCancelAssignment) return;

    const confirmed = window.confirm(
      "Cancel this assignment and return the delivery to the available volunteer opportunities? You will lose this reservation.",
    );

    if (!confirmed) return;

    setCancelBusy(true);
    setCancelError("");

    try {
      const response = await fetch(
        `/api/volunteer-deliveries/${mission.jobId}/cancel`,
        {
          method: "POST",
        },
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error ??
            "Could not cancel this assignment.",
        );
      }

      router.replace("/dashboard");
      router.refresh();
    } catch (error) {
      setCancelError(
        error instanceof Error
          ? error.message
          : "Could not cancel this assignment.",
      );
    } finally {
      setCancelBusy(false);
    }
  }

  /* ======================================================
     RENDER
  ====================================================== */

  return (
    <>
      <main className="fixed inset-0 z-[100] h-[100dvh] w-screen overflow-hidden bg-[#e9eee6] text-[#284b34]">
        <MissionMap
          pickup={mission.pickup}
          dropoff={mission.dropoff}
          activeDestination={activeDestination}
          currentLocation={currentLocation}
          onMetricsChange={onMetricsChange}
        />

        {/* TOP BAR */}

        <header className="pointer-events-none absolute inset-x-0 top-0 z-[600] flex items-start justify-between gap-3 px-3 pt-[calc(env(safe-area-inset-top)+12px)] sm:px-5">
          <Link
            href="/dashboard"
            aria-label="Return to dashboard"
            className="pointer-events-auto grid size-11 shrink-0 place-items-center rounded-2xl border border-white/80 bg-white/95 text-[#355e3e] shadow-lg backdrop-blur-xl transition hover:bg-[#edf3e9]"
          >
            <ArrowLeft size={19} />
          </Link>

          <div className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-2xl border border-white/80 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur-xl">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#edf3e9] text-[#426b4c]">
              <Package size={17} />
            </span>

            <div className="min-w-0">
              <p className="truncate text-[9px] font-extrabold uppercase tracking-[1px] text-[#91a08d]">
                NourishNet MISSION
              </p>

              <p className="truncate text-xs font-extrabold text-[#35533b]">
                {completed
                  ? "Mission completed"
                  : cancelled
                    ? "Mission cancelled"
                    : isDeliveryStage
                      ? "Delivering food"
                      : "Heading to pickup"}
              </p>
            </div>
          </div>

          <div
            className={`pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-2xl border border-white/80 bg-white/95 px-3 py-3 text-[9px] font-extrabold shadow-lg backdrop-blur-xl ${
              gpsState === "ready"
                ? "text-[#426b4c]"
                : "text-[#9a7548]"
            }`}
          >
            {gpsState === "ready" ? (
              <Signal size={14} />
            ) : (
              <SignalZero size={14} />
            )}

            <span className="hidden sm:inline">
              {gpsLabel}
            </span>
          </div>
        </header>

        {/* ACTIVE DESTINATION */}

        {!completed && !cancelled && (
          <div className="pointer-events-none absolute left-3 right-3 top-[calc(env(safe-area-inset-top)+80px)] z-[550] flex justify-center sm:top-[88px]">
            <div className="rounded-full border border-white/80 bg-white/95 px-4 py-2 text-[10px] font-extrabold text-[#426b4c] shadow-lg backdrop-blur-xl">
              {isDeliveryStage
                ? "● NAVIGATING TO RECIPIENT"
                : "● NAVIGATING TO DONOR"}
            </div>
          </div>
        )}

        {/* BOTTOM MISSION DETAILS */}

        <section className="absolute inset-x-0 bottom-0 z-[650] max-h-[72dvh] overflow-y-auto rounded-t-[28px] border-t border-white/80 bg-[#fbfcf8]/96 px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-4 shadow-[0_-12px_45px_rgba(25,49,29,0.15)] backdrop-blur-2xl sm:px-6">
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#d7dfd1]" />

          {/* DISTANCE AND ETA */}

          {!completed && !cancelled && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#eaf2e7] p-3.5">
                  <p className="text-[9px] font-extrabold uppercase tracking-[1px] text-[#81947e]">
                    Distance remaining
                  </p>

                  <p className="mt-1 text-[clamp(25px,6vw,37px)] font-extrabold leading-none tracking-tight text-[#315c3d]">
                    {routeMetrics.loading
                      ? "..."
                      : gpsState === "ready"
                        ? formatDistance(routeMetrics.distanceKm)
                        : "—"}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#f6eee4] p-3.5">
                  <p className="text-[9px] font-extrabold uppercase tracking-[1px] text-[#a18b70]">
                    Estimated travel time
                  </p>

                  <p className="mt-1 text-[clamp(25px,6vw,37px)] font-extrabold leading-none tracking-tight text-[#a76d37]">
                    {routeMetrics.loading
                      ? "..."
                      : gpsState === "ready"
                        ? formatDuration(routeMetrics.durationMinutes)
                        : "—"}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#718170]">
                  <Clock3 size={12} />
                  {gpsState === "ready"
                    ? "Based on your current location"
                    : gpsLabel}
                </div>

                {gpsAccuracy !== null &&
                  gpsState === "ready" && (
                    <p className="text-[9px] text-[#8c998a]">
                      GPS accuracy ±{Math.round(gpsAccuracy)} m
                    </p>
                  )}
              </div>
            </>
          )}

          {/* DESTINATION */}

          <div className="mt-4 flex items-start gap-3 border-t border-[#e7ecdf] pt-4">
            <div
              className={`grid size-10 shrink-0 place-items-center rounded-xl ${
                isDeliveryStage
                  ? "bg-[#fff0e2] text-[#c17b40]"
                  : "bg-[#e8f0e6] text-[#426b4c]"
              }`}
            >
              <MapPin size={19} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-extrabold uppercase tracking-[1px] text-[#96a18e]">
                {isDeliveryStage
                  ? "NEXT STOP · RECIPIENT"
                  : "NEXT STOP · PICKUP"}
              </p>

              <h2 className="mt-1 truncate text-sm font-extrabold text-[#35533b]">
                {target.name}
              </h2>

              <p className="mt-1 text-[10px] leading-5 text-[#7b8978]">
                {target.address}
              </p>
            </div>
          </div>

          {/* JOURNEY ACTIONS */}

          {!completed && !cancelled && (
            <div className="mt-4 rounded-2xl border border-[#dce8d7] bg-white/85 p-4">
              {/* START JOURNEY */}

              {canStartJourney && (
                <>
                  <p className="text-sm font-bold text-[#35533b]">
                    This delivery is reserved for you
                  </p>

                  <p className="mt-1 text-[10px] leading-5 text-[#829080]">
                    Start your journey when you're ready to travel to the donor pickup location.
                  </p>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void startJourney()}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#315c3d] px-4 py-3.5 text-xs font-extrabold text-white transition hover:bg-[#274b32] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {actionBusy ? (
                      <LoaderCircle
                        size={16}
                        className="animate-spin"
                      />
                    ) : (
                      <Truck size={16} />
                    )}

                    {actionBusy
                      ? "Starting..."
                      : "Start Journey"}
                  </button>
                </>
              )}

              {/* PICKUP ARRIVAL AND SCANNING */}

              {isPickupStage && (
                <>
                  <p className="text-sm font-bold text-[#35533b]">
                    Donor pickup verification
                  </p>

                  <p className="mt-1 text-[10px] leading-5 text-[#829080]">
                    Reach the donor location first. Confirm arrival, then scan the QR displayed by the donor.
                  </p>

                  {!pickupArrived ? (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        void confirmArrival("pickup")
                      }
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#dce8d7] bg-[#edf4e9] px-4 py-3.5 text-xs font-extrabold text-[#315c3d] transition hover:bg-[#dfeadb] disabled:opacity-50"
                    >
                      {actionBusy ? (
                        <LoaderCircle
                          size={16}
                          className="animate-spin"
                        />
                      ) : (
                        <MapPin size={16} />
                      )}
                      Confirm arrival at donor
                    </button>
                  ) : (
                    <div className="mt-3 rounded-xl bg-[#edf4e9] p-3">
                      <p className="text-[10px] font-bold text-[#426b4c]">
                        <CheckCircle2
                          size={14}
                          className="mr-1 inline"
                        />
                        Pickup arrival confirmed
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          setScannerStage("pickup")
                        }
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#315c3d] px-4 py-3.5 text-xs font-extrabold text-white transition hover:bg-[#274b32]"
                      >
                        <ShieldCheck size={16} />
                        Scan donor pickup QR
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* DELIVERY ARRIVAL AND SCANNING */}

              {isDeliveryStage && (
                <>
                  <p className="text-sm font-bold text-[#35533b]">
                    Recipient delivery verification
                  </p>

                  <p className="mt-1 text-[10px] leading-5 text-[#829080]">
                    The donor's QR has been verified. Reach the recipient, confirm arrival, then scan the QR displayed by the recipient.
                  </p>

                  {!deliveryArrived ? (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        void confirmArrival("delivery")
                      }
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#dce8d7] bg-[#edf4e9] px-4 py-3.5 text-xs font-extrabold text-[#315c3d] transition hover:bg-[#dfeadb] disabled:opacity-50"
                    >
                      {actionBusy ? (
                        <LoaderCircle
                          size={16}
                          className="animate-spin"
                        />
                      ) : (
                        <MapPin size={16} />
                      )}
                      Confirm arrival at recipient
                    </button>
                  ) : (
                    <div className="mt-3 rounded-xl bg-[#edf4e9] p-3">
                      <p className="text-[10px] font-bold text-[#426b4c]">
                        <CheckCircle2
                          size={14}
                          className="mr-1 inline"
                        />
                        Delivery arrival confirmed
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          setScannerStage("delivery")
                        }
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#315c3d] px-4 py-3.5 text-xs font-extrabold text-white transition hover:bg-[#274b32]"
                      >
                        <ShieldCheck size={16} />
                        Scan recipient delivery QR
                      </button>
                    </div>
                  )}
                </>
              )}

              {actionError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl bg-[#fff3f0] px-3 py-2 text-[10px] leading-5 text-[#a23f32]"
                >
                  {actionError}
                </p>
              )}

              {verificationNotice && (
                <p
                  role="status"
                  className="mt-3 rounded-xl bg-[#f0f7ed] px-3 py-2 text-[10px] leading-5 text-[#426b4c]"
                >
                  {verificationNotice}
                </p>
              )}
            </div>
          )}

          {/* CANCEL ASSIGNMENT */}

          {canCancelAssignment && (
            <div className="mt-3 rounded-2xl border border-[#f0d8d2] bg-[#fffaf8] p-4">
              <p className="text-[11px] font-bold text-[#8e5148]">
                Unable to complete this assignment?
              </p>

              <p className="mt-1 text-[10px] leading-5 text-[#967d77]">
                Cancel before collecting the food. The job will return to the available volunteer opportunities.
              </p>

              <button
                type="button"
                disabled={cancelBusy}
                onClick={() => void cancelAssignment()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#efcfca] bg-white px-4 py-3 text-[10px] font-bold text-[#ac4d43] transition hover:bg-[#fff1ef] disabled:opacity-50"
              >
                {cancelBusy ? (
                  <LoaderCircle
                    size={14}
                    className="animate-spin"
                  />
                ) : (
                  <XCircle size={14} />
                )}

                {cancelBusy
                  ? "Cancelling assignment..."
                  : "Cancel Assignment & Remove"}
              </button>

              {cancelError && (
                <p
                  role="alert"
                  className="mt-2 text-[10px] leading-5 text-[#a23f32]"
                >
                  {cancelError}
                </p>
              )}
            </div>
          )}

          {/* FOOD SUMMARY */}

          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white/85 px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#edf3e9] text-[#426b4c]">
                <Package size={16} />
              </span>

              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold text-[#35533b]">
                  {mission.donation.title}
                </p>

                <p className="mt-0.5 text-[9px] text-[#899589]">
                  {mission.donation.quantity}{" "}
                  {mission.donation.unit} ·{" "}
                  {mission.donation.category}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setDetailsOpen((current) => !current)
              }
              aria-expanded={detailsOpen}
              className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-[9px] font-bold text-[#426b4c] hover:bg-[#edf3e9]"
            >
              Details
              {detailsOpen ? (
                <ChevronUp size={13} />
              ) : (
                <ChevronDown size={13} />
              )}
            </button>
          </div>

          {/* EXPANDED DETAILS */}

          {detailsOpen && (
            <div className="mt-2 space-y-3 rounded-2xl border border-[#e7ecdf] bg-white/80 p-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[8px] font-extrabold uppercase text-[#96a18e]">
                    Donor contact
                  </p>

                  {mission.pickup.phone ? (
                    <a
                      href={`tel:${mission.pickup.phone}`}
                      className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#426b4c]"
                    >
                      <Phone size={11} />
                      Call donor
                    </a>
                  ) : (
                    <p className="mt-1 text-[10px] text-[#899589]">
                      Not available
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[8px] font-extrabold uppercase text-[#96a18e]">
                    Recipient contact
                  </p>

                  {mission.dropoff.phone ? (
                    <a
                      href={`tel:${mission.dropoff.phone}`}
                      className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#426b4c]"
                    >
                      <Phone size={11} />
                      Call recipient
                    </a>
                  ) : (
                    <p className="mt-1 text-[10px] text-[#899589]">
                      Not available
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-[#edf0e9] pt-3">
                <p className="text-[8px] font-extrabold uppercase text-[#96a18e]">
                  Scheduled pickup
                </p>

                <p className="mt-1 text-[10px] font-semibold text-[#526454]">
                  {formatDate(mission.scheduledPickupAt)}
                </p>

                <p className="mt-2 text-[8px] font-extrabold uppercase text-[#96a18e]">
                  Pickup deadline
                </p>

                <p className="mt-1 text-[10px] font-semibold text-[#526454]">
                  {formatDate(
                    mission.donation.pickupDeadlineAt,
                  )}
                </p>
              </div>

              {mission.donation.estimatedServings !== null && (
                <p className="text-[10px] text-[#718170]">
                  Estimated servings:{" "}
                  {mission.donation.estimatedServings}
                </p>
              )}

              {mission.donation.requiresTemperatureControl && (
                <p className="text-[10px] leading-5 text-[#9a7548]">
                  Temperature-controlled transport is required.
                </p>
              )}

              {mission.donation.storageInstructions && (
                <p className="text-[10px] leading-5 text-[#718170]">
                  Storage: {mission.donation.storageInstructions}
                </p>
              )}

              {mission.donation.packagingNotes && (
                <p className="text-[10px] leading-5 text-[#718170]">
                  Packaging: {mission.donation.packagingNotes}
                </p>
              )}

              {mission.pickup.instructions && (
                <div className="border-t border-[#edf0e9] pt-3">
                  <p className="text-[8px] font-extrabold uppercase text-[#96a18e]">
                    Pickup instructions
                  </p>

                  <p className="mt-1 text-[10px] leading-5 text-[#718170]">
                    {mission.pickup.instructions}
                  </p>
                </div>
              )}

              {mission.dropoff.instructions && (
                <div className="border-t border-[#edf0e9] pt-3">
                  <p className="text-[8px] font-extrabold uppercase text-[#96a18e]">
                    Delivery instructions
                  </p>

                  <p className="mt-1 text-[10px] leading-5 text-[#718170]">
                    {mission.dropoff.instructions}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* GPS STATUS */}

          {!completed &&
            !cancelled &&
            gpsState !== "ready" && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#eee4d5] bg-[#fffaf1] p-3">
                <Crosshair
                  size={14}
                  className="mt-0.5 shrink-0 text-[#a17d4c]"
                />

                <p className="text-[10px] leading-5 text-[#8b7658]">
                  {gpsMessage}
                </p>
              </div>
            )}

          {routeMetrics.error &&
            !completed &&
            !cancelled && (
              <p className="mt-2 text-[10px] leading-5 text-[#a36b43]">
                {routeMetrics.error}
              </p>
            )}

          {/* COMPLETION */}

          {completed && (
            <div className="mt-4 rounded-2xl bg-[#e9f3e6] p-4 text-center">
              <ShieldCheck
                size={28}
                className="mx-auto text-[#426b4c]"
              />

              <p className="mt-2 text-sm font-extrabold text-[#355e3e]">
                Successful delivery!
              </p>

              <p className="mt-1 text-[10px] leading-5 text-[#738770]">
                The recipient's delivery QR was scanned successfully.
                This mission is now complete.
              </p>

              <Link
                href="/dashboard"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#315c3d] px-4 py-2.5 text-[10px] font-bold text-white"
              >
                Return to Dashboard
                <ArrowLeft size={13} />
              </Link>
            </div>
          )}

          {cancelled && (
            <div className="mt-4 rounded-2xl bg-[#fff0ed] p-4 text-center">
              <p className="text-sm font-extrabold text-[#a94c40]">
                Mission cancelled
              </p>

              <Link
                href="/dashboard"
                className="mt-3 inline-flex rounded-xl bg-[#315c3d] px-4 py-2.5 text-[10px] font-bold text-white"
              >
                Return to Dashboard
              </Link>
            </div>
          )}

          {/* STATUS FOOTER */}

          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-[9px] text-[#98a18f]">
              Job {mission.jobId.slice(0, 8).toUpperCase()}
            </p>

            <p className="text-[9px] font-bold capitalize text-[#6f826d]">
              {currentStatus.replaceAll("_", " ")}
            </p>
          </div>
        </section>
      </main>

      {/* VOLUNTEER SCANS DONOR AND RECIPIENT QR */}

      {scannerStage && (
        <VolunteerQrScanner
          jobId={mission.jobId}
          stage={scannerStage}
          onClose={() => setScannerStage(null)}
          onVerified={handleVerified}
        />
      )}
    </>
  );
}
