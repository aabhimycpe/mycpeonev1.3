import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import meRouter from "./me";
import modulesRouter from "./modules";
import adminRouter from "./admin";
import usersRouter from "./users";
import departmentsRouter from "./departments";
import jobsRouter from "./jobs";
import candidatesRouter from "./candidates";
import applicationsRouter from "./applications";
import industriesRouter from "./industries";
import assessmentsRouter from "./assessments";
import ldRouter from "./ld";
import marketplaceRouter from "./marketplace";
import portalRouter from "./portal";
import clientRouter from "./client";
import clientsRouter from "./clients";
import dashboardRouter from "./dashboard";
import chatRouter from "./chat";
import agentsRouter from "./agents";
import integrationsRouter from "./integrations";
import messageTemplatesRouter from "./messageTemplates";
import workflowsRouter from "./workflows";
import aiCommunicationRouter from "./aiCommunication";
import settingsRouter from "./settings";
import { requireModule, requireClient, requireBusinessAdmin } from "../lib/auth";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(meRouter);
router.use(modulesRouter);
router.use(adminRouter);
router.use(usersRouter);
router.use(departmentsRouter);
router.use(agentsRouter);
router.use(integrationsRouter);
router.use(messageTemplatesRouter);
router.use(workflowsRouter);
router.use(aiCommunicationRouter);
router.use(settingsRouter);

// Chat is shared by the (recruitment) dashboard and the AI Agents
// Conversations page. Per-thread access is enforced inside the handlers
// (thread.businessId / thread.userId) and module gating for the legacy
// recruitment dashboard prompt is handled there as well.
router.use(chatRouter);

// External candidate portal. Gated internally by requireCandidate (role-based,
// not module-based) since portal accounts have no internal modules.
router.use(portalRouter);

// External US client portal. Role-gated (requireClient) since client accounts
// have no internal modules; teaser-vs-full + tier gating enforced inside.
// requireClient is path-scoped to /client so it does not leak onto the staff
// /clients endpoints (or anything else) mounted later in the stack.
router.use("/client", requireClient);
router.use(clientRouter);

// All recruitment endpoints require the user to have the recruitment module
const recruitmentGate = requireModule("recruitment");
router.use(recruitmentGate, jobsRouter);
router.use(recruitmentGate, candidatesRouter);
router.use(recruitmentGate, applicationsRouter);
router.use(recruitmentGate, industriesRouter);
router.use(recruitmentGate, assessmentsRouter);
router.use(recruitmentGate, marketplaceRouter);

// L&D question bank. Gated by the "ld" module; admin-only checks live in the
// router. Recruitment assessments link to L&D profiles, hence shared concepts.
router.use(requireModule("ld"), ldRouter);
// Staff client-management API. In addition to the recruitment module gate, all
// /clients* routes require a business_admin (subscription grants/revokes and
// interview scheduling are admin actions); enforced server-side, not just via
// the frontend RoleGate.
router.use("/clients", requireBusinessAdmin);
router.use(recruitmentGate, clientsRouter);
router.use(recruitmentGate, dashboardRouter);

export default router;
