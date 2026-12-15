import { Router } from "express";
import {
  getFellowshipDraft,
  saveFellowshipDraft,
  requestFellowshipResumeLink,
  sendFellowshipResumeLink,
  startFellowshipApplication,
  submitFellowshipApplication,
  verifyFellowshipApplicationEmail
} from "../controllers/fellowshipApplicationController.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import {
  saveFellowshipDraftSchema,
  startFellowshipApplicationSchema,
  requestFellowshipResumeSchema,
  submitFellowshipApplicationSchema,
  verifyApplicationResumeSchema
} from "../validators/fellowshipApplicationSchemas.js";

export const fellowshipApplicationRoutes = Router();

function privateNoStore(_req, res, next) {
  res.set({
    "Cache-Control": "no-store, private, max-age=0",
    Pragma: "no-cache",
    Vary: "Authorization"
  });
  next();
}

fellowshipApplicationRoutes.use(privateNoStore);

fellowshipApplicationRoutes.post(
  "/:slug/resume",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }),
  validate(requestFellowshipResumeSchema),
  requestFellowshipResumeLink
);

fellowshipApplicationRoutes.post(
  "/:slug/start",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 8 }),
  validate(startFellowshipApplicationSchema),
  startFellowshipApplication
);

fellowshipApplicationRoutes.post(
  "/verify-email",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 12 }),
  validate(verifyApplicationResumeSchema),
  verifyFellowshipApplicationEmail
);

fellowshipApplicationRoutes.get(
  "/draft",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 60 }),
  getFellowshipDraft
);

fellowshipApplicationRoutes.patch(
  "/draft",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 30 }),
  validate(saveFellowshipDraftSchema),
  saveFellowshipDraft
);

fellowshipApplicationRoutes.post(
  "/draft/resume-link",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 4 }),
  sendFellowshipResumeLink
);

fellowshipApplicationRoutes.post(
  "/submit",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 8 }),
  validate(submitFellowshipApplicationSchema),
  submitFellowshipApplication
);
