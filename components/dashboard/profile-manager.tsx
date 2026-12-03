
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useUser } from "@clerk/nextjs";
import {
  Mail,
  Phone,
  Save,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  Building2,
  MapPin,
  User,
  LocateFixed,
} from "lucide-react";

import CurrentLocationButton from "@/components/maps/current-location-button";

import LocationPicker from "@/components/maps/location-picker";

type LocationForm = {
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  district: string;
  state: string;
  postalCode: string;
  deliveryInstructions: string;
  latitude: number | null;
  longitude: number | null;
};

type OrganizationForm = {
  name: string;
  organizationType: string;
  contactPhone: string;
  contactEmail: string;
  websiteUrl: string;
  description: string;
  location: LocationForm;
  id?: string;
  verificationStatus?: string;
  canDonate?: boolean;
  canReceive?: boolean;
};

type ProfileApiData = {
  id: string;
  role: "food_donor" | "food_recipient" | "volunteer" | "admin";
  profileType: "individual" | "organization";
  profileCategory: string | null;
  bio: string | null;
  phone: string | null;
  defaultLocation: LocationForm | null;
  organization: OrganizationForm | null;
  canEditOrganization: boolean;
  organizationMembershipRole: string | null;
};

const emptyLocation: LocationForm = {
  addressLine1: "",
  addressLine2: "",
  landmark: "",
  city: "",
  district: "",
  state: "",
  postalCode: "",
  deliveryInstructions: "",
  latitude: null,
  longitude: null,
};

const emptyOrganization: OrganizationForm = {
  name: "",
  organizationType: "",
  contactPhone: "",
  contactEmail: "",
  websiteUrl: "",
  description: "",
  location: { ...emptyLocation },
};

// Individual donor categories
const donorCategoryOptions = [
  ["household_donor", "Household donor"],
  ["home_cook", "Home cook"],
  ["individual_donor", "Individual food donor"],
  ["community_donor", "Community donor"],
] as const;

// Individual recipient categories
const recipientCategoryOptions = [
  ["individual_family", "Individual / family"],
  ["community_helper", "Community helper"],
  ["local_food_coordinator", "Local food coordinator"],
] as const;

// Organization categories for donors
const donorOrganizationOptions = [
  ["restaurant", "Restaurant"],
  ["hotel", "Hotel"],
  ["hostel", "Hostel / mess"],
  ["grocery_store", "Grocery store"],
  ["caterer", "Caterer"],
  ["event_organizer", "Event organizer"],
  ["other", "Other"],
] as const;

// Organization categories for recipients
const recipientOrganizationOptions = [
  ["ngo", "NGO"],
  ["ingo", "INGO"],
  ["shelter", "Shelter"],
  ["orphanage", "Orphanage"],
  ["community_kitchen", "Community kitchen"],
  ["community_group", "Community group"],
  ["school", "School"],
  ["college", "College"],
  ["government_program", "Government programme / scheme"],
  ["other", "Other"],
] as const;

const inputClass =
  "h-11 w-full rounded-xl border border-[#e2e9de] bg-[#fafbf8] px-3 text-sm text-[#284b34] outline-none transition placeholder:text-[#adb7aa] focus:border-[#7c9b7c] focus:ring-2 focus:ring-[#e8f0e6] disabled:cursor-not-allowed disabled:opacity-60";

const labelClass =
  "mb-1.5 block text-[11px] font-bold text-[#55715a]";

