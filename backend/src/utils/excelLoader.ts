import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import { AppError } from "./appError";

/**
 * Loads an Excel workbook using ExcelJS, falling back to SheetJS (XLSX)
 * for legacy binary formats (.xls), .xlsb, or non-standard OOXML files.
 */
export async function loadExcelWorkbook(filePath: string): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.readFile(filePath);
    return workbook;
  } catch (excelJsErr) {
    try {
      const sheetJsWb = XLSX.readFile(filePath, { cellDates: true, raw: false });
      const xlsxBuffer = XLSX.write(sheetJsWb, { bookType: "xlsx", type: "buffer" });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(xlsxBuffer);
      return wb;
    } catch (fallbackErr) {
      throw new AppError(
        `Failed to parse Excel file: ${(excelJsErr as Error)?.message || (fallbackErr as Error)?.message}`,
        400
      );
    }
  }
}

/**
 * Loads an Excel workbook from a Buffer using ExcelJS, falling back to SheetJS (XLSX).
 */
export async function loadExcelWorkbookFromBuffer(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as any);
    return workbook;
  } catch (excelJsErr) {
    try {
      const sheetJsWb = XLSX.read(buffer, { cellDates: true, raw: false });
      const xlsxBuffer = XLSX.write(sheetJsWb, { bookType: "xlsx", type: "buffer" });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(xlsxBuffer);
      return wb;
    } catch (fallbackErr) {
      throw new AppError(
        `Failed to parse Excel buffer: ${(excelJsErr as Error)?.message || (fallbackErr as Error)?.message}`,
        400
      );
    }
  }
}
