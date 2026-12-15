import { Router } from "express";
import {
  archiveApplicationCycle,
  closeApplicationCycle,
  createApplicationCycle,
  getApplicationCycle,
  listApplicationCycles,
  reopenApplicationCycle,
  updateApplicationCycle
} from "../controllers/applicationCycleController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { updateCycleCriteria } from "../controllers/admissionsController.js";
import { criteriaBody } from "../validators/admissionsSchemas.js";
import {
  applicationCycleIdSchema,
  createApplicationCycleSchema,
  listApplicationCyclesSchema,
  updateApplicationCycleSchema
} from "../validators/applicationCycleSchemas.js";

export const applicationCycleRoutes = Router();

applicationCycleRoutes.use(requireAuth, requireRole("admin", "adminManager", "superAdmin"));
applicationCycleRoutes.get("/", validate(listApplicationCyclesSchema), listApplicationCycles);
applicationCycleRoutes.post("/", validate(createApplicationCycleSchema), createApplicationCycle);
applicationCycleRoutes.put("/:id/criteria", requireRole("admin", "superAdmin"), validate(criteriaBody), updateCycleCriteria);
applicationCycleRoutes.get("/:id", validate(applicationCycleIdSchema), getApplicationCycle);
applicationCycleRoutes.patch("/:id", validate(updateApplicationCycleSchema), updateApplicationCycle);
applicationCycleRoutes.post("/:id/close", validate(applicationCycleIdSchema), closeApplicationCycle);
applicationCycleRoutes.post("/:id/reopen", validate(applicationCycleIdSchema), reopenApplicationCycle);
applicationCycleRoutes.post("/:id/archive", validate(applicationCycleIdSchema), archiveApplicationCycle);
