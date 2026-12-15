import crypto from "node:crypto";
import { ApplicationCycle } from "../models/ApplicationCycle.js";
import { FellowshipApplication } from "../models/FellowshipApplication.js";
import { sendApplicationConfirmationEmail, sendApplicationResumeEmail } from "../services/fellowshipApplicationEmailService.js";
import { effectiveApplicationStatus } from "../services/applicationCycleService.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sanitizePlainText } from "../utils/sanitizeRichText.js";
import {
  APPLICATION_CONSENT_VERSION,
  APPLICATION_PRIVACY_POLICY_URL,
  applicationPreferencesSchema,
  applicationPreferencesDraftSchema,
  applicationStorySchema,
  personalDetailsSchema
} from "../validators/fellowshipApplicationSchemas.js";

const RESUME_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ACCESS_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

function createToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function tokenHash(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function applicationReference() {
  return `BYBS-APP-${new Date().getUTCFullYear()}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

function accessTokenFromRequest(req) {
  const authorization = req.get("authorization") || "";
  return authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
}

async function findDraftFromRequest(req) {
  const accessToken = accessTokenFromRequest(req);
  if (!accessToken) throw new ApiError(401, "Your application session is missing. Use the latest email link to continue.");

  const application = await FellowshipApplication.findOne({
    accessTokenHash: tokenHash(accessToken),
    accessTokenExpiresAt: { $gt: new Date() }
  }).select("+accessTokenHash +accessTokenExpiresAt");

  if (!application) throw new ApiError(401, "Your application session expired. Use the latest email link to continue.");
  return application;
}

function applicationPublicInfo(cycle, cohort) {
  return {
    slug: cycle.slug,
    name: cycle.name,
    cohortName: cohort?.title || "BYBS Fellowship",
    applicationsOpenAt: cycle.applicationsOpenAt,
    applicationsCloseAt: cycle.applicationsCloseAt,
    fellowshipStartAt: cycle.fellowshipStartAt,
    fellowshipEndAt: cycle.fellowshipEndAt,
    sessionSchedule: cycle.sessionSchedule,
    timezone: cycle.timezone,
    eligibilityInfo: cycle.eligibilityInfo,
    status: effectiveApplicationStatus(cycle)
  };
}

async function findOpenCycle(slug) {
  const cycle = await ApplicationCycle.findOne({ slug, publicationStatus: "published" });
  if (!cycle || effectiveApplicationStatus(cycle) !== "open") {
    throw new ApiError(409, "Applications for this fellowship are not currently open.");
  }
  return cycle;
}

async function currentCycle(application) {
  const cycle = await ApplicationCycle.findById(application.applicationCycle).populate("cohort", "title");
  if (!cycle) throw new ApiError(410, "This fellowship application is no longer available.");
  return { cycle, cohort: cycle.cohort };
}

function cleanText(value) {
  return sanitizePlainText(value || "");
}

function sanitizePersonalDetails(details) {
  const parsed = personalDetailsSchema.parse(details);
  return {
    firstName: cleanText(parsed.firstName),
    lastName: cleanText(parsed.lastName),
    email: cleanText(parsed.email).toLowerCase(),
    phone: cleanText(parsed.phone),
    country: cleanText(parsed.country),
    city: cleanText(parsed.city),
    professionalProfile: cleanText(parsed.professionalProfile),
    ageRange: parsed.ageRange,
    occupation: cleanText(parsed.occupation),
    currentStageOfLife: cleanText(parsed.currentStageOfLife)
  };
}

function sanitizeStory(story) {
  const output = {};
  for (const [key, value] of Object.entries(story || {})) {
    if (value !== undefined) output[key] = cleanText(value);
  }
  return output;
}

function sanitizePreferences(preferences) {
  const output = { ...preferences };
  if (preferences.howHeardAboutBybs !== undefined) output.howHeardAboutBybs = cleanText(preferences.howHeardAboutBybs);
  if (preferences.otherReferral !== undefined) output.otherReferral = cleanText(preferences.otherReferral);
  return output;
}

function ownDraftData(application, cycle, cohort) {
  return {
    status: application.status,
    currentStep: application.currentStep,
    personalDetails: application.personalDetails,
    story: application.story,
    preferences: application.preferences,
    emailVerified: Boolean(application.emailVerifiedAt),
    fellowship: applicationPublicInfo(cycle, cohort),
    ...(application.status !== "draft" ? {
      applicationReference: application.applicationReference,
      submittedAt: application.submittedAt,
      confirmationEmailStatus: application.confirmationEmailStatus
    } : {})
  };
}

function submittedReceipt(application, cycle, cohort) {
  return {
    status: "submitted",
    firstName: application.personalDetails.firstName,
    applicationReference: application.applicationReference,
    submittedAt: application.submittedAt,
    confirmationEmailStatus: application.confirmationEmailStatus,
    fellowshipName: cycle.name,
    cohortName: cohort?.title || "BYBS Fellowship"
  };
}

function resumeUrl(token) {
  const baseUrl = String(process.env.CLIENT_STUDENT_URL || "http://localhost:5175").replace(/\/$/, "");
  return `${baseUrl}/apply/resume?token=${encodeURIComponent(token)}`;
}

async function issueResumeLink(application, cycle) {
  const token = createToken();
  application.resumeTokenHash = tokenHash(token);
  application.resumeTokenExpiresAt = new Date(Date.now() + RESUME_TOKEN_TTL_MS);
  application.resumeEmailStatus = "pending";
  await application.save();

  const emailCycle = await ApplicationCycle.findById(cycle._id).populate("cohort", "title");
  const delivery = await sendApplicationResumeEmail({ application, cycle: emailCycle || cycle, resumeUrl: resumeUrl(token) });
  application.resumeEmailStatus = delivery.status;
  if (delivery.status === "sent") application.resumeEmailSentAt = new Date();
  await application.save();
  return delivery.status;
}

export const startFellowshipApplication = asyncHandler(async (req, res) => {
  const cycle = await findOpenCycle(req.params.slug);
  const personalDetails = sanitizePersonalDetails(req.body.personalDetails);
  const accessToken = createToken();
  const application = await FellowshipApplication.create({
    applicationCycle: cycle._id,
    cohort: cycle.cohort,
    applicationReference: applicationReference(),
    emailNormalized: personalDetails.email,
    personalDetails,
    currentStep: 1,
    accessTokenHash: tokenHash(accessToken),
    accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_MS)
  });

  const emailStatus = await issueResumeLink(application, cycle);
  res.status(201).json({ data: { accessToken, emailStatus } });
});

export const getFellowshipDraft = asyncHandler(async (req, res) => {
  const application = await findDraftFromRequest(req);
  const { cycle, cohort } = await currentCycle(application);
  res.json({ data: ownDraftData(application, cycle, cohort) });
});

export const saveFellowshipDraft = asyncHandler(async (req, res) => {
  const application = await findDraftFromRequest(req);
  if (application.status !== "draft") throw new ApiError(409, "This application has already been submitted.");
  const { cycle } = await currentCycle(application);
  if (effectiveApplicationStatus(cycle) !== "open") {
    throw new ApiError(409, "This application cycle is no longer open. Your saved information has not been changed.");
  }

  let emailChanged = false;
  if (req.body.personalDetails) {
    const existing = application.personalDetails.toObject ? application.personalDetails.toObject() : application.personalDetails;
    const merged = { ...existing, ...req.body.personalDetails };
    application.personalDetails = sanitizePersonalDetails(merged);
    application.emailNormalized = application.personalDetails.email;
    emailChanged = application.personalDetails.email !== existing.email;
    if (emailChanged) application.emailVerifiedAt = undefined;
  }
  if (req.body.story) {
    const existing = application.story?.toObject ? application.story.toObject() : application.story || {};
    application.story = { ...existing, ...sanitizeStory(req.body.story) };
  }
  if (req.body.preferences) {
    const existing = application.preferences?.toObject ? application.preferences.toObject() : application.preferences || {};
    const merged = { ...existing, ...sanitizePreferences(req.body.preferences) };
    application.preferences = applicationPreferencesDraftSchema.parse(merged);
  }
  application.currentStep = req.body.currentStep;
  await application.save();

  let verificationEmailStatus;
  if (emailChanged) verificationEmailStatus = await issueResumeLink(application, cycle);

  const cohort = cycle.cohort;
  res.json({ data: { ...ownDraftData(application, cycle, cohort), ...(verificationEmailStatus ? { verificationEmailStatus } : {}) } });
});

export const sendFellowshipResumeLink = asyncHandler(async (req, res) => {
  const application = await findDraftFromRequest(req);
  if (application.status !== "draft") throw new ApiError(409, "This application has already been submitted.");
  const { cycle } = await currentCycle(application);
  const emailStatus = await issueResumeLink(application, cycle);
  res.json({ data: { emailStatus, message: "If email delivery is available, a secure resume link has been sent to the address on your application." } });
});

export const requestFellowshipResumeLink = asyncHandler(async (req, res) => {
  const cycle = await ApplicationCycle.findOne({ slug: req.params.slug, publicationStatus: "published" });
  const email = String(req.body.email).trim().toLowerCase();
  if (cycle && effectiveApplicationStatus(cycle) === "open") {
    const application = await FellowshipApplication.findOne({
      applicationCycle: cycle._id,
      emailNormalized: email,
      status: "draft"
    });
    if (application) await issueResumeLink(application, cycle);
  }

  res.status(202).json({
    data: { message: "If an unfinished application matches that email, a secure resume link will be sent." }
  });
});

export const verifyFellowshipApplicationEmail = asyncHandler(async (req, res) => {
  const now = new Date();
  const accessToken = createToken();
  const application = await FellowshipApplication.findOneAndUpdate({
    resumeTokenHash: tokenHash(req.body.token),
    resumeTokenExpiresAt: { $gt: now },
    status: "draft"
  }, {
    $set: {
      emailVerifiedAt: now,
      accessTokenHash: tokenHash(accessToken),
      accessTokenExpiresAt: new Date(now.getTime() + ACCESS_TOKEN_TTL_MS)
    },
    $unset: { resumeTokenHash: 1, resumeTokenExpiresAt: 1 }
  }, { new: true });

  if (!application) throw new ApiError(400, "This resume link is invalid, expired, or has already been used. Request a new link from the application page.");

  const cycle = await ApplicationCycle.findById(application.applicationCycle).select("slug");
  if (!cycle) throw new ApiError(410, "This fellowship application is no longer available.");
  res.json({ data: { accessToken, slug: cycle.slug } });
});

export const submitFellowshipApplication = asyncHandler(async (req, res) => {
  const application = await findDraftFromRequest(req);
  const { cycle, cohort } = await currentCycle(application);

  if (application.status !== "draft") {
    res.json({ data: submittedReceipt(application, cycle, cohort), idempotent: true });
    return;
  }
  if (!application.emailVerifiedAt) throw new ApiError(403, "Verify your email using the latest BYBS application link before submitting.");
  if (effectiveApplicationStatus(cycle) !== "open") throw new ApiError(409, "Applications for this fellowship are no longer open.");

  const existingSubmission = await FellowshipApplication.exists({
    _id: { $ne: application._id },
    applicationCycle: application.applicationCycle,
    emailNormalized: application.emailNormalized,
    status: { $in: ["submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"] }
  });
  if (existingSubmission) throw new ApiError(409, "An application for this fellowship has already been submitted using this email address.");

  const validation = {
    personalDetails: personalDetailsSchema.safeParse(application.personalDetails),
    story: applicationStorySchema.safeParse(application.story?.toObject ? application.story.toObject() : application.story),
    preferences: applicationPreferencesSchema.safeParse(application.preferences?.toObject ? application.preferences.toObject() : application.preferences)
  };
  const invalid = Object.entries(validation).filter(([, result]) => !result.success);
  if (invalid.length) {
    throw new ApiError(400, "Complete all required application fields before submitting.", Object.fromEntries(invalid.map(([key, result]) => [key, result.error.flatten()])));
  }

  const acceptedAt = new Date();
  const consent = {
    accuracyConfirmed: true,
    dataProcessingConsent: true,
    contactConsent: true,
    version: APPLICATION_CONSENT_VERSION,
    acceptedAt,
    privacyPolicyUrl: APPLICATION_PRIVACY_POLICY_URL
  };
  let submitted;
  try {
    submitted = await FellowshipApplication.findOneAndUpdate(
      { _id: application._id, status: "draft", emailVerifiedAt: { $ne: null } },
      {
        $set: { status: "submitted", currentStep: 4, consent, submittedAt: acceptedAt, confirmationEmailStatus: "pending" },
        $unset: { resumeTokenHash: 1, resumeTokenExpiresAt: 1 }
      },
      { new: true, runValidators: true }
    ).select("+accessTokenHash +accessTokenExpiresAt");
  } catch (error) {
    if (error?.code === 11000) throw new ApiError(409, "An application for this fellowship has already been submitted using this email address.");
    throw error;
  }

  if (!submitted) {
    const refreshed = await FellowshipApplication.findById(application._id);
    if (refreshed && refreshed.status !== "draft") {
      res.json({ data: submittedReceipt(refreshed, cycle, cohort), idempotent: true });
      return;
    }
    throw new ApiError(409, "This application could not be submitted. Please reload and try again.");
  }

  const delivery = await sendApplicationConfirmationEmail({ application: submitted, cycle });
  submitted.confirmationEmailStatus = delivery.status;
  if (delivery.status === "sent") submitted.confirmationEmailSentAt = new Date();
  await submitted.save();

  res.status(201).json({ data: submittedReceipt(submitted, cycle, cohort) });
});
