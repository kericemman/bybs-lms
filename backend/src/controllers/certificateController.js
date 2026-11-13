import { Certificate } from "../models/Certificate.js";
import { User } from "../models/User.js";
import {
  certificatePublicData,
  createCertificateNumber,
  createCertificatePdf,
  createVerificationCode,
  serializeCertificate
} from "../services/certificateService.js";
import { notifyUser } from "../services/portalNotificationService.js";
import { calculateStudentProgress } from "../services/progressService.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { notificationLinks } from "../utils/notificationLinks.js";
import { sanitizePlainText } from "../utils/sanitizeRichText.js";

function certificatePopulate(query) {
  return query
    .populate("student", "name email phone status cohort profileImage")
    .populate("cohort", "title status startDate endDate")
    .populate("mentorApprovedBy", "name email")
    .populate("adminApprovedBy", "name email role")
    .populate("issuedBy", "name email role")
    .populate("revokedBy", "name email role");
}

async function populateCertificate(certificate) {
  await certificate.populate("student", "name email phone status cohort profileImage");
  await certificate.populate("cohort", "title status startDate endDate");
  await certificate.populate("mentorApprovedBy", "name email");
  await certificate.populate("adminApprovedBy", "name email role");
  await certificate.populate("issuedBy", "name email role");
  await certificate.populate("revokedBy", "name email role");
  return certificate;
}

function certificateSearchFilter(search = "") {
  const cleanSearch = sanitizePlainText(search).trim();
  if (!cleanSearch) return {};

  return {
    $or: [
      { certificateNumber: { $regex: cleanSearch, $options: "i" } },
      { verificationCode: { $regex: cleanSearch, $options: "i" } }
    ]
  };
}

async function uniqueCertificateIdentity() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const certificateNumber = createCertificateNumber();
    const verificationCode = createVerificationCode();
    const existing = await Certificate.exists({
      $or: [{ certificateNumber }, { verificationCode }]
    });

    if (!existing) {
      return { certificateNumber, verificationCode };
    }
  }

  throw new ApiError(500, "Could not generate a unique certificate number");
}

function progressSnapshot(progress) {
  if (!progress) return null;

  return {
    progress: progress.progress,
    graduationReady: progress.graduationReady,
    assignmentCompletionPercentage: progress.assignmentCompletionPercentage,
    scorePercentage: progress.scorePercentage,
    attendancePercentage: progress.attendancePercentage,
    punctualityPercentage: progress.punctualityPercentage,
    totalAssignments: progress.totalAssignments,
    submittedCount: progress.submittedCount,
    pendingCount: progress.pendingCount,
    approvedCount: progress.approvedCount,
    needsRevisionCount: progress.needsRevisionCount,
    lateSubmissionCount: progress.lateSubmissionCount,
    attendanceMarked: progress.attendanceMarked,
    attended: progress.attended,
    lateAttendanceCount: progress.lateAttendanceCount,
    computedAt: new Date()
  };
}

async function currentProgressForCertificate(certificate) {
  if (!certificate.student?._id || !certificate.student?.cohort) return null;

  try {
    return progressSnapshot(await calculateStudentProgress(certificate.student));
  } catch (error) {
    return {
      graduationReady: false,
      progress: 0,
      error: error.message,
      computedAt: new Date()
    };
  }
}

async function serializeCertificateForAdmin(certificate, options = {}) {
  const data = serializeCertificate(certificate, options);
  data.currentProgress = await currentProgressForCertificate(certificate);
  return data;
}

export const listAdminCertificates = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {
    ...certificateSearchFilter(req.query.search)
  };

  if (req.query.certificate) filter._id = req.query.certificate;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.cohort) filter.cohort = req.query.cohort;
  if (req.query.student) filter.student = req.query.student;

  const [certificates, total] = await Promise.all([
    certificatePopulate(Certificate.find(filter))
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Certificate.countDocuments(filter)
  ]);

  const data = await Promise.all(
    certificates.map((certificate) => serializeCertificateForAdmin(certificate))
  );

  res.json(paginatedResponse({
    data,
    total,
    page,
    limit
  }));
});

