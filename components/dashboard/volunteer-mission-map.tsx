"use client";

import { useEffect, useRef, useState } from "react";

import {
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  useMap,
} from "react-leaflet";

import type { LatLngTuple } from "leaflet";

import "leaflet/dist/leaflet.css";

export type MissionMapPoint = {
  name: string;
  latitude: number | null;
  longitude: number | null;
};

export type MissionCoordinate = {
  latitude: number;
  longitude: number;
};

export type MissionRouteMetrics = {
  distanceKm: number | null;
  durationMinutes: number | null;
  loading: boolean;
  error: string | null;
};

type Props = {
  pickup: MissionMapPoint;
  dropoff: MissionMapPoint;
  activeDestination: "pickup" | "delivery";
  currentLocation: MissionCoordinate | null;
  onMetricsChange: (metrics: MissionRouteMetrics) => void;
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

function validPoint(
  point: MissionMapPoint,
): point is MissionMapPoint & {
  latitude: number;
  longitude: number;
} {
  return (
    typeof point.latitude === "number" &&
    typeof point.longitude === "number" &&
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude)
  );
}

function distanceBetween(
  first: MissionCoordinate,
  second: MissionCoordinate,
) {
  const radians = (value: number) =>
    (value * Math.PI) / 180;

  const earthRadius = 6371000;

  const dLat = radians(
    second.latitude - first.latitude,
  );

  const dLng = radians(
    second.longitude - first.longitude,
  );

  const lat1 = radians(first.latitude);
  const lat2 = radians(second.latitude);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(dLng / 2) ** 2;

  return (
    2 *
    earthRadius *
    Math.atan2(
      Math.sqrt(a),
      Math.sqrt(1 - a),
    )
  );
}

function MapViewport({
  pickup,
  dropoff,
  activeDestination,
  currentLocation,
}: Props) {
  const map = useMap();

  const hasCentered = useRef(false);
  const lastDestination = useRef<string | null>(null);

  const target =
    activeDestination === "pickup"
      ? pickup
      : dropoff;

  useEffect(() => {
    if (!currentLocation) {
      if (!hasCentered.current) {
        const points: LatLngTuple[] = [];

        if (validPoint(pickup)) {
          points.push([
            pickup.latitude,
            pickup.longitude,
          ]);
        }

        if (validPoint(dropoff)) {
          points.push([
            dropoff.latitude,
            dropoff.longitude,
          ]);
        }

        if (points.length) {
          map.fitBounds(points, {
            padding: [55, 55],
            maxZoom: 14,
          });
        }
      }

      return;
    }

    if (!validPoint(target)) return;

    const destinationKey =
      `${activeDestination}-${target.latitude}-${target.longitude}`;

    // Initial mission view or destination switch:
    // fit both the volunteer and destination on screen.
    if (
      !hasCentered.current ||
      lastDestination.current !== destinationKey
    ) {
      map.fitBounds(
        [
          [
            currentLocation.latitude,
            currentLocation.longitude,
          ],
          [
            target.latitude,
            target.longitude,
          ],
        ],
        {
          padding: [75, 75],
          maxZoom: 15,
        },
      );

      hasCentered.current = true;
      lastDestination.current = destinationKey;
      return;
    }

    // Follow the volunteer as they travel.
    const center = map.getCenter();

    const moved = distanceBetween(
      {
        latitude: center.lat,
        longitude: center.lng,
      },
      currentLocation,
    );

    if (moved > 180) {
      map.panTo(
        [
          currentLocation.latitude,
          currentLocation.longitude,
        ],
        { animate: true, duration: 0.7 },
      );
    }
  }, [
    map,
    pickup.latitude,
    pickup.longitude,
    dropoff.latitude,
    dropoff.longitude,
    activeDestination,
    target.latitude,
    target.longitude,
    currentLocation,
  ]);

  return null;
}
function formatError(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Unable to calculate the road route.";
}

