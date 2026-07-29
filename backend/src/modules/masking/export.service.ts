import fs from "fs";
import path from "path";
import { parse as parseCsvSync } from "csv-parse/sync";
import { stringify as stringifyCsvSync } from "csv-stringify/sync";
import AdmZip from "adm-zip";
import { TokenMasker } from "./tokenMasker";
import { AppError } from "../../utils/appError";
import { getExcelCellValueAsString } from "./parser.service";
import { loadExcelWorkbook } from "../../utils/excelLoader";

export class ExportService {
  private static readonly SECRET_OFFSET_DAYS = 47;

  public async export(
    sourceFile: string,
    maskedEntities: any[],
    outputFile: string,
    columnStrategies: Record<string, string> = {},
    tokenMasker?: TokenMasker,
    isUnmask = false
  ): Promise<string> {
    const ext = path.extname(sourceFile).toLowerCase();

    if (ext === ".xlsx" || ext === ".xlsm" || ext === ".xls" || ext === ".xlsb") {
      return this.exportExcel(sourceFile, maskedEntities, outputFile, columnStrategies, tokenMasker, isUnmask);
    }
    if (ext === ".csv") {
      return this.exportCsv(sourceFile, maskedEntities, outputFile, columnStrategies, tokenMasker, isUnmask);
    }
    if (ext === ".docx") {
      return this.exportDocx(sourceFile, maskedEntities, outputFile);
    }
    if (ext === ".pdf") {
      // PDF masking/unmasking is handled natively by PdfService.
      // export.service.ts does not process PDFs.
      throw new AppError(
        "PDF files must be processed via PdfService, not ExportService.",
        400
      );
    }

    throw new AppError(`Unsupported export type: ${ext}`, 400);
  }

  private buildReplacementMap(maskedEntities: any[]): Array<{
    original: string;
    masked: string;
    font_occurrences?: any[];
  }> {
    const uniqueReplacements: Record<string, {
      masked: string;
      font_occurrences?: any[];
    }> = {};
    for (const entity of maskedEntities) {
      const orig = String(entity.value);
      if (orig && !uniqueReplacements[orig]) {
        uniqueReplacements[orig] = {
          masked: String(entity.masked_value),
          font_occurrences: entity.font_occurrences, // per-occurrence list, undefined for non-PDF
        };
      }
    }

    // Sort by length descending to avoid partial replacements
    const sortedKeys = Object.keys(uniqueReplacements).sort((a, b) => b.length - a.length);
    return sortedKeys.map((key) => ({
      original: key,
      masked:   uniqueReplacements[key].masked,
      font_occurrences: uniqueReplacements[key].font_occurrences,
    }));
  }

  private replaceText(text: string, replacements: Array<{ original: string; masked: string }>): string {
    if (!text) return text;
    let result = String(text);
    for (const r of replacements) {
      // Use split/join to replace all occurrences without regex escaping issues
      result = result.split(r.original).join(r.masked);
    }
    return result;
  }

