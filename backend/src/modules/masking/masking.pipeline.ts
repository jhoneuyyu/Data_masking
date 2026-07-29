import path from "path";
import { excelService } from "./excel.service";
import { docService } from "./doc.service";
import { pdfService } from "./pdf.service";
import { AppError } from "../../utils/appError";
import { TokenMasker } from "./tokenMasker";
import { ExportService } from "./export.service";

/**
 * Pure Node.js masking pipeline orchestrator for Excel, CSV, Word, and PDF.
 * Delegates format-specific operations to dedicated domain services (Excel, Word, PDF).
 */
export class MaskingPipeline {
  private exportService = new ExportService();

  private getExt(filePath: string, originalName?: string): string {
    return path.extname(originalName || filePath).toLowerCase();
  }

  // ─── Unified Router Preview ─────────────────────────────────────────────

  public async preview(filePath: string, originalName?: string): Promise<any> {
    const ext = this.getExt(filePath, originalName);

    if (excelService.isSupported(ext)) {
      return excelService.preview(filePath, originalName);
    }
    if (docService.isSupported(ext)) {
      return docService.preview(filePath, originalName);
    }
    if (pdfService.isSupported(ext)) {
      return pdfService.preview(filePath, originalName);
    }
    throw new AppError(
      `Unsupported file type: ${ext}. Supported: Excel, CSV, Word (.docx), PDF.`,
      400
    );
  }

  // ─── Unified Router Mask ──────────────────────────────────────────────────

  public async maskFile(
    filePath: string,
    outputPath: string,
    options: {
      originalName?: string;
      columnStrategies?: Record<string, string>;
      organizationId?: string;
      mode?: string;
    } = {}
  ): Promise<string> {
    const ext = this.getExt(filePath, options.originalName);

    if (excelService.isSupported(ext)) {
      return excelService.mask(filePath, outputPath, options);
    }
    if (docService.isSupported(ext)) {
      return docService.mask(filePath, outputPath, options);
    }
    if (pdfService.isSupported(ext)) {
      return pdfService.mask(filePath, outputPath, options);
    }
    throw new AppError(`Unsupported file format for masking: ${ext}`, 400);
  }

  // ─── Unified Router Unmask ────────────────────────────────────────────────

  public async unmaskFile(
    filePath: string,
    outputPath: string,
    options: {
      originalName?: string;
      organizationId?: string;
      mapping?: Record<string, string>;
    } = {}
  ): Promise<string> {
    const ext = this.getExt(filePath, options.originalName);

    if (excelService.isSupported(ext)) {
      return excelService.unmask(filePath, outputPath, options);
    }
    if (docService.isSupported(ext)) {
      return docService.unmask(filePath, outputPath, options);
    }
    if (pdfService.isSupported(ext)) {
      return pdfService.unmask(filePath, outputPath, options);
    }
    throw new AppError(`Unsupported file format for unmasking: ${ext}`, 400);
  }

  // ─── Preview masked tabular data (UI live preview) ────────────────────────

  public async previewMaskedData(
    data: Record<string, any>[],
    rules: Array<{ column_name: string; masking_strategy: string }>,
    organizationId = ""
  ): Promise<{ preview_data: Record<string, any>[] }> {
    const tm = new TokenMasker();
    const strategies: Record<string, string> = {};
    for (const r of rules || []) {
      strategies[r.column_name] = r.masking_strategy;
    }

    const result: Record<string, any>[] = [];
    for (const row of data) {
      const newRow: Record<string, any> = { ...row };
      for (const [col, val] of Object.entries(row)) {
        const strat = strategies[col] || "IGNORE";
        if (strat === "IGNORE" || val === null || val === undefined) continue;

        const strVal = String(val);
        if (!strVal.trim()) continue;

        if (strat === "SHIFT") {
          newRow[col] = tm.shiftDateString(strVal);
          continue;
        }

        if (tm.isDateString(strVal)) {
          newRow[col] = tm.shiftDateString(strVal);
          continue;
        }

        const entityType = this.exportService.getEntityTypeFromColumn(col);
        newRow[col] = await tm.getOrCreateToken(entityType, strVal, organizationId);
      }
      result.push(newRow);
    }

    return { preview_data: result };
  }
}

export const maskingPipeline = new MaskingPipeline();
