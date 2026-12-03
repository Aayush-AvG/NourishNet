"use client";

import { useState } from "react";
import QRCode from "qrcode";

import {
  Clock3,
  Copy,
  LoaderCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

type Props = {
  jobId: string;
  stage: "pickup" | "delivery";
  title: string;
  locationLabel: string;
  locationAddress: string;
  quantityLabel: string;
  initialStatus: string;
};

export default function HandoffQrCard({
  jobId,
  stage,
  title,
  locationLabel,
  locationAddress,
  quantityLabel,
  initialStatus,
}: Props) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isPickup = stage === "pickup";

  async function generateQr() {
    if (busy) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/deliveries/${jobId}/handoff-token`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ stage }),
        },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Could not generate QR code.",
        );
      }

      if (typeof result?.token !== "string") {
        throw new Error("The QR response was invalid.");
      }

      const image = await QRCode.toDataURL(result.token, {
        errorCorrectionLevel: "H",
        margin: 2,
        width: 280,
        color: {
          dark: "#284b34",
          light: "#ffffff",
        },
      });

      setQrDataUrl(image);
      setExpiresAt(result.expiresAt ?? "");

      setNotice(
        isPickup
          ? "Pickup QR ready. Ask the assigned volunteer to scan this code."
          : "Delivery QR ready. Ask the assigned volunteer to scan this code.",
      );
    } catch (caught) {
      setQrDataUrl("");
      setExpiresAt("");

      setError(
        caught instanceof Error
          ? caught.message
          : "Could not generate QR code.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(jobId);
      setNotice("Delivery reference copied.");
    } catch {
      setError("Could not copy delivery reference.");
    }
  }

  const expirationLabel = expiresAt
    ? new Date(expiresAt).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <article
  id={`handoff-${jobId}`}
  className="rounded-[23px] border border-[#e6ebdf] bg-white p-5 shadow-sm sm:p-6"
>
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f0e6] px-3 py-1.5 text-[9px] font-extrabold text-[#426b4c]">
            <QrCode size={12} />
            {isPickup
              ? "DONOR → VOLUNTEER · PICKUP QR"
              : "RECIPIENT → VOLUNTEER · DELIVERY QR"}
          </span>

          <h2 className="mt-3 text-base font-bold text-[#35533b]">
            {title}
          </h2>

          <p className="mt-1 text-[10px] text-[#899589]">
            {quantityLabel}
          </p>
        </div>

        <ShieldCheck
          size={22}
          className="shrink-0 text-[#426b4c]"
        />
      </div>

      <div className="mt-4 rounded-xl bg-[#f5f7f1] p-3">
        <p className="text-[9px] font-extrabold uppercase text-[#8c998a]">
          {isPickup ? "Pickup location" : "Delivery location"}
        </p>

        <p className="mt-1 text-xs font-bold text-[#35533b]">
          {locationLabel}
        </p>

        <p className="mt-1 text-[10px] leading-5 text-[#788579]">
          {locationAddress}
        </p>
      </div>

      <p className="mt-3 text-[10px] capitalize text-[#899589]">
        Status: {initialStatus.replaceAll("_", " ")}
      </p>

      {qrDataUrl ? (
        <div className="mt-5 flex flex-col items-center rounded-2xl border border-[#e4ebdf] bg-[#fbfcf8] p-4">
          <img
            src={qrDataUrl}
            alt={
              isPickup
                ? "Donor pickup QR for the volunteer to scan"
                : "Recipient delivery QR for the volunteer to scan"
            }
            className="h-[220px] w-[220px] rounded-xl bg-white object-contain"
          />

          <p className="mt-3 flex items-center gap-1.5 text-[10px] font-bold text-[#426b4c]">
            <Clock3 size={12} />
            {expirationLabel
              ? `Valid until ${expirationLabel}`
              : "One-time QR code"}
          </p>

          <p className="mt-2 text-center text-[9px] leading-5 text-[#899589]">
            {isPickup
              ? "Show this pickup QR to the assigned volunteer. The volunteer scans it from the mission screen."
              : "Show this delivery QR to the assigned volunteer. The volunteer scans it from the mission screen."}
          </p>
        </div>
      ) : (
        <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-[#dce6d8] bg-[#fbfcf8] px-4 py-7 text-center">
          <QrCode size={28} className="text-[#426b4c]" />

          <p className="mt-3 text-xs font-bold text-[#45654a]">
            {isPickup
              ? "Ready for donor pickup verification"
              : "Ready for recipient delivery verification"}
          </p>

          <p className="mt-1 text-[10px] leading-5 text-[#899589]">
            {isPickup
              ? "Generate this QR when the assigned volunteer arrives to collect the food."
              : "Generate this QR after the volunteer has collected the food and is bringing it to you."}
          </p>
        </div>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={() => void generateQr()}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#315c3d] px-4 py-3 text-xs font-bold text-white hover:bg-[#274b32] disabled:opacity-50"
      >
        {busy ? (
          <LoaderCircle size={15} className="animate-spin" />
        ) : qrDataUrl ? (
          <RefreshCw size={15} />
        ) : (
          <QrCode size={15} />
        )}

        {busy
          ? "Generating..."
          : qrDataUrl
            ? "Generate a new code"
            : "Generate handoff QR"}
      </button>

      <button
        type="button"
        onClick={() => void copyReference()}
        className="mt-3 flex w-full items-center justify-center gap-2 text-[9px] font-semibold text-[#829080]"
      >
        <Copy size={11} />
        Copy delivery reference
      </button>

      {notice && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-[#f0f7ed] p-2 text-[10px] leading-5 text-[#426b4c]"
        >
          {notice}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-[#fff3f0] p-2 text-[10px] leading-5 text-[#a23f32]"
        >
          {error}
        </p>
      )}
    </article>
  );
}