import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import {
  uploadSchema,
  preview,
  maskFile,
  unmaskFile,
  downloadMapping,
  previewExcel,
  maskExcel,
  unmaskExcel,
  previewDoc,
  maskDoc,
  unmaskDoc,
  previewPdf,
  maskPdf,
  unmaskPdf,
} from "./masking.controller";
import { validateRequest } from "../../middleware/validator";
import { previewSchema } from "./masking.schema";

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

// Generic / Unified Routes (Backward Compatible)
router.post("/upload-schema", upload.any(), uploadSchema);
router.post("/preview", validateRequest(previewSchema), preview);
router.post("/mask-file", upload.any(), maskFile);
router.post("/unmask-file", upload.any(), unmaskFile);
router.get("/mapping/:uuid", downloadMapping);

// Format-Specific Dedicated Routes: Excel
router.post("/excel/preview", upload.any(), previewExcel);
router.post("/excel/mask", upload.any(), maskExcel);
router.post("/excel/unmask", upload.any(), unmaskExcel);

// Format-Specific Dedicated Routes: Word Doc
router.post("/doc/preview", upload.any(), previewDoc);
router.post("/doc/mask", upload.any(), maskDoc);
router.post("/doc/unmask", upload.any(), unmaskDoc);

// Format-Specific Dedicated Routes: PDF
router.post("/pdf/preview", upload.any(), previewPdf);
router.post("/pdf/mask", upload.any(), maskPdf);
router.post("/pdf/unmask", upload.any(), unmaskPdf);

export default router;