export const approveStudentForGraduation = asyncHandler(async (req, res) => {
  const student = await User.findOne({
    _id: req.params.id,
    role: "student",
    status: { $in: ["active", "completed"] }
  })
    .select("name email status cohort")
    .populate("cohort", "title startDate endDate");

  if (!student) throw new ApiError(404, "Active mentee not found");
  if (!student.cohort?._id) throw new ApiError(409, "Assign this mentee to a cohort before approving graduation");

  const currentProgress = await calculateStudentProgress(student);
  if (!currentProgress.graduationReady) {
    throw new ApiError(409, `This mentee is not graduation-ready. Current progress is ${currentProgress.progress}%.`);
  }

  let certificate = await Certificate.findOne({ student: student._id });
  if (certificate?.status === "issued") {
    await populateCertificate(certificate);
    res.json({ data: await serializeCertificateForAdmin(certificate), alreadyIssued: true });
    return;
  }
  if (certificate?.status === "revoked") {
    throw new ApiError(409, "This certificate was revoked. Contact a super admin before approving it again.");
  }

  const approvedAt = new Date();
  if (!certificate) {
    certificate = new Certificate({
      student: student._id,
      cohort: student.cohort._id,
      status: "adminApproved",
      adminApprovedBy: req.user._id,
      adminApprovedAt: approvedAt,
      progressSnapshot: progressSnapshot(currentProgress)
    });
  } else {
    certificate.cohort = student.cohort._id;
    certificate.status = "adminApproved";
    certificate.adminApprovedBy = req.user._id;
    certificate.adminApprovedAt = approvedAt;
    certificate.progressSnapshot = progressSnapshot(currentProgress);
  }

  try {
    await certificate.save();
  } catch (error) {
    if (error?.code !== 11000) throw error;
    certificate = await Certificate.findOne({ student: student._id });
    if (!certificate) throw error;
    if (certificate.status === "revoked") throw new ApiError(409, "This certificate was revoked by admin");
    if (certificate.status !== "issued") {
      certificate.cohort = student.cohort._id;
      certificate.status = "adminApproved";
      certificate.adminApprovedBy = req.user._id;
      certificate.adminApprovedAt = approvedAt;
      certificate.progressSnapshot = progressSnapshot(currentProgress);
      await certificate.save();
    }
  }

  await populateCertificate(certificate);
  res.json({ data: await serializeCertificateForAdmin(certificate), alreadyIssued: certificate.status === "issued" });
});

export const issueCertificate = asyncHandler(async (req, res) => {
  const certificate = await Certificate.findById(req.params.id);

  if (!certificate) {
    throw new ApiError(404, "Certificate request not found");
  }

  if (certificate.status === "revoked") {
    throw new ApiError(409, "Revoked certificates cannot be issued");
  }
  if (!["adminApproved", "mentorApproved"].includes(certificate.status)) {
    throw new ApiError(409, "Approve this mentee for graduation before issuing the certificate");
  }

  const student = await User.findOne({
    _id: certificate.student,
    role: "student",
    status: { $ne: "removed" }
  }).select("name email phone status cohort profileImage");

  if (!student) {
    throw new ApiError(404, "Mentee not found");
  }

  const currentProgress = await calculateStudentProgress(student);

  if (!currentProgress.graduationReady) {
    throw new ApiError(
      409,
      `Certificate cannot be issued yet. System progress is ${currentProgress.progress}% and the mentee is not graduation-ready.`
    );
  }

  if (!certificate.certificateNumber || !certificate.verificationCode) {
    Object.assign(certificate, await uniqueCertificateIdentity());
  }

  certificate.status = "issued";
  certificate.issuedBy = req.user._id;
  certificate.issuedAt = certificate.issuedAt || new Date();
  if (!certificate.recipientNameSnapshot) certificate.recipientNameSnapshot = student.name;
  await certificate.populate("cohort", "title startDate endDate");
  if (!certificate.cohortTitleSnapshot) certificate.cohortTitleSnapshot = certificate.cohort?.title || "";
  if (!certificate.cohortStartDateSnapshot) certificate.cohortStartDateSnapshot = certificate.cohort?.startDate;
  if (!certificate.cohortEndDateSnapshot) certificate.cohortEndDateSnapshot = certificate.cohort?.endDate;
  certificate.progressSnapshot = progressSnapshot(currentProgress);
  certificate.revokedBy = undefined;
  certificate.revokedAt = undefined;
  certificate.revokeReason = undefined;
  await certificate.save();

  await User.updateOne(
    { _id: certificate.student, role: "student", status: { $ne: "removed" } },
    { status: "completed" }
  );

  await populateCertificate(certificate);

  await notifyUser({
    recipient: certificate.student,
    portalRole: "student",
    notification: {
      title: "Your BYBS certificate is ready",
      message: "Congratulations. Your BYBS certificate has been issued and is ready to download from your mentee portal.",
      channel: "both",
      previewText: "Your BYBS certificate is ready to download.",
      ctaLabel: "Open certificate",
      ctaUrl: notificationLinks.studentCertificate(certificate._id),
      targetType: "certificate",
      targetRole: "student",
      targetLabel: certificate.certificateNumber,
      type: "system",
      readStatus: false
    }
  });

  const data = serializeCertificate(certificate, { includeHtml: true });
  data.currentProgress = progressSnapshot(currentProgress);
  res.json({ data });
});

