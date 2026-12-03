"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

export type CurrentAddress = {
  landmark: string;
  city: string;
  district: string;
  state: string;
  postalCode: string;
  countryCode: string;
};
export type CurrentCoordinates = {
  latitude: number;
  longitude: number;
};

export default function CurrentLocationButton({
  onLocation,
}: {
  onLocation: (
    coordinates: CurrentCoordinates,
    address: CurrentAddress | null,
  ) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function detectLocation() {
    setMessage("");

    if (!navigator.geolocation) {
      setMessage("Your browser does not support location detection.");
      return;
    }

    setLoading(true);

    try {
      const position = await new Promise<GeolocationPosition>(
        (resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            resolve,
            reject,
            {
              enableHighAccuracy: true,
              timeout: 15000,
              maximumAge: 60000,
            },
          );
        },
      );

      const coordinates = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };

      let address: CurrentAddress | null = null;

      try {
        const params = new URLSearchParams({
          lat: String(coordinates.latitude),
          lon: String(coordinates.longitude),
        });

        const response = await fetch(
          `/api/location/reverse?${params.toString()}`,
        );

        if (response.ok) {
          const result = await response.json();
          const rawAddress = result.address;

if (rawAddress) {
  address = {
    landmark: rawAddress.landmark ?? "",
    city: rawAddress.city ?? "",
    district: rawAddress.district ?? "",
    state: rawAddress.state ?? "",
    postalCode: rawAddress.postalCode ?? "",
    countryCode: rawAddress.countryCode ?? "IN",
  };
}
        }
      } catch {
        // GPS coordinates can still be used when address lookup fails.
      }

      onLocation(coordinates, address);

      setMessage(
        address
          ? "Current location detected. Please verify the filled address."
          : "Map pin updated. Please enter the address manually.",
      );
    } catch (error) {
      const geoError = error as GeolocationPositionError;

      if (geoError.code === 1) {
        setMessage(
          "Location permission was denied. Allow location access in your browser and try again.",
        );
      } else if (geoError.code === 2) {
        setMessage("Your current location could not be determined.");
      } else if (geoError.code === 3) {
        setMessage("Location detection timed out. Please try again.");
      } else {
        setMessage("Could not detect your current location.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        disabled={loading}
        onClick={detectLocation}
        className="rounded-xl border-[#cbdac7] text-[#315c3d] hover:bg-[#f1f6ed]"
      >
        {loading ? "Detecting location..." : "◎ Use my current location"}
      </Button>

      {message && (
        <p
          role="status"
          className="text-xs leading-5 text-[#6f806d]"
        >
          {message}
        </p>
      )}

      <p className="text-[11px] text-[#899487]">
        Map data © OpenStreetMap contributors
      </p>
    </div>
  );
}