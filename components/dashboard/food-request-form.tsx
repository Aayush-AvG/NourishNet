
"use client";

import {
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";

import CurrentLocationButton from "@/components/maps/current-location-button";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import LocationPicker from "@/components/maps/location-picker";

export type FoodRequestLocation = {
  id: string;
  label: string | null;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  district: string | null;
  state: string;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  contactName: string | null;
  contactPhone: string | null;
  deliveryInstructions: string | null;
  countryCode: string;
};

export type FoodRequestOrganization = {
  id: string;
  name: string;
  membershipRole: string;
  isPrimary: boolean;
  location: FoodRequestLocation | null;
};

export type FoodRequestFormInitialData = {
  profileType: "individual" | "organization";
  displayName: string;
  phone: string | null;
  personalLocation: FoodRequestLocation | null;
  organizations: FoodRequestOrganization[];
};

type LocationDraft = {
  label: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  district: string;
  state: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
  contactName: string;
  contactPhone: string;
  deliveryInstructions: string;
};

const PURPOSES = [
  {
    value: "community_feeding",
    label: "Community feeding program",
    description: "Meals distributed through a community or NGO program.",
  },
  {
    value: "celebration",
    label: "Celebration or special day",
    description: "Festival, birthday, anniversary or special occasion.",
  },
  {
    value: "daily_meal_support",
    label: "Daily meal support",
    description: "Regular food support for a shelter, hostel or similar group.",
  },
  {
    value: "emergency_assistance",
    label: "Emergency food assistance",
    description: "Unexpected situations requiring food support.",
  },
  {
    value: "school_community_event",
    label: "School or community event",
    description: "School programs, gatherings and local activities.",
  },
  {
    value: "household_support",
    label: "Household or individual support",
    description: "Food assistance for an individual or family.",
  },
  {
    value: "other",
    label: "Other",
    description: "Another food requirement.",
  },
] as const;

const FOOD_CATEGORIES = [
  ["prepared_meals", "Prepared meals"],
  ["raw_ingredients", "Raw ingredients"],
  ["fruits_vegetables", "Fruits and vegetables"],
  ["bakery", "Bakery items"],
  ["dairy", "Dairy products"],
  ["packaged_food", "Packaged food"],
  ["mixed", "Mixed food items"],
  ["other", "Other"],
];

const QUANTITY_UNITS = [
  ["portion", "Portions"],
  ["kg", "Kilograms"],
  ["g", "Grams"],
  ["litre", "Litres"],
  ["ml", "Millilitres"],
  ["box", "Boxes"],
  ["pack", "Packs"],
  ["item", "Individual items"],
  ["tray", "Trays"],
];

const DIETARY_OPTIONS = [
  ["vegetarian", "Vegetarian"],
  ["vegan", "Vegan"],
  ["jain", "Jain"],
  ["halal", "Halal"],
  ["gluten_free", "Gluten-free"],
  ["dairy_free", "Dairy-free"],
  ["no_onion_garlic", "No onion / garlic"],
];

const ALLERGEN_OPTIONS = [
  ["peanuts", "Peanuts"],
  ["tree_nuts", "Tree nuts"],
  ["milk", "Milk"],
  ["eggs", "Eggs"],
  ["wheat_gluten", "Wheat / gluten"],
  ["soy", "Soy"],
  ["sesame", "Sesame"],
  ["fish", "Fish"],
  ["shellfish", "Shellfish"],
];

const inputClass =
  "h-11 w-full rounded-xl border border-[#e2e8dd] bg-white px-3 text-sm text-[#263c2d] shadow-sm outline-none transition placeholder:text-[#a1aa9e] focus:border-[#426b4c] focus:ring-4 focus:ring-[#426b4c]/10";

const textareaClass =
  "min-h-24 w-full rounded-xl border border-[#e2e8dd] bg-white px-3 py-3 text-sm text-[#263c2d] shadow-sm outline-none transition placeholder:text-[#a1aa9e] focus:border-[#426b4c] focus:ring-4 focus:ring-[#426b4c]/10";

const selectClass = inputClass;

function makeLocationDraft(
  location: FoodRequestLocation | null,
  displayName: string,
  phone: string | null,
): LocationDraft {
  return {
    label: location?.label ?? "",
    addressLine1: location?.addressLine1 ?? "",
    addressLine2: location?.addressLine2 ?? "",
    landmark: location?.landmark ?? "",
    city: location?.city ?? "",
    district: location?.district ?? "",
    state: location?.state ?? "",
    postalCode: location?.postalCode ?? "",
    latitude: location?.latitude ?? null,
    longitude: location?.longitude ?? null,
    contactName: location?.contactName ?? displayName,
    contactPhone: location?.contactPhone ?? phone ?? "",
    deliveryInstructions:
      location?.deliveryInstructions ?? "",
  };
}

function formatLocalDateTime(date: Date) {
  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60_000,
  );

  return localDate.toISOString().slice(0, 16);
}

