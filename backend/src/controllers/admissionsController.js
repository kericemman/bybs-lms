import crypto from "node:crypto";
import mongoose from "mongoose";
import { ApplicationCommunication } from "../models/ApplicationCommunication.js";
import { ApplicationCycle } from "../models/ApplicationCycle.js";
import { FellowshipApplication } from "../models/FellowshipApplication.js";
import { ApplicationReview } from "../models/ApplicationReview.js";
import { SystemLog } from "../models/SystemLog.js";
import { User } from "../models/User.js";
import { emailConfigured, sendEmail } from "../services/emailService.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const DECISION_ROLES = ["admin", "superAdmin"];
const REVIEWER_ROLES = ["adminManager"];
const LABELS = { shortlisted: "Shortlisted", waitlisted: "Waitlisted", accepted: "Accepted", unsuccessful: "Unsuccessful" };
const DECISION_STATUS = { shortlisted: "shortlisted", waitlisted: "waitlisted", accepted: "accepted", unsuccessful: "rejected" };
const TRANSITIONS = {
  submitted: ["underReview", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"],
  underReview: ["shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"],
  shortlisted: ["waitlisted", "accepted", "rejected", "withdrawn"],
  waitlisted: ["shortlisted", "accepted", "rejected", "withdrawn"],
  accepted: ["withdrawn"], rejected: [], withdrawn: [], draft: []
};

function isDecisionMaker(user) { return DECISION_ROLES.includes(user.role); }
function oid(value) { return new mongoose.Types.ObjectId(value); }
function isAssigned(application, reviewerId) { return application.reviewerAssignments?.some((item) => item.active && String(item.reviewer) === String(reviewerId)); }
function requireDecisionMaker(user) { if (!isDecisionMaker(user)) throw new ApiError(403, "Only authorized decision-makers can perform this action"); }
async function applicationForReviewer(id, user) {
  const filter = { _id: id, status: { $ne: "draft" } };
  if (REVIEWER_ROLES.includes(user.role)) filter.reviewerAssignments = { $elemMatch: { reviewer: user._id, active: true } };
  const app = await FellowshipApplication.findOne(filter).populate("applicationCycle", "name criteriaVersion assessmentCriteria maximumAdmissions").populate("cohort", "title");
  if (!app) throw new ApiError(404, "Application not found");
  return app;
}

function buildEmail(application, cycle, type) {
  const safe = (value) => String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const name = safe(application.personalDetails.firstName || "there");
  const cycleName = safe(cycle.name);
  const reference = safe(application.applicationReference);
  const text = type === "accepted"
    ? `We are pleased to inform you that your application for ${cycleName} has been accepted. This is a selection notification. Further admission confirmation and onboarding instructions will follow.`
    : type === "shortlisted"
      ? `Your application for ${cycleName} has been shortlisted. The BYBS team will share any further updates with you.`
      : type === "waitlisted"
        ? `Your application for ${cycleName} has been placed on the waiting list. We will contact you if your status changes.`
        : `Thank you for applying to ${cycleName}. We are unable to offer you a place in this cycle.`;
  const subject = `BYBS Fellowship application update: ${LABELS[type]}`;
  const html = `<!doctype html><html><body style="margin:0;background:#fff;font:15px Arial,sans-serif;color:#111827"><main style="max-width:600px;margin:16px auto;padding:20px;border:1px solid #e5e7eb"><p style="font-weight:700;color:#00337c">Build Your Best Self</p><h1 style="font-size:22px;color:#10233f">Hi ${name},</h1><p style="line-height:1.7">${text}</p><p style="color:#6b7280;font-size:13px">Application reference: ${reference}</p><p style="font-size:13px;color:#6b7280">Build Your Best Self · Inspire, Heal, Evolve</p></main></body></html>`;
  return { subject, html };
}

export const updateCycleCriteria = asyncHandler(async (req, res) => {
  requireDecisionMaker(req.user);
  const cycle = await ApplicationCycle.findById(req.params.id);
  if (!cycle) throw new ApiError(404, "Application cycle not found");
  if (await ApplicationReview.exists({ cycle: cycle._id })) throw new ApiError(409, "Assessment criteria are locked after review work begins");
  cycle.assessmentCriteria = req.body.criteria;
  cycle.criteriaVersion += 1;
  cycle.updatedBy = req.user._id;
  await cycle.save();
  res.json({ data: { criteria: cycle.assessmentCriteria, criteriaVersion: cycle.criteriaVersion } });
});

export const assignApplicationReviewers = asyncHandler(async (req, res) => {
  requireDecisionMaker(req.user);
  const app = await FellowshipApplication.findOne({ _id: req.params.id, status: { $ne: "draft" } });
  if (!app) throw new ApiError(404, "Application not found");
  const ids = [...new Set(req.body.reviewerIds.map(String))];
  const reviewers = ids.length ? await User.find({ _id: { $in: ids }, role: { $in: [...DECISION_ROLES, ...REVIEWER_ROLES] }, status: "active" }).select("_id") : [];
  if (reviewers.length !== ids.length) throw new ApiError(400, "Every reviewer must be an active administrator account");
  const next = new Set(ids);
  const active = app.reviewerAssignments.filter((item) => item.active);
  for (const item of active) if (!next.has(String(item.reviewer))) {
    item.active = false;
    app.reviewerAssignmentHistory.push({ reviewer: item.reviewer, actor: req.user._id, action: "removed" });
  }
  for (const id of ids) if (!active.some((item) => String(item.reviewer) === id)) {
    app.reviewerAssignments.push({ reviewer: id, assignedBy: req.user._id });
    app.reviewerAssignmentHistory.push({ reviewer: id, actor: req.user._id, action: active.length ? "reassigned" : "assigned" });
  }
  if (ids.length && app.status === "submitted") {
    app.status = "underReview";
    app.statusHistory.push({ from: "submitted", to: "underReview", reason: req.body.reason || "Reviewer assigned", actor: req.user._id });
  }
  await app.save();
  await SystemLog.create({ user: req.user._id, action: "APPLICATION_REVIEWERS_ASSIGNED", statusCode: 200, route: req.originalUrl, metadata: { applicationId: String(app._id), reviewerCount: ids.length } });
  res.json({ data: { reviewerAssignments: app.reviewerAssignments.filter((item) => item.active) } });
});

export const bulkAssignApplicationReviewers = asyncHandler(async (req, res) => {
  requireDecisionMaker(req.user);
  const reviewerIds = [...new Set(req.body.reviewerIds.map(String))];
  const applicationIds = [...new Set(req.body.applicationIds.map(String))];
  const reviewers = await User.find({ _id: { $in: reviewerIds }, role: { $in: [...DECISION_ROLES, ...REVIEWER_ROLES] }, status: "active" }).select("_id");
  if (reviewers.length !== reviewerIds.length) throw new ApiError(400, "Every reviewer must be an active administrator account");
  const results = await Promise.all(applicationIds.map(async (id) => {
    const app = await FellowshipApplication.findOne({ _id: id, status: { $ne: "draft" } });
    if (!app) return { id, assigned: false };
    const old = app.reviewerAssignments.filter((item) => item.active);
    for (const item of old) if (!reviewerIds.includes(String(item.reviewer))) { item.active = false; app.reviewerAssignmentHistory.push({ reviewer: item.reviewer, actor: req.user._id, action: "removed" }); }
    for (const reviewer of reviewerIds) if (!old.some((item) => String(item.reviewer) === reviewer)) {
      app.reviewerAssignments.push({ reviewer, assignedBy: req.user._id });
      app.reviewerAssignmentHistory.push({ reviewer, actor: req.user._id, action: old.length ? "reassigned" : "assigned" });
    }
    if (app.status === "submitted") { app.status = "underReview"; app.statusHistory.push({ from: "submitted", to: "underReview", reason: "Reviewer assigned", actor: req.user._id }); }
    await app.save();
    return { id, assigned: true };
  }));
  await SystemLog.create({ user: req.user._id, action: "APPLICATION_REVIEWERS_BULK_ASSIGNED", statusCode: 200, route: req.originalUrl, metadata: { applicationCount: results.filter((item) => item.assigned).length, reviewerCount: reviewerIds.length } });
  res.json({ data: results });
});

export const getApplicationReviews = asyncHandler(async (req, res) => {
  const app = await applicationForReviewer(req.params.id, req.user);
  const filter = { application: app._id };
  if (REVIEWER_ROLES.includes(req.user.role)) filter.reviewer = req.user._id;
  const reviews = await ApplicationReview.find(filter).populate("reviewer", "name role").sort({ revision: -1 }).lean();
  res.json({ data: { criteria: app.applicationCycle.assessmentCriteria, criteriaVersion: app.applicationCycle.criteriaVersion, reviews } });
});

export const saveApplicationReviewDraft = asyncHandler(async (req, res) => {
  if (!isDecisionMaker(req.user) && !REVIEWER_ROLES.includes(req.user.role)) throw new ApiError(403, "You cannot assess applications");
  const app = await applicationForReviewer(req.params.id, req.user);
  if (REVIEWER_ROLES.includes(req.user.role) && !isAssigned(app, req.user._id)) throw new ApiError(403, "This application is not assigned to you");
  const cycle = app.applicationCycle;
  const criteria = cycle.assessmentCriteria;
  const snapshot = (criterion) => criterion.toObject?.() || criterion;
  const scoreByKey = new Map(req.body.scores.map((item) => [item.key, item]));
  if (scoreByKey.size !== req.body.scores.length || req.body.scores.some((item) => !criteria.some((criterion) => criterion.key === item.key && (item.score === undefined || item.score <= criterion.maxScore)))) throw new ApiError(400, "Scores must match configured criteria and maximum scores");
  const latest = await ApplicationReview.findOne({ application: app._id, reviewer: req.user._id }).sort({ revision: -1 });
  let draft = await ApplicationReview.findOne({ application: app._id, reviewer: req.user._id, status: "draft" });
  if (!draft) {
    draft = await ApplicationReview.create({ application: app._id, cycle: cycle._id, reviewer: req.user._id, revision: (latest?.revision || 0) + 1, supersedes: latest?._id || null, criteriaVersion: cycle.criteriaVersion, criteriaSnapshot: criteria.map((criterion) => ({ ...snapshot(criterion), ...(scoreByKey.has(criterion.key) ? scoreByKey.get(criterion.key) : {}) })) });
  }
  draft.criteriaVersion = cycle.criteriaVersion;
  draft.criteriaSnapshot = criteria.map((criterion) => ({ ...snapshot(criterion), ...(scoreByKey.has(criterion.key) ? scoreByKey.get(criterion.key) : {}) }));
  draft.recommendation = req.body.recommendation || draft.recommendation;
  draft.overallComment = req.body.overallComment ?? draft.overallComment;
  const scored = draft.criteriaSnapshot.filter((item) => item.score !== undefined);
  draft.overallScore = scored.length === criteria.length ? Number(scored.reduce((sum, item) => sum + (item.score / item.maxScore) * item.weight, 0).toFixed(2)) : undefined;
  await draft.save();
  res.json({ data: draft });
});

export const submitApplicationReview = asyncHandler(async (req, res) => {
  if (!isDecisionMaker(req.user) && !REVIEWER_ROLES.includes(req.user.role)) throw new ApiError(403, "You cannot assess applications");
  const app = await applicationForReviewer(req.params.id, req.user);
  if (REVIEWER_ROLES.includes(req.user.role) && !isAssigned(app, req.user._id)) throw new ApiError(403, "This application is not assigned to you");
  const draft = await ApplicationReview.findOne({ application: app._id, reviewer: req.user._id, status: "draft" });
  if (!draft || draft.criteriaSnapshot.length !== 5 || draft.criteriaSnapshot.some((item) => item.score === undefined || item.score > item.maxScore)) throw new ApiError(409, "Score every criterion before submitting the review");
  draft.overallScore = Number(draft.criteriaSnapshot.reduce((sum, item) => sum + (item.score / item.maxScore) * item.weight, 0).toFixed(2));
  draft.status = "submitted";
  draft.submittedAt = new Date();
  await draft.save();
  await SystemLog.create({ user: req.user._id, action: "APPLICATION_REVIEW_SUBMITTED", statusCode: 200, route: req.originalUrl, metadata: { applicationId: String(app._id), reviewId: String(draft._id), revision: draft.revision, criteriaVersion: draft.criteriaVersion } });
  res.json({ data: draft });
});

export const updateApplicationDecision = asyncHandler(async (req, res) => {
  requireDecisionMaker(req.user);
  const app = await FellowshipApplication.findOne({ _id: req.params.id, status: { $ne: "draft" } });
  if (!app) throw new ApiError(404, "Application not found");
  const allowed = TRANSITIONS[app.status] || [];
  if (!allowed.includes(req.body.status)) throw new ApiError(409, `Cannot move an application from ${app.status} to ${req.body.status}`);
  if (["accepted", "rejected", "withdrawn"].includes(req.body.status) && !req.body.reason?.trim()) throw new ApiError(400, "A reason is required for this decision");
  const previous = app.status;
  const event = { from: previous, to: req.body.status, reason: req.body.reason || "", actor: req.user._id, createdAt: new Date() };
  let capacityLockToken = "";
  if (req.body.status === "accepted") {
    const cycle = await ApplicationCycle.findById(app.applicationCycle).select("maximumAdmissions");
    if (cycle?.maximumAdmissions) {
      capacityLockToken = crypto.randomUUID();
      const now = new Date();
      const lock = await ApplicationCycle.findOneAndUpdate({
        _id: cycle._id,
        $or: [{ admissionDecisionLockExpiresAt: { $lt: now } }, { admissionDecisionLockExpiresAt: { $exists: false } }]
      }, { $set: { admissionDecisionLockToken: capacityLockToken, admissionDecisionLockExpiresAt: new Date(now.getTime() + 30_000) } }, { new: true });
      if (!lock) throw new ApiError(409, "Another admission decision is being processed for this cycle. Please retry shortly.");
      try {
        const acceptedCount = await FellowshipApplication.countDocuments({ applicationCycle: app.applicationCycle, status: "accepted", _id: { $ne: app._id } });
        if (acceptedCount >= cycle.maximumAdmissions && !req.body.confirmCapacityOverride) throw new ApiError(409, "Admission capacity reached. Confirm to proceed beyond the configured capacity.", { capacityWarning: true, maximumAdmissions: cycle.maximumAdmissions, acceptedCount });
        const updated = await FellowshipApplication.findOneAndUpdate({ _id: app._id, status: previous }, { $set: { status: req.body.status }, $push: { statusHistory: event } }, { new: true, runValidators: true });
        if (!updated) throw new ApiError(409, "This application changed while the decision was being made. Refresh and try again.");
        app.status = updated.status;
        app.statusHistory = updated.statusHistory;
      } finally {
        await ApplicationCycle.updateOne({ _id: cycle._id, admissionDecisionLockToken: capacityLockToken }, { $unset: { admissionDecisionLockToken: 1, admissionDecisionLockExpiresAt: 1 } });
      }
    }
  }
  if (!capacityLockToken) {
    const updated = await FellowshipApplication.findOneAndUpdate({ _id: app._id, status: previous }, { $set: { status: req.body.status }, $push: { statusHistory: event } }, { new: true, runValidators: true });
    if (!updated) throw new ApiError(409, "This application changed while the decision was being made. Refresh and try again.");
    app.status = updated.status;
    app.statusHistory = updated.statusHistory;
  }
  await SystemLog.create({ user: req.user._id, action: "APPLICATION_STATUS_CHANGED", statusCode: 200, route: req.originalUrl, metadata: { applicationId: String(app._id), from: previous, to: app.status, reasonProvided: Boolean(req.body.reason), capacityOverride: Boolean(req.body.confirmCapacityOverride) } });
  res.json({ data: { status: app.status, statusHistory: app.statusHistory } });
});

export const getSelectionWorkspace = asyncHandler(async (req, res) => {
  requireDecisionMaker(req.user);
  const { cycle, status, reviewStatus, allocation, minScore, maxScore, page, limit } = req.query;
  const filter = { status: status === "all" ? { $ne: "draft" } : status };
  if (cycle) filter.applicationCycle = oid(cycle);
  const applications = await FellowshipApplication.find(filter).select("applicationReference status submittedAt personalDetails.firstName personalDetails.lastName personalDetails.email applicationCycle reviewerAssignments").populate("applicationCycle", "name maximumAdmissions").populate("reviewerAssignments.reviewer", "name").sort({ submittedAt: -1 }).lean();
  const ids = applications.map((item) => item._id);
  const submittedReviews = await ApplicationReview.aggregate([
    { $match: { application: { $in: ids }, status: "submitted" } },
    { $sort: { revision: -1 } },
    { $group: { _id: { application: "$application", reviewer: "$reviewer" }, overallScore: { $first: "$overallScore" }, recommendation: { $first: "$recommendation" }, reviewId: { $first: "$_id" }, submittedAt: { $first: "$submittedAt" } } },
    { $group: { _id: "$_id.application", averageScore: { $avg: "$overallScore" }, reviews: { $sum: 1 }, recommendations: { $push: "$recommendation" }, latestSubmittedAt: { $max: "$submittedAt" } } }
  ]);
  const draftReviews = await ApplicationReview.find({ application: { $in: ids }, status: "draft" }).select("application").lean();
  const draftIds = new Set(draftReviews.map((item) => String(item.application)));
  const reviewMap = new Map(submittedReviews.map((item) => [String(item._id), item]));
  const filtered = applications.map((item) => {
    const reviewSummary = reviewMap.get(String(item._id)) || { averageScore: null, reviews: 0 };
    const hasDraft = draftIds.has(String(item._id));
    return { ...item, activeReviewers: (item.reviewerAssignments || []).filter((assignment) => assignment.active).map((assignment) => assignment.reviewer), reviewSummary: { ...reviewSummary, status: hasDraft ? (reviewSummary.reviews ? "amendmentDraft" : "inProgress") : reviewSummary.reviews ? "completed" : "notStarted" }, awaitingAllocation: !(item.reviewerAssignments || []).some((assignment) => assignment.active) };
  }).filter((item) => (item.reviewSummary.averageScore == null ? minScore == null && maxScore == null : (minScore == null || item.reviewSummary.averageScore >= minScore) && (maxScore == null || item.reviewSummary.averageScore <= maxScore)) && (reviewStatus === "all" || item.reviewSummary.status === reviewStatus) && (allocation === "all" || (allocation === "awaiting" ? item.awaitingAllocation : !item.awaitingAllocation)));
  const communicationRows = await ApplicationCommunication.find({ application: { $in: ids } }).select("application type status attempts sentAt createdAt").sort({ createdAt: -1 }).lean();
  const latestCommunication = new Map();
  const communicationHistory = new Map();
  for (const row of communicationRows) {
    const appId = String(row.application);
    if (!latestCommunication.has(appId)) latestCommunication.set(appId, row);
    if (!communicationHistory.has(appId)) communicationHistory.set(appId, []);
    if (communicationHistory.get(appId).length < 20) communicationHistory.get(appId).push(row);
  }
  filtered.forEach((item) => {
    item.latestCommunication = latestCommunication.get(String(item._id)) || null;
    item.communicationHistory = communicationHistory.get(String(item._id)) || [];
  });
  const pageItems = filtered.slice((page - 1) * limit, page * limit);
  res.json({ data: pageItems, meta: { total: filtered.length, page, limit, pages: Math.ceil(filtered.length / limit) } });
});

export const previewApplicantCommunication = asyncHandler(async (req, res) => {
  requireDecisionMaker(req.user);
  const app = await FellowshipApplication.findOne({ _id: req.query.applicationId, status: { $ne: "draft" } });
  if (!app) throw new ApiError(404, "Application not found");
  const expected = DECISION_STATUS[req.query.type];
  if (app.status !== expected) throw new ApiError(409, "Communication type must match the applicant's current status");
  const cycle = await ApplicationCycle.findById(app.applicationCycle).select("name");
  const template = buildEmail(app, cycle, req.query.type);
  res.json({ data: { ...template, recipient: app.personalDetails.email, applicantName: `${app.personalDetails.firstName} ${app.personalDetails.lastName}`, type: req.query.type } });
});

async function deliverCommunication(record, app, cycle, actorId) {
  if (!emailConfigured()) { record.status = "notConfigured"; record.attempts += 1; await record.save(); return; }
  record.status = "pending"; record.attempts += 1; record.failureCode = ""; await record.save();
  try {
    const mail = buildEmail(app, cycle, record.type);
    await sendEmail({ to: record.recipientEmail, ...mail });
    record.status = "sent"; record.sentAt = new Date();
  } catch {
    record.status = "failed"; record.failureCode = "provider_error";
  }
  await record.save();
  await SystemLog.create({ user: actorId, action: "APPLICATION_COMMUNICATION_DELIVERY", statusCode: 200, route: "/api/admin/applications/communications", metadata: { communicationId: String(record._id), applicationId: String(app._id), type: record.type, status: record.status, attempt: record.attempts } });
}

export const sendApplicantCommunications = asyncHandler(async (req, res) => {
  requireDecisionMaker(req.user);
  const expected = DECISION_STATUS[req.body.type];
  const applications = await FellowshipApplication.find({ _id: { $in: req.body.applicationIds }, status: expected });
  if (applications.length !== new Set(req.body.applicationIds).size) throw new ApiError(409, "Every application must exist and match the selected communication status");
  const rows = [];
  for (const app of applications) {
    const identity = `${req.body.operationKey}:${app._id}`;
    let record = await ApplicationCommunication.findOne({ application: app._id, operationKey: identity });
    let created = false;
    if (!record) {
      try {
        record = await ApplicationCommunication.create({ application: app._id, cycle: app.applicationCycle, recipientEmail: app.personalDetails.email, type: req.body.type, operationKey: identity, initiatedBy: req.user._id });
        created = true;
      } catch (error) {
        if (error.code !== 11000) throw error;
        record = await ApplicationCommunication.findOne({ application: app._id, operationKey: identity });
      }
    }
    if (created) {
      const cycle = await ApplicationCycle.findById(app.applicationCycle).select("name");
      await deliverCommunication(record, app, cycle, req.user._id);
    }
    rows.push(record);
  }
  res.status(202).json({ data: rows.map(({ _id, application, type, status, attempts, sentAt }) => ({ _id, application, type, status, attempts, sentAt })) });
});

export const retryApplicantCommunication = asyncHandler(async (req, res) => {
  requireDecisionMaker(req.user);
  const candidate = await ApplicationCommunication.findById(req.params.communicationId);
  if (!candidate) throw new ApiError(404, "Communication not found");
  const app = await FellowshipApplication.findById(candidate.application);
  if (!app || app.status !== DECISION_STATUS[candidate.type]) throw new ApiError(409, "Applicant status no longer matches this communication");
  const record = await ApplicationCommunication.findOneAndUpdate({ _id: req.params.communicationId, status: { $in: ["failed", "notConfigured"] } }, { $set: { status: "pending", initiatedBy: req.user._id } }, { new: true });
  if (!record) throw new ApiError(409, "Only failed or unconfigured communications can be retried");
  const cycle = await ApplicationCycle.findById(record.cycle).select("name");
  await deliverCommunication(record, app, cycle, req.user._id);
  res.json({ data: { _id: record._id, status: record.status, attempts: record.attempts, sentAt: record.sentAt } });
});

export const getAdmissionsOverview = asyncHandler(async (req, res) => {
  const cycleFilter = req.query.cycle ? { applicationCycle: oid(req.query.cycle) } : {};
  const assignedFilter = REVIEWER_ROLES.includes(req.user.role) ? { reviewerAssignments: { $elemMatch: { reviewer: req.user._id, active: true } } } : {};
  const match = { status: { $ne: "draft" }, ...cycleFilter, ...assignedFilter };
  const applications = await FellowshipApplication.find(match).select("status applicationCycle reviewerAssignments").lean();
  const [workload, submittedByReviewer] = await Promise.all([
    User.aggregate([{ $match: { role: { $in: [...DECISION_ROLES, ...REVIEWER_ROLES] }, status: "active" } }, { $project: { name: 1, role: 1 } }]),
    ApplicationReview.aggregate([{ $match: { application: { $in: applications.map((item) => item._id) }, status: "submitted" } }, { $sort: { revision: -1 } }, { $group: { _id: { application: "$application", reviewer: "$reviewer" } } }, { $group: { _id: "$_id.reviewer", completed: { $sum: 1 } } }])
  ]);
  const cycleId = req.query.cycle || null;
  const ids = applications.map((app) => app._id);
  const completedCounts = await ApplicationReview.aggregate([{ $match: { application: { $in: ids }, status: "submitted" } }, { $group: { _id: { application: "$application", reviewer: "$reviewer" } } }, { $group: { _id: "$_id.application" } }, { $count: "count" }]);
  const counts = Object.fromEntries(["submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected"].map((status) => [status, applications.filter((item) => item.status === status).length]));
  const completedByReviewer = new Map(submittedByReviewer.map((item) => [String(item._id), item.completed]));
  const reviewerWorkload = REVIEWER_ROLES.includes(req.user.role) ? [{ reviewerId: String(req.user._id), name: req.user.name, assigned: applications.length, completed: completedByReviewer.get(String(req.user._id)) || 0 }] : workload.map((reviewer) => {
    const assigned = applications.filter((app) => app.reviewerAssignments?.some((item) => item.active && String(item.reviewer) === String(reviewer._id)));
    return { reviewerId: String(reviewer._id), name: reviewer.name, assigned: assigned.length, completed: completedByReviewer.get(String(reviewer._id)) || 0 };
  });
  let capacity = null;
  if (cycleId) {
    const cycle = await ApplicationCycle.findById(cycleId).select("maximumAdmissions");
    if (cycle?.maximumAdmissions) capacity = { maximum: cycle.maximumAdmissions, accepted: counts.accepted, remaining: Math.max(0, cycle.maximumAdmissions - counts.accepted) };
  }
  res.json({ data: { counts: { ...counts, awaitingReview: applications.filter((item) => ["submitted", "underReview"].includes(item.status) && !(item.reviewerAssignments || []).some((assignment) => assignment.active)).length, completedReviews: completedCounts[0]?.count || 0 }, reviewerWorkload, capacity } });
});

export const listAdmissionsReviewers = asyncHandler(async (_req, res) => {
  const reviewers = await User.find({ role: { $in: [...DECISION_ROLES, ...REVIEWER_ROLES] }, status: "active" }).select("name role").sort({ name: 1 }).lean();
  res.json({ data: reviewers });
});