  private async exportExcel(
    sourceFile: string,
    maskedEntities: any[],
    outputFile: string,
    columnStrategies: Record<string, string>,
    tokenMasker?: TokenMasker,
    isUnmask = false
  ): Promise<string> {
    const workbook = await loadExcelWorkbook(sourceFile);

    const replacements = this.buildReplacementMap(maskedEntities);
    const tm = tokenMasker || new TokenMasker();



    // Let's rewrite the loops to support async/await properly for Mongoose queries!
    for (const sheet of workbook.worksheets) {
      // Get headers
      let maxCol = sheet.columnCount;
      sheet.eachRow((row) => {
        if (row.cellCount > maxCol) {
          maxCol = row.cellCount;
        }
      });

      const headers: string[] = [];
      const usedNames = new Set<string>();

      for (let colNum = 1; colNum <= maxCol; colNum++) {
        const cellVal = sheet.getRow(1).getCell(colNum).value;
        let rawName = cellVal ? getExcelCellValueAsString(cellVal).trim() : "";
        if (!rawName) {
          rawName = `Column_${colNum}`;
        }

        let uniqueName = rawName;
        let counter = 1;
        while (usedNames.has(uniqueName)) {
          uniqueName = `${rawName}_${counter++}`;
        }
        usedNames.add(uniqueName);

        headers[colNum] = uniqueName;
      }

      // Iterate rows using standard for loop to allow async calls
      for (let rIdx = 2; rIdx <= sheet.rowCount; rIdx++) {
        const row = sheet.getRow(rIdx);
        for (let cIdx = 1; cIdx <= sheet.columnCount; cIdx++) {
          const cell = row.getCell(cIdx);
          if (cell.value === null || cell.value === undefined) continue;

          if (isUnmask) {
            if (cell.value instanceof Date) {
              const d = new Date(cell.value);
              d.setDate(d.getDate() - ExportService.SECRET_OFFSET_DAYS);
              cell.value = d;
            } else {
              const cellStr = getExcelCellValueAsString(cell.value);
              cell.value = this.replaceText(cellStr, replacements);
            }
            continue;
          }

          const columnName = headers[cIdx] || "";
          let strategy = columnStrategies[columnName];
          if (!strategy) {
            strategy = this.getDefaultStrategy(columnName);
          }

          if (strategy === "IGNORE") continue;

          if (strategy === "SHIFT") {
            if (cell.value instanceof Date) {
              const d = new Date(cell.value);
              d.setDate(d.getDate() + ExportService.SECRET_OFFSET_DAYS);
              cell.value = d;
            } else {
              cell.value = tm.shiftDateString(getExcelCellValueAsString(cell.value));
            }
            continue;
          }

          // strategy === "MASK"
          if (cell.value instanceof Date) {
            const d = new Date(cell.value);
            d.setDate(d.getDate() + ExportService.SECRET_OFFSET_DAYS);
            cell.value = d;
            continue;
          }

          const cellStr = getExcelCellValueAsString(cell.value);
          if (tm.isDateString(cellStr)) {
            cell.value = tm.shiftDateString(cellStr);
            continue;
          }

          if (cellStr.trim()) {
            const entityType = this.getEntityTypeFromColumn(columnName);
            const token = await tm.getOrCreateToken(entityType, cellStr);
            cell.value = token;
          }
        }
        row.commit();
      }
    }

    await workbook.xlsx.writeFile(outputFile);
    return outputFile;
  }

  private async exportCsv(
    sourceFile: string,
    maskedEntities: any[],
    outputFile: string,
    columnStrategies: Record<string, string>,
    tokenMasker?: TokenMasker,
    isUnmask = false
  ): Promise<string> {
    const fileContent = fs.readFileSync(sourceFile);
    const parsedRows: string[][] = parseCsvSync(fileContent, {
      columns: false,
      skip_empty_lines: false,
    });

    if (parsedRows.length === 0) {
      fs.writeFileSync(outputFile, "");
      return outputFile;
    }

    const headers = parsedRows[0].map(h => (h || "").toString().trim());
    const replacements = this.buildReplacementMap(maskedEntities);
    const tm = tokenMasker || new TokenMasker();

    for (let rIdx = 1; rIdx < parsedRows.length; rIdx++) {
      const row = parsedRows[rIdx];
      for (let cIdx = 0; cIdx < headers.length; cIdx++) {
        const columnName = headers[cIdx];
        const val = row[cIdx];
        if (val === undefined || val === null) continue;

        if (isUnmask) {
          row[cIdx] = this.replaceText(val, replacements);
          continue;
        }

        let strategy = columnStrategies[columnName];
        if (!strategy) {
          strategy = this.getDefaultStrategy(columnName);
        }

        if (strategy === "IGNORE") continue;

        if (strategy === "SHIFT") {
          row[cIdx] = tm.shiftDateString(val);
          continue;
        }

        // strategy === "MASK"
        if (!val.trim()) continue;
        if (tm.isDateString(val)) {
          row[cIdx] = tm.shiftDateString(val);
          continue;
        }

        const entityType = this.getEntityTypeFromColumn(columnName);
        const token = await tm.getOrCreateToken(entityType, val);
        row[cIdx] = token;
      }
    }

    const outputContent = stringifyCsvSync(parsedRows);
    fs.writeFileSync(outputFile, outputContent);
    return outputFile;
  }

