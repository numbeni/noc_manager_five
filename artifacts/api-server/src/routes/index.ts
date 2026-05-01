import { Router, type IRouter } from "express";
import healthRouter from "./health";
import sitesRouter from "./sites";
import incidentsRouter from "./incidents";
import dashboardRouter from "./dashboard";
import dnsRouter from "./dns";
import dnsResolversRouter from "./dns-resolvers";
import logsRouter from "./logs";
import adminRouter from "./admin";
import monitorRouter from "./monitor";
import settingsRouter from "./settings";

const router: IRouter = Router();

router.use(healthRouter);
router.use(sitesRouter);
router.use(incidentsRouter);
router.use(dashboardRouter);
router.use(dnsRouter);
router.use(dnsResolversRouter);
router.use("/logs", logsRouter);
router.use(adminRouter);
router.use(monitorRouter);
router.use(settingsRouter);

export default router;
