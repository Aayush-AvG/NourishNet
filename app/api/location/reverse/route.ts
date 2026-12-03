import { NextResponse } from "next/server";

export const runtime = "nodejs";

let lastNominatimRequestAt = 0;
let nominatimQueue = Promise.resolve();

async function waitForNominatimTurn() {
  const next = nominatimQueue.then(async () => {
    const wait = Math.max(
      0,
      1100 - (Date.now() - lastNominatimRequestAt),
    );

    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }

    lastNominatimRequestAt = Date.now();
  });

  nominatimQueue = next.catch(() => {});
  await next;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const latitude = Number(searchParams.get("lat"));
  const longitude = Number(searchParams.get("lon"));

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return NextResponse.json(
      { error: "Valid latitude and longitude are required." },
      { status: 400 },
    );
  }

  try {
    await waitForNominatimTurn();

    const url = new URL(
      "https://nominatim.openstreetmap.org/reverse",
    );

    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(latitude));
    url.searchParams.set("lon", String(longitude));
    url.searchParams.set("addressdetails", "1");

    const response = await fetch(url, {
      headers: {
        "User-Agent":
          process.env.NOMINATIM_USER_AGENT ??
          "NourishNet/1.0 (NourishNet food donation application)",
        "Accept-Language": "en",
      },
      next: { revalidate: 86400 },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Address lookup is temporarily unavailable." },
        { status: 502 },
      );
    }

    const result = await response.json();
    const address = result.address ?? {};

    const pick = (...values: unknown[]): string => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return "";
};

const uniqueParts = (values: string[]) =>
  [...new Set(values.map((value) => value.trim()).filter(Boolean))];

// Street and building details.
const houseNumber = pick(address.house_number);

const road = pick(
  address.road,
  address.pedestrian,
  address.residential,
  address.footway,
  address.path,
  address.cycleway,
  address.highway,
);

const building = pick(
  address.building,
  address.house_name,
  address.amenity,
  address.shop,
  address.office,
  address.tourism,
);

// Locality details.
const locality = pick(
  address.suburb,
  address.neighbourhood,
  address.quarter,
  address.hamlet,
  address.residential,
);

const secondaryLocality = pick(
  address.neighbourhood,
  address.suburb,
  address.quarter,
  address.hamlet,
  address.village,
);

// Address line 1 should contain the most useful street/building detail.
const streetAddress = [houseNumber, road]
  .filter(Boolean)
  .join(" ");

const addressLine1 =
  streetAddress ||
  building ||
  locality ||
  pick(address.village, address.town, address.city);

// Address line 2 should contain additional building/locality detail.
// Remove anything already used in line 1 to avoid duplication.
const addressLine2 = uniqueParts([
  building !== addressLine1 ? building : "",
  locality !== addressLine1 ? locality : "",
  secondaryLocality !== addressLine1 ? secondaryLocality : "",
]).join(", ");

const landmark = pick(
  address.attraction,
  address.amenity,
  address.shop,
  address.building,
);

const city = pick(
  address.city,
  address.town,
  address.village,
  address.municipality,
);

const district = pick(
  address.state_district,
  address.city_district,
  address.county,
);

const state = pick(address.state);

const postalCode = pick(address.postcode);

const countryCode = pick(address.country_code, "in").toUpperCase();
    return NextResponse.json(
      {
   address: {
  addressLine1,
  addressLine2,
  landmark,
  city,
  district,
  state,
  postalCode,
  countryCode,
},
      },
      {
        headers: {
          "Cache-Control": "public, max-age=86400",
        },
      },
    );
  } catch (error) {
    console.error("Reverse geocoding failed:", error);

    return NextResponse.json(
      { error: "Could not look up this address." },
      { status: 500 },
    );
  }
}