import path from "path";
import { ParserService, ParsedRecord } from "./parser.service";
import { DetectionService } from "./detection.service";
import { TokenMasker } from "./tokenMasker";
import { ExportService } from "./export.service";
import { AppError } from "../../utils/appError";
import logger from "../../utils/logger";

export interface ExcelPreviewResult {
  is_unstructured: false;
  file_type: "excel";
  columns: Array<{ name: string; suggested_strategy: string }>;
  preview_data: Record<string, any>[];
}

export class ExcelService {
  private parser = new ParserService();
  private detector = new DetectionService();
  private exportService = new ExportService();

  public isSupported(ext: string): boolean {
    return [".csv", ".xlsx", ".xls", ".xlsm", ".xlsb"].includes(ext.toLowerCase());
  }

  public async preview(filePath: string, originalName?: string): Promise<ExcelPreviewResult> {
    const ext = path.extname(originalName || filePath).toLowerCase();
    if (!this.isSupported(ext)) {
      throw new AppError(`Unsupported Excel/Spreadsheet file type: ${ext}`, 400);
    }

    const records = await this.parser.parse(filePath, originalName);
    const columns = this.extractColumns(records);
    const previewData = this.buildPreviewRows(records, columns, 5);
    const strategies = this.detector.suggestColumnStrategies(columns, previewData);

    return {
      is_unstructured: false,
      file_type: "excel",
      columns: strategies.map((s) => ({
        name: s.name,
        suggested_strategy: s.suggested_strategy,
      })),
      preview_data: previewData,
    };
  }

  public async mask(
    filePath: string,
    outputPath: string,
    options: {
      originalName?: string;
      columnStrategies?: Record<string, string>;
      organizationId?: string;
      mode?: string;
    } = {}
  ): Promise<string> {
    const tm = new TokenMasker();
    const strategies = { ...(options.columnStrategies || {}) };

    if (Object.keys(strategies).length === 0) {
      const prev = await this.preview(filePath, options.originalName);
      for (const col of prev.columns || []) {
        strategies[col.name] = col.suggested_strategy;
      }
    }

    await this.exportService.export(
      filePath,
      [],
      outputPath,
      strategies,
      tm,
      false
    );

    return outputPath;
  }

  public async unmask(
    filePath: string,
    outputPath: string,
    options: {
      originalName?: string;
      organizationId?: string;
      mapping?: Record<string, string>;
    } = {}
  ): Promise<string> {
    const tm = new TokenMasker();
    const unmaskMap = await tm.buildUnmaskMap(
      options.organizationId || "",
      options.mapping || {}
    );

    const maskedEntities = Object.entries(unmaskMap).map(([token, original]) => ({
      value: token,
      masked_value: original,
    }));

    if (maskedEntities.length === 0) {
      logger.warn("Excel Unmask: no token mappings found in DB or mapping file");
    }

    await this.exportService.export(
      filePath,
      maskedEntities,
      outputPath,
      {},
      tm,
      true
    );

    return outputPath;
  }

  private extractColumns(records: ParsedRecord[]): string[] {
    const cols: string[] = [];
    const seen = new Set<string>();
    for (const r of records) {
      if (r.column && !seen.has(r.column)) {
        seen.add(r.column);
        cols.push(r.column);
      }
    }
    return cols;
  }

  private buildPreviewRows(
    records: ParsedRecord[],
    columns: string[],
    maxRows: number
  ): Record<string, any>[] {
    const rowMap = new Map<string, Record<string, any>>();

    for (const r of records) {
      let rowKey: string;
      if (r.source_type === "csv" && r.row !== undefined) {
        rowKey = `csv:${r.row}`;
      } else if (r.location) {
        const match = r.location.match(/^([A-Z]+)(\d+)$/i);
        if (match) {
          rowKey = `${r.sheet || "Sheet1"}:${match[2]}`;
        } else {
          rowKey = `${r.sheet || "Sheet1"}:${r.location}`;
        }
      } else {
        continue;
      }

      if (!rowMap.has(rowKey)) {
        const empty: Record<string, any> = {};
        for (const c of columns) empty[c] = "";
        rowMap.set(rowKey, empty);
      }
      if (r.column) {
        rowMap.get(rowKey)![r.column] = r.value;
      }
    }

    const sorted = [...rowMap.entries()].sort((a, b) => {
      const aNum = parseInt(a[0].split(":").pop() || "0", 10);
      const bNum = parseInt(b[0].split(":").pop() || "0", 10);
      return aNum - bNum;
    });

    return sorted.slice(0, maxRows).map(([, row]) => row);
  }
}

export const excelService = new ExcelService();
