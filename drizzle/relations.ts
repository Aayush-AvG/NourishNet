import { relations } from "drizzle-orm/relations";
import { organizations, organizationCollectionWindows, locations, appUsers, organizationVerificationDocuments, volunteerProfiles, volunteerAvailabilityWindows, donations, donationMedia, foodRequests, donationAllocations, deliveryJobs, deliveryEvents, handoffVerifications, notifications, adminAuditLogs, platformReports, organizationMemberships } from "./schema";

export const organizationCollectionWindowsRelations = relations(organizationCollectionWindows, ({one}) => ({
	organization: one(organizations, {
		fields: [organizationCollectionWindows.organizationId],
		references: [organizations.id]
	}),
}));

export const organizationsRelations = relations(organizations, ({one, many}) => ({
	organizationCollectionWindows: many(organizationCollectionWindows),
	location: one(locations, {
		fields: [organizations.locationId],
		references: [locations.id]
	}),
	appUser: one(appUsers, {
		fields: [organizations.createdByUserId],
		references: [appUsers.id]
	}),
	organizationVerificationDocuments: many(organizationVerificationDocuments),
	donations: many(donations),
	foodRequests: many(foodRequests),
	donationAllocations: many(donationAllocations),
	platformReports: many(platformReports),
	organizationMemberships: many(organizationMemberships),
}));

export const locationsRelations = relations(locations, ({one, many}) => ({
	organizations: many(organizations),
	appUser: one(appUsers, {
		fields: [locations.createdByUserId],
		references: [appUsers.id]
	}),
	volunteerProfiles: many(volunteerProfiles),
	donations: many(donations),
	foodRequests: many(foodRequests),
	deliveryJobs_pickupLocationId: many(deliveryJobs, {
		relationName: "deliveryJobs_pickupLocationId_locations_id"
	}),
	deliveryJobs_dropoffLocationId: many(deliveryJobs, {
		relationName: "deliveryJobs_dropoffLocationId_locations_id"
	}),
	deliveryEvents: many(deliveryEvents),
}));

export const appUsersRelations = relations(appUsers, ({many}) => ({
	organizations: many(organizations),
	locations: many(locations),
	organizationVerificationDocuments_uploadedByUserId: many(organizationVerificationDocuments, {
		relationName: "organizationVerificationDocuments_uploadedByUserId_appUsers_id"
	}),
	organizationVerificationDocuments_reviewedByUserId: many(organizationVerificationDocuments, {
		relationName: "organizationVerificationDocuments_reviewedByUserId_appUsers_id"
	}),
	volunteerProfiles: many(volunteerProfiles),
	donations: many(donations),
	foodRequests: many(foodRequests),
	donationAllocations: many(donationAllocations),
	deliveryJobs: many(deliveryJobs),
	deliveryEvents: many(deliveryEvents),
	handoffVerifications_createdByUserId: many(handoffVerifications, {
		relationName: "handoffVerifications_createdByUserId_appUsers_id"
	}),
	handoffVerifications_verifiedByUserId: many(handoffVerifications, {
		relationName: "handoffVerifications_verifiedByUserId_appUsers_id"
	}),
	notifications: many(notifications),
	adminAuditLogs: many(adminAuditLogs),
	platformReports_reporterUserId: many(platformReports, {
		relationName: "platformReports_reporterUserId_appUsers_id"
	}),
	platformReports_reportedUserId: many(platformReports, {
		relationName: "platformReports_reportedUserId_appUsers_id"
	}),
	platformReports_assignedAdminUserId: many(platformReports, {
		relationName: "platformReports_assignedAdminUserId_appUsers_id"
	}),
	organizationMemberships: many(organizationMemberships),
}));

export const organizationVerificationDocumentsRelations = relations(organizationVerificationDocuments, ({one}) => ({
	organization: one(organizations, {
		fields: [organizationVerificationDocuments.organizationId],
		references: [organizations.id]
	}),
	appUser_uploadedByUserId: one(appUsers, {
		fields: [organizationVerificationDocuments.uploadedByUserId],
		references: [appUsers.id],
		relationName: "organizationVerificationDocuments_uploadedByUserId_appUsers_id"
	}),
	appUser_reviewedByUserId: one(appUsers, {
		fields: [organizationVerificationDocuments.reviewedByUserId],
		references: [appUsers.id],
		relationName: "organizationVerificationDocuments_reviewedByUserId_appUsers_id"
	}),
}));

export const volunteerAvailabilityWindowsRelations = relations(volunteerAvailabilityWindows, ({one}) => ({
	volunteerProfile: one(volunteerProfiles, {
		fields: [volunteerAvailabilityWindows.userId],
		references: [volunteerProfiles.userId]
	}),
}));

export const volunteerProfilesRelations = relations(volunteerProfiles, ({one, many}) => ({
	volunteerAvailabilityWindows: many(volunteerAvailabilityWindows),
	appUser: one(appUsers, {
		fields: [volunteerProfiles.userId],
		references: [appUsers.id]
	}),
	location: one(locations, {
		fields: [volunteerProfiles.serviceLocationId],
		references: [locations.id]
	}),
}));

export const donationsRelations = relations(donations, ({one, many}) => ({
	appUser: one(appUsers, {
		fields: [donations.donorUserId],
		references: [appUsers.id]
	}),
	organization: one(organizations, {
		fields: [donations.donorOrganizationId],
		references: [organizations.id]
	}),
	location: one(locations, {
		fields: [donations.pickupLocationId],
		references: [locations.id]
	}),
	donationMedias: many(donationMedia),
	donationAllocations: many(donationAllocations),
	platformReports: many(platformReports),
}));