export const previewCertificate = asyncHandler(async (req, res) => {
  const certificate = await Certificate.findOne({
    _id: req.params.id,
    status: { $in: ["mentorApproved", "adminApproved"] }
  })
    .populate("student", "name status cohort")
    .populate("cohort", "title startDate endDate");

  if (!certificate || !certificate.student || certificate.student.status === "removed") {
    throw new ApiError(404, "Certificate request not found");
  }

  const preview = {
    ...certificate.toObject(),
    certificateNumber: "PREVIEW-NOT-ISSUED",
    verificationCode: "PREVIEW",
    issuedAt: new Date()
  };
  const pdf = await createCertificatePdf(preview, { preview: true });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", 'inline; filename="BYBS-certificate-preview.pdf"');
  res.setHeader("Content-Length", pdf.length);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(pdf);
});

export const revokeCertificate = asyncHandler(async (req, res) => {
  const certificate = await Certificate.findById(req.params.id);

  if (!certificate) {
    throw new ApiError(404, "Certificate not found");
  }

  certificate.status = "revoked";
  certificate.revokedBy = req.user._id;
  certificate.revokedAt = new Date();
  certificate.revokeReason = sanitizePlainText(req.body.revokeReason || "Revoked by admin");
  await certificate.save();
  await populateCertificate(certificate);

  res.json({ data: await serializeCertificateForAdmin(certificate) });
});

export const listStudentCertificates = asyncHandler(async (req, res) => {
  const certificates = await certificatePopulate(
    Certificate.find({
      student: req.user._id,
      status: "issued"
    }).sort({ issuedAt: -1, updatedAt: -1 })
  );

  res.json({
    data: certificates.map((certificate) => serializeCertificate(certificate, { includeHtml: true }))
  });
});

export const downloadStudentCertificatePdf = asyncHandler(async (req, res) => {
  const certificate = await Certificate.findOne({
    _id: req.params.id,
    student: req.user._id,
    status: "issued"
  })
    .populate("student", "name")
    .populate("cohort", "title startDate endDate");

  if (!certificate) {
    throw new ApiError(404, "Issued certificate not found");
  }

  const pdf = await createCertificatePdf(certificate);
  const safeNumber = String(certificate.certificateNumber || "BYBS-certificate").replace(/[^a-zA-Z0-9_-]/g, "-");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=\"${safeNumber}.pdf\"`);
  res.setHeader("Content-Length", pdf.length);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(pdf);
});

export const verifyCertificate = asyncHandler(async (req, res) => {
  const certificate = await certificatePopulate(
    Certificate.findOne({ verificationCode: req.params.code.toUpperCase() })
  );

  if (!certificate) {
    throw new ApiError(404, "Certificate not found");
  }

  res.json({ data: certificatePublicData(certificate) });
});
