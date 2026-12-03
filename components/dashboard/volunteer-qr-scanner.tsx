
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import type { ChangeEvent } from "react";

import { BrowserQRCodeReader } from "@zxing/browser";

import {
  Camera,
  CameraOff,
  ImagePlus,
  LoaderCircle,
  X,
} from "lucide-react";

type Props = {
  jobId: string;
  stage: "pickup" | "delivery";
  onClose: () => void;
  onVerified: (
    status: string,
    message: string,
  ) => void;
};

const VIDEO_ELEMENT_ID = "NourishNet-volunteer-qr-preview";

function createCanvasFromImage(
  image: HTMLImageElement,
  scale = 1,
  crop?: {
    x: number;
    y: number;
    width: number;
    height: number;
  },
) {
  const sourceX = crop?.x ?? 0;
  const sourceY = crop?.y ?? 0;
  const sourceWidth = crop?.width ?? image.naturalWidth;
  const sourceHeight = crop?.height ?? image.naturalHeight;

  const safeScale = Math.min(
    scale,
    3200 / Math.max(sourceWidth, sourceHeight),
  );

  const canvas = document.createElement("canvas");

  canvas.width = Math.max(
    1,
    Math.round(sourceWidth * safeScale),
  );

  canvas.height = Math.max(
    1,
    Math.round(sourceHeight * safeScale),
  );

  const context = canvas.getContext("2d", {
    willReadFrequently: true,
  });

  if (!context) {
    throw new Error("Could not prepare the selected image.");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";

  context.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  return canvas;
}

function createEnhancedCanvas(
  original: HTMLCanvasElement,
) {
  const enhanced = document.createElement("canvas");

  enhanced.width = original.width;
  enhanced.height = original.height;

  const context = enhanced.getContext("2d", {
    willReadFrequently: true,
  });

  if (!context) {
    throw new Error("Could not enhance the selected image.");
  }

  context.drawImage(original, 0, 0);

  const imageData = context.getImageData(
    0,
    0,
    enhanced.width,
    enhanced.height,
  );

  const pixels = imageData.data;
  const contrast = 1.45;

  for (let index = 0; index < pixels.length; index += 4) {
    const gray =
      0.299 * pixels[index] +
      0.587 * pixels[index + 1] +
      0.114 * pixels[index + 2];

    const adjusted = Math.max(
      0,
      Math.min(
        255,
        (gray - 128) * contrast + 128,
      ),
    );

    pixels[index] = adjusted;
    pixels[index + 1] = adjusted;
    pixels[index + 2] = adjusted;
  }

  context.putImageData(imageData, 0, 0);

  return enhanced;
}

async function decodeQrFromImageFile(file: File) {
  const imageUrl = URL.createObjectURL(file);

  try {
    const image = new Image();
    image.decoding = "async";
    image.src = imageUrl;

    await image.decode();

    if (
      !image.naturalWidth ||
      !image.naturalHeight
    ) {
      throw new Error("The selected image could not be opened.");
    }

    const reader = new BrowserQRCodeReader();

    const candidates: HTMLCanvasElement[] = [];

    // First attempt: the original image at its normal size.
    const originalCanvas = createCanvasFromImage(
      image,
      1,
    );

    candidates.push(originalCanvas);

    // Second attempt: enlarge smaller screenshots.
    const largestDimension = Math.max(
      image.naturalWidth,
      image.naturalHeight,
    );

    if (largestDimension < 2200) {
      const enlargedScale = Math.min(
        2,
        3000 / largestDimension,
      );

      candidates.push(
        createCanvasFromImage(
          image,
          enlargedScale,
        ),
      );
    }

    // Third attempt: improve contrast and remove colour variation.
    const canvasForEnhancement =
      candidates[candidates.length - 1];

    candidates.push(
      createEnhancedCanvas(canvasForEnhancement),
    );

    // Fourth attempt: decode the central QR area separately.
    // This helps when the QR is small inside a full-screen screenshot.
    const cropSize = Math.floor(
      Math.min(
        image.naturalWidth,
        image.naturalHeight,
      ) * 0.82,
    );

    if (cropSize > 0) {
      const cropX = Math.max(
        0,
        Math.floor((image.naturalWidth - cropSize) / 2),
      );

      const cropY = Math.max(
        0,
        Math.floor((image.naturalHeight - cropSize) / 2),
      );

      const cropScale = Math.min(
        2,
        3000 / cropSize,
      );

      candidates.push(
        createCanvasFromImage(
          image,
          cropScale,
          {
            x: cropX,
            y: cropY,
            width: cropSize,
            height: cropSize,
          },
        ),
      );
    }

    // Try each prepared version until one successfully decodes.
    for (const canvas of candidates) {
      try {
        const result = reader.decodeFromCanvas(canvas);
        const token = result.getText().trim();

        if (token) {
          return token;
        }
      } catch {
        // Keep trying the next image version.
      }
    }

    throw new Error(
      "The image opened, but no readable QR code was found after several scanning attempts. Try cropping the screenshot around the complete QR code, or use the live camera.",
    );
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export default function VolunteerQrScanner({
  jobId,
  stage,
  onClose,
  onVerified,
}: Props) {
  const processingRef = useRef(false);
  const mountedRef = useRef(false);
  const stopCameraRef = useRef<(() => void) | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);

  const scanTitle =
    stage === "pickup"
      ? "Scan donor pickup QR"
      : "Scan recipient delivery QR";

  const scanInstructions =
    stage === "pickup"
      ? "Ask the donor to open their Pickup Verification QR. Scan the donor's code for this delivery."
      : "Ask the recipient to open their Delivery Verification QR. Scan the recipient's code for this delivery.";

  /* ======================================================
     VERIFY DECODED TOKEN
  ====================================================== */

  const verifyToken = useCallback(
    async (token: string) => {
      if (
        processingRef.current ||
        !mountedRef.current
      ) {
        return;
      }

      processingRef.current = true;
      setBusy(true);
      setError("");

      stopCameraRef.current?.();

      try {
        const response = await fetch(
          `/api/volunteer-deliveries/${jobId}/verify`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              token,
              stage,
            }),
          },
        );

        const data = await response
          .json()
          .catch(() => null);

        if (!response.ok) {
          throw new Error(
            data?.error ??
              "This QR code could not be verified.",
          );
        }

        if (typeof data?.status !== "string") {
          throw new Error(
            "Invalid verification response from server.",
          );
        }

        if (!mountedRef.current) return;

        onVerified(
          data.status,
          data.message ??
            "Handoff successfully verified.",
        );
      } catch (caught) {
        if (!mountedRef.current) return;

        processingRef.current = false;

        setError(
          caught instanceof Error
            ? caught.message
            : "QR verification failed. Please try again.",
        );
      } finally {
        if (mountedRef.current) {
          setBusy(false);
        }
      }
    },
    [jobId, stage, onVerified],
  );

  /* ======================================================
     LIVE CAMERA
  ====================================================== */

  useEffect(() => {
    let mounted = true;

    mountedRef.current = true;
    processingRef.current = false;

    let localStop: (() => void) | null = null;

    const reader = new BrowserQRCodeReader();

    setCameraReady(false);
    setCameraError("");
    setError("");

    async function startScanner() {
      try {
        const controls =
          await reader.decodeFromVideoDevice(
            undefined,
            VIDEO_ELEMENT_ID,
            (result, _scanError, callbackControls) => {
              if (
                !result ||
                processingRef.current ||
                !mounted
              ) {
                return;
              }

              callbackControls.stop();

              void verifyToken(result.getText());
            },
          );

        if (!mounted) {
          controls.stop();
          return;
        }

        localStop = () => controls.stop();
        stopCameraRef.current = localStop;

        setCameraReady(true);
      } catch (caught) {
        if (!mounted) return;

        setCameraReady(false);

        setCameraError(
          caught instanceof Error
            ? caught.message
            : "Could not open your camera. Check camera permissions.",
        );
      }
    }

    void startScanner();

    return () => {
      mounted = false;
      mountedRef.current = false;

      localStop?.();

      if (stopCameraRef.current === localStop) {
        stopCameraRef.current = null;
      }
    };
  }, [retryKey, verifyToken]);

  /* ======================================================
     SCAN IMAGE FROM DEVICE
  ====================================================== */

  async function handleImageSelected(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];

    // Allow the same image to be selected again after an error.
    event.target.value = "";

    if (
      !file ||
      busy ||
      processingRef.current
    ) {
      return;
    }

    const hasImageMimeType =
      file.type.startsWith("image/");

    const hasImageExtension =
      /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);

    if (!hasImageMimeType && !hasImageExtension) {
      setError("Please select an image file containing the QR code.");
      return;
    }

    setError("");
    setBusy(true);

    try {
      const token = await decodeQrFromImageFile(file);

      if (!mountedRef.current) return;

      await verifyToken(token);
    } catch (caught) {
      if (!mountedRef.current) return;

      setError(
        caught instanceof Error
          ? caught.message
          : "Could not read this image. Try another image or use the live camera.",
      );

      setBusy(false);
    }
  }

  /* ======================================================
     RESTART CAMERA
  ====================================================== */

  function retryScanner() {
    if (busy) return;

    processingRef.current = false;

    setError("");
    setCameraError("");
    setCameraReady(false);

    stopCameraRef.current?.();
    stopCameraRef.current = null;

    setRetryKey((current) => current + 1);
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-start justify-center overflow-y-auto overscroll-y-contain bg-[#17281d]/85 p-3 pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-lg sm:items-center sm:p-5">
      <section className="flex max-h-[calc(100dvh-24px)] w-full max-w-[480px] flex-col overflow-hidden rounded-[26px] border border-white/70 bg-[#fbfcf8] shadow-2xl sm:max-h-[calc(100dvh-40px)]">
        {/* HEADER */}

        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e7ecdf] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[9px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
              VOLUNTEER HANDOFF SCANNER
            </p>

            <h2 className="mt-1 text-base font-bold text-[#35533b]">
              {scanTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#e4e9df] bg-white text-[#60715f] hover:bg-[#edf3e9]"
          >
            <X size={17} />
          </button>
        </header>

        {/* SCROLLABLE CONTENT */}

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {/* CAMERA PREVIEW */}

          <div className="relative mx-auto aspect-square w-full max-w-[300px] overflow-hidden rounded-2xl bg-[#17281d]">
            <video
              id={VIDEO_ELEMENT_ID}
              autoPlay
              muted
              playsInline
              className="h-full w-full object-cover"
            />

            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="relative size-[65%] rounded-3xl border-2 border-white/90 shadow-[0_0_0_999px_rgba(0,0,0,0.22)]">
                <span className="absolute -left-1 -top-1 size-7 rounded-tl-xl border-l-4 border-t-4 border-[#8ad58b]" />
                <span className="absolute -right-1 -top-1 size-7 rounded-tr-xl border-r-4 border-t-4 border-[#8ad58b]" />
                <span className="absolute -bottom-1 -left-1 size-7 rounded-bl-xl border-b-4 border-l-4 border-[#8ad58b]" />
                <span className="absolute -bottom-1 -right-1 size-7 rounded-br-xl border-b-4 border-r-4 border-[#8ad58b]" />
              </div>
            </div>

            {!cameraReady && !cameraError && (
              <div className="absolute inset-0 grid place-items-center bg-[#17281d]/80 text-center text-white">
                <div>
                  <LoaderCircle
                    size={27}
                    className="mx-auto animate-spin"
                  />

                  <p className="mt-3 text-xs font-semibold">
                    Opening camera...
                  </p>
                </div>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 grid place-items-center bg-[#17281d]/90 p-6 text-center text-white">
                <div>
                  <CameraOff
                    size={29}
                    className="mx-auto text-[#f1c5ae]"
                  />

                  <p className="mt-3 text-sm font-bold">
                    Camera unavailable
                  </p>

                  <p className="mt-2 text-[11px] leading-5 text-white/70">
                    {cameraError}
                  </p>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={retryScanner}
                    className="mt-4 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#315c3d] disabled:opacity-50"
                  >
                    Try camera again
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* DEVICE IMAGE FALLBACK */}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageSelected}
            className="hidden"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#dce6d7] bg-white px-3 py-3 text-[10px] font-bold text-[#426b4c] transition hover:bg-[#edf4e9] disabled:opacity-50"
            >
              <ImagePlus size={16} />
              Scan from device
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={retryScanner}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#dce6d7] bg-white px-3 py-3 text-[10px] font-bold text-[#426b4c] transition hover:bg-[#edf4e9] disabled:opacity-50"
            >
              <Camera size={16} />
              Restart camera
            </button>
          </div>

          {/* STAGE-SPECIFIC INSTRUCTIONS */}

          <div className="rounded-xl bg-[#edf4e9] p-3">
            <p className="text-[10px] font-bold text-[#426b4c]">
              {stage === "pickup"
                ? "Pickup: scan the donor's QR"
                : "Delivery: scan the recipient's QR"}
            </p>

            <p className="mt-1 text-[10px] leading-5 text-[#60745e]">
              {scanInstructions}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#f0c9c2] bg-[#fff3f0] px-3 py-3 text-[10px] leading-5 text-[#a23f32]"
            >
              {error}
            </div>
          )}

          {busy && (
            <p className="flex items-center justify-center gap-2 pb-1 text-xs font-bold text-[#426b4c]">
              <LoaderCircle
                size={15}
                className="animate-spin"
              />
              {processingRef.current
                ? "Verifying handoff..."
                : "Reading QR image..."}
            </p>
          )}
        </div>

        {/* FOOTER */}

        <footer className="shrink-0 border-t border-[#e7ecdf] bg-[#fbfcf8] px-5 py-3">
          <p className="text-center text-[9px] text-[#98a18f]">
            NourishNet · One-time QR verification
          </p>
        </footer>
      </section>
    </div>
  );
}
