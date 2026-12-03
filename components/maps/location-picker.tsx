
"use client";

import dynamic from "next/dynamic";
import type { MapCoordinate } from "./location-map";

const LocationMap = dynamic(
  () => import("./location-map"),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[280px] place-items-center rounded-2xl bg-[#f5f7f1] text-xs text-[#82917e]">
        Loading location map...
      </div>
    ),
  },
);

export default function LocationPicker({
  value,
  onChange,
}: {
  value: MapCoordinate;
  onChange: (coordinate: MapCoordinate) => void;
}) {
  return (
    <LocationMap value={value} onChange={onChange} />
  );
}
