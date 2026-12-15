import { z } from "zod";
import { objectIdSchema, paginationQuerySchema } from "./commonSchemas.js";

const dateInput = z.preprocess((value) => value === "" || value == null ? undefined : value, z.coerce.date().optional());

function validateDateRange(value, context) {
  if (value.from && value.to && value.from > value.to) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["to"], message: "End date must be on or after the start date" });
  }
}

const filterFields = {
  cycle: objectIdSchema.optional(),
  from: dateInput,
  to: dateInput
};

export const applicationOverviewQuerySchema = z.object({
  query: z.object(filterFields).superRefine(validateDateRange)
});

export const applicationListQuerySchema = z.object({
  query: paginationQuerySchema.extend({
    ...filterFields,
    search: z.string().trim().max(180).optional(),
    status: z.enum(["submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn", "draft", "all"]).default("submitted"),
    country: z.string().trim().max(100).optional(),
    ageRange: z.enum(["18-24", "25-34", "35-44", "45+", "preferNotToSay"]).optional(),
    availabilityConfirmed: z.enum(["true", "false"]).optional(),
    sortBy: z.enum(["submittedAt", "name", "email", "country", "cycle"]).default("submittedAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc")
  }).superRefine(validateDateRange)
});

export const applicationExportQuerySchema = z.object({
  query: z.object({
    ...filterFields,
    search: z.string().trim().max(180).optional(),
    country: z.string().trim().max(100).optional(),
    ageRange: z.enum(["18-24", "25-34", "35-44", "45+", "preferNotToSay"]).optional(),
    availabilityConfirmed: z.enum(["true", "false"]).optional()
  }).superRefine(validateDateRange)
});

export const applicationIdParamsSchema = z.object({ params: z.object({ id: objectIdSchema }) });
export const applicationNoteParamsSchema = z.object({
  params: z.object({ id: objectIdSchema, noteId: objectIdSchema })
});

export const applicationNoteBodySchema = z.object({
  body: z.object({ content: z.string().trim().min(1).max(3000) })
});
