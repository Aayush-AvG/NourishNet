"use client";

import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import LocationPicker from "@/components/maps/location-picker";
import CurrentLocationButton from "@/components/maps/current-location-button";

export type DonationLocation = {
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

export type DonationOrganization = {
  id: string;
  name: string;
  isPrimary: boolean;
  location: DonationLocation | null;
};

export type DonationFormInitialData = {
  displayName: string;
  phone: string | null;
  personalLocation: DonationLocation | null;
  profileType: "individual" | "organization";
  organizations: DonationOrganization[];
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

const DONATION_TYPES = [
  ["restaurant_surplus", "Restaurant surplus"],
  ["caterer_surplus", "Caterer surplus"],
  ["hotel_surplus", "Hotel surplus"],
  ["event_leftovers", "Event or celebration leftovers"],
  ["household_extra", "Extra food from a household"],
  ["grocery_surplus", "Grocery store surplus"],
  ["fresh_produce", "Fresh fruits and vegetables"],
  ["bakery_surplus", "Bakery surplus"],
  ["packaged_food", "Packaged food"],
  ["other", "Other"],
];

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

function makeLocationDraft(
  location: DonationLocation | null,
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

function toggleItem(current: string[], value: string) {
  return current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
}

export default function FoodDonationForm({
  initialData,
}: {
  initialData: DonationFormInitialData;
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

  const [donationType, setDonationType] =
    useState("restaurant_surplus");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [foodCategory, setFoodCategory] =
    useState("prepared_meals");
  const [quantityTotal, setQuantityTotal] = useState("");
  const [quantityUnit, setQuantityUnit] = useState("portion");
  const [estimatedServings, setEstimatedServings] = useState("");

  const [preparedAt, setPreparedAt] = useState("");
  const [bestBeforeAt, setBestBeforeAt] = useState("");
  const [pickupStartsAt, setPickupStartsAt] = useState("");
  const [pickupDeadlineAt, setPickupDeadlineAt] = useState("");

  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [allergenTags, setAllergenTags] = useState<string[]>([]);

  const [requiresTemperatureControl, setRequiresTemperatureControl] =
    useState(false);
  const [storageInstructions, setStorageInstructions] =
    useState("");
  const [packagingNotes, setPackagingNotes] = useState("");

  const [foodSafetyConfirmed, setFoodSafetyConfirmed] =
    useState(false);

  const [photos, setPhotos] = useState<File[]>([]);
  const photoPreviews = useMemo(
    () =>
      photos.map((file) => ({
        name: file.name,
        url: URL.createObjectURL(file),
      })),
    [photos],
  );

  useEffect(() => {
    return () => {
      photoPreviews.forEach((preview) =>
        URL.revokeObjectURL(preview.url),
      );
    };
  }, [photoPreviews]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [createdDonationId, setCreatedDonationId] = useState("");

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

 function changeDonorOrganization(organizationId: string) {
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

function handlePhotoChange(
  event: ChangeEvent<HTMLInputElement>,
) {
  const selectedFiles = Array.from(event.target.files ?? []);

  const validImages = selectedFiles.filter(
    (file) =>
      ["image/jpeg", "image/png", "image/webp"].includes(file.type),
  );

  const totalSize = validImages.reduce(
    (total, file) => total + file.size,
    0,
  );

  if (validImages.length !== selectedFiles.length) {
    setError("Only JPG, PNG and WebP photographs are accepted.");
  } else if (validImages.length > 3) {
    setError("You can upload a maximum of 3 photos.");
  } else if (totalSize > 4 * 1024 * 1024) {
    setError("All photos combined must be 4 MB or smaller.");
  } else {
    setError("");
    setPhotos(validImages);
  }

  event.target.value = "";
}
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (submitting) return;

    if (photos.length === 0) {
      setError("Please upload at least one photograph of the food.");
      return;
    }

    if (quantityTotal.trim() === "" || Number(quantityTotal) <= 0) {
      setError("Enter a quantity greater than zero.");
      return;
    }

    if (!pickupDeadlineAt) {
      setError("Select the latest pickup date and time.");
      return;
    }

    const now = Date.now();
    const pickupDeadline = new Date(pickupDeadlineAt);

    if (pickupDeadline.getTime() <= now) {
      setError("The pickup deadline must be in the future.");
      return;
    }

    const pickupStart = pickupStartsAt
      ? new Date(pickupStartsAt)
      : null;

    if (
      pickupStart &&
      pickupStart.getTime() > pickupDeadline.getTime()
    ) {
      setError("Pickup must start before the pickup deadline.");
      return;
    }

    const prepared = preparedAt ? new Date(preparedAt) : null;
    const bestBefore = bestBeforeAt
      ? new Date(bestBeforeAt)
      : null;

    if (
      prepared &&
      bestBefore &&
      bestBefore.getTime() < prepared.getTime()
    ) {
      setError("Best-before time cannot be earlier than preparation time.");
      return;
    }

    if (
      bestBefore &&
      pickupDeadline.getTime() > bestBefore.getTime()
    ) {
      setError("The pickup deadline cannot be after the best-before time.");
      return;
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

    if (!foodSafetyConfirmed) {
      setError("Please confirm the food safety declaration.");
      return;
    }

    const payload = {
      donorOrganizationId: selectedOrganizationId || null,
      donationType,
      title: title.trim(),
      description: description.trim(),
      foodCategory,
      quantityTotal,
      quantityUnit,
      estimatedServings: estimatedServings || null,
      preparedAt: prepared?.toISOString() ?? null,
      bestBeforeAt: bestBefore?.toISOString() ?? null,
      pickupStartsAt: pickupStart?.toISOString() ?? null,
      pickupDeadlineAt: pickupDeadline.toISOString(),
      dietaryTags,
      allergenTags,
      requiresTemperatureControl,
      storageInstructions: storageInstructions.trim(),
      packagingNotes: packagingNotes.trim(),
      foodSafetyConfirmed: true,
      savedLocationId: locationDirty
        ? null
        : savedLocationId,
      location,
    };

    const formData = new FormData();
    formData.append("data", JSON.stringify(payload));

    photos.forEach((photo) => {
      formData.append("photos", photo);
    });

    setSubmitting(true);

    try {
      const response = await fetch("/api/donations", {
        method: "POST",
        body: formData,
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setError(
          result?.error ??
            "We couldn't publish this donation. Please try again.",
        );
        return;
      }

      setCreatedDonationId(result.donation.id);
    } catch {
      setError(
        "A network error occurred. Please check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (createdDonationId) {
    return (
      <div className="mx-auto max-w-3xl pb-12">
        <div className="rounded-3xl border border-[#dfe9d9] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-[#edf4e9] text-3xl text-[#426b4c]">
            ✓
          </div>

          <h1 className="mt-5 text-2xl font-bold text-[#284b34]">
            Donation published!
          </h1>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[#788579]">
            Your food donation has been published with its photographs
            and pickup details.
          </p>

          <div className="mx-auto mt-5 max-w-md rounded-xl bg-[#f7f9f4] p-4 text-left">
            <p className="text-xs font-medium uppercase tracking-wide text-[#879481]">
              Donation reference
            </p>
            <p className="mt-1 break-all font-mono text-sm text-[#315c3d]">
              {createdDonationId}
            </p>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button
              type="button"
              onClick={() => setCreatedDonationId("")}
              className="rounded-xl bg-[#315c3d] px-5 text-white hover:bg-[#254b30]"
            >
              Create another donation
            </Button>

            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-[#dce5d8] px-4 text-sm font-medium text-[#426b4c] hover:bg-[#f2f6ee]"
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
          className="text-xs font-medium text-[#7b8a78] hover:text-[#315c3d]"
        >
          ← Back to dashboard
        </Link>

        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d18a42]">
            NourishNetet · Donor
          </p>

          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#284b34]">
            Share a food donation
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#788579]">
            List surplus or extra food so nearby recipients can
            request it before its collection deadline.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="01"
            title="Donating as"
            description="Choose your personal account or an organization you represent."
          />

          <Field label="Donor account">
            <select
              value={selectedOrganizationId}
              onChange={(event) =>
                changeDonorOrganization(event.target.value)
              }
              className={inputClass}
            >
              <option value="">
                My individual account · {initialData.displayName}
              </option>

              {initialData.organizations.map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name}
                </option>
              ))}
            </select>
          </Field>
        </section>

        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="02"
            title="Food details"
            description="Tell recipients what food is available."
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Donation type">
              <select
                value={donationType}
                onChange={(event) => setDonationType(event.target.value)}
                className={inputClass}
              >
                {DONATION_TYPES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Food category">
              <select
                value={foodCategory}
                onChange={(event) => setFoodCategory(event.target.value)}
                className={inputClass}
              >
                {FOOD_CATEGORIES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>

            <div className="sm:col-span-2">
              <Field label="Donation title">
                <Input
                  required
                  maxLength={120}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. 40 freshly prepared vegetarian meal boxes"
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="sm:col-span-2">
              <Field label="Food description">
                <textarea
                  maxLength={2000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Describe the food, ingredients, condition and anything recipients should know..."
                  className={textareaClass}
                />
              </Field>
            </div>

            <Field label="Total quantity">
              <Input
                required
                type="number"
                min="0.001"
                step="0.001"
                value={quantityTotal}
                onChange={(event) =>
                  setQuantityTotal(event.target.value)
                }
                placeholder="e.g. 40"
                className={inputClass}
              />
            </Field>

            <Field label="Quantity unit">
              <select
                value={quantityUnit}
                onChange={(event) => setQuantityUnit(event.target.value)}
                className={inputClass}
              >
                {QUANTITY_UNITS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>

            <div className="sm:col-span-2">
              <Field
                label="Estimated servings"
                hint="Optional, but very useful when recipients compare donations."
              >
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={estimatedServings}
                  onChange={(event) =>
                    setEstimatedServings(event.target.value)
                  }
                  placeholder="e.g. 40"
                  className={inputClass}
                />
              </Field>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="03"
            title="Food photographs"
            description="At least one actual photograph of the food is mandatory before publishing."
          />

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#cbdac7] bg-[#f8faf6] px-5 py-8 text-center transition hover:border-[#719274] hover:bg-[#f2f6ee]">
            <span className="text-3xl text-[#719274]">＋</span>
            <span className="mt-3 text-sm font-semibold text-[#315c3d]">
              Choose food photographs
            </span>
        <span className="mt-1 text-xs text-[#899487]">
  JPG, PNG or WebP · Up to 3 photos · 4 MB combined
</span>

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handlePhotoChange}
              className="sr-only"
            />
          </label>

          {photoPreviews.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
              {photoPreviews.map((photo, index) => (
                <div
                  key={`${photo.name}-${index}`}
                  className="overflow-hidden rounded-xl border border-[#e5eadf] bg-white"
                >
                  <img
                    src={photo.url}
                    alt={`Selected food photograph ${index + 1}`}
                    className="h-28 w-full object-cover"
                  />
                  <p className="truncate px-2 py-2 text-[11px] text-[#697968]">
                    {photo.name}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setPhotos((current) =>
                        current.filter((_, photoIndex) => photoIndex !== index),
                      )
                    }
                    className="w-full border-t border-[#edf0e9] py-2 text-xs font-medium text-[#a34c3d] hover:bg-[#fff5f2]"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

          <p className="mt-3 text-xs leading-5 text-[#899487]">
            Please photograph the actual food being offered. Avoid
            stock photographs or images of unrelated food.
          </p>
        </section>

        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="04"
            title="Preparation and freshness"
            description="Accurate times help recipients judge whether they can safely collect the food."
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Prepared date and time">
              <Input
                type="datetime-local"
                value={preparedAt}
                onChange={(event) => setPreparedAt(event.target.value)}
                className={inputClass}
              />
            </Field>

            <Field label="Best-before date and time">
              <Input
                type="datetime-local"
                min={preparedAt || undefined}
                value={bestBeforeAt}
                onChange={(event) => setBestBeforeAt(event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </section>

        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="05"
            title="Pickup availability"
            description="Tell recipients when the food can be collected."
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Pickup available from">
              <Input
                type="datetime-local"
                value={pickupStartsAt}
                onChange={(event) =>
                  setPickupStartsAt(event.target.value)
                }
                className={inputClass}
              />
            </Field>

            <Field label="Pickup deadline">
              <Input
                required
                type="datetime-local"
                value={pickupDeadlineAt}
                onChange={(event) =>
                  setPickupDeadlineAt(event.target.value)
                }
                className={inputClass}
              />
            </Field>
          </div>

          <p className="mt-3 rounded-xl bg-[#fff8ed] px-4 py-3 text-xs leading-5 text-[#987143]">
            The pickup deadline cannot be later than the food's
            best-before time.
          </p>
        </section>

        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="06"
            title="Dietary and storage information"
            description="Help recipients understand ingredients, allergens and handling requirements."
          />

          <h3 className="mb-3 text-sm font-semibold text-[#405343]">
            Dietary information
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

          <div className="mt-6 border-t border-[#edf0e9] pt-5">
            <h3 className="mb-3 text-sm font-semibold text-[#405343]">
              Known allergens present
            </h3>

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
          </div>

          <div className="mt-6 space-y-4 border-t border-[#edf0e9] pt-5">
            <label className="flex items-start gap-3 text-sm text-[#526451]">
              <input
                type="checkbox"
                checked={requiresTemperatureControl}
                onChange={(event) =>
                  setRequiresTemperatureControl(event.target.checked)
                }
                className="mt-1 size-4 accent-[#315c3d]"
              />
              <span>
                <strong>Temperature control required</strong>
                <span className="mt-1 block text-xs leading-5 text-[#899487]">
                  The food must remain refrigerated, frozen or
                  otherwise temperature-controlled.
                </span>
              </span>
            </label>

            <Field label="Storage instructions">
              <textarea
                value={storageInstructions}
                onChange={(event) =>
                  setStorageInstructions(event.target.value)
                }
                placeholder="e.g. Keep refrigerated at all times..."
                className={textareaClass}
              />
            </Field>

            <Field label="Packaging notes">
              <textarea
                value={packagingNotes}
                onChange={(event) =>
                  setPackagingNotes(event.target.value)
                }
                placeholder="e.g. Packed in sealed individual containers..."
                className={textareaClass}
              />
            </Field>
          </div>
        </section>

        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="07"
            title="Pickup location"
            description="Your saved donor address is loaded automatically. You can use GPS or move the map pin."
          />

          <div className="mb-5 rounded-xl border border-[#dfe9d9] bg-[#f6f9f2] px-4 py-3">
            <p className="text-xs leading-5 text-[#58705a]">
              Editing this pickup address affects this donation only.
              Your saved profile address will not be overwritten.
            </p>
          </div>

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

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Address line 1">
                <Input
                  required
                  value={location.addressLine1}
                  onChange={(event) =>
                    updateLocation("addressLine1", event.target.value)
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

            <Field label="Pickup contact person">
              <Input
                value={location.contactName}
                onChange={(event) =>
                  updateLocation("contactName", event.target.value)
                }
                placeholder="Contact person"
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
              <Field label="Pickup instructions">
                <textarea
                  value={location.deliveryInstructions}
                  onChange={(event) =>
                    updateLocation(
                      "deliveryInstructions",
                      event.target.value,
                    )
                  }
                  placeholder="Gate number, collection point, arrival instructions..."
                  className={textareaClass}
                />
              </Field>
            </div>

            <div className="sm:col-span-2">
              <Field label="Map pin">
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

        <section className="rounded-2xl border border-[#e5eadf] bg-white p-5 shadow-sm sm:p-7">
          <SectionHeading
            number="08"
            title="Food safety confirmation"
            description="Please confirm the food is safe and accurately described."
          />

          <label className="flex items-start gap-3 rounded-xl border border-[#e5eadf] bg-[#f8faf6] p-4 text-sm leading-6 text-[#526451]">
            <input
              required
              type="checkbox"
              checked={foodSafetyConfirmed}
              onChange={(event) =>
                setFoodSafetyConfirmed(event.target.checked)
              }
              className="mt-1 size-4 accent-[#315c3d]"
            />

            <span>
              I confirm that the food is safe to donate, the
              preparation and best-before details are accurate,
              and known allergens and storage requirements have
              been disclosed to the best of my knowledge.
            </span>
          </label>
        </section>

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
              Ready to share this food?
            </p>
            <p className="mt-1 text-xs leading-5 text-[#829080]">
              A food photograph and food-safety confirmation are
              required to publish.
            </p>
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="h-12 rounded-xl bg-[#315c3d] px-7 font-semibold text-white hover:bg-[#254b30] disabled:opacity-60"
          >
            {submitting ? "Publishing donation..." : "Publish donation"}
          </Button>
        </div>
      </form>
    </div>
  );
}
