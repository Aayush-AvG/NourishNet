"use client";

import dynamic from "next/dynamic";

import type {
  DeliveryMapPoint,
} from "./volunteer-delivery-map";

const VolunteerDeliveryMap = dynamic(
  () => import("./volunteer-delivery-map"),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[340px] place-items-center rounded-[23px] border border-[#e6ebdf] bg-white text-sm font-semibold text-[#55715a] sm:h-[430px]">
        Preparing delivery map...
      </div>
    ),
  },
);

export default function VolunteerDeliveryMapLoader({
  pickup,
  dropoff,
}: {
  pickup: DeliveryMapPoint;
  dropoff: DeliveryMapPoint;
}) {
  return (
    <VolunteerDeliveryMap
      pickup={pickup}
      dropoff={dropoff}
    />
  );
}