function toggleItem(current: string[], value: string) {
  return current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
}

function SectionHeading({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#edf3e9] text-sm font-bold text-[#315c3d]">
        {number}
      </div>
      <div>
        <h2 className="font-semibold text-[#284b34]">
          {title}
        </h2>
        <p className="mt-1 text-xs leading-5 text-[#839082]">
          {description}
        </p>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium text-[#405343]">
        {label}
      </Label>
      {children}
      {hint && (
        <p className="text-xs leading-5 text-[#899487]">
          {hint}
        </p>
      )}
    </div>
  );
}

export default function FoodRequestForm({
  initialData,
}: {
  initialData: FoodRequestFormInitialData;
}) {
  const preferredOrganization =
    initialData.profileType === "organization"
      ? initialData.organizations.find((item) => item.isPrimary) ??
        initialData.organizations[0]
      : undefined;

  const [selectedOrganizationId, setSelectedOrganizationId] =
    useState(preferredOrganization?.id ?? "");

  const startingLocation =
    preferredOrganization?.location ??
    initialData.personalLocation;

  const [location, setLocation] = useState<LocationDraft>(() =>
    makeLocationDraft(
      startingLocation,
      initialData.displayName,
      initialData.phone,
    ),
  );

  const [savedLocationId, setSavedLocationId] = useState<
    string | null
  >(startingLocation?.id ?? null);

  const [locationDirty, setLocationDirty] = useState(false);

  const [requestPurpose, setRequestPurpose] = useState("community_feeding");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [foodCategory, setFoodCategory] = useState("prepared_meals");
  const [quantityRequested, setQuantityRequested] = useState("");
  const [quantityUnit, setQuantityUnit] = useState("portion");
  const [peopleToFeed, setPeopleToFeed] = useState("");
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [allergenTags, setAllergenTags] = useState<string[]>([]);
  const [neededBy, setNeededBy] = useState("");
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [createdRequestId, setCreatedRequestId] = useState("");

  const [minimumDateTime] = useState(() =>
    formatLocalDateTime(new Date()),
  );

  const isEventPurpose =
    requestPurpose === "celebration" ||
    requestPurpose === "school_community_event";

  const timeframe = useMemo(() => {
    if (!neededBy) return null;

    const difference =
      new Date(neededBy).getTime() - Date.now();

    if (!Number.isFinite(difference) || difference <= 0) {
      return {
        label: "Select a future date and time",
        description: "The requested date must be in the future.",
        className: "bg-[#fff0ed] text-[#b44d3d]",
      };
    }

    const days = difference / (1000 * 60 * 60 * 24);

    if (days < 5) {
      return {
        label: "Within 5 days",
        description: "This request will be marked urgent automatically.",
        className: "bg-[#fff0ed] text-[#b44d3d]",
      };
    }

    if (days < 10) {
      return {
        label: "5–10 days",
        description: "This request will be marked upcoming automatically.",
        className: "bg-[#fff5e6] text-[#a36a1c]",
      };
    }

    return {
      label: "More than 10 days",
      description: "This request will be marked planned automatically.",
      className: "bg-[#edf4e9] text-[#426b4c]",
    };
  }, [neededBy]);

  const updateLocation = <K extends keyof LocationDraft>(
    key: K,
    value: LocationDraft[K],
  ) => {
    setLocation((current) => ({
      ...current,
      [key]: value,
    }));

    setLocationDirty(true);
  };

function changeRequestingOrganization(organizationId: string) {
  setSelectedOrganizationId(organizationId);

  const organization = initialData.organizations.find(
    (item) => item.id === organizationId,
  );

  const nextLocation =
    organization?.location ?? initialData.personalLocation;

  setLocation(
    makeLocationDraft(
      nextLocation,
      initialData.displayName,
      initialData.phone,
    ),
  );

  setSavedLocationId(nextLocation?.id ?? null);
  setLocationDirty(false);
}

// IMPORTANT: This must be outside changeRequestingOrganization.
function restoreProfileLocation() {
  const selectedOrganization = initialData.organizations.find(
    (organization) => organization.id === selectedOrganizationId,
  );

  const profileLocation = selectedOrganizationId
    ? selectedOrganization?.location ?? initialData.personalLocation
    : initialData.personalLocation;

  setLocation(
    makeLocationDraft(
      profileLocation,
      initialData.displayName,
      initialData.phone,
    ),
  );

  setSavedLocationId(profileLocation?.id ?? null);
  setLocationDirty(false);
}

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");

    if (submitting) return;

    if (!neededBy || new Date(neededBy).getTime() <= Date.now()) {
      setError("Please select a required date and time in the future.");
      return;
    }

    if (
      isEventPurpose &&
      (!eventName.trim() || !eventDate)
    ) {
      setError("Please enter the event name and event date.");
      return;
    }

    if (isEventPurpose && eventDate) {
      const parsedEventDate = new Date(eventDate);

      if (!Number.isFinite(parsedEventDate.getTime())) {
        setError("Please enter a valid event date.");
        return;
      }
    }

    if (
      location.latitude !== null &&
      location.longitude === null
    ) {
      setError("Please select a valid map location.");
      return;
    }

    if (
      location.latitude === null &&
      location.longitude !== null
    ) {
      setError("Please select a valid map location.");
      return;
    }

    const neededByDate = new Date(neededBy);

    const payload = {
      receiverOrganizationId: selectedOrganizationId || null,

      title: title.trim(),
      description: description.trim(),
      requestPurpose,

      eventName: isEventPurpose ? eventName.trim() : null,
      eventDate:
        isEventPurpose && eventDate
          ? new Date(eventDate).toISOString()
          : null,

      foodCategory,
      quantityRequested,
      quantityUnit,
      peopleToFeed: peopleToFeed || null,

      dietaryTags,
      allergenTags,

      neededBy: neededByDate.toISOString(),
      notes: notes.trim(),

      savedLocationId: locationDirty
        ? null
        : savedLocationId,

      location,
    };

    setSubmitting(true);

    try {
      const response = await fetch("/api/food-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setError(
          result?.error ??
            "We couldn't create your food request. Please check the details and try again.",
        );
        return;
      }

      setCreatedRequestId(result.request.id);
    } catch {
      setError(
        "A network error occurred. Please check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (createdRequestId) {
    return (
      <div className="mx-auto max-w-3xl pb-12">
        <div className="rounded-3xl border border-[#dfe9d9] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-[#edf4e9] text-3xl text-[#426b4c]">
            ✓
          </div>

          <h1 className="mt-5 text-2xl font-bold text-[#284b34]">
            Request published!
          </h1>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[#788579]">
            Your food request has been saved to NourishNetet.
            Donors can now find it and respond to your requirement.
          </p>

          <div className="mx-auto mt-5 max-w-md rounded-xl bg-[#f7f9f4] p-4 text-left">
            <p className="text-xs font-medium uppercase tracking-wide text-[#879481]">
              Request reference
            </p>
            <p className="mt-1 break-all font-mono text-sm text-[#315c3d]">
              {createdRequestId}
            </p>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button
              type="button"
              onClick={() => setCreatedRequestId("")}
              className="rounded-xl bg-[#315c3d] px-5 text-white hover:bg-[#254b30]"
            >
              Create another request
            </Button>

           <Link
  href="/dashboard"
  className="inline-flex h-10 items-center justify-center rounded-xl border border-[#dce5d8] px-4 text-sm font-medium text-[#426b4c] transition hover:bg-[#f2f6ee]"
>
  Back to dashboard
</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl pb-12">
      <div className="mb-8">
        <Link
          href="/dashboard"
          className="text-xs font-medium text-[#7b8a78] transition hover:text-[#315c3d]"
        >
          ← Back to dashboard
        </Link>

        <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d18a42]">
              NourishNetet · Recipient
            </p>

            <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#284b34]">
              Create a food request
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#788579]">
              Tell the community what food you need, who it is
              for and when it should reach you.
            </p>
          </div>

          <div className="rounded-xl bg-[#edf4e9] px-4 py-3 text-xs leading-5 text-[#426b4c]">
            <span className="font-semibold">A little planning helps.</span>
            <br />
            Accurate details help donors respond faster.
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* SECTION 1: REQUESTING ACCOUNT */}
        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="01"
            title="Requesting on behalf of"
            description="Choose whether this request is personal or for an organization."
          />

          <Field
            label="Create this request as"
            hint="Only organizations with active membership and food-receiving permissions are listed."
          >
            <select
              value={selectedOrganizationId}
              onChange={(event) =>
                changeRequestingOrganization(event.target.value)
              }
              className={selectClass}
            >
              <option value="">
                My individual account · {initialData.displayName}
              </option>

              {initialData.organizations.map((organization) => (
                <option
                  key={organization.id}
                  value={organization.id}
                >
                  {organization.name}
                </option>
              ))}
            </select>
          </Field>

          <p className="mt-3 text-xs leading-5 text-[#879481]">
            {selectedOrganizationId
              ? "This request will be associated with the selected organization."
              : "This request will be associated with your personal NourishNetet account."}
          </p>
        </section>

        {/* SECTION 2: PURPOSE */}
        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="02"
            title="Purpose of the request"
            description="Why is this food required? Some purposes need additional event details."
          />

          <div className="grid gap-3 sm:grid-cols-2">
            {PURPOSES.map((purpose) => {
              const selected = requestPurpose === purpose.value;

              return (
                <label
                  key={purpose.value}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${
                    selected
                      ? "border-[#719274] bg-[#f2f6ee] ring-2 ring-[#426b4c]/10"
                      : "border-[#e7ebe3] bg-white hover:border-[#b7c9b3]"
                  }`}
                >
                  <input
                    type="radio"
                    name="requestPurpose"
                    value={purpose.value}
                    checked={selected}
                    onChange={() =>
                      setRequestPurpose(purpose.value)
                    }
                    className="mt-1 accent-[#315c3d]"
                  />

                  <span>
                    <span className="block text-sm font-semibold text-[#354d39]">
                      {purpose.label}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-[#859082]">
                      {purpose.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          {isEventPurpose && (
            <div className="mt-5 grid gap-5 rounded-xl border border-[#f0dfc5] bg-[#fffbf4] p-4 sm:grid-cols-2">
              <Field label="Event name">
                <Input
                  required
                  value={eventName}
                  onChange={(event) =>
                    setEventName(event.target.value)
                  }
                  placeholder="e.g. Community celebration day"
                  className={inputClass}
                />
              </Field>

              <Field label="Event date and time">
                <Input
                  required
                  type="datetime-local"
                  value={eventDate}
                  min={minimumDateTime}
                  onChange={(event) =>
                    setEventDate(event.target.value)
                  }
                  className={inputClass}
                />
              </Field>

              <p className="text-xs leading-5 text-[#9a7a4f] sm:col-span-2">
                The expected number of attendees can be entered
                in the quantity section below.
              </p>
            </div>
          )}
        </section>

        {/* SECTION 3: FOOD DETAILS */}
        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="03"
            title="Food requirements"
            description="Describe the food you need and how much is required."
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Request title">
                <Input
                  required
                  maxLength={120}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. 100 meals for community feeding program"
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="sm:col-span-2">
              <Field
                label="Description"
                hint="Include useful context about the food requirement."
              >
                <textarea
                  maxLength={2000}
                  value={description}
                  onChange={(event) =>
                    setDescription(event.target.value)
                  }
                  placeholder="Describe the requirement, intended beneficiaries and any other useful details..."
                  className={textareaClass}
                />
              </Field>
            </div>

            <Field label="Food category">
              <select
                value={foodCategory}
                onChange={(event) =>
                  setFoodCategory(event.target.value)
                }
                className={selectClass}
              >
                {FOOD_CATEGORIES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Quantity needed">
              <div className="flex gap-2">
                <Input
                  required
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={quantityRequested}
                  onChange={(event) =>
                    setQuantityRequested(event.target.value)
                  }
                  placeholder="e.g. 100"
                  className={inputClass}
                />

                <select
                  value={quantityUnit}
                  onChange={(event) =>
                    setQuantityUnit(event.target.value)
                  }
                  className={`${selectClass} max-w-36`}
                >
                  {QUANTITY_UNITS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </Field>

            <div className="sm:col-span-2">
              <Field
                label="Number of people to feed"
                hint="Enter an estimate. This helps donors understand the scale of the request."
              >
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={peopleToFeed}
                  onChange={(event) =>
                    setPeopleToFeed(event.target.value)
                  }
                  placeholder="e.g. 100"
                  className={inputClass}
                />
              </Field>
            </div>
          </div>
        </section>

        {/* SECTION 4: DIETARY NEEDS */}
        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="04"
            title="Dietary requirements"
            description="Select the dietary preferences and allergens donors should know about."
          />

          <div>
            <h3 className="mb-3 text-sm font-semibold text-[#405343]">
              Dietary preferences
            </h3>

            <div className="grid gap-2 sm:grid-cols-3">
              {DIETARY_OPTIONS.map(([value, label]) => (
                <label
                  key={value}
                  className="flex items-center gap-2 rounded-lg border border-[#edf0e9] px-3 py-3 text-sm text-[#596957]"
                >
                  <input
                    type="checkbox"
                    checked={dietaryTags.includes(value)}
                    onChange={() =>
                      setDietaryTags((current) =>
                        toggleItem(current, value),
                      )
                    }
                    className="size-4 accent-[#315c3d]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div className="mt-6 border-t border-[#edf0e9] pt-5">
            <h3 className="mb-2 text-sm font-semibold text-[#405343]">
              Allergens to avoid
            </h3>

            <p className="mb-3 text-xs leading-5 text-[#879082]">
              Select any allergens that must not be present in the food.
            </p>

            <div className="grid gap-2 sm:grid-cols-3">
              {ALLERGEN_OPTIONS.map(([value, label]) => (
                <label
                  key={value}
                  className="flex items-center gap-2 rounded-lg border border-[#edf0e9] px-3 py-3 text-sm text-[#596957]"
                >
                  <input
                    type="checkbox"
                    checked={allergenTags.includes(value)}
                    onChange={() =>
                      setAllergenTags((current) =>
                        toggleItem(current, value),
                      )
                    }
                    className="size-4 accent-[#315c3d]"
                  />
                  {label}
                </label>
              ))}
            </div>

            <p className="mt-3 text-xs leading-5 text-[#a16a42]">
              Please list critical allergy information in the
              additional notes as well. Donors must verify food
              ingredients before fulfilling a request.
            </p>
          </div>
        </section>

        {/* SECTION 5: DATE */}
        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="05"
            title="When do you need the food?"
            description="Choose the exact date and time. NourishNetet calculates the timeframe automatically."
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Required date and time">
              <Input
                required
                type="datetime-local"
                min={minimumDateTime}
                value={neededBy}
                onChange={(event) =>
                  setNeededBy(event.target.value)
                }
                className={inputClass}
              />
            </Field>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-[#405343]">
                Automatically calculated timeframe
              </Label>

              <div
                className={`flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold ${
                  timeframe?.className ??
                  "bg-[#f3f5f0] text-[#879082]"
                }`}
              >
                {timeframe?.label ?? "Select a date first"}
              </div>

              <p className="text-xs leading-5 text-[#899487]">
                {timeframe?.description ??
                  "This label changes automatically when you select a date."}
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 6: DELIVERY */}
        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="06"
            title="Delivery location"
            description="Your saved profile or organization location is loaded automatically. Changes here apply only to this request."
          />

          <div className="mb-5 rounded-xl border border-[#dfe9d9] bg-[#f6f9f2] px-4 py-3">
            <p className="text-xs leading-5 text-[#58705a]">
              <strong>Address privacy:</strong> Editing the address
              below creates a separate request location. It does
              not change your saved profile address.
            </p>

            <div className="mb-5">
  <CurrentLocationButton
    onLocation={(coordinates, address) => {
      setLocation((current) => ({
        ...current,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        landmark:
          address?.landmark || current.landmark,
        city: address?.city || current.city,
        district:
          address?.district || current.district,
        state: address?.state || current.state,
        postalCode:
          address?.postalCode || current.postalCode,
      }));

      setLocationDirty(true);
    }}
  />


</div>
<button
  type="button"
  onClick={restoreProfileLocation}
  disabled={!initialData.personalLocation &&
    !initialData.organizations.some((organization) => organization.location)}
  className="mt-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#426b4c] transition hover:bg-[#edf4e9] disabled:cursor-not-allowed disabled:opacity-40"
>
  ↺ Restore saved profile location
</button>
          </div>


          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Address line 1">
                <Input
                  required
                  value={location.addressLine1}
                  onChange={(event) =>
                    updateLocation(
                      "addressLine1",
                      event.target.value,
                    )
                  }
                  placeholder="House number, building, street"
                  className={inputClass}
                />
              </Field>
            </div>

            <Field label="Address line 2">
              <Input
                value={location.addressLine2}
                onChange={(event) =>
                  updateLocation("addressLine2", event.target.value)
                }
                placeholder="Area, locality"
                className={inputClass}
              />
            </Field>

            <Field label="Landmark">
              <Input
                value={location.landmark}
                onChange={(event) =>
                  updateLocation("landmark", event.target.value)
                }
                placeholder="Nearby landmark"
                className={inputClass}
              />
            </Field>

            <Field label="City">
              <Input
                required
                value={location.city}
                onChange={(event) =>
                  updateLocation("city", event.target.value)
                }
                placeholder="City"
                className={inputClass}
              />
            </Field>

            <Field label="District">
              <Input
                value={location.district}
                onChange={(event) =>
                  updateLocation("district", event.target.value)
                }
                placeholder="District"
                className={inputClass}
              />
            </Field>

            <Field label="State">
              <Input
                required
                value={location.state}
                onChange={(event) =>
                  updateLocation("state", event.target.value)
                }
                placeholder="State"
                className={inputClass}
              />
            </Field>

            <Field label="PIN code">
              <Input
                value={location.postalCode}
                onChange={(event) =>
                  updateLocation("postalCode", event.target.value)
                }
                placeholder="PIN code"
                className={inputClass}
              />
            </Field>

            <Field label="Contact person">
              <Input
                value={location.contactName}
                onChange={(event) =>
                  updateLocation("contactName", event.target.value)
                }
                placeholder="Person to contact"
                className={inputClass}
              />
            </Field>

            <Field label="Contact number">
              <Input
                value={location.contactPhone}
                onChange={(event) =>
                  updateLocation("contactPhone", event.target.value)
                }
                placeholder="Contact number"
                className={inputClass}
              />
            </Field>

            <div className="sm:col-span-2">
              <Field label="Delivery instructions">
                <textarea
                  value={location.deliveryInstructions}
                  onChange={(event) =>
                    updateLocation(
                      "deliveryInstructions",
                      event.target.value,
                    )
                  }
                  placeholder="Gate number, preferred entrance, timing instructions..."
                  className={textareaClass}
                />
              </Field>
            </div>

            <div className="sm:col-span-2">
              <Field
                label="Map location"
                hint="Click on the map to place or move the delivery pin."
              >
                <div className="overflow-hidden rounded-xl border border-[#e2e8dd]">
                  <LocationPicker
                    value={{
                      latitude: location.latitude,
                      longitude: location.longitude,
                    }}
                    onChange={(coordinates) => {
                      setLocation((current) => ({
                        ...current,
                        latitude: coordinates.latitude,
                        longitude: coordinates.longitude,
                      }));
                      setLocationDirty(true);
                    }}
                  />
                </div>
              </Field>
            </div>
          </div>
        </section>

        {/* SECTION 7: NOTES */}
        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="07"
            title="Additional information"
            description="Anything else a donor should know before accepting this request?"
          />

          <Field
            label="Additional notes"
            hint="For example: serving preferences, distribution arrangements or special instructions."
          >
            <textarea
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Add any other useful information..."
              className={textareaClass}
            />
          </Field>
        </section>

        {/* SUBMIT */}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#f0c9c2] bg-[#fff3f0] px-4 py-3 text-sm leading-6 text-[#a23f32]"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col items-stretch justify-between gap-4 rounded-2xl border border-[#e5eadf] bg-[#f7f9f4] p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <p className="font-semibold text-[#31543a]">
              Ready to publish your request?
            </p>
            <p className="mt-1 text-xs leading-5 text-[#829080]">
              Please review your quantity, required date and
              delivery address before publishing.
            </p>
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="h-12 rounded-xl bg-[#315c3d] px-7 font-semibold text-white hover:bg-[#254b30] disabled:opacity-60"
          >
            {submitting ? "Publishing request..." : "Publish food request"}
          </Button>
        </div>
      </form>
    </div>
  );
}
