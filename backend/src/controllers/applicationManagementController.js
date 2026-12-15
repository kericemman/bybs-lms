import { once } from "node:events";
import mongoose from "mongoose";
import { FellowshipApplication } from "../models/FellowshipApplication.js";
import { ApplicationReview } from "../models/ApplicationReview.js";
import { ApplicationCycle } from "../models/ApplicationCycle.js";
import { User } from "../models/User.js";
import { SystemLog } from "../models/SystemLog.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { sanitizePlainText } from "../utils/sanitizeRichText.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function utcDateRange(from, to, field) {
  const range = {};
  if (from) range.$gte = from;
  if (to) {
    const end = new Date(to);
    if (end.getUTCHours() === 0 && end.getUTCMinutes() === 0 && end.getUTCSeconds() === 0 && end.getUTCMilliseconds() === 0) {
      end.setUTCDate(end.getUTCDate() + 1);
      range.$lt = end;
    } else {
      range.$lte = end;
    }
  }
  return Object.keys(range).length ? { [field]: range } : {};
}

function commonApplicationFilter(query = {}, { status = "submitted" } = {}) {
  const filter = {};
  if (status !== "all") filter.status = status;
  if (query.cycle) filter.applicationCycle = new mongoose.Types.ObjectId(query.cycle);
  if (query.country) filter["personalDetails.country"] = query.country;
  if (query.ageRange) filter["personalDetails.ageRange"] = query.ageRange;
  if (query.availabilityConfirmed !== undefined) {
    filter["preferences.availabilityConfirmed"] = query.availabilityConfirmed === "true";
  }

  const tokens = String(query.search || "").trim().split(/\s+/).filter(Boolean).slice(0, 8);
  if (tokens.length) {
    filter.$and = tokens.map((token) => {
      const expression = new RegExp(escapeRegex(token), "i");
      return {
        $or: [
          { "personalDetails.firstName": expression },
          { "personalDetails.lastName": expression },
          { "personalDetails.email": expression },
          { applicationReference: expression }
        ]
      };
    });
  }

  if (query.from || query.to) {
    const dateField = status === "draft" ? "createdAt" : "submittedAt";
    const rangeFilter = utcDateRange(query.from, query.to, dateField);
    if (status === "all") {
      filter.$and = [...(filter.$and || []), {
        $or: [
          { status: "draft", ...utcDateRange(query.from, query.to, "createdAt") },
          { status: { $in: ["submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"] }, ...utcDateRange(query.from, query.to, "submittedAt") }
        ]
      }];
    } else Object.assign(filter, rangeFilter);
  }

  return filter;
}

