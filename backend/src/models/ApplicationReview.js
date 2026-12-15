import mongoose from "mongoose";

const criterionScoreSchema = new mongoose.Schema({
  key: { type: String, required: true },
  label: { type: String, required: true },
  description: { type: String, required: true },
  guidance: { type: String, required: true },
  maxScore: { type: Number, required: true },
  weight: { type: Number, required: true },
  score: { type: Number, min: 0 },
  comment: { type: String, trim: true, maxlength: 1500, default: "" }
}, { _id: false });

const applicationReviewSchema = new mongoose.Schema({
  application: { type: mongoose.Schema.Types.ObjectId, ref: "FellowshipApplication", required: true, index: true },
  cycle: { type: mongoose.Schema.Types.ObjectId, ref: "ApplicationCycle", required: true, index: true },
  reviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  revision: { type: Number, required: true, min: 1 },
  supersedes: { type: mongoose.Schema.Types.ObjectId, ref: "ApplicationReview", default: null },
  status: { type: String, enum: ["draft", "submitted"], default: "draft", index: true },
  criteriaVersion: { type: Number, required: true },
  criteriaSnapshot: { type: [criterionScoreSchema], required: true },
  overallScore: { type: Number, min: 0, max: 100 },
  recommendation: { type: String, enum: ["shortlist", "waitlist", "accept", "reject", "discuss"], default: "discuss" },
  overallComment: { type: String, trim: true, maxlength: 3000, default: "" },
  submittedAt: { type: Date }
}, { timestamps: true });

applicationReviewSchema.index({ application: 1, reviewer: 1, revision: -1 });
applicationReviewSchema.index({ cycle: 1, status: 1, overallScore: -1 });
applicationReviewSchema.index({ application: 1, reviewer: 1 }, { unique: true, partialFilterExpression: { status: "draft" } });

export const ApplicationReview = mongoose.model("ApplicationReview", applicationReviewSchema);