export default function VolunteerMissionMap({
  pickup,
  dropoff,
  activeDestination,
  currentLocation,
  onMetricsChange,
}: Props) {
  const [routeCoordinates, setRouteCoordinates] =
    useState<LatLngTuple[]>([]);

  const [routeError, setRouteError] =
    useState<string | null>(null);

  const lastRequest = useRef<{
    latitude: number;
    longitude: number;
    destination: string;
    requestedAt: number;
  } | null>(null);

  const target =
    activeDestination === "pickup"
      ? pickup
      : dropoff;


  const targetValid = validPoint(target);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    if (!targetValid) {
      setRouteCoordinates([]);
      setRouteError(
        "Destination coordinates are unavailable.",
      );

      onMetricsChange({
        distanceKm: null,
        durationMinutes: null,
        loading: false,
        error: "Destination coordinates are unavailable.",
      });

      return () => controller.abort();
    }

    if (!currentLocation) {
      setRouteCoordinates([]);
      setRouteError(null);

      onMetricsChange({
        distanceKm: null,
        durationMinutes: null,
        loading: false,
        error: null,
      });

      return () => controller.abort();
    }

    const destinationKey =
      `${target.latitude},${target.longitude}`;

    const previous = lastRequest.current;

    const movedSinceLastRequest = previous
      ? distanceBetween(currentLocation, {
          latitude: previous.latitude,
          longitude: previous.longitude,
        })
      : Number.POSITIVE_INFINITY;

    const timeSinceLastRequest = previous
      ? Date.now() - previous.requestedAt
      : Number.POSITIVE_INFINITY;

    const sameDestination =
      previous?.destination === destinationKey;

    // Avoid excessive requests to the public routing service.
    // Re-route after 60 metres of movement or 15 seconds.
    if (
      previous &&
      sameDestination &&
      movedSinceLastRequest < 60 &&
      timeSinceLastRequest < 15000
    ) {
      return () => controller.abort();
    }

    const timer = window.setTimeout(async () => {
      if (cancelled) return;

      lastRequest.current = {
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        destination: destinationKey,
        requestedAt: Date.now(),
      };

      onMetricsChange({
        distanceKm: null,
        durationMinutes: null,
        loading: true,
        error: null,
      });

      setRouteError(null);

      try {
        const coordinates = [
          `${currentLocation.longitude},${currentLocation.latitude}`,
          `${target.longitude},${target.latitude}`,
        ].join(";");

        const url =
          `https://router.project-osrm.org/route/v1/driving/${coordinates}` +
          "?overview=full&geometries=geojson&alternatives=false";

        const response = await fetch(url, {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(
            "The routing service is temporarily unavailable.",
          );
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
            "No road route was found to this destination.",
          );
        }

        if (cancelled) return;

        setRouteCoordinates(
          route.geometry.coordinates.map(
            ([longitude, latitude]) => [
              latitude,
              longitude,
            ],
          ),
        );

        setRouteError(null);

        onMetricsChange({
          distanceKm: route.distance / 1000,
          durationMinutes: Math.max(
            1,
            Math.round(route.duration / 60),
          ),
          loading: false,
          error: null,
        });
      } catch (error) {
        if (
          error instanceof Error &&
          error.name === "AbortError"
        ) {
          return;
        }

        if (cancelled) return;

        const message = formatError(error);

        setRouteCoordinates([]);
        setRouteError(message);

        onMetricsChange({
          distanceKm: null,
          durationMinutes: null,
          loading: false,
          error: message,
        });
      }
    }, 500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    currentLocation?.latitude,
    currentLocation?.longitude,
    target.latitude,
    target.longitude,
    targetValid,
    activeDestination,
    onMetricsChange,
  ]);

 const center: LatLngTuple = targetValid
  ? [target.latitude, target.longitude]
  : validPoint(pickup)
    ? [pickup.latitude, pickup.longitude]
    : validPoint(dropoff)
      ? [dropoff.latitude, dropoff.longitude]
      : [20.5937, 78.9629];

  return (
    <div className="absolute inset-0">
      <MapContainer
        center={center}
        zoom={14}
        zoomControl={false}
        scrollWheelZoom
        className="h-full w-full"
      >
        <MapViewport
          pickup={pickup}
          dropoff={dropoff}
          activeDestination={activeDestination}
          currentLocation={currentLocation}
          onMetricsChange={onMetricsChange}
        />

        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* ACTIVE ROAD ROUTE */}
        {routeCoordinates.length > 0 && (
          <>
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: "#ffffff",
                weight: 10,
                opacity: 0.9,
              }}
            />

            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: "#287c43",
                weight: 6,
                opacity: 0.95,
              }}
            />
          </>
        )}

        {/* DONOR PICKUP MARKER */}
        {validPoint(pickup) && (
          <CircleMarker
            center={[
              pickup.latitude,
              pickup.longitude,
            ]}
            radius={
              activeDestination === "pickup"
                ? 12
                : 8
            }
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: "#315c3d",
              fillOpacity: 1,
            }}
          />
        )}

        {/* RECIPIENT DROP-OFF MARKER */}
        {validPoint(dropoff) && (
          <CircleMarker
            center={[
              dropoff.latitude,
              dropoff.longitude,
            ]}
            radius={
              activeDestination === "delivery"
                ? 12
                : 8
            }
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: "#d58a52",
              fillOpacity: 1,
            }}
          />
        )}

        {/* LIVE VOLUNTEER POSITION */}
        {currentLocation && (
          <>
            <CircleMarker
              center={[
                currentLocation.latitude,
                currentLocation.longitude,
              ]}
              radius={19}
              pathOptions={{
                color: "#2563eb",
                weight: 1,
                fillColor: "#60a5fa",
                fillOpacity: 0.15,
              }}
            />

            <CircleMarker
              center={[
                currentLocation.latitude,
                currentLocation.longitude,
              ]}
              radius={8}
              pathOptions={{
                color: "#ffffff",
                weight: 3,
                fillColor: "#2563eb",
                fillOpacity: 1,
              }}
            />
          </>
        )}
      </MapContainer>

      {routeError && (
        <div className="absolute bottom-4 left-4 right-4 z-[500] rounded-xl border border-[#f0d9c7] bg-white/95 px-3 py-2 text-[10px] font-semibold text-[#936b46] shadow-lg backdrop-blur">
          {routeError}
        </div>
      )}

      {!currentLocation && (
        <div className="absolute bottom-4 left-4 right-4 z-[500] rounded-xl border border-[#e4e9df] bg-white/95 px-3 py-2 text-[10px] font-semibold text-[#647464] shadow-lg backdrop-blur">
          Enable location to calculate your route and remaining distance.
        </div>
      )}
    </div>
  );
}