function startOfUtcDay(value = new Date()) {
  const date = new Date(value);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function startOfNextUtcDay(value = new Date()) {
  const date = startOfUtcDay(value);
  date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

function startOfUtcWeek(value = new Date()) {
  const date = startOfUtcDay(value);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date;
}

function breakdown(path, { unwind = false } = {}) {
  return [
    ...(unwind ? [{ $unwind: { path: `$${path}`, preserveNullAndEmptyArrays: true } }] : []),
    { $group: { _id: { $ifNull: [`$${path}`, "Not specified"] }, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 25 },
    { $project: { _id: 0, label: { $toString: "$_id" }, count: 1 } }
  ];
}

function toStatsBreakdown(rows = []) {
  return rows.map((row) => ({ label: row.label, count: row.count }));
}

export const getApplicationOverview = asyncHandler(async (req, res) => {
  if (req.user.role === "adminManager") {
    const match = { reviewerAssignments: { $elemMatch: { reviewer: req.user._id, active: true } }, status: { $ne: "draft" }, ...(req.query.cycle ? { applicationCycle: new mongoose.Types.ObjectId(req.query.cycle) } : {}) };
    const [assigned, completedRows] = await Promise.all([
      FellowshipApplication.find(match).select("_id status reviewerAssignments").lean(),
      ApplicationReview.aggregate([{ $match: { reviewer: req.user._id, status: "submitted", ...(req.query.cycle ? { cycle: new mongoose.Types.ObjectId(req.query.cycle) } : {}) } }, { $sort: { revision: -1 } }, { $group: { _id: "$application" } }, { $count: "count" }])
    ]);
    const counts = Object.fromEntries(["submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected"].map((status) => [status, assigned.filter((item) => item.status === status).length]));
    const [cycle, acceptedCount] = req.query.cycle ? await Promise.all([ApplicationCycle.findById(req.query.cycle).select("maximumAdmissions"), FellowshipApplication.countDocuments({ applicationCycle: req.query.cycle, status: "accepted" })]) : [null, 0];
    const capacity = cycle?.maximumAdmissions ? { maximum: cycle.maximumAdmissions, accepted: acceptedCount, remaining: Math.max(0, cycle.maximumAdmissions - acceptedCount) } : null;
    return res.json({ data: { totals: { submitted: assigned.length, today: 0, thisWeek: 0, incomplete: 0 }, admissions: { counts: { ...counts, awaitingReview: counts.submitted, completedReviews: completedRows[0]?.count || 0 }, reviewerWorkload: [{ reviewerId: String(req.user._id), name: req.user.name, assigned: assigned.length, completed: completedRows[0]?.count || 0 }], capacity }, dateBasis: "UTC" } });
  }
  const now = new Date();
  const submittedFilter = commonApplicationFilter(req.query);
  const incompleteFilter = {
    status: "draft",
    ...(req.query.cycle ? { applicationCycle: new mongoose.Types.ObjectId(req.query.cycle) } : {}),
    ...utcDateRange(req.query.from, req.query.to, "createdAt")
  };

  const [result] = await FellowshipApplication.aggregate([
    { $facet: {
      totals: [
        { $match: submittedFilter },
        { $group: {
          _id: null,
          total: { $sum: 1 },
          today: { $sum: { $cond: [{ $and: [
            { $gte: ["$submittedAt", startOfUtcDay(now)] },
            { $lt: ["$submittedAt", startOfNextUtcDay(now)] }
          ] }, 1, 0] } },
          thisWeek: { $sum: { $cond: [{ $and: [
            { $gte: ["$submittedAt", startOfUtcWeek(now)] },
            { $lte: ["$submittedAt", now] }
          ] }, 1, 0] } }
        } }
      ],
      incomplete: [{ $match: incompleteFilter }, { $count: "count" }],
      byCycle: [
        { $match: submittedFilter },
        { $group: { _id: "$applicationCycle", count: { $sum: 1 } } },
        { $lookup: { from: "applicationcycles", localField: "_id", foreignField: "_id", as: "cycle" } },
        { $project: { _id: 0, label: { $ifNull: [{ $arrayElemAt: ["$cycle.name", 0] }, "Cycle unavailable"] }, count: 1 } },
        { $sort: { count: -1, label: 1 } }, { $limit: 25 }
      ],
      byCountry: [{ $match: submittedFilter }, ...breakdown("personalDetails.country")],
      byAgeRange: [{ $match: submittedFilter }, ...breakdown("personalDetails.ageRange")],
      byGrowthFocus: [{ $match: submittedFilter }, ...breakdown("preferences.growthFocusAreas", { unwind: true })],
      byReferralSource: [{ $match: submittedFilter }, ...breakdown("preferences.howHeardAboutBybs")],
      byAvailability: [{ $match: submittedFilter }, { $group: { _id: "$preferences.availabilityConfirmed", count: { $sum: 1 } } }, { $project: { _id: 0, label: { $switch: { branches: [{ case: { $eq: ["$_id", true] }, then: "Confirmed" }, { case: { $eq: ["$_id", false] }, then: "Not confirmed" }], default: "Not specified" } }, count: 1 } }, { $sort: { count: -1 } }],
      byDeviceAccess: [{ $match: submittedFilter }, ...breakdown("preferences.computerAccess")],
      byInternetReadiness: [{ $match: submittedFilter }, ...breakdown("preferences.internetReadiness")]
    } }
  ]);

  const totals = result?.totals?.[0] || { total: 0, today: 0, thisWeek: 0 };
  const admissionFilter = { status: { $ne: "draft" }, ...(req.query.cycle ? { applicationCycle: new mongoose.Types.ObjectId(req.query.cycle) } : {}) };
  const statuses = ["submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected"];
  const [statusCounts, completedReviewRows, reviewers] = await Promise.all([
    Promise.all(statuses.map(async (status) => [status, await FellowshipApplication.countDocuments({ ...admissionFilter, status })])),
    ApplicationReview.aggregate([
      { $match: { status: "submitted", ...(req.query.cycle ? { cycle: new mongoose.Types.ObjectId(req.query.cycle) } : {}) } },
      { $sort: { revision: -1 } }, { $group: { _id: { application: "$application", reviewer: "$reviewer" } } },
      { $group: { _id: "$_id.reviewer", completed: { $sum: 1 } } }
    ]),
    User.find({ role: { $in: ["admin", "adminManager", "superAdmin"] }, status: "active" }).select("name role").lean()
  ]);
  const statusSummary = Object.fromEntries(statusCounts);
  const applicationIds = await FellowshipApplication.find(admissionFilter).distinct("_id");
  const workload = await FellowshipApplication.aggregate([
    { $match: { _id: { $in: applicationIds } } }, { $unwind: "$reviewerAssignments" },
    { $match: { "reviewerAssignments.active": true } }, { $group: { _id: "$reviewerAssignments.reviewer", assigned: { $sum: 1 } } }
  ]);
  const assignedByReviewer = new Map(workload.map((item) => [String(item._id), item.assigned]));
  const completedByReviewer = new Map(completedReviewRows.map((item) => [String(item._id), item.completed]));
  let capacity = null;
  if (req.query.cycle) {
    const cycle = await ApplicationCycle.findById(req.query.cycle).select("maximumAdmissions");
    if (cycle?.maximumAdmissions) capacity = { maximum: cycle.maximumAdmissions, accepted: statusSummary.accepted || 0, remaining: Math.max(0, cycle.maximumAdmissions - (statusSummary.accepted || 0)) };
  }
  res.json({ data: {
    totals: { submitted: totals.total || 0, today: totals.today || 0, thisWeek: totals.thisWeek || 0, incomplete: result?.incomplete?.[0]?.count || 0 },
    byCycle: toStatsBreakdown(result?.byCycle),
    byCountry: toStatsBreakdown(result?.byCountry),
    byAgeRange: toStatsBreakdown(result?.byAgeRange),
    byGrowthFocus: toStatsBreakdown(result?.byGrowthFocus),
    byReferralSource: toStatsBreakdown(result?.byReferralSource),
    byAvailability: toStatsBreakdown(result?.byAvailability),
    byDeviceAccess: toStatsBreakdown(result?.byDeviceAccess),
    byInternetReadiness: toStatsBreakdown(result?.byInternetReadiness),
    admissions: {
      counts: {
        ...statusSummary,
        awaitingReview: await FellowshipApplication.countDocuments({ ...admissionFilter, status: "submitted", reviewerAssignments: { $not: { $elemMatch: { active: true } } } }),
        completedReviews: completedReviewRows.reduce((sum, item) => sum + item.completed, 0)
      },
      reviewerWorkload: reviewers.map((reviewer) => ({ reviewerId: String(reviewer._id), name: reviewer.name, role: reviewer.role, assigned: assignedByReviewer.get(String(reviewer._id)) || 0, completed: completedByReviewer.get(String(reviewer._id)) || 0 })),
      capacity
    },
    dateBasis: "UTC"
  } });
});

export const listFellowshipApplications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = commonApplicationFilter(req.query, { status: req.query.status });
  if (req.user.role === "adminManager") {
    filter.status = { $ne: "draft" };
    filter.reviewerAssignments = { $elemMatch: { reviewer: req.user._id, active: true } };
  }
  const direction = req.query.sortOrder === "asc" ? 1 : -1;
  const sort = {
    submittedAt: { submittedAt: direction, createdAt: -1 },
    name: { "personalDetails.firstName": direction, "personalDetails.lastName": direction },
    email: { "personalDetails.email": direction },
    country: { "personalDetails.country": direction },
    cycle: { applicationCycle: direction }
  }[req.query.sortBy];

  const [applications, total] = await Promise.all([
    FellowshipApplication.find(filter)
      .select("applicationReference status submittedAt createdAt personalDetails.firstName personalDetails.lastName personalDetails.email personalDetails.country personalDetails.ageRange personalDetails.occupation preferences.availabilityConfirmed applicationCycle")
      .populate("applicationCycle", "name slug timezone")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    FellowshipApplication.countDocuments(filter)
  ]);

  res.json(paginatedResponse({ data: applications, total, page, limit }));
});

export const getFellowshipApplication = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id, status: { $ne: "draft" } };
  if (req.user.role === "adminManager") filter.reviewerAssignments = { $elemMatch: { reviewer: req.user._id, active: true } };
  const selection = "applicationReference status statusHistory reviewerAssignments reviewerAssignmentHistory submittedAt createdAt personalDetails story preferences consent applicationCycle cohort" + (req.user.role === "adminManager" ? "" : " internalNotes");
  const application = await FellowshipApplication.findOne(filter)
    .select(selection)
    .populate("applicationCycle", "name slug applicationsOpenAt applicationsCloseAt fellowshipStartAt fellowshipEndAt timezone sessionSchedule")
    .populate("cohort", "title")
    .populate("reviewerAssignments.reviewer", "name role")
    .populate("internalNotes.author", "name role");
  if (!application) throw new ApiError(404, "Submitted application not found");
  if (req.user.role === "adminManager") application.set("internalNotes", undefined);
  res.json({ data: application });
});

