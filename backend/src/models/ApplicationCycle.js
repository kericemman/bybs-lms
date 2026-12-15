import mongoose from "mongoose";

export const DEFAULT_ASSESSMENT_CRITERIA = [
  { key: "motivation", label: "Motivation for joining", description: "Motivation for joining the fellowship.", guidance: "Assess the applicant's reasons and readiness to engage.", maxScore: 5, weight: 20 },
  { key: "growthGoals", label: "Growth goals", description: "Clarity of personal and professional growth goals.", guidance: "Assess specificity, reflection and realistic direction.", maxScore: 5, weight: 20 },
  { key: "alignment", label: "Fellowship alignment", description: "Alignment with fellowship objectives.", guidance: "Assess how the fellowship addresses the applicant's stated goals.", maxScore: 5, weight: 20 },
  { key: "commitment", label: "Commitment and availability", description: "Commitment and availability for participation.", guidance: "Assess stated availability and commitment, without penalising access barriers.", maxScore: 5, weight: 20 },
  { key: "communityContribution", label: "Community contribution", description: "Potential contribution to the fellowship community.", guidance: "Assess the applicant's perspective and willingness to contribute.", maxScore: 5, weight: 20 }
];

const assessmentCriterionSchema = new mongoose.Schema({
  key: { type: String, enum: DEFAULT_ASSESSMENT_CRITERIA.map(({ key }) => key), required: true },
  label: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, required: true, trim: true, maxlength: 500 },
  guidance: { type: String, required: true, trim: true, maxlength: 1000 },
  maxScore: { type: Number, required: true, min: 1, max: 100 },
  weight: { type: Number, required: true, min: 1, max: 100 }
}, { _id: false });

const sessionScheduleSchema = new mongoose.Schema(
  {
    day: { type: String, enum: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"], required: true },
    startsAt: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true },
    endsAt: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true }
  },
  { _id: false }
);

const applicationCycleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    cohort: { type: mongoose.Schema.Types.ObjectId, ref: "Cohort", required: true, index: true },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 180 },
    description: { type: String, trim: true, maxlength: 1200, default: "" },
    applicationsOpenAt: { type: Date, required: true },
    applicationsCloseAt: { type: Date, required: true },
    fellowshipStartAt: { type: Date },
    fellowshipEndAt: { type: Date },
    sessionSchedule: { type: [sessionScheduleSchema], default: [] },
    timezone: { type: String, trim: true, default: "Africa/Harare", maxlength: 80 },
    eligibilityInfo: { type: String, trim: true, maxlength: 12000, default: "" },
    maximumAdmissions: { type: Number, min: 1, max: 100000 },
    assessmentCriteria: { type: [assessmentCriterionSchema], default: () => DEFAULT_ASSESSMENT_CRITERIA.map((item) => ({ ...item })) },
    criteriaVersion: { type: Number, min: 1, default: 1 },
    admissionDecisionLockToken: { type: String, select: false },
    admissionDecisionLockExpiresAt: { type: Date, select: false },
    publicationStatus: { type: String, enum: ["draft", "published", "archived"], default: "draft", index: true },
    applicationStatus: { type: String, enum: ["automatic", "closed"], default: "automatic" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
  },
  { timestamps: true }
);

applicationCycleSchema.index({ publicationStatus: 1, applicationsOpenAt: 1, applicationsCloseAt: 1 });

export const ApplicationCycle = mongoose.model("ApplicationCycle", applicationCycleSchema);
