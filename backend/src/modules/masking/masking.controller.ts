import { Request, Response, NextFunction } from "express";
import fs from "fs";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import AdmZip from "adm-zip";
import ExcelJS from "exceljs";

import { userService } from "../users/user.service";
import { AppError } from "../../utils/appError";
import logger from "../../utils/logger";
import { maskingPipeline } from "./masking.pipeline";
import { excelService } from "./excel.service";
import { docService } from "./doc.service";
import { pdfService } from "./pdf.service";

const mappingStore = new Map<string, { path: string; filename: string }>();

const STRUCTURED_EXTS = new Set([".csv", ".xlsx", ".xls", ".xlsm", ".xlsb"]);
const DOC_EXTS = new Set([".docx", ".doc"]);
const PDF_EXTS = new Set([".pdf"]);
const SUPPORTED_EXTS = new Set([...STRUCTURED_EXTS, ...DOC_EXTS, ...PDF_EXTS]);

function getUploadedFiles(req: Request): Express.Multer.File[] {
  const files: Express.Multer.File[] = [];
  if (req.file) files.push(req.file);
  if (req.files) {
    if (Array.isArray(req.files)) {
      files.push(...req.files);
    } else {
      for (const key of Object.keys(req.files)) {
        files.push(...((req.files as Record<string, Express.Multer.File[]>)[key] || []));
      }
    }
  }
  return files.filter((f, idx, arr) => arr.findIndex((x) => x.path === f.path) === idx);
}

function assertSupported(filename: string, expectedExts?: Set<string>): void {
  const ext = path.extname(filename).toLowerCase();
  const allowed = expectedExts || SUPPORTED_EXTS;
  if (!allowed.has(ext)) {
    throw new AppError(
      `Unsupported file type: ${ext}. Supported formats: ${Array.from(allowed).join(", ")}.`,
      400
    );
  }
}

export const uploadSchema = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  let targetFile: Express.Multer.File | undefined = req.file;
  if (!targetFile && req.files) {
    if (Array.isArray(req.files) && req.files.length > 0) {
      targetFile = req.files[0];
    } else {
      const fileObj = req.files as Record<string, Express.Multer.File[]>;
      const firstKey = Object.keys(fileObj)[0];
      if (firstKey && fileObj[firstKey]?.length > 0) {
        targetFile = fileObj[firstKey][0];
      }
    }
  }

  try {
    if (!targetFile) {
      throw new AppError("No file uploaded", 400);
    }

    assertSupported(targetFile.originalname);

    const email = (req.body.email || req.headers["x-user-email"] || "john@abc.com") as string;
    await userService.logActivity("UPLOAD", email);

    const preview = await maskingPipeline.preview(targetFile.path, targetFile.originalname);

    try {
      fs.unlinkSync(targetFile.path);
    } catch (err) {
      logger.error(`Failed to delete temp file ${targetFile.path}: ${err}`);
    }

    res.status(200).json(preview);
  } catch (error) {
    if (targetFile && fs.existsSync(targetFile.path)) {
      try {
        fs.unlinkSync(targetFile.path);
      } catch (_) {}
    }
    next(error);
  }
};

const processSingleFileMask = async (
  file: Express.Multer.File,
  columnStrategies: Record<string, string>,
  userEmail: string,
  allowedExts?: Set<string>
): Promise<{ maskedPath: string; downloadName: string }> => {
  assertSupported(file.originalname, allowedExts);

  const outDir = "temp_files";
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const outPath = path.join(outDir, `masked_${uuidv4()}_${file.originalname}`);

  await maskingPipeline.maskFile(file.path, outPath, {
    originalName: file.originalname,
    columnStrategies,
    organizationId: userEmail,
    mode: "mask",
  });

  return { maskedPath: outPath, downloadName: `Masked_${file.originalname}` };
};