export const addApplicationNote = asyncHandler(async (req, res) => {
  if (req.user.role === "adminManager") throw new ApiError(403, "Reviewers cannot create administrative notes");
  const application = await FellowshipApplication.findOne({ _id: req.params.id, status: { $ne: "draft" } });
  if (!application) throw new ApiError(404, "Submitted application not found");
  const content = sanitizePlainText(req.body.content).trim();
  if (!content) throw new ApiError(400, "Note content is required");
  application.internalNotes.push({ author: req.user._id, content });
  await application.save();
  await application.populate("internalNotes.author", "name role");
  res.status(201).json({ data: application.internalNotes.at(-1) });
});

export const updateApplicationNote = asyncHandler(async (req, res) => {
  if (req.user.role === "adminManager") throw new ApiError(403, "Reviewers cannot edit administrative notes");
  const application = await FellowshipApplication.findOne({ _id: req.params.id, status: { $ne: "draft" } });
  if (!application) throw new ApiError(404, "Submitted application not found");
  const note = application.internalNotes.id(req.params.noteId);
  if (!note) throw new ApiError(404, "Internal note not found");
  const content = sanitizePlainText(req.body.content).trim();
  if (!content) throw new ApiError(400, "Note content is required");
  note.content = content;
  await application.save();
  await application.populate("internalNotes.author", "name role");
  res.json({ data: application.internalNotes.id(req.params.noteId) });
});