  private async exportDocx(
    sourceFile: string,
    maskedEntities: any[],
    outputFile: string
  ): Promise<string> {

    try {
      const zip = new AdmZip(sourceFile);
      const replacements = this.buildReplacementMap(maskedEntities);

      const zipEntries = zip.getEntries();
      for (const entry of zipEntries) {
        if (entry.entryName.endsWith(".xml") && entry.entryName.startsWith("word/")) {
          const content = entry.getData().toString("utf-8");
          const newContent = this.replaceText(content, replacements);
          if (newContent !== content) {
            entry.setData(Buffer.from(newContent, "utf-8"));
          }
        }
      }

      zip.writeZip(outputFile);
      return outputFile;
    } catch (err: any) {
      throw new AppError(`Failed to export DOCX file: ${err.message}`, 400);
    }
  }


  public getDefaultStrategy(columnName: string): string {
    const colClean = String(columnName).trim().toLowerCase();
    const alwaysMask = [
      "customer name", "customer_name", "cust name", "cust_name",
      "vendor name", "vendor_name", "vend name", "vend_name",
      "company name", "company_name", "comp name", "comp_name", "company",
      "gstin", "pan", "tan", "email", "phone", "mobile", "contact",
      "bank account", "bank_account", "account number", "account_number", "acc no", "acc_no", "account",
      "ifsc", "upi", "address", "location", "place of supply", "place_of_supply",
      "employee name", "employee_name", "emp name", "emp_name", "name",
      "passport",
      "driver license", "driver's license", "driver_license", "dl no", "dl_no", "dl number",
      "ssn", "social security",
      "insurance", "policy", "claim",
      "demographic", "gender", "race", "ethnicity", "sex",
      "medical", "health", "condition", "history", "test result", "lab result", "diagnosis", "symptom",
      "credit card", "debit card", "card number", "card_number", "cc no", "cc_no", "cc",
      "intellectual property", "intellectual_property", "patent", "business plan", "business_plan", "specification", "invention"
    ];

    if (alwaysMask.some((k) => colClean.includes(k))) {
      return "MASK";
    }
    return "IGNORE";
  }

  public getEntityTypeFromColumn(columnName: string): string {
    const colLower = String(columnName).trim().toLowerCase();
    if (colLower.includes("customer")) return "CUSTOMER";
    if (colLower.includes("vendor")) return "VENDOR";
    if (colLower.includes("company") || colLower.includes("org")) return "ORGANIZATION";
    if (colLower.includes("employee")) return "EMPLOYEE";
    if (colLower.includes("passport")) return "PASSPORT";
    if (colLower.includes("driver license") || colLower.includes("driver_license") || colLower.includes("dl")) return "DRIVER_LICENSE";
    if (colLower.includes("ssn") || colLower.includes("social security")) return "SSN";
    if (colLower.includes("insurance") || colLower.includes("policy") || colLower.includes("claim")) return "INSURANCE";
    if (colLower.includes("gender") || colLower.includes("race") || colLower.includes("demographic") || colLower.includes("ethnicity") || colLower.includes("sex")) return "DEMOGRAPHIC";
    if (colLower.includes("medical") || colLower.includes("health") || colLower.includes("condition") || colLower.includes("history") || colLower.includes("test") || colLower.includes("lab") || colLower.includes("diagnosis") || colLower.includes("symptom")) return "MEDICAL_RECORD";
    if (colLower.includes("credit") || colLower.includes("debit") || colLower.includes("card") || colLower.includes("cc")) return "CREDIT_CARD";
    if (colLower.includes("patent") || colLower.includes("intellectual") || colLower.includes("business plan") || colLower.includes("design") || colLower.includes("specification") || colLower.includes("invention")) return "INTELLECTUAL_PROPERTY";
    if (colLower.includes("name")) return "PERSON";
    if (colLower.includes("email")) return "EMAIL";
    if (colLower.includes("phone") || colLower.includes("mobile")) return "PHONE";
    if (colLower.includes("gst")) return "GSTIN";
    if (colLower.includes("pan")) return "PAN";
    if (colLower.includes("tan")) return "TAN";
    if (colLower.includes("bank") || colLower.includes("account") || colLower.includes("acc")) return "BANK_ACCOUNT";
    if (colLower.includes("ifsc")) return "IFSC";
    if (colLower.includes("upi")) return "UPI";
    if (colLower.includes("address") || colLower.includes("supply") || colLower.includes("location")) return "ADDRESS";
    return "PERSON";
  }
}
