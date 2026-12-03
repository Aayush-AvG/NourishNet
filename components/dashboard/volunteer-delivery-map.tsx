"use client";

import { useEffect, useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
} from "react-leaflet";
import type { LatLngBoundsExpression, LatLngTuple } from "leaflet";

import "leaflet/dist/leaflet.css";

export type DeliveryMapPoint = {
  label: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
};

type VolunteerDeliveryMapProps = {
  pickup: DeliveryMapPoint;
  dropoff: DeliveryMapPoint;
};

type OsrmResponse = {
  code?: string;
  routes?: {
    distance: number;
    duration: number;
    geometry: {
      coordinates: [number, number][];
    };
  }[];
};

function formatDuration(seconds: number) {
  const totalMinutes = Math.max(1, Math.round(seconds / 60));

  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return minutes
    ? `${hours} hr ${minutes} min`
    : `${hours} hr`;
}

export default function VolunteerDeliveryMap({
  pickup,
  dropoff,
}: VolunteerDeliveryMapProps) {
  const [routeCoordinates, setRouteCoordinates] =
    useState<LatLngTuple[]>([]);

  const [distanceKm, setDistanceKm] =
    useState<number | null>(null);

  const [durationSeconds, setDurationSeconds] =
    useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [routeError, setRouteError] = useState("");

  const bounds: LatLngBoundsExpression = [
    [pickup.latitude, pickup.longitude],
    [dropoff.latitude, dropoff.longitude],
  ];

  useEffect(() => {
    const controller = new AbortController();

    async function loadRoute() {
      setLoading(true);
      setRouteError("");
      setRouteCoordinates([]);
      setDistanceKm(null);
      setDurationSeconds(null);

      try {
        const coordinates = [
          `${pickup.longitude},${pickup.latitude}`,
          `${dropoff.longitude},${dropoff.latitude}`,
        ].join(";");

        const url =
          `https://router.project-osrm.org/route/v1/driving/${coordinates}` +
          "?overview=full&geometries=geojson&alternatives=false";

        const response = await fetch(url, {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("The routing service could not be reached.");
        }

        const result =
          (await response.json()) as OsrmResponse;

        const route = result.routes?.[0];

        if (
          result.code !== "Ok" ||
          !route ||
          !route.geometry?.coordinates?.length
        ) {
          throw new Error(
            "No road route was found between these locations.",
          );
        }

        const points: LatLngTuple[] =
          route.geometry.coordinates.map(
            ([longitude, latitude]) => [
              latitude,
              longitude,
            ],
          );

        setRouteCoordinates(points);
        setDistanceKm(route.distance / 1000);
        setDurationSeconds(route.duration);
      } catch (error) {
        if (
          error instanceof Error &&
          error.name === "AbortError"
        ) {
          return;
        }

        setRouteError(
          error instanceof Error
            ? error.message
            : "Unable to calculate the route.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadRoute();

    return () => controller.abort();
  }, [
    pickup.latitude,
    pickup.longitude,
    dropoff.latitude,
    dropoff.longitude,
  ]);

  return (
    <section className="overflow-hidden rounded-[23px] border border-[#e6ebdf] bg-white">
      {/* ROUTE SUMMARY */}
      <div className="grid grid-cols-2 gap-3 border-b border-[#edf0e9] p-4">
        <div className="rounded-2xl bg-[#edf4eb] p-3">
          <p className="text-[9px] font-extrabold uppercase tracking-[1px] text-[#829580]">
            Road distance
          </p>

          <p className="mt-1 text-xl font-bold text-[#315c3d]">
            {distanceKm !== null
              ? `${distanceKm.toFixed(1)} km`
              : "—"}
          </p>
        </div>

        <div className="rounded-2xl bg-[#f7efe5] p-3">
          <p className="text-[9px] font-extrabold uppercase tracking-[1px] text-[#a18d75]">
            Estimated drive
          </p>

          <p className="mt-1 text-xl font-bold text-[#a76d37]">
            {durationSeconds !== null
              ? formatDuration(durationSeconds)
              : "—"}
          </p>
        </div>
      </div>

      {/* MAP */}
      <div className="relative h-[340px] w-full sm:h-[430px]">
        <MapContainer
          key={`${pickup.latitude}-${pickup.longitude}-${dropoff.latitude}-${dropoff.longitude}`}
          bounds={bounds}
          boundsOptions={{ padding: [40, 40] }}
          scrollWheelZoom={false}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* PICKUP */}
          <CircleMarker
            center={[
              pickup.latitude,
              pickup.longitude,
            ]}
            radius={10}
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: "#315c3d",
              fillOpacity: 1,
            }}
          >
            <Popup>
              <strong>Pickup: {pickup.name}</strong>
              <br />
              {pickup.address}
            </Popup>
          </CircleMarker>

          {/* DROP-OFF */}
          <CircleMarker
            center={[
              dropoff.latitude,
              dropoff.longitude,
            ]}
            radius={10}
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: "#d58a52",
              fillOpacity: 1,
            }}
          >
            <Popup>
              <strong>Drop-off: {dropoff.name}</strong>
              <br />
              {dropoff.address}
            </Popup>
          </CircleMarker>

          {/* ROAD ROUTE */}
          {routeCoordinates.length > 0 && (
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: "#426b4c",
                weight: 6,
                opacity: 0.85,
              }}
            />
          )}
        </MapContainer>

        {loading && (
          <div className="absolute left-3 top-3 z-[500] rounded-xl bg-white/95 px-3 py-2 text-[10px] font-bold text-[#426b4c] shadow">
            Calculating road route...
          </div>
        )}
      </div>

      {/* MAP LEGEND */}
      <div className="flex flex-wrap items-center gap-5 border-t border-[#edf0e9] px-4 py-3">
        <div className="flex items-center gap-2 text-[10px] font-semibold text-[#647464]">
          <span className="size-2.5 rounded-full bg-[#315c3d]" />
          Pickup
        </div>

        <div className="flex items-center gap-2 text-[10px] font-semibold text-[#647464]">
          <span className="size-2.5 rounded-full bg-[#d58a52]" />
          Recipient
        </div>

        <div className="flex items-center gap-2 text-[10px] font-semibold text-[#647464]">
          <span className="h-[3px] w-5 rounded-full bg-[#426b4c]" />
          Road route
        </div>
      </div>

      {routeError && (
        <p
          role="status"
          className="border-t border-[#f0e3d4] bg-[#fff8ef] px-4 py-3 text-xs text-[#956c3c]"
        >
          {routeError} The location markers are still available.
        </p>
      )}

      {!loading && !routeError && (
        <p className="border-t border-[#edf0e9] px-4 py-2.5 text-[9px] text-[#929d90]">
          Approximate road route and travel time. Actual travel conditions may differ.
        </p>
      )}
    </section>
  );
}