function csvCell(value) {
  let text = value == null ? "" : value instanceof Date ? value.toISOString() : String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

const exportHeaders = [
  "Application reference", "Applicant first name", "Applicant last name", "Email", "Phone", "Country", "City",
  "Professional profile", "Age range", "Occupation", "Current stage of life", "Why join BYBS", "Growth goals",
  "Current challenge", "Community contribution", "Availability confirmed", "Growth focus areas", "Referral source",
  "Other referral details", "Computer access", "Internet readiness", "Fellowship cycle", "Cohort", "Submitted at",
  "Consent version", "Consent recorded at", "Privacy policy"
];

function exportValues(application) {
  const details = application.personalDetails || {};
  const story = application.story || {};
  const preferences = application.preferences || {};
  const consent = application.consent || {};
  return [
    application.applicationReference, details.firstName, details.lastName, details.email, details.phone, details.country,
    details.city, details.professionalProfile, details.ageRange, details.occupation, details.currentStageOfLife,
    story.whyJoin, story.growthGoals, story.currentChallenge, story.communityContribution,
    preferences.availabilityConfirmed, (preferences.growthFocusAreas || []).join("; "), preferences.howHeardAboutBybs,
    preferences.otherReferral, preferences.computerAccess, preferences.internetReadiness,
    application.applicationCycle?.name, application.cohort?.title, application.submittedAt, consent.version,
    consent.acceptedAt, consent.privacyPolicyUrl
  ];
}

export const exportFellowshipApplications = asyncHandler(async (req, res) => {
  if (req.user.role === "adminManager") throw new ApiError(403, "Reviewers cannot export applicant records");
  const filter = commonApplicationFilter(req.query);
  filter.status = "submitted";
  const recordCount = await FellowshipApplication.countDocuments(filter);
  await SystemLog.create({
    user: req.user._id,
    action: "APPLICATION_EXPORT_CSV",
    statusCode: 200,
    route: "/api/admin/applications/export",
    metadata: { format: "csv", recordCount, filterKeys: Object.keys(req.query).filter((key) => ["cycle", "from", "to", "search", "country", "ageRange", "availabilityConfirmed"].includes(key)) }
  });

  res.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="bybs-applications-${new Date().toISOString().slice(0, 10)}.csv"`,
    "Cache-Control": "no-store, private, max-age=0",
    "X-Content-Type-Options": "nosniff"
  });
  res.write(`${exportHeaders.map(csvCell).join(",")}\r\n`);
  const cursor = FellowshipApplication.find(filter)
    .select("applicationReference submittedAt personalDetails story preferences consent applicationCycle cohort")
    .populate("applicationCycle", "name")
    .populate("cohort", "title")
    .sort({ submittedAt: -1 })
    .lean()
    .cursor();

  try {
    for await (const application of cursor) {
      if (!res.write(`${exportValues(application).map(csvCell).join(",")}\r\n`)) await once(res, "drain");
    }
    res.end();
  } catch (error) {
    await cursor.close().catch(() => {});
    if (res.headersSent) res.destroy(error);
    else throw error;
  }
});
