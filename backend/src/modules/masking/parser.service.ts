import fs from "fs";
import path from "path";
import { parse as parseCsvSync } from "csv-parse/sync";
import mammoth from "mammoth";
import pdfParse from "pdf-parse";
import { AppError } from "../../utils/appError";
import { loadExcelWorkbook } from "../../utils/excelLoader";

export interface ParsedRecord {
  source_type: "excel" | "csv" | "docx" | "pdf";
  sheet?: string;
  row?: number;
  page?: number;
  column?: string;
  location: string;
  value: string;
}

export function getExcelCellValueAsString(value: any): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    if (value.result !== undefined && value.result !== null) {
      return getExcelCellValueAsString(value.result);
    }
    if (Array.isArray(value.richText)) {
      return value.richText.map((rt: any) => rt.text || "").join("");
    }
    if (value.text !== undefined && value.text !== null) {
      return String(value.text);
    }
    if (value.hyperlink !== undefined && value.hyperlink !== null) {
      return String(value.hyperlink);
    }
    if (value.formula !== undefined) {
      return "";
    }
    if (value.error !== undefined) {
      return "";
    }
  }
  return String(value);
}

export class ParserService {
  public async parse(filePath: string, originalName?: string): Promise<ParsedRecord[]> {
    const ext = path.extname(originalName || filePath).toLowerCase();

    if (ext === ".xlsx" || ext === ".xlsm" || ext === ".xls" || ext === ".xlsb") {
      return this.parseExcel(filePath);
    }
    if (ext === ".csv") {
      return this.parseCsv(filePath);
    }
    if (ext === ".docx") {
      return this.parseDocx(filePath);
    }
    if (ext === ".pdf") {
      return this.parsePdf(filePath);
    }

    throw new AppError(`Unsupported file type: ${ext}. Only Excel (.xlsx, .xls), CSV, Word (.docx), and PDF (.pdf) files are supported.`, 400);
  }

  private async parseExcel(filePath: string): Promise<ParsedRecord[]> {
    const workbook = await loadExcelWorkbook(filePath);
    const records: ParsedRecord[] = [];

    workbook.eachSheet((sheet) => {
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

      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // Skip header row
        row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
          if (cell.value === null || cell.value === undefined) return;
          const colName = headers[colNumber] || `Column_${colNumber}`;
          const coordinate = cell.address;
          
          const cellStrValue = getExcelCellValueAsString(cell.value);

          records.push({
            source_type: "excel",
            sheet: sheet.name,
            location: coordinate,
            column: colName,
            value: cellStrValue,
          });
        });
      });
    });

    return records;
  }

  private parseCsv(filePath: string): Promise<ParsedRecord[]> {
    const fileContent = fs.readFileSync(filePath);
    const records: ParsedRecord[] = [];
    const parsedRows: string[][] = parseCsvSync(fileContent, {
      columns: false,
      skip_empty_lines: true,
    });

    if (parsedRows.length === 0) return Promise.resolve(records);

    const headers = parsedRows[0].map(h => (h || "").toString().trim());

    for (let rowIdx = 1; rowIdx < parsedRows.length; rowIdx++) {
      const row = parsedRows[rowIdx];
      for (let colIdx = 0; colIdx < headers.length; colIdx++) {
        const colName = headers[colIdx];
        const value = row[colIdx];
        if (value === undefined || value === null) continue;

        records.push({
          source_type: "csv",
          row: rowIdx - 1,
          column: colName,
          location: `${rowIdx - 1}:${colName}`,
          value: value.toString(),
        });
      }
    }
    return Promise.resolve(records);
  }

  private async parseDocx(filePath: string): Promise<ParsedRecord[]> {
    try {
      const result = await mammoth.extractRawText({ path: filePath });
      const rawText = result.value || "";
      
      const lines = rawText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

      return lines.map((line, idx) => ({
        source_type: "docx",
        location: `paragraph_${idx + 1}`,
        value: line,
      }));
    } catch (err: any) {
      throw new AppError(`Failed to parse DOCX file: ${err.message}`, 400);
    }
  }

  private async parsePdf(filePath: string): Promise<ParsedRecord[]> {
    try {
      const dataBuffer = fs.readFileSync(filePath);
      const pageTexts: { page: number; text: string }[] = [];
      
      const options: pdfParse.Options = {
        pagerender: (pageData: any) => {
          return pageData.getTextContent()
            .then((textContent: any) => {
              let lastY, text = '';
              for (const item of textContent.items) {
                if (lastY === item.transform[5] || !lastY) {
                  text += item.str;
                } else {
                  text += '\n' + item.str;
                }
                lastY = item.transform[5];
              }
              const pageNum = pageData.pageIndex !== undefined ? (pageData.pageIndex + 1) : (pageData.pageNumber || 1);
              pageTexts.push({ page: pageNum, text: text });
              return text;
            });
        }
      };

      await pdfParse(dataBuffer, options);
      pageTexts.sort((a, b) => a.page - b.page);

      const records: ParsedRecord[] = [];
      for (const pageItem of pageTexts) {
        // Group consecutive non-empty lines into paragraph chunks so the
        // detection layer gets enough context for NLP person-name detection
        // and label-based extraction ("Patient Name: Ravi Kumar").
        const lines = pageItem.text.split(/\r?\n/);
        const chunks: string[] = [];
        let current: string[] = [];

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.length === 0) {
            if (current.length > 0) {
              chunks.push(current.join("\n"));
              current = [];
            }
          } else {
            current.push(trimmed);
          }
        }
        if (current.length > 0) {
          chunks.push(current.join("\n"));
        }

        // If the page only produced one huge chunk, also emit individual lines
        // so search_for() still finds them during redaction.
        if (chunks.length <= 1 && lines.length > 3) {
          const filteredLines = lines.map((l) => l.trim()).filter((l) => l.length > 0);
          filteredLines.forEach((line, idx) => {
            records.push({
              source_type: "pdf",
              page: pageItem.page,
              location: `page_${pageItem.page}_line_${idx + 1}`,
              value: line,
            });
          });
        } else {
          chunks.forEach((chunk, idx) => {
            records.push({
              source_type: "pdf",
              page: pageItem.page,
              location: `page_${pageItem.page}_chunk_${idx + 1}`,
              value: chunk,
            });
          });
        }
      }

      return records;
    } catch (err: any) {
      throw new AppError(`Failed to parse PDF file: ${err.message}`, 400);
    }
  }
}
