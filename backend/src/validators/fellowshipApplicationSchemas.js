import { z } from "zod";
import { emptyToUndefined, httpUrlSchema } from "./commonSchemas.js";

export const GROWTH_FOCUS_AREAS = [
  "identity-self-awareness",
  "vision-direction-financial-planning",
  "career-workplace-readiness",
  "personal-brand-digital-positioning",
  "leadership-innovation-impact"
];

export const APPLICATION_CONSENT_VERSION = "BYBS-FELLOWSHIP-APPLICATION-v1";
export const APPLICATION_PRIVACY_POLICY_URL = "https://buildyourbestself.org/privacy/";

const slug = z.string().trim().toLowerCase().min(2).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const personalDetailsSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/, "Enter a valid international phone number"),
  country: z.string().trim().min(2).max(100),
  city: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  professionalProfile: z.preprocess(emptyToUndefined, httpUrlSchema.optional()),
  ageRange: z.enum(["18-24", "25-34", "35-44", "45+", "preferNotToSay"]),
  occupation: z.string().trim().min(1).max(120),
  currentStageOfLife: z.string().trim().min(10).max(500)
});

export const applicationStorySchema = z.object({
  whyJoin: z.string().trim().min(20).max(2000),
  growthGoals: z.string().trim().min(20).max(2000),
  currentChallenge: z.string().trim().min(10).max(1500),
  communityContribution: z.string().trim().min(10).max(1500)
});

export const applicationPreferencesSchema = z.object({
  availabilityConfirmed: z.literal(true),
  growthFocusAreas: z.array(z.enum(GROWTH_FOCUS_AREAS)).min(1).max(5).refine((areas) => new Set(areas).size === areas.length, "Choose each growth area only once"),
  howHeardAboutBybs: z.enum(["BYBS website", "Social media", "BYBS mentor", "Friend or referral", "Community event", "WhatsApp", "Other"]),
  otherReferral: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  computerAccess: z.enum(["personal", "shared", "noAccess"]),
  internetReadiness: z.enum(["reliable", "limited", "unavailable"])
});

export const applicationPreferencesDraftSchema = applicationPreferencesSchema.extend({
  availabilityConfirmed: z.boolean(),
  growthFocusAreas: z.array(z.enum(GROWTH_FOCUS_AREAS)).max(5)
}).partial();

export const applicationCycleSlugParamsSchema = z.object({ params: z.object({ slug }) });

export const startFellowshipApplicationSchema = z.object({
  params: z.object({ slug }),
  body: z.object({ personalDetails: personalDetailsSchema })
});

export const requestFellowshipResumeSchema = z.object({
  params: z.object({ slug }),
  body: z.object({ email: z.string().trim().email().max(180) })
});

export const saveFellowshipDraftSchema = z.object({
  body: z.object({
    currentStep: z.number().int().min(1).max(4),
    personalDetails: personalDetailsSchema.partial().optional(),
    story: applicationStorySchema.partial().optional(),
    preferences: applicationPreferencesDraftSchema.optional()
  }).refine((body) => Boolean(body.personalDetails || body.story || body.preferences || body.currentStep), "Provide draft fields to save")
});

export const submitFellowshipApplicationSchema = z.object({
  body: z.object({
    consent: z.object({
      accuracyConfirmed: z.literal(true),
      dataProcessingConsent: z.literal(true),
      contactConsent: z.literal(true)
    })
  })
});

export const verifyApplicationResumeSchema = z.object({
  body: z.object({ token: z.string().trim().min(32).max(256) })
});
