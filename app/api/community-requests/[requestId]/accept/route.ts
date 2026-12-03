
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  and,
  desc,
  eq,
  isNotNull,
  isNull,
} from "drizzle-orm";

import { db } from "@/lib/db";

import {
  appUsers,
  organizations,
  organizationMemberships,
  foodRequests,
  foodRequestAcceptances,
  donations,
  donationAllocations,
  deliveryJobs,
  deliveryEvents,
  notifications,
} from "@/drizzle/schema";

export const runtime = "nodejs";

class AcceptError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function hasDatabaseCode(
  error: unknown,
  code: string,
  depth = 0,
): boolean {
  if (
    depth > 3 ||
    typeof error !== "object" ||
    error === null
  ) {
    return false;
  }

  const value = error as {
    code?: unknown;
    cause?: unknown;
  };

  return (
    value.code === code ||
    hasDatabaseCode(value.cause, code, depth + 1)
  );
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ requestId: string }>;
  },
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      throw new AcceptError("Please sign in first.", 401);
    }

    const { requestId } = await params;

    if (!uuidPattern.test(requestId)) {
      throw new AcceptError("Invalid request ID.", 400);
    }

    // The schedule is optional for compatibility with the
    // existing accept button. If omitted, neededBy is used
    // as the provisional scheduled pickup time.
    const rawBody = await request.json().catch(() => ({}));

    const body =
      rawBody &&
      typeof rawBody === "object" &&
      !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};

    const requestedSchedule =
      typeof body.scheduledPickupAt === "string"
        ? body.scheduledPickupAt
        : null;

    const donorMessage =
      typeof body.note === "string"
        ? body.note.trim()
        : "";

    if (donorMessage.length > 500) {
      throw new AcceptError(
        "The donor note cannot exceed 500 characters.",
      );
    }

    const [account] = await db
      .select({
        id: appUsers.id,
        role: appUsers.role,
        status: appUsers.status,
        defaultLocationId: appUsers.defaultLocationId,
      })
      .from(appUsers)
      .where(
        and(
          eq(appUsers.clerkUserId, userId),
          isNull(appUsers.deletedAt),
        ),
      )
      .limit(1);

    if (
      !account ||
      account.status !== "active" ||
      !["food_donor", "admin"].includes(account.role)
    ) {
      throw new AcceptError(
        "Only active donor accounts can accept community requests.",
        403,
      );
    }

    const result = await db.transaction(async (tx) => {
      // Lock the request to prevent concurrent donor commitments.
      const [foodRequest] = await tx
        .select({
          id: foodRequests.id,
          title: foodRequests.title,
          description: foodRequests.description,
          foodCategory: foodRequests.foodCategory,
          receiverUserId: foodRequests.receiverUserId,
          receiverOrganizationId:
            foodRequests.receiverOrganizationId,
          deliveryLocationId:
            foodRequests.deliveryLocationId,
          status: foodRequests.status,
          quantityRemaining: foodRequests.quantityRemaining,
          quantityUnit: foodRequests.quantityUnit,
          peopleToFeed: foodRequests.peopleToFeed,
          dietaryTags: foodRequests.dietaryTags,
          allergenTags: foodRequests.allergenTags,
          neededBy: foodRequests.neededBy,
        })
        .from(foodRequests)
        .where(eq(foodRequests.id, requestId))
        .for("update");

      if (!foodRequest) {
        throw new AcceptError(
          "Food request not found.",
          404,
        );
      }

      const neededByDate = new Date(foodRequest.neededBy);

      if (
        !["open", "partially_fulfilled"].includes(
          foodRequest.status,
        ) ||
        Number.isNaN(neededByDate.getTime()) ||
        neededByDate.getTime() <= Date.now()
      ) {
        throw new AcceptError(
          "This food request is no longer available.",
          409,
        );
      }

      // Reuse an earlier acceptance from this donor if it
      // exists. This also allows us to repair the acceptance
      // that was created before delivery-job creation was added.
      const [existingAcceptance] = await tx
        .select({
          id: foodRequestAcceptances.id,
          donorUserId: foodRequestAcceptances.donorUserId,
          donationId: foodRequestAcceptances.donationId,
          quantityCommitted:
            foodRequestAcceptances.quantityCommitted,
        })
        .from(foodRequestAcceptances)
        .where(
          and(
            eq(
              foodRequestAcceptances.foodRequestId,
              foodRequest.id,
            ),
            eq(
              foodRequestAcceptances.status,
              "accepted",
            ),
          ),
        )
        .limit(1)
        .for("update");

      if (
        existingAcceptance &&
        existingAcceptance.donorUserId !== account.id
      ) {
        throw new AcceptError(
          "Another donor has already accepted this request.",
          409,
        );
      }

      const quantityCommitted =
        existingAcceptance?.quantityCommitted ??
        String(foodRequest.quantityRemaining);

      const quantityNumber = Number(quantityCommitted);

      if (
        !Number.isFinite(quantityNumber) ||
        quantityNumber <= 0
      ) {
        throw new AcceptError(
          "This request has no remaining quantity to accept.",
          409,
        );
      }

      // Load an already-linked donation when repairing an
      // earlier acceptance.
      let linkedDonation:
        | {
            id: string;
            donorUserId: string;
            donorOrganizationId: string | null;
            pickupLocationId: string;
            pickupStartsAt: string | null;
          }
        | undefined;

      if (existingAcceptance?.donationId) {
        const [foundDonation] = await tx
          .select({
            id: donations.id,
            donorUserId: donations.donorUserId,
            donorOrganizationId:
              donations.donorOrganizationId,
            pickupLocationId: donations.pickupLocationId,
            pickupStartsAt: donations.pickupStartsAt,
          })
          .from(donations)
          .where(
            eq(
              donations.id,
              existingAcceptance.donationId,
            ),
          )
          .limit(1)
          .for("update");

        if (!foundDonation) {
          throw new AcceptError(
            "The donation linked to this commitment could not be found.",
            409,
          );
        }

        if (foundDonation.donorUserId !== account.id) {
          throw new AcceptError(
            "The linked donation does not belong to your account.",
            403,
          );
        }

        linkedDonation = foundDonation;
      }

      // Resolve a future pickup time. The donor UI can send
      // scheduledPickupAt; otherwise neededBy is used for now.
      const scheduleSource =
        requestedSchedule ??
        linkedDonation?.pickupStartsAt ??
        foodRequest.neededBy;

      const scheduledDate = new Date(scheduleSource);

      if (
        Number.isNaN(scheduledDate.getTime()) ||
        scheduledDate.getTime() <= Date.now()
      ) {
        throw new AcceptError(
          "Choose a future pickup date and time.",
          409,
        );
      }

      if (scheduledDate.getTime() > neededByDate.getTime()) {
        throw new AcceptError(
          "The pickup must be scheduled no later than the recipient's needed-by date.",
          409,
        );
      }

      const scheduledPickupAt =
        scheduledDate.toISOString();

      const now = new Date().toISOString();

      // Create a donation record when the accepted community
      // commitment has not yet been linked to an actual donation.
      if (!linkedDonation) {
        // Prefer the location of the donor's primary active
        // organisation that is authorised to donate.
        let donorOrganization:
          | {
              id: string;
              locationId: string | null;
            }
          | undefined;

        const [memberOrganization] = await tx
          .select({
            id: organizations.id,
            locationId: organizations.locationId,
          })
          .from(organizationMemberships)
          .innerJoin(
            organizations,
            eq(
              organizationMemberships.organizationId,
              organizations.id,
            ),
          )
          .where(
            and(
              eq(
                organizationMemberships.userId,
                account.id,
              ),
              eq(
                organizationMemberships.membershipStatus,
                "active",
              ),
              eq(organizations.canDonate, true),
              isNotNull(organizations.locationId),
            ),
          )
          .orderBy(
            desc(organizationMemberships.isPrimary),
          )
          .limit(1);

        donorOrganization = memberOrganization;

        // Also support organisation owners whose membership
        // row may not have been created.
        if (!donorOrganization) {
          const [ownedOrganization] = await tx
            .select({
              id: organizations.id,
              locationId: organizations.locationId,
            })
            .from(organizations)
            .where(
              and(
                eq(
                  organizations.createdByUserId,
                  account.id,
                ),
                eq(organizations.canDonate, true),
                isNotNull(organizations.locationId),
              ),
            )
            .limit(1);

          donorOrganization = ownedOrganization;
        }

        const pickupLocationId =
          donorOrganization?.locationId ??
          account.defaultLocationId;

        if (!pickupLocationId) {
          throw new AcceptError(
            "Add a pickup location to your donor profile or donating organisation before accepting this request.",
            409,
          );
        }

        // Create a donation representing the donor's commitment.
        // It is fully allocated to this recipient, so it won't
        // appear as generally available food to other recipients.
        const pickupDeadlineAt = new Date(
          scheduledDate.getTime() + 2 * 60 * 60 * 1000,
        ).toISOString();

        const [createdDonation] = await tx
          .insert(donations)
          .values({
            donorUserId: account.id,
            donorOrganizationId:
              donorOrganization?.id ?? null,
            pickupLocationId,
            title: foodRequest.title,
            donationType: "other",
            description:
              foodRequest.description ??
              "Food committed to fulfil a NourishNet community request.",
            foodCategory:
              foodRequest.foodCategory ?? "community_meal",
            quantityTotal: quantityCommitted,
            quantityAvailable: quantityCommitted,
            quantityUnit: foodRequest.quantityUnit,
            estimatedServings: foodRequest.peopleToFeed,
            pickupStartsAt: scheduledPickupAt,
            pickupDeadlineAt,
            dietaryTags: foodRequest.dietaryTags,
            allergenTags: foodRequest.allergenTags,
            requiresTemperatureControl: false,
            storageInstructions: null,
            packagingNotes: donorMessage || null,
            foodSafetyConfirmed: false,
            status: "fully_allocated",
            publishedAt: now,
            createdAt: now,
            updatedAt: now,
          })
          .returning({
            id: donations.id,
            donorUserId: donations.donorUserId,
            donorOrganizationId:
              donations.donorOrganizationId,
            pickupLocationId: donations.pickupLocationId,
            pickupStartsAt: donations.pickupStartsAt,
          });

        if (!createdDonation) {
          throw new Error(
            "Could not create the donation linked to this commitment.",
          );
        }

        linkedDonation = createdDonation;

        if (existingAcceptance) {
          // Repair the earlier acceptance instead of inserting
          // a second acceptance for the same request.
          await tx
            .update(foodRequestAcceptances)
            .set({
              donationId: createdDonation.id,
              donorMessage: donorMessage || undefined,
              updatedAt: now,
            })
            .where(
              eq(
                foodRequestAcceptances.id,
                existingAcceptance.id,
              ),
            );
        } else {
          const [createdAcceptance] = await tx
            .insert(foodRequestAcceptances)
            .values({
              foodRequestId: foodRequest.id,
              donorUserId: account.id,
              donationId: createdDonation.id,
              quantityCommitted,
              status: "accepted",
              donorMessage: donorMessage || null,
              acceptedAt: now,
              createdAt: now,
              updatedAt: now,
            })
            .returning({
              id: foodRequestAcceptances.id,
            });

          if (!createdAcceptance) {
            throw new Error(
              "Could not record the donor commitment.",
            );
          }
        }
      }

      if (!linkedDonation) {
        throw new Error(
          "The donation commitment could not be resolved.",
        );
      }

      // Create or reuse the accepted donation allocation.
      const [existingAllocation] = await tx
        .select({
          id: donationAllocations.id,
          status: donationAllocations.status,
        })
        .from(donationAllocations)
        .where(
          and(
            eq(
              donationAllocations.donationId,
              linkedDonation.id,
            ),
            eq(
              donationAllocations.foodRequestId,
              foodRequest.id,
            ),
          ),
        )
        .limit(1)
        .for("update");

      let allocationId: string;

      if (!existingAllocation) {
        const [createdAllocation] = await tx
          .insert(donationAllocations)
          .values({
            donationId: linkedDonation.id,
            foodRequestId: foodRequest.id,
            recipientUserId: foodRequest.receiverUserId,
            recipientOrganizationId:
              foodRequest.receiverOrganizationId,
            quantityAllocated: quantityCommitted,
            status: "accepted",
            acceptedAt: now,
            updatedAt: now,
          })
          .returning({
            id: donationAllocations.id,
          });

        if (!createdAllocation) {
          throw new Error(
            "Could not create the recipient allocation.",
          );
        }

        allocationId = createdAllocation.id;
      } else {
        if (
          ![
            "accepted",
            "ready_for_pickup",
            "in_transit",
            "delivered",
          ].includes(existingAllocation.status)
        ) {
          throw new AcceptError(
            "The linked donation allocation is no longer active.",
            409,
          );
        }

        allocationId = existingAllocation.id;
      }

      // A delivery job is unique per allocation.
      const [existingJob] = await tx
        .select({
          id: deliveryJobs.id,
          status: deliveryJobs.status,
        })
        .from(deliveryJobs)
        .where(
          eq(deliveryJobs.allocationId, allocationId),
        )
        .limit(1)
        .for("update");

      let deliveryJobId: string;

      if (existingJob) {
        if (existingJob.status === "cancelled") {
          throw new AcceptError(
            "The delivery job for this commitment was cancelled. Please create a new commitment.",
            409,
          );
        }

        deliveryJobId = existingJob.id;
      } else {
        const [job] = await tx
          .insert(deliveryJobs)
          .values({
            allocationId,
            pickupLocationId:
              linkedDonation.pickupLocationId,
            dropoffLocationId:
              foodRequest.deliveryLocationId,
            scheduledPickupAt,
            status: "awaiting_volunteer",
            createdAt: now,
            updatedAt: now,
          })
          .returning({
            id: deliveryJobs.id,
          });

        if (!job) {
          throw new Error(
            "Could not create the volunteer delivery job.",
          );
        }

        deliveryJobId = job.id;

        await tx.insert(deliveryEvents).values({
          deliveryJobId: job.id,
          actorUserId: account.id,
          eventType: "job_created",
          note:
            "Delivery opportunity created from an accepted community-request commitment.",
          locationId: linkedDonation.pickupLocationId,
          metadata: {
            source: "community_request",
            foodRequestId: foodRequest.id,
            donationId: linkedDonation.id,
            allocationId,
            recipientUserId: foodRequest.receiverUserId,
            scheduledPickupAt,
          },
          occurredAt: now,
        });
      }

      // Notify only when this is a new donor acceptance.
      if (!existingAcceptance) {
        await tx.insert(notifications).values({
          userId: foodRequest.receiverUserId,
          channel: "in_app",
          notificationType:
            "community_request_accepted",
          title: "Your food request has been accepted",
          message:
            `A donor committed to provide ${quantityCommitted} ${foodRequest.quantityUnit} for "${foodRequest.title}". A volunteer delivery opportunity has been created.`,
          payload: {
            foodRequestId: foodRequest.id,
            donationId: linkedDonation.id,
            allocationId,
            deliveryJobId,
            quantityCommitted,
            quantityUnit: foodRequest.quantityUnit,
          },
        });
      }

      const acceptanceId =
        existingAcceptance?.id ??
        (
          await tx
            .select({
              id: foodRequestAcceptances.id,
            })
            .from(foodRequestAcceptances)
            .where(
              and(
                eq(
                  foodRequestAcceptances.foodRequestId,
                  foodRequest.id,
                ),
                eq(
                  foodRequestAcceptances.donorUserId,
                  account.id,
                ),
                eq(
                  foodRequestAcceptances.status,
                  "accepted",
                ),
              ),
            )
            .limit(1)
        )[0]?.id;

      return {
        acceptanceId,
        donationId: linkedDonation.id,
        allocationId,
        deliveryJobId,
        quantityCommitted,
        quantityUnit: foodRequest.quantityUnit,
        scheduledPickupAt,
        alreadyAccepted: Boolean(existingAcceptance),
      };
    });

    return NextResponse.json(
      {
        ok: true,
        acceptance: {
          id: result.acceptanceId,
          quantityCommitted: result.quantityCommitted,
          quantityUnit: result.quantityUnit,
        },
        donationId: result.donationId,
        allocationId: result.allocationId,
        deliveryJobId: result.deliveryJobId,
        scheduledPickupAt: result.scheduledPickupAt,
        message:
          "Community request accepted. A scheduled volunteer delivery opportunity has been created.",
      },
      { status: result.alreadyAccepted ? 200 : 201 },
    );
  } catch (error) {
    if (error instanceof AcceptError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    if (hasDatabaseCode(error, "23505")) {
      return NextResponse.json(
        {
          error:
            "This community request has already been accepted.",
        },
        { status: 409 },
      );
    }

    console.error(
      "Community request acceptance failed:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Could not accept this community request.",
      },
      { status: 500 },
    );
  }
}
