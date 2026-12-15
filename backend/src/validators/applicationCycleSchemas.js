import { z } from "zod";
import { emptyToUndefined, objectIdSchema, paginationQuerySchema } from "./commonSchemas.js";

const slugSchema = z.string().trim().toLowerCase().min(2).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and hyphens for the slug");
const dateSchema = z.coerce.date();
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const sessionSchema = z.object({
  day: z.enum(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]),
  startsAt: timeSchema,
  endsAt: timeSchema
}).refine((session) => session.endsAt > session.startsAt, {
  message: "Session end time must be after its start time",
  path: ["endsAt"]
});

function validTimezone(value) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const applicationCycleFields = {
  name: z.string().trim().min(2).max(160),
  cohort: objectIdSchema,
  slug: slugSchema,
  description: z.preprocess(emptyToUndefined, z.string().trim().max(1200).optional()),
  applicationsOpenAt: dateSchema,
  applicationsCloseAt: dateSchema,
  fellowshipStartAt: z.preprocess(emptyToUndefined, dateSchema.optional()),
  fellowshipEndAt: z.preprocess(emptyToUndefined, dateSchema.optional()),
  sessionSchedule: z.array(sessionSchema).max(7),
  timezone: z.string().trim().min(1).max(80).refine(validTimezone, "Choose a valid IANA timezone"),
  eligibilityInfo: z.preprocess(emptyToUndefined, z.string().trim().max(12000).optional()),
  maximumAdmissions: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100000).optional()),
  publicationStatus: z.enum(["draft", "published", "archived"]),
  applicationStatus: z.enum(["automatic", "closed"])
};

function validateCycleDates(data, context) {
  if (data.applicationsOpenAt && data.applicationsCloseAt && data.applicationsOpenAt >= data.applicationsCloseAt) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["applicationsCloseAt"], message: "Applications must close after they open" });
  }
  if (data.fellowshipStartAt && data.fellowshipEndAt && data.fellowshipStartAt >= data.fellowshipEndAt) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["fellowshipEndAt"], message: "Fellowship must end after it starts" });
  }
  if (data.sessionSchedule) {
    const days = data.sessionSchedule.map((session) => session.day);
    if (new Set(days).size !== days.length) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["sessionSchedule"], message: "Each session day can only be listed once" });
    }
  }
}

export const listApplicationCyclesSchema = z.object({
  query: paginationQuerySchema.extend({
    cohort: objectIdSchema.optional(),
    status: z.enum(["draft", "upcoming", "open", "closed", "archived"]).optional()
  })
});

export const applicationCycleIdSchema = z.object({ params: z.object({ id: objectIdSchema }) });
export const applicationCycleSlugSchema = z.object({ params: z.object({ slug: slugSchema }) });

export const createApplicationCycleSchema = z.object({
  body: z.object({
    ...applicationCycleFields,
    sessionSchedule: applicationCycleFields.sessionSchedule.default([]),
    timezone: applicationCycleFields.timezone.default("Africa/Harare"),
    publicationStatus: applicationCycleFields.publicationStatus.default("draft"),
    applicationStatus: applicationCycleFields.applicationStatus.default("automatic")
  }).superRefine(validateCycleDates)
});

export const updateApplicationCycleSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object(applicationCycleFields).partial().superRefine(validateCycleDates)
});

export const publicApplicationCycleListSchema = z.object({
  query: z.object({ limit: z.coerce.number().int().min(1).max(20).default(20) })
});