export const maskFile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const filesToCleanup: string[] = [];
  try {
    let files = getUploadedFiles(req).filter((f) => f.fieldname !== "mappingFile");

    if (files.length === 0) {
      throw new AppError("No file uploaded", 400);
    }

    files.forEach((f) => filesToCleanup.push(f.path));

    const email = (req.body.email || req.headers["x-user-email"] || "john@abc.com") as string;
    await userService.logActivity("MASK", email);
    await userService.logActivity("DOWNLOAD", email);

    const rulesStr = req.body.rules;
    const columnStrategies: Record<string, string> = {};

    if (rulesStr) {
      try {
        const rulesList = JSON.parse(rulesStr);
        for (const r of rulesList) {
          columnStrategies[r.column_name] = r.masking_strategy;
        }
      } catch (err) {
        logger.error(`Failed to parse rules: ${err}`);
      }
    }

    if (files.length === 1) {
      const { maskedPath, downloadName } = await processSingleFileMask(
        files[0],
        columnStrategies,
        email
      );
      filesToCleanup.push(maskedPath);

      res.download(maskedPath, downloadName, (err) => {
        filesToCleanup.forEach((p) => {
          if (fs.existsSync(p)) {
            try {
              fs.unlinkSync(p);
            } catch (_) {}
          }
        });
        if (err) logger.error(`Error during file download: ${err}`);
      });
      return;
    }

    const zip = new AdmZip();
    for (const f of files) {
      const { maskedPath, downloadName } = await processSingleFileMask(f, columnStrategies, email);
      filesToCleanup.push(maskedPath);
      zip.addLocalFile(maskedPath, "", downloadName);
    }

    const outDir = "temp_files";
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    const zipName = `Masked_Files_${Date.now()}.zip`;
    const zipPath = path.join(outDir, zipName);
    zip.writeZip(zipPath);
    filesToCleanup.push(zipPath);

    res.download(zipPath, zipName, (err) => {
      filesToCleanup.forEach((p) => {
        if (fs.existsSync(p)) {
          try {
            fs.unlinkSync(p);
          } catch (_) {}
        }
      });
      if (err) logger.error(`Error during ZIP download: ${err}`);
    });
  } catch (error) {
    filesToCleanup.forEach((p) => {
      if (fs.existsSync(p)) {
        try {
          fs.unlinkSync(p);
        } catch (_) {}
      }
    });
    next(error);
  }
};



const processSingleFileUnmask = async (
  mainFile: Express.Multer.File,
  userEmail: string,
  allowedExts?: Set<string>
): Promise<{ unmaskedPath: string; downloadName: string; tempFiles: string[] }> => {
  const originalName = mainFile.originalname;
  const ext = path.extname(originalName).toLowerCase();
  let maskedDocPath = mainFile.path;
  let tempFilesToCleanup: string[] = [];
  let mapping: Record<string, string> = {};
  let cleanOriginalName = originalName;

  if (ext === ".zip") {
    const zip = new AdmZip(mainFile.path);
    const zipEntries = zip.getEntries();

    const docEntry = zipEntries.find((e) => {
      const n = e.entryName.toLowerCase();
      return (
        n.endsWith(".xlsx") ||
        n.endsWith(".csv") ||
        n.endsWith(".docx") ||
        n.endsWith(".pdf") ||
        n.endsWith(".xls")
      );
    });
    const jsonEntry = zipEntries.find((e) => e.entryName.toLowerCase() === "mapping.json");
    const excelEntry = zipEntries.find((e) => e.entryName.toLowerCase() === "mapping.xlsx");

    if (!docEntry) {
      throw new AppError(
        "Invalid ZIP file: No supported document (Excel, CSV, DOCX, PDF) found inside.",
        400
      );
    }

    const outDir = "temp_files";
    const uuid = uuidv4();
    const extractedDocPath = path.join(outDir, `extracted_${uuid}_${path.basename(docEntry.entryName)}`);
    fs.writeFileSync(extractedDocPath, docEntry.getData());
    maskedDocPath = extractedDocPath;
    cleanOriginalName = path.basename(docEntry.entryName);
    tempFilesToCleanup.push(extractedDocPath);

    if (jsonEntry) {
      try {
        Object.assign(mapping, JSON.parse(jsonEntry.getData().toString("utf-8")));
      } catch (err) {
        logger.error(`Failed to parse mapping.json from ZIP: ${err}`);
      }
    } else if (excelEntry) {
      try {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(excelEntry.getData() as any);
        const sheet = workbook.worksheets[0];
        sheet.eachRow((row: any, rowNumber: number) => {
          if (rowNumber === 1) return;
          const token = row.getCell(1).value?.toString().trim();
          const original = row.getCell(2).value?.toString().trim();
          if (token && original) mapping[token] = original;
        });
      } catch (err) {
        logger.error(`Failed to parse mapping.xlsx from ZIP: ${err}`);
      }
    }
  } else {
    assertSupported(originalName, allowedExts);
  }

  const outDir = "temp_files";
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `unmasked_${uuidv4()}_${cleanOriginalName}`);

  await maskingPipeline.unmaskFile(maskedDocPath, outPath, {
    originalName: cleanOriginalName,
    organizationId: userEmail,
    mapping,
  });

  let dlName = cleanOriginalName;
  if (dlName.startsWith("Masked_")) {
    dlName = dlName.replace("Masked_", "Unmasked_");
  } else {
    dlName = "Unmasked_" + dlName;
  }

  return { unmaskedPath: outPath, downloadName: dlName, tempFiles: tempFilesToCleanup };
};

