import mongoose from "mongoose";
import { ApplicationCycle } from "../models/ApplicationCycle.js";
import { ApplicationReview } from "../models/ApplicationReview.js";
import { Cohort } from "../models/Cohort.js";
import { effectiveApplicationStatus, publicApplicationCycle } from "../services/applicationCycleService.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { sanitizeRichText } from "../utils/sanitizeRichText.js";

function escapeRegex(value = "") {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function effectiveStatusFilter(status, now) {
  if (status === "draft") return { publicationStatus: "draft" };
  if (status === "archived") return { publicationStatus: "archived" };
  if (status === "upcoming") {
    return { publicationStatus: "published", applicationStatus: "automatic", applicationsOpenAt: { $gt: now } };
  }
  if (status === "open") {
    return {
      publicationStatus: "published",
      applicationStatus: "automatic",
      applicationsOpenAt: { $lte: now },
      applicationsCloseAt: { $gt: now }
    };
  }
  if (status === "closed") {
    return {
      publicationStatus: "published",
      $or: [
        { applicationStatus: "closed" },
        { applicationStatus: "automatic", applicationsCloseAt: { $lte: now } }
      ]
    };
  }
  return {};
}

function withEffectiveStatus(cycle, now = new Date()) {
  const value = cycle.toObject ? cycle.toObject() : cycle;
  return { ...value, effectiveStatus: effectiveApplicationStatus(value, now) };
}

function validateMergedDates(cycle) {
  if (cycle.applicationsOpenAt && cycle.applicationsCloseAt && cycle.applicationsOpenAt >= cycle.applicationsCloseAt) {
    throw new ApiError(400, "Applications must close after they open");
  }
  if (cycle.fellowshipStartAt && cycle.fellowshipEndAt && cycle.fellowshipStartAt >= cycle.fellowshipEndAt) {
    throw new ApiError(400, "Fellowship must end after it starts");
  }
}

async function ensureCohortExists(cohortId) {
  if (!cohortId || !mongoose.isValidObjectId(cohortId) || !(await Cohort.exists({ _id: cohortId }))) {
    throw new ApiError(400, "Choose an existing cohort");
  }
}

function handleDuplicateSlug(error) {
  if (error?.code === 11000 && error?.keyPattern?.slug) {
    throw new ApiError(409, "That application cycle slug is already in use");
  }
  throw error;
}

export const listApplicationCycles = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const now = new Date();
  const filters = [effectiveStatusFilter(req.query.status, now)];
  if (req.query.cohort) filters.push({ cohort: req.query.cohort });
  if (req.query.search) {
    const query = new RegExp(escapeRegex(req.query.search), "i");
    filters.push({ $or: [{ name: query }, { slug: query }] });
  }
  const filter = filters.length > 1 ? { $and: filters } : filters[0];
  const [cycles, total] = await Promise.all([
    ApplicationCycle.find(filter)
      .populate("cohort", "title")
      .populate("createdBy", "name")
      .populate("updatedBy", "name")
      .sort({ applicationsOpenAt: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    ApplicationCycle.countDocuments(filter)
  ]);

  res.json(paginatedResponse({ data: cycles.map((cycle) => withEffectiveStatus(cycle, now)), total, page, limit }));
});

export const getApplicationCycle = asyncHandler(async (req, res) => {
  const cycle = await ApplicationCycle.findById(req.params.id)
    .populate("cohort", "title")
    .populate("createdBy", "name")
    .populate("updatedBy", "name");
  if (!cycle) throw new ApiError(404, "Application cycle not found");
  const criteriaLocked = Boolean(await ApplicationReview.exists({ cycle: cycle._id }));
  const cycleData = withEffectiveStatus(cycle);
  res.json({ data: { ...(cycleData.toObject?.() || cycleData), criteriaLocked } });
});

export const createApplicationCycle = asyncHandler(async (req, res) => {
  await ensureCohortExists(req.body.cohort);
  validateMergedDates(req.body);

  try {
    const cycle = await ApplicationCycle.create({
      ...req.body,
      eligibilityInfo: sanitizeRichText(req.body.eligibilityInfo || ""),
      createdBy: req.user._id,
      updatedBy: req.user._id
    });
    await cycle.populate(["cohort", "createdBy", "updatedBy"]);
    res.status(201).json({ data: withEffectiveStatus(cycle) });
  } catch (error) {
    handleDuplicateSlug(error);
  }
});

export const updateApplicationCycle = asyncHandler(async (req, res) => {
  const cycle = await ApplicationCycle.findById(req.params.id);
  if (!cycle) throw new ApiError(404, "Application cycle not found");
  if (req.body.cohort) await ensureCohortExists(req.body.cohort);

  const candidate = { ...cycle.toObject(), ...req.body };
  validateMergedDates(candidate);
  const updates = { ...req.body };
  if (Object.hasOwn(updates, "eligibilityInfo")) updates.eligibilityInfo = sanitizeRichText(updates.eligibilityInfo || "");
  Object.assign(cycle, updates, { updatedBy: req.user._id });

  try {
    await cycle.save();
  } catch (error) {
    handleDuplicateSlug(error);
  }

  await cycle.populate(["cohort", "createdBy", "updatedBy"]);
  res.json({ data: withEffectiveStatus(cycle) });
});

export const closeApplicationCycle = asyncHandler(async (req, res) => {
  const cycle = await ApplicationCycle.findByIdAndUpdate(
    req.params.id,
    { $set: { applicationStatus: "closed", updatedBy: req.user._id } },
    { new: true, runValidators: true }
  ).populate(["cohort", "createdBy", "updatedBy"]);
  if (!cycle) throw new ApiError(404, "Application cycle not found");
  res.json({ data: withEffectiveStatus(cycle) });
});

export const reopenApplicationCycle = asyncHandler(async (req, res) => {
  const cycle = await ApplicationCycle.findByIdAndUpdate(
    req.params.id,
    { $set: { applicationStatus: "automatic", updatedBy: req.user._id } },
    { new: true, runValidators: true }
  ).populate(["cohort", "createdBy", "updatedBy"]);
  if (!cycle) throw new ApiError(404, "Application cycle not found");
  res.json({ data: withEffectiveStatus(cycle) });
});

export const archiveApplicationCycle = asyncHandler(async (req, res) => {
  const cycle = await ApplicationCycle.findByIdAndUpdate(
    req.params.id,
    { $set: { publicationStatus: "archived", updatedBy: req.user._id } },
    { new: true, runValidators: true }
  ).populate(["cohort", "createdBy", "updatedBy"]);
  if (!cycle) throw new ApiError(404, "Application cycle not found");
  res.json({ data: withEffectiveStatus(cycle) });
});

export const listPublicApplicationCycles = asyncHandler(async (req, res) => {
  const now = new Date();
  const cycles = await ApplicationCycle.find({ publicationStatus: "published" })
    .populate("cohort", "title")
    .sort({ applicationsOpenAt: 1, createdAt: -1 })
    .limit(req.query.limit);
  const data = cycles
    .map((cycle) => publicApplicationCycle(cycle, now))
    .filter((cycle) => cycle.status !== "archived" && cycle.status !== "draft");

  res.json({ data });
});

export const getPublicApplicationCycle = asyncHandler(async (req, res) => {
  const cycle = await ApplicationCycle.findOne({ slug: req.params.slug, publicationStatus: "published" }).populate("cohort", "title");
  if (!cycle) throw new ApiError(404, "Fellowship opportunity not found");
  res.json({ data: publicApplicationCycle(cycle) });
});
