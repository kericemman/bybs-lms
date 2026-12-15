import mongoose from "mongoose";

const applicationCommunicationSchema = new mongoose.Schema({
  application: { type: mongoose.Schema.Types.ObjectId, ref: "FellowshipApplication", required: true, index: true },
  cycle: { type: mongoose.Schema.Types.ObjectId, ref: "ApplicationCycle", required: true, index: true },
  recipientEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 180 },
  type: { type: String, enum: ["shortlisted", "waitlisted", "accepted", "unsuccessful"], required: true },
  operationKey: { type: String, required: true, trim: true, maxlength: 120 },
  status: { type: String, enum: ["pending", "sent", "failed", "notConfigured"], default: "pending", index: true },
  attempts: { type: Number, default: 0, min: 0 },
  initiatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  failureCode: { type: String, trim: true, maxlength: 80, default: "" },
  sentAt: { type: Date }
}, { timestamps: true });

applicationCommunicationSchema.index({ application: 1, operationKey: 1 }, { unique: true });
export const ApplicationCommunication = mongoose.model("ApplicationCommunication", applicationCommunicationSchema);