function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
}) {
  return (
    <label className="block min-w-0">
      <span className={labelClass}>{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={inputClass}
      />
    </label>
  );
}


function AddressEditor({
  value,
  onChange,
  title,
  disabled = false,
}: {
  value: LocationForm;
  onChange: (value: LocationForm) => void;
  title: string;
  disabled?: boolean;
}) {
  function update<K extends keyof LocationForm>(
    key: K,
    nextValue: LocationForm[K],
  ) {
    onChange({
      ...value,
      [key]: nextValue,
    });
  }

  function handleCurrentLocation(
    coordinates: { latitude: number; longitude: number },
    address: {
      landmark: string;
      city: string;
      district: string;
      state: string;
      postalCode: string;
    } | null,
  ) {
    onChange({
      ...value,

      // GPS coordinates update the map pin.
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,

      // Fill locality details when the lookup provides them.
      landmark: address?.landmark || value.landmark,
      city: address?.city || value.city,
      district: address?.district || value.district,
      state: address?.state || value.state,
      postalCode: address?.postalCode || value.postalCode,

      // Intentionally preserve these user-entered fields.
      addressLine1: value.addressLine1,
      addressLine2: value.addressLine2,
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MapPin size={16} className="text-[#426b4c]" />
          <h3 className="text-sm font-bold text-[#35533b]">
            {title}
          </h3>
        </div>

        {!disabled && (
          <CurrentLocationButton
            onLocation={handleCurrentLocation}
          />
        )}
      </div>

      {!disabled && (
        <p className="text-[10px] leading-5 text-[#899589]">
          Use your current location to place the map pin and fill
          available locality details. Address lines remain under
          your control and can be entered manually.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField
            label="Address line 1"
            value={value.addressLine1}
            onChange={(v) => update("addressLine1", v)}
            placeholder="Building, street or area"
            disabled={disabled}
          />
        </div>

        <TextField
          label="Address line 2"
          value={value.addressLine2}
          onChange={(v) => update("addressLine2", v)}
          placeholder="Apartment, floor, etc."
          disabled={disabled}
        />

        <TextField
          label="Landmark"
          value={value.landmark}
          onChange={(v) => update("landmark", v)}
          placeholder="Near a known place"
          disabled={disabled}
        />

        <TextField
          label="City"
          value={value.city}
          onChange={(v) => update("city", v)}
          placeholder="City"
          disabled={disabled}
        />

        <TextField
          label="District"
          value={value.district}
          onChange={(v) => update("district", v)}
          placeholder="District"
          disabled={disabled}
        />

        <TextField
          label="State"
          value={value.state}
          onChange={(v) => update("state", v)}
          placeholder="State"
          disabled={disabled}
        />

        <TextField
          label="PIN code"
          value={value.postalCode}
          onChange={(v) => update("postalCode", v)}
          placeholder="Postal code"
          disabled={disabled}
        />

        <div className="sm:col-span-2">
          <label className="mb-2 block text-[11px] font-bold text-[#55715a]">
            Pin the exact location on the map
          </label>

          {disabled ? (
            <div className="rounded-xl bg-[#f5f7f1] p-3 text-xs text-[#82917e]">
              Map location is managed by your organization's
              authorized members.
            </div>
          ) : (
            <LocationPicker
              value={{
                latitude: value.latitude,
                longitude: value.longitude,
              }}
              onChange={(coordinate) =>
                onChange({
                  ...value,
                  latitude: coordinate.latitude,
                  longitude: coordinate.longitude,
                })
              }
            />
          )}
        </div>

        <div className="sm:col-span-2">
          <label className="block">
            <span className={labelClass}>
              Default pickup / drop-off instructions
            </span>
            <textarea
              rows={2}
              value={value.deliveryInstructions}
              onChange={(event) =>
                update("deliveryInstructions", event.target.value)
              }
              disabled={disabled}
              placeholder="Example: Use the back gate, ask for reception, call on arrival."
              className="w-full resize-y rounded-xl border border-[#e2e9de] bg-[#fafbf8] p-3 text-sm text-[#284b34] outline-none focus:border-[#7c9b7c] disabled:opacity-60"
            />
          </label>

          <p className="mt-1 text-[10px] text-[#929d90]">
            These instructions can be pre-filled when you create a
            donation or food request.
          </p>
        </div>
      </div>

      <p className="text-[10px] text-[#929d90]">
        Address lookup © OpenStreetMap contributors.
      </p>
    </div>
  );
}


export default function ProfileManager() {
  const { isLoaded, isSignedIn, user } = useUser();

  const [profile, setProfile] = useState<ProfileApiData | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");

  const [profileType, setProfileType] = useState<
    "individual" | "organization"
  >("individual");

  const [profileCategory, setProfileCategory] = useState("");
  const [bio, setBio] = useState("");

  const [defaultLocation, setDefaultLocation] =
    useState<LocationForm>({ ...emptyLocation });

  const [organization, setOrganization] =
    useState<OrganizationForm>({
      ...emptyOrganization,
      location: { ...emptyLocation },
    });

  const [loading, setLoading] = useState(true);
  const [savingName, setSavingName] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isVolunteer = profile?.role === "volunteer";

  const canChooseProfileType =
    profile?.role === "food_donor" ||
    profile?.role === "food_recipient";

  const canEditOrganization =
    profile?.canEditOrganization !== false;

  const canEditOrganizationDetails =
    profileType === "organization" && canEditOrganization;

  const individualCategoryOptions =
    profile?.role === "food_donor"
      ? donorCategoryOptions
      : profile?.role === "food_recipient"
        ? recipientCategoryOptions
        : [];

  const organizationTypeOptions =
    profile?.role === "food_donor"
      ? donorOrganizationOptions
      : recipientOrganizationOptions;

  function applyProfile(data: ProfileApiData) {
    setProfile(data);
    setPhone(data.phone ?? "");
    setProfileCategory(data.profileCategory ?? "");
    setBio(data.bio ?? "");

    setProfileType(
      data.role === "volunteer"
        ? "individual"
        : data.profileType,
    );

    setDefaultLocation({
      ...emptyLocation,
      ...(data.defaultLocation ?? {}),
    });

    if (data.organization) {
      setOrganization({
        ...emptyOrganization,
        ...data.organization,
        location: {
          ...emptyLocation,
          ...(data.organization.location ?? {}),
        },
      });
    } else {
      setOrganization({
        ...emptyOrganization,
        location: { ...emptyLocation },
      });
    }
  }

  useEffect(() => {
    if (!user) return;

    setFirstName(user.firstName ?? "");
    setLastName(user.lastName ?? "");
  }, [user?.id, user?.firstName, user?.lastName]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      try {
        const response = await fetch("/api/profile", {
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.profile) {
          throw new Error(
            result.error ?? "Unable to load your profile.",
          );
        }

        if (!controller.signal.aborted) {
          applyProfile(result.profile as ProfileApiData);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your profile.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    if (isLoaded && isSignedIn) {
      loadProfile();
    } else if (isLoaded) {
      setLoading(false);
    }

    return () => controller.abort();
  }, [isLoaded, isSignedIn, user?.id]);

  async function refreshNourishNetetetProfile() {
    const response = await fetch("/api/profile", {
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok || !result.profile) {
      throw new Error(
        result.error ?? "Unable to refresh your profile.",
      );
    }

    applyProfile(result.profile as ProfileApiData);
  }

  async function saveIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!user) return;

    setError("");
    setSuccess("");
    setSavingName(true);

    try {
      await user.update({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });

      await user.reload();

      setSuccess("Your name has been updated in Clerk.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update your name.",
      );
    } finally {
      setSavingName(false);
    }
  }

  async function uploadPhoto(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];

    if (!file || !user) return;

    setError("");
    setSuccess("");

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setError("Use a JPG, PNG or WebP image.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Your profile picture must be smaller than 5 MB.");
      event.target.value = "";
      return;
    }

    setUploadingPhoto(true);

    try {
      await user.setProfileImage({ file });
      await user.reload();

      setSuccess("Your profile picture has been updated.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to upload your profile picture.",
      );
    } finally {
      setUploadingPhoto(false);
      event.target.value = "";
    }
  }

  async function saveNourishNetetetProfile(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setError("");
    setSuccess("");
    setSavingProfile(true);

    try {
      const payload: Record<string, unknown> = {
        phone,
        profileType: isVolunteer ? "individual" : profileType,
        profileCategory:
          profileType === "individual"
            ? profileCategory || null
            : null,
        bio:
          profileType === "individual"
            ? bio.trim() || null
            : null,
        defaultLocation,
      };

      if (
        profileType === "organization" &&
        canChooseProfileType &&
        canEditOrganization
      ) {
        payload.organization = organization;
      }

      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ?? "Unable to save your profile.",
        );
      }

      await refreshNourishNetetetProfile();

      setSuccess(
        "Your NourishNetetet profile, address and organization details have been saved.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save your profile.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  if (!isLoaded || loading) {
    return (
      <div className="flex min-h-[280px] items-center justify-center rounded-[23px] border border-[#e6ebdf] bg-white">
        <LoaderCircle
          size={25}
          className="animate-spin text-[#426b4c]"
        />
      </div>
    );
  }

  if (!isSignedIn || !user || !profile) {
    return (
      <div className="rounded-[23px] border border-[#e6ebdf] bg-white p-6">
        <p className="text-sm font-semibold text-[#35533b]">
          Profile unavailable
        </p>
        <p className="mt-2 text-xs text-[#899589]">
          {error || "Please sign in and try again."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">

      {/* PERSONAL IDENTITY */}
      <section className="rounded-[23px] border border-[#e6ebdf] bg-[#f0efe4] p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="relative h-24 w-24 shrink-0">
            <img
              src={user.imageUrl}
              alt="Your profile"
              className="h-24 w-24 rounded-2xl border-4 border-white object-cover shadow-sm"
            />

            {uploadingPhoto && (
              <div className="absolute inset-0 grid place-items-center rounded-2xl bg-black/40 text-white">
                <LoaderCircle className="animate-spin" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
              PERSONAL PROFILE
            </p>

            <h2 className="mt-1 truncate font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#284b34]">
              {user.fullName || "NourishNetetet member"}
            </h2>

            <p className="mt-1 truncate text-xs text-[#82917e]">
              {user.primaryEmailAddress?.emailAddress}
            </p>

            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={uploadPhoto}
              className="mt-3 block w-full max-w-[240px] text-[10px] text-[#718170] file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-[10px] file:font-bold file:text-[#426b4c]"
            />

            <p className="mt-1 text-[9px] text-[#929d90]">
              JPG, PNG or WebP · Maximum 5 MB
            </p>
          </div>
        </div>
      </section>

      {/* PERSONAL NAME */}
      <section className="rounded-[23px] border border-[#e6ebdf] bg-white p-6">
        <div className="mb-5">
          <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
            IDENTITY
          </p>

          <h2 className="mt-1 font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#284b34]">
            Personal information
          </h2>

          <p className="mt-1 text-xs text-[#899589]">
            Your name and photo are managed by Clerk.
          </p>
        </div>

        <form onSubmit={saveIdentity} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="First name"
              value={firstName}
              onChange={setFirstName}
            />

            <TextField
              label="Last name"
              value={lastName}
              onChange={setLastName}
            />
          </div>

          <button
            type="submit"
            disabled={savingName}
            className="flex items-center gap-2 rounded-xl bg-[#315c3d] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#244a30] disabled:opacity-60"
          >
            {savingName ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            Save name
          </button>
        </form>
      </section>

      {/* EMAIL */}
      <section className="rounded-[23px] border border-[#e6ebdf] bg-white p-6">
        <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
          SIGN-IN EMAIL
        </p>

        <h2 className="mt-1 font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#284b34]">
          Email address
        </h2>

        <div className="mt-4 flex items-center gap-3 rounded-xl bg-[#f5f7f1] p-4">
          <Mail size={18} className="shrink-0 text-[#71866f]" />

          <div className="min-w-0">
            <p className="break-all text-sm font-semibold text-[#35533b]">
              {user.primaryEmailAddress?.emailAddress ??
                "No primary email"}
            </p>

            <p className="mt-1 text-[10px] text-[#899589]">
              {user.primaryEmailAddress?.verification?.status ===
              "verified"
                ? "Verified"
                : "Verification pending"}
            </p>
          </div>
        </div>

        <p className="mt-3 text-[10px] leading-5 text-[#899589]">
          Email replacement with five-minute OTP verification will be
          enabled in the next stage.
        </p>
      </section>

      {/* NourishNetetet PROFILE AND ADDRESS */}
      <form onSubmit={saveNourishNetetetProfile} className="space-y-5">

        {/* CONTACT DETAILS */}
        <section className="rounded-[23px] border border-[#e6ebdf] bg-white p-6">
          <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
            NourishNetetet CONTACT
          </p>

          <h2 className="mt-1 font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#284b34]">
            Contact number
          </h2>

          <p className="mt-1 text-xs text-[#899589]">
            Used for collection and delivery coordination.
          </p>

          <div className="mt-4">
            <label className={labelClass} htmlFor="NourishNetetet-phone">
              Mobile number
            </label>

            <div className="flex items-center gap-3 rounded-xl border border-[#e2e9de] bg-[#fafbf8] px-3 focus-within:border-[#7c9b7c]">
              <Phone size={17} className="shrink-0 text-[#82917e]" />

              <input
                id="NourishNetetet-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+91 98765 43210"
                className="h-11 w-full min-w-0 bg-transparent text-sm outline-none"
              />
            </div>

            <p className="mt-2 text-[10px] text-[#929d90]">
              This is your NourishNetetet contact number, separate from Clerk
              sign-in.
            </p>
          </div>
        </section>

        {/* PROFILE TYPE */}
        {canChooseProfileType && (
          <section className="rounded-[23px] border border-[#e6ebdf] bg-white p-6">
            <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
              ACCOUNT REPRESENTATION
            </p>

            <h2 className="mt-1 font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#284b34]">
              How are you using NourishNetetet?
            </h2>

            <p className="mt-1 text-xs text-[#899589]">
              Choose whether you participate personally or represent an
              organization.
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setProfileType("individual")}
                className={`rounded-2xl border p-4 text-left transition ${
                  profileType === "individual"
                    ? "border-[#719576] bg-[#edf3e9] ring-1 ring-[#719576]"
                    : "border-[#e6ebdf] bg-white hover:bg-[#fafbf8]"
                }`}
              >
                <User size={21} className="text-[#426b4c]" />

                <p className="mt-3 text-sm font-bold text-[#35533b]">
                  Individual
                </p>

                <p className="mt-1 text-[10px] leading-5 text-[#899589]">
                  Participate using your personal name and address.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setProfileType("organization")}
                className={`rounded-2xl border p-4 text-left transition ${
                  profileType === "organization"
                    ? "border-[#719576] bg-[#edf3e9] ring-1 ring-[#719576]"
                    : "border-[#e6ebdf] bg-white hover:bg-[#fafbf8]"
                }`}
              >
                <Building2 size={21} className="text-[#426b4c]" />

                <p className="mt-3 text-sm font-bold text-[#35533b]">
                  Organization
                </p>

                <p className="mt-1 text-[10px] leading-5 text-[#899589]">
                  Represent a restaurant, NGO, shelter or other
                  organization.
                </p>
              </button>
            </div>
          </section>
        )}

        {isVolunteer && (
          <section className="rounded-2xl border border-[#e6ebdf] bg-[#f5f7f1] p-4">
            <p className="text-xs font-bold text-[#426b4c]">
              Individual volunteer account
            </p>
            <p className="mt-1 text-[10px] leading-5 text-[#899589]">
              Volunteer accounts remain individual. Your service area
              and availability can be managed separately.
            </p>
          </section>
        )}

        {/* INDIVIDUAL CATEGORY AND DESCRIPTION */}
        {profileType === "individual" && (
          <section className="space-y-4 rounded-[23px] border border-[#e6ebdf] bg-white p-6">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
                INDIVIDUAL PROFILE
              </p>

              <h2 className="mt-1 font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#284b34]">
                A little about you
              </h2>

              <p className="mt-1 text-xs leading-5 text-[#899589]">
                Help the NourishNetetet community understand how you
                participate.
              </p>
            </div>

            {canChooseProfileType && (
              <label className="block">
                <span className={labelClass}>
                  {profile.role === "food_donor"
                    ? "Donor category"
                    : "Recipient category"}
                </span>

                <select
                  value={profileCategory}
                  onChange={(event) =>
                    setProfileCategory(event.target.value)
                  }
                  className={inputClass}
                >
                  <option value="">Select your category</option>

                  {individualCategoryOptions.map(
                    ([value, label]) => (
                      <option value={value} key={value}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </label>
            )}

            <label className="block">
              <span className={labelClass}>
                About you (optional)
              </span>

              <textarea
                rows={4}
                maxLength={500}
                value={bio}
                onChange={(event) => setBio(event.target.value)}
                placeholder={
                  profile.role === "food_donor"
                    ? "Tell the community a little about the food you share or your contribution."
                    : profile.role === "food_recipient"
                      ? "Tell the community a little about your needs or the people you support."
                      : "Tell the community a little about yourself."
                }
                className="w-full resize-y rounded-xl border border-[#e2e9de] bg-[#fafbf8] p-3 text-sm text-[#284b34] outline-none focus:border-[#7c9b7c]"
              />

              <span className="mt-1 block text-right text-[10px] text-[#929d90]">
                {bio.length}/500 characters
              </span>
            </label>
          </section>
        )}

        {/* PERSONAL DEFAULT ADDRESS */}
        <section className="rounded-[23px] border border-[#e6ebdf] bg-white p-6">
          <p className="mb-4 text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
            PERSONAL LOCATION
          </p>

          <AddressEditor
            title={
              profile.role === "food_donor"
                ? "Default pickup address"
                : profile.role === "food_recipient"
                  ? "Default delivery address"
                  : "Your default address"
            }
            value={defaultLocation}
            onChange={setDefaultLocation}
          />
        </section>

        {/* ORGANIZATION DETAILS */}
        {profileType === "organization" && canChooseProfileType && (
          <section className="space-y-5 rounded-[23px] border border-[#e6ebdf] bg-[#f0efe4] p-6">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
                ORGANIZATION PROFILE
              </p>

              <h2 className="mt-1 font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#284b34]">
                Organization details
              </h2>

              <p className="mt-1 text-xs leading-5 text-[#899589]">
                These details will be used when you publish donations
                or food requirements on behalf of your organization.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Organization name"
                value={organization.name}
                onChange={(value) =>
                  setOrganization((current) => ({
                    ...current,
                    name: value,
                  }))
                }
                placeholder="Organization or business name"
                disabled={!canEditOrganizationDetails}
              />

              <label className="block min-w-0">
                <span className={labelClass}>
                  {profile.role === "food_donor"
                    ? "Donor organization type"
                    : "Recipient organization type"}
                </span>

                <select
                  value={organization.organizationType}
                  onChange={(event) =>
                    setOrganization((current) => ({
                      ...current,
                      organizationType: event.target.value,
                    }))
                  }
                  disabled={!canEditOrganizationDetails}
                  className={inputClass}
                >
                  <option value="">Select organization type</option>

                  {organizationTypeOptions.map(
                    ([value, label]) => (
                      <option value={value} key={value}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </label>

              <TextField
                label="Organization contact number"
                value={organization.contactPhone}
                onChange={(value) =>
                  setOrganization((current) => ({
                    ...current,
                    contactPhone: value,
                  }))
                }
                placeholder="+91 98765 43210"
                disabled={!canEditOrganizationDetails}
              />

              <TextField
                label="Organization email (optional)"
                value={organization.contactEmail}
                onChange={(value) =>
                  setOrganization((current) => ({
                    ...current,
                    contactEmail: value,
                  }))
                }
                placeholder="contact@example.org"
                type="email"
                disabled={!canEditOrganizationDetails}
              />

              <div className="sm:col-span-2">
                <TextField
                  label="Website (optional)"
                  value={organization.websiteUrl}
                  onChange={(value) =>
                    setOrganization((current) => ({
                      ...current,
                      websiteUrl: value,
                    }))
                  }
                  placeholder="https://example.org"
                  disabled={!canEditOrganizationDetails}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block">
                  <span className={labelClass}>
                    About the organization (optional)
                  </span>

                  <textarea
                    rows={3}
                    maxLength={700}
                    value={organization.description}
                    onChange={(event) =>
                      setOrganization((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    disabled={!canEditOrganizationDetails}
                    placeholder="Tell the NourishNetetet community briefly about your organization."
                    className="w-full resize-y rounded-xl border border-[#e2e9de] bg-[#fafbf8] p-3 text-sm text-[#284b34] outline-none focus:border-[#7c9b7c] disabled:opacity-60"
                  />
                </label>
              </div>
            </div>

            <AddressEditor
              title="Organization address"
              value={organization.location}
              disabled={!canEditOrganizationDetails}
              onChange={(location) =>
                setOrganization((current) => ({
                  ...current,
                  location,
                }))
              }
            />

            {profile.organization && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[#dce1d4] pt-4">
                <span className="rounded-full bg-white px-3 py-1.5 text-[9px] font-bold capitalize text-[#55715a]">
                  {profile.organization.verificationStatus ??
                    "unverified"}
                </span>

                <span className="text-[10px] text-[#899589]">
                  Basic organization profile · Document verification
                  comes later.
                </span>
              </div>
            )}

            {!canEditOrganizationDetails && (
              <p className="rounded-xl bg-white p-3 text-[10px] leading-5 text-[#82917e]">
                You are an organization member. Only an owner, admin
                or manager can change organization details.
              </p>
            )}
          </section>
        )}

        {/* FEEDBACK */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 p-4 text-xs text-red-700"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-[#dcebd9] bg-[#f1f7ef] p-4 text-xs font-semibold text-[#426b4c]"
          >
            <CheckCircle2 size={16} className="shrink-0" />
            {success}
          </div>
        )}

        <button
          type="submit"
          disabled={savingProfile}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#315c3d] px-5 py-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#244a30] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {savingProfile ? (
            <>
              <LoaderCircle size={17} className="animate-spin" />
              Saving profile...
            </>
          ) : (
            <>
              <Save size={17} />
              Save profile and location
            </>
          )}
        </button>
      </form>
    </div>
  );
}
