
"use client";

import { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  useMap,
  useMapEvents,
} from "react-leaflet";

export type MapCoordinate = {
  latitude: number | null;
  longitude: number | null;
};

const INDIA_CENTER: [number, number] = [22.9734, 78.6569];

function MapClickHandler({
  onChange,
}: {
  onChange: (coordinate: MapCoordinate) => void;
}) {
  useMapEvents({
    click(event) {
      onChange({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      });
    },
  });

  return null;
}

function MapPositionUpdater({
  position,
}: {
  position: MapCoordinate;
}) {
  const map = useMap();

  useEffect(() => {
    if (
      position.latitude !== null &&
      position.longitude !== null
    ) {
      map.flyTo(
        [position.latitude, position.longitude],
        Math.max(map.getZoom(), 14),
        { duration: 0.5 },
      );
    }
  }, [map, position.latitude, position.longitude]);

  return null;
}

export default function LocationMap({
  value,
  onChange,
}: {
  value: MapCoordinate;
  onChange: (coordinate: MapCoordinate) => void;
}) {
  const hasPosition =
    value.latitude !== null &&
    value.longitude !== null;

  const center: [number, number] = hasPosition
    ? [value.latitude!, value.longitude!]
    : INDIA_CENTER;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#dfe8dc]">
      <MapContainer
        key={hasPosition ? "selected-location" : "india-default"}
        center={center}
        zoom={hasPosition ? 14 : 5}
        scrollWheelZoom
        className="h-[280px] w-full"
        style={{ zIndex: 0 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapClickHandler onChange={onChange} />

        <MapPositionUpdater position={value} />

        {hasPosition && (
          <CircleMarker
            center={[value.latitude!, value.longitude!]}
            radius={9}
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: "#315c3d",
              fillOpacity: 1,
            }}
          />
        )}
      </MapContainer>

      <div className="border-t border-[#e6ebdf] bg-[#f5f7f1] px-3 py-2">
        <p className="text-[10px] text-[#718170]">
          Click the map to place or move your location pin.
        </p>

        {hasPosition && (
          <p className="mt-1 text-[9px] text-[#899589]">
            {value.latitude!.toFixed(6)},{" "}
            {value.longitude!.toFixed(6)}
          </p>
        )}
      </div>
    </div>
  );
}
