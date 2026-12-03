
export type CommunityRequestItem = {
  id: string;
  organizationName: string | null;
  requesterName: string;
  title: string;
  description: string | null;
  requestPurpose: string;
  eventName: string | null;
  eventDate: string | null;
  foodCategory: string | null;
  quantityRemaining: string;
  quantityUnit: string;
  peopleToFeed: number | null;
  dietaryTags: string[];
  allergenTags: string[];
  urgency: string;
  neededBy: string;
  notes: string | null;
  city: string;
  district: string | null;
  state: string;
  landmark: string | null;
  distanceKm: number | null;
};

export type DonorDonationOption = {
  id: string;
  title: string;
  quantityAvailable: string;
  quantityUnit: string;
  foodCategory: string;
  pickupDeadlineAt: string;
};
