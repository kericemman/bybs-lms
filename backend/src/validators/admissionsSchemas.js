import { z } from "zod";
import { objectIdSchema } from "./commonSchemas.js";

const criteria = z.array(z.object({
  key: z.enum(["motivation", "growthGoals", "alignment", "commitment", "communityContribution"]),
  label: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(500),
  guidance: z.string().trim().min(5).max(1000),
  maxScore: z.number().int().min(1).max(100),
  weight: z.number().int().min(1).max(100)
})).length(5).refine((items) => new Set(items.map((item) => item.key)).size === 5, "Each default criterion must be included once").refine((items) => items.reduce((sum, item) => sum + item.weight, 0) === 100, "Criteria weights must total 100");

export const admissionsCycleParams = z.object({ params: z.object({ id: objectIdSchema }) });
export const criteriaBody = z.object({ params: z.object({ id: objectIdSchema }), body: z.object({ criteria }) });
export const reviewerAssignmentBody = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ reviewerIds: z.array(objectIdSchema).max(20), reason: z.string().trim().max(1000).optional() })
});
export const reviewerBulkBody = z.object({
  body: z.object({ applicationIds: z.array(objectIdSchema).min(1).max(100), reviewerIds: z.array(objectIdSchema).min(1).max(20) })
});
export const reviewDraftBody = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    scores: z.array(z.object({ key: z.enum(["motivation", "growthGoals", "alignment", "commitment", "communityContribution"]), score: z.number().min(0).max(100).optional(), comment: z.string().trim().max(1500).optional() })).max(5),
    recommendation: z.enum(["shortlist", "waitlist", "accept", "reject", "discuss"]).optional(),
    overallComment: z.string().trim().max(3000).optional()
  })
});
export const decisionBody = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ status: z.enum(["underReview", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"]), reason: z.string().trim().max(1000).optional(), confirmCapacityOverride: z.boolean().optional() })
});
export const selectionQuery = z.object({ query: z.object({ cycle: objectIdSchema, status: z.enum(["submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn", "all"]).default("all"), reviewStatus: z.enum(["all", "notStarted", "inProgress", "completed", "amendmentDraft"]).default("all"), allocation: z.enum(["all", "awaiting", "assigned"]).default("all"), minScore: z.coerce.number().min(0).max(100).optional(), maxScore: z.coerce.number().min(0).max(100).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(50) }).superRefine((query, context) => { if (query.minScore != null && query.maxScore != null && query.minScore > query.maxScore) context.addIssue({ code: z.ZodIssueCode.custom, path: ["maxScore"], message: "Maximum score must be at least the minimum" }); }) });
export const communicationPreviewQuery = z.object({ query: z.object({ applicationId: objectIdSchema, type: z.enum(["shortlisted", "waitlisted", "accepted", "unsuccessful"]) }) });
export const communicationSendBody = z.object({ body: z.object({ applicationIds: z.array(objectIdSchema).min(1).max(100), type: z.enum(["shortlisted", "waitlisted", "accepted", "unsuccessful"]), confirm: z.literal(true), operationKey: z.string().trim().min(8).max(120) }) });
export const communicationRetryParams = z.object({ params: z.object({ communicationId: objectIdSchema }) });
