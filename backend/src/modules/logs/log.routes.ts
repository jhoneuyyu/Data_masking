import { Router } from "express";
import { adminLogs, adminLogsDownload } from "./log.controller";

const router = Router();

router.get("/admin/logs", adminLogs);
router.get("/admin/logs/download", adminLogsDownload);

export default router;
