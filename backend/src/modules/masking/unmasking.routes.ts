import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import {
  unmaskFile,
  unmaskExcel,
  unmaskDoc,
  unmaskPdf,
  downloadMapping,
} from "./masking.controller";

const uploadDir = "temp_files";
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({ storage });
const router = Router();

// Dedicated Unmasking Routes
router.post("/unmask-file", upload.any(), unmaskFile);
router.post("/excel", upload.any(), unmaskExcel);
router.post("/doc", upload.any(), unmaskDoc);
router.post("/pdf", upload.any(), unmaskPdf);
router.get("/mapping/:uuid", downloadMapping);

export default router;
