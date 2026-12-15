import { Router } from "express";
import {
  addApplicationNote,
  exportFellowshipApplications,
  getApplicationOverview,
  getFellowshipApplication,
  listFellowshipApplications,
  updateApplicationNote
} from "../controllers/applicationManagementController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import {
  applicationExportQuerySchema,
  applicationIdParamsSchema,
  applicationListQuerySchema,
  applicationNoteBodySchema,
  applicationNoteParamsSchema,
  applicationOverviewQuerySchema
} from "../validators/applicationManagementSchemas.js";
import {
  assignApplicationReviewers, bulkAssignApplicationReviewers, getAdmissionsOverview,
  listAdmissionsReviewers,
  getApplicationReviews, getSelectionWorkspace, previewApplicantCommunication,
  retryApplicantCommunication, saveApplicationReviewDraft, sendApplicantCommunications,
  submitApplicationReview, updateApplicationDecision
} from "../controllers/admissionsController.js";
import { requireRole as role } from "../middleware/auth.js";
import {
  communicationPreviewQuery, communicationRetryParams, communicationSendBody,
  decisionBody, reviewerAssignmentBody, reviewerBulkBody, reviewDraftBody, selectionQuery
} from "../validators/admissionsSchemas.js";

export const applicationManagementRoutes = Router();

applicationManagementRoutes.use(requireAuth, requireRole("admin", "adminManager", "superAdmin"));
applicationManagementRoutes.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 180, keyPrefix: "admin-applications" }));

applicationManagementRoutes.get("/overview", validate(applicationOverviewQuerySchema), getApplicationOverview);
applicationManagementRoutes.get("/admissions-overview", validate(applicationOverviewQuerySchema), getAdmissionsOverview);
applicationManagementRoutes.get("/reviewers", role("admin", "superAdmin"), listAdmissionsReviewers);
applicationManagementRoutes.get("/selection", role("admin", "superAdmin"), validate(selectionQuery), getSelectionWorkspace);
applicationManagementRoutes.get("/communications/preview", role("admin", "superAdmin"), validate(communicationPreviewQuery), previewApplicantCommunication);
applicationManagementRoutes.post("/communications", role("admin", "superAdmin"), validate(communicationSendBody), sendApplicantCommunications);
applicationManagementRoutes.post("/communications/:communicationId/retry", role("admin", "superAdmin"), validate(communicationRetryParams), retryApplicantCommunication);
applicationManagementRoutes.post("/reviewers/bulk", role("admin", "superAdmin"), validate(reviewerBulkBody), bulkAssignApplicationReviewers);
applicationManagementRoutes.get("/export", role("admin", "superAdmin"), validate(applicationExportQuerySchema), exportFellowshipApplications);
applicationManagementRoutes.get("/", validate(applicationListQuerySchema), listFellowshipApplications);
applicationManagementRoutes.get("/:id", validate(applicationIdParamsSchema), getFellowshipApplication);
applicationManagementRoutes.get("/:id/reviews", validate(applicationIdParamsSchema), getApplicationReviews);
applicationManagementRoutes.put("/:id/reviews/draft", validate(reviewDraftBody), saveApplicationReviewDraft);
applicationManagementRoutes.post("/:id/reviews/submit", validate(applicationIdParamsSchema), submitApplicationReview);
applicationManagementRoutes.put("/:id/reviewers", role("admin", "superAdmin"), validate(reviewerAssignmentBody), assignApplicationReviewers);
applicationManagementRoutes.post("/:id/decision", role("admin", "superAdmin"), validate(decisionBody), updateApplicationDecision);
applicationManagementRoutes.post("/:id/notes", validate(applicationIdParamsSchema), validate(applicationNoteBodySchema), addApplicationNote);
applicationManagementRoutes.patch("/:id/notes/:noteId", validate(applicationNoteParamsSchema), validate(applicationNoteBodySchema), updateApplicationNote);
