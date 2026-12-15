import { Router } from "express";
import { createBetaApplication } from "../controllers/betaApplicationController.js";
import { getPublicApplicationCycle, listPublicApplicationCycles } from "../controllers/applicationCycleController.js";
import { verifyCertificate } from "../controllers/certificateController.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { validate } from "../middleware/validate.js";
import { createBetaApplicationSchema } from "../validators/betaApplicationSchemas.js";
import { verifyCertificateSchema } from "../validators/certificateSchemas.js";
import { fellowshipApplicationRoutes } from "./fellowshipApplicationRoutes.js";
import {
  applicationCycleSlugSchema,
  publicApplicationCycleListSchema
} from "../validators/applicationCycleSchemas.js";

export const publicRoutes = Router();

publicRoutes.use("/applications", fellowshipApplicationRoutes);

publicRoutes.post(
  "/beta-applications",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 30 }),
  validate(createBetaApplicationSchema),
  createBetaApplication
);

publicRoutes.get(
  "/application-cycles",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 60 }),
  validate(publicApplicationCycleListSchema),
  listPublicApplicationCycles
);

publicRoutes.get(
  "/application-cycles/:slug",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 60 }),
  validate(applicationCycleSlugSchema),
  getPublicApplicationCycle
);

publicRoutes.get(
  "/certificates/:code",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 60 }),
  validate(verifyCertificateSchema),
  verifyCertificate
);