export const unmaskFile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const filesToCleanup: string[] = [];
  try {
    let uploadFiles = getUploadedFiles(req).filter((f) => f.fieldname !== "mappingFile");

    if (uploadFiles.length === 0) {
      throw new AppError("No file uploaded", 400);
    }

    uploadFiles.forEach((f) => filesToCleanup.push(f.path));

    const email = (req.body.email || req.headers["x-user-email"] || "john@abc.com") as string;
    await userService.logActivity("UNMASK", email);
    await userService.logActivity("DOWNLOAD", email);

    if (uploadFiles.length === 1) {
      const { unmaskedPath, downloadName, tempFiles } = await processSingleFileUnmask(
        uploadFiles[0],
        email
      );
      filesToCleanup.push(unmaskedPath, ...tempFiles);

      res.download(unmaskedPath, downloadName, (err) => {
        filesToCleanup.forEach((p) => {
          if (fs.existsSync(p)) {
            try {
              fs.unlinkSync(p);
            } catch (_) {}
          }
        });
        if (err) logger.error(`Error during file download: ${err}`);
      });
      return;
    }

    const zip = new AdmZip();
    for (const f of uploadFiles) {
      const { unmaskedPath, downloadName, tempFiles } = await processSingleFileUnmask(
        f,
        email
      );
      filesToCleanup.push(unmaskedPath, ...tempFiles);
      zip.addLocalFile(unmaskedPath, "", downloadName);
    }

    const outDir = "temp_files";
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    const zipName = `Unmasked_Files_${Date.now()}.zip`;
    const zipPath = path.join(outDir, zipName);
    zip.writeZip(zipPath);
    filesToCleanup.push(zipPath);

    res.download(zipPath, zipName, (err) => {
      filesToCleanup.forEach((p) => {
        if (fs.existsSync(p)) {
          try {
            fs.unlinkSync(p);
          } catch (_) {}
        }
      });
      if (err) logger.error(`Error during ZIP download: ${err}`);
    });
  } catch (error) {
    filesToCleanup.forEach((p) => {
      if (fs.existsSync(p)) {
        try {
          fs.unlinkSync(p);
        } catch (_) {}
      }
    });
    next(error);
  }
};

export const preview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { data, rules } = req.body;
    const email = (req.headers["x-user-email"] || "john@abc.com") as string;

    const result = await maskingPipeline.previewMaskedData(data || [], rules || [], email);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const downloadMapping = (req: Request, res: Response, next: NextFunction): void => {
  const { uuid } = req.params;
  const entry = mappingStore.get(uuid);
  if (!entry) {
    next(new AppError("Mapping file not found or already downloaded", 404));
    return;
  }
  mappingStore.delete(uuid);
  res.download(entry.path, entry.filename, (err) => {
    if (fs.existsSync(entry.path)) fs.unlinkSync(entry.path);
    if (err) logger.error(`Error during mapping download: ${err}`);
  });
};

// ─── Format-Specific Dedicated Controllers ─────────────────────────────────

export const previewExcel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  let targetFile: Express.Multer.File | undefined = getUploadedFiles(req)[0];
  try {
    if (!targetFile) throw new AppError("No Excel spreadsheet uploaded", 400);
    assertSupported(targetFile.originalname, STRUCTURED_EXTS);
    const result = await excelService.preview(targetFile.path, targetFile.originalname);
    if (fs.existsSync(targetFile.path)) fs.unlinkSync(targetFile.path);
    res.status(200).json(result);
  } catch (err) {
    if (targetFile && fs.existsSync(targetFile.path)) fs.unlinkSync(targetFile.path);
    next(err);
  }
};

export const maskExcel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  req.body._expectedExts = STRUCTURED_EXTS;
  return maskFile(req, res, next);
};

export const unmaskExcel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  req.body._expectedExts = STRUCTURED_EXTS;
  return unmaskFile(req, res, next);
};

export const previewDoc = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  let targetFile: Express.Multer.File | undefined = getUploadedFiles(req)[0];
  try {
    if (!targetFile) throw new AppError("No Word document uploaded", 400);
    assertSupported(targetFile.originalname, DOC_EXTS);
    const result = await docService.preview(targetFile.path, targetFile.originalname);
    if (fs.existsSync(targetFile.path)) fs.unlinkSync(targetFile.path);
    res.status(200).json(result);
  } catch (err) {
    if (targetFile && fs.existsSync(targetFile.path)) fs.unlinkSync(targetFile.path);
    next(err);
  }
};

export const maskDoc = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  req.body._expectedExts = DOC_EXTS;
  return maskFile(req, res, next);
};

export const unmaskDoc = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  req.body._expectedExts = DOC_EXTS;
  return unmaskFile(req, res, next);
};

export const previewPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  let targetFile: Express.Multer.File | undefined = getUploadedFiles(req)[0];
  try {
    if (!targetFile) throw new AppError("No PDF document uploaded", 400);
    assertSupported(targetFile.originalname, PDF_EXTS);
    const result = await pdfService.preview(targetFile.path, targetFile.originalname);
    if (fs.existsSync(targetFile.path)) fs.unlinkSync(targetFile.path);
    res.status(200).json(result);
  } catch (err) {
    if (targetFile && fs.existsSync(targetFile.path)) fs.unlinkSync(targetFile.path);
    next(err);
  }
};

export const maskPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  req.body._expectedExts = PDF_EXTS;
  return maskFile(req, res, next);
};

export const unmaskPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  req.body._expectedExts = PDF_EXTS;
  return unmaskFile(req, res, next);
};
