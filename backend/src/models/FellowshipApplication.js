import mongoose from "mongoose";

const personalDetailsSchema = new mongoose.Schema(
  {
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 180 },
    phone: { type: String, required: true, trim: true, maxlength: 24 },
    country: { type: String, required: true, trim: true, maxlength: 100 },
    city: { type: String, trim: true, maxlength: 100, default: "" },
    professionalProfile: { type: String, trim: true, maxlength: 2048, default: "" },
    ageRange: { type: String, required: true, enum: ["18-24", "25-34", "35-44", "45+", "preferNotToSay"] },
    occupation: { type: String, required: true, trim: true, maxlength: 120 },
    currentStageOfLife: { type: String, required: true, trim: true, maxlength: 500 }
  },
  { _id: false }
);

const storySchema = new mongoose.Schema(
  {
    whyJoin: { type: String, trim: true, maxlength: 2000, default: "" },
    growthGoals: { type: String, trim: true, maxlength: 2000, default: "" },
    currentChallenge: { type: String, trim: true, maxlength: 1500, default: "" },
    communityContribution: { type: String, trim: true, maxlength: 1500, default: "" }
  },
  { _id: false }
);

const preferencesSchema = new mongoose.Schema(
  {
    availabilityConfirmed: { type: Boolean },
    growthFocusAreas: [{ type: String, enum: [
      "identity-self-awareness",
      "vision-direction-financial-planning",
      "career-workplace-readiness",
      "personal-brand-digital-positioning",
      "leadership-innovation-impact"
    ] }],
    howHeardAboutBybs: { type: String, trim: true, maxlength: 60 },
    otherReferral: { type: String, trim: true, maxlength: 120, default: "" },
    computerAccess: { type: String, enum: ["personal", "shared", "noAccess"] },
    internetReadiness: { type: String, enum: ["reliable", "limited", "unavailable"] }
  },
  { _id: false }
);

const consentSchema = new mongoose.Schema(
  {
    accuracyConfirmed: { type: Boolean, default: false },
    dataProcessingConsent: { type: Boolean, default: false },
    contactConsent: { type: Boolean, default: false },
    version: { type: String, trim: true, maxlength: 100 },
    acceptedAt: { type: Date },
    privacyPolicyUrl: { type: String, trim: true, maxlength: 2048 }
  },
  { _id: false }
);

const internalNoteSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true, trim: true, maxlength: 3000 }
  },
  { timestamps: true }
);

const statusHistorySchema = new mongoose.Schema({
  from: { type: String, required: true },
  to: { type: String, required: true },
  reason: { type: String, trim: true, maxlength: 1000, default: "" },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  createdAt: { type: Date, default: Date.now }
}, { _id: true });

const reviewerAssignmentSchema = new mongoose.Schema({
  reviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  assignedAt: { type: Date, default: Date.now },
  active: { type: Boolean, default: true }
}, { _id: true });

const reviewerAssignmentHistorySchema = new mongoose.Schema({
  reviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  action: { type: String, enum: ["assigned", "reassigned", "removed"], required: true },
  createdAt: { type: Date, default: Date.now }
}, { _id: true });

const fellowshipApplicationSchema = new mongoose.Schema(
  {
    applicationCycle: { type: mongoose.Schema.Types.ObjectId, ref: "ApplicationCycle", required: true, index: true },
    cohort: { type: mongoose.Schema.Types.ObjectId, ref: "Cohort", required: true, index: true },
    applicationReference: { type: String, required: true, unique: true, index: true },
    emailNormalized: { type: String, required: true, lowercase: true, trim: true, maxlength: 180 },
    personalDetails: { type: personalDetailsSchema, required: true },
    story: { type: storySchema, default: () => ({}) },
    preferences: { type: preferencesSchema, default: () => ({}) },
    consent: { type: consentSchema, default: () => ({}) },
    internalNotes: { type: [internalNoteSchema], default: [] },
    currentStep: { type: Number, min: 1, max: 4, default: 1 },
    status: { type: String, enum: ["draft", "submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"], default: "draft", index: true },
    statusHistory: { type: [statusHistorySchema], default: [] },
    reviewerAssignments: { type: [reviewerAssignmentSchema], default: [] },
    reviewerAssignmentHistory: { type: [reviewerAssignmentHistorySchema], default: [] },
    emailVerifiedAt: { type: Date },
    accessTokenHash: { type: String, select: false },
    accessTokenExpiresAt: { type: Date, select: false },
    resumeTokenHash: { type: String, select: false },
    resumeTokenExpiresAt: { type: Date, select: false },
    resumeEmailStatus: { type: String, enum: ["pending", "sent", "failed", "notConfigured"], default: "pending" },
    resumeEmailSentAt: { type: Date },
    confirmationEmailStatus: { type: String, enum: ["pending", "sent", "failed", "notConfigured"], default: "pending" },
    confirmationEmailSentAt: { type: Date },
    submittedAt: { type: Date }
  },
  { timestamps: true }
);

fellowshipApplicationSchema.index({ accessTokenHash: 1 }, { sparse: true });
fellowshipApplicationSchema.index({ resumeTokenHash: 1 }, { sparse: true });
fellowshipApplicationSchema.index(
  { applicationCycle: 1, emailNormalized: 1 },
  { unique: true, partialFilterExpression: { status: "submitted" } }
);
fellowshipApplicationSchema.index(
  { applicationCycle: 1, emailNormalized: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ["submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"] } }, name: "uniq_cycle_applicant_after_submission" }
);
fellowshipApplicationSchema.index({ status: 1, submittedAt: -1 });
fellowshipApplicationSchema.index({ applicationCycle: 1, status: 1, submittedAt: -1 });
fellowshipApplicationSchema.index({ applicationCycle: 1, status: 1, createdAt: -1 });
fellowshipApplicationSchema.index({ "personalDetails.firstName": 1 });
fellowshipApplicationSchema.index({ "personalDetails.lastName": 1 });
fellowshipApplicationSchema.index({ "personalDetails.email": 1 });

export const FellowshipApplication = mongoose.model("FellowshipApplication", fellowshipApplicationSchema);

export async function ensureFellowshipApplicationIndexes() {
  return FellowshipApplication.createIndexes();
}