export const donationMediaRelations = relations(donationMedia, ({one}) => ({
	donation: one(donations, {
		fields: [donationMedia.donationId],
		references: [donations.id]
	}),
}));

export const foodRequestsRelations = relations(foodRequests, ({one, many}) => ({
	appUser: one(appUsers, {
		fields: [foodRequests.receiverUserId],
		references: [appUsers.id]
	}),
	organization: one(organizations, {
		fields: [foodRequests.receiverOrganizationId],
		references: [organizations.id]
	}),
	location: one(locations, {
		fields: [foodRequests.deliveryLocationId],
		references: [locations.id]
	}),
	donationAllocations: many(donationAllocations),
}));

export const donationAllocationsRelations = relations(donationAllocations, ({one, many}) => ({
	donation: one(donations, {
		fields: [donationAllocations.donationId],
		references: [donations.id]
	}),
	foodRequest: one(foodRequests, {
		fields: [donationAllocations.foodRequestId],
		references: [foodRequests.id]
	}),
	appUser: one(appUsers, {
		fields: [donationAllocations.recipientUserId],
		references: [appUsers.id]
	}),
	organization: one(organizations, {
		fields: [donationAllocations.recipientOrganizationId],
		references: [organizations.id]
	}),
	deliveryJobs: many(deliveryJobs),
}));

export const deliveryJobsRelations = relations(deliveryJobs, ({one, many}) => ({
	donationAllocation: one(donationAllocations, {
		fields: [deliveryJobs.allocationId],
		references: [donationAllocations.id]
	}),
	appUser: one(appUsers, {
		fields: [deliveryJobs.volunteerUserId],
		references: [appUsers.id]
	}),
	location_pickupLocationId: one(locations, {
		fields: [deliveryJobs.pickupLocationId],
		references: [locations.id],
		relationName: "deliveryJobs_pickupLocationId_locations_id"
	}),
	location_dropoffLocationId: one(locations, {
		fields: [deliveryJobs.dropoffLocationId],
		references: [locations.id],
		relationName: "deliveryJobs_dropoffLocationId_locations_id"
	}),
	deliveryEvents: many(deliveryEvents),
	handoffVerifications: many(handoffVerifications),
	platformReports: many(platformReports),
}));

export const deliveryEventsRelations = relations(deliveryEvents, ({one}) => ({
	deliveryJob: one(deliveryJobs, {
		fields: [deliveryEvents.deliveryJobId],
		references: [deliveryJobs.id]
	}),
	appUser: one(appUsers, {
		fields: [deliveryEvents.actorUserId],
		references: [appUsers.id]
	}),
	location: one(locations, {
		fields: [deliveryEvents.locationId],
		references: [locations.id]
	}),
}));

export const handoffVerificationsRelations = relations(handoffVerifications, ({one}) => ({
	deliveryJob: one(deliveryJobs, {
		fields: [handoffVerifications.deliveryJobId],
		references: [deliveryJobs.id]
	}),
	appUser_createdByUserId: one(appUsers, {
		fields: [handoffVerifications.createdByUserId],
		references: [appUsers.id],
		relationName: "handoffVerifications_createdByUserId_appUsers_id"
	}),
	appUser_verifiedByUserId: one(appUsers, {
		fields: [handoffVerifications.verifiedByUserId],
		references: [appUsers.id],
		relationName: "handoffVerifications_verifiedByUserId_appUsers_id"
	}),
}));

export const notificationsRelations = relations(notifications, ({one}) => ({
	appUser: one(appUsers, {
		fields: [notifications.userId],
		references: [appUsers.id]
	}),
}));

export const adminAuditLogsRelations = relations(adminAuditLogs, ({one}) => ({
	appUser: one(appUsers, {
		fields: [adminAuditLogs.actorUserId],
		references: [appUsers.id]
	}),
}));

export const platformReportsRelations = relations(platformReports, ({one}) => ({
	appUser_reporterUserId: one(appUsers, {
		fields: [platformReports.reporterUserId],
		references: [appUsers.id],
		relationName: "platformReports_reporterUserId_appUsers_id"
	}),
	appUser_reportedUserId: one(appUsers, {
		fields: [platformReports.reportedUserId],
		references: [appUsers.id],
		relationName: "platformReports_reportedUserId_appUsers_id"
	}),
	organization: one(organizations, {
		fields: [platformReports.organizationId],
		references: [organizations.id]
	}),
	donation: one(donations, {
		fields: [platformReports.donationId],
		references: [donations.id]
	}),
	deliveryJob: one(deliveryJobs, {
		fields: [platformReports.deliveryJobId],
		references: [deliveryJobs.id]
	}),
	appUser_assignedAdminUserId: one(appUsers, {
		fields: [platformReports.assignedAdminUserId],
		references: [appUsers.id],
		relationName: "platformReports_assignedAdminUserId_appUsers_id"
	}),
}));

export const organizationMembershipsRelations = relations(organizationMemberships, ({one}) => ({
	organization: one(organizations, {
		fields: [organizationMemberships.organizationId],
		references: [organizations.id]
	}),
	appUser: one(appUsers, {
		fields: [organizationMemberships.userId],
		references: [appUsers.id]
	}),
}));