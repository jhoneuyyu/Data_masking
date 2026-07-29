import { Request, Response, NextFunction } from "express";
import { UserActivity } from "./log.model";
import { User } from "../users/user.model";
import ExcelJS from "exceljs";

export const adminLogs = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const activities = await UserActivity.find().sort({ created_at: -1 }).lean();
    const logs = [];

    for (const act of activities) {
      const user = await User.findOne({ id: act.user_id }).lean();
      
      // Format Date: YYYY-MM-DD HH:MM:SS
      const d = new Date(act.created_at);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const hours = String(d.getHours()).padStart(2, "0");
      const minutes = String(d.getMinutes()).padStart(2, "0");
      const seconds = String(d.getSeconds()).padStart(2, "0");
      const timestamp = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;

      logs.push({
        id: act.id,
        action: act.action,
        document_id: act.document_id || "N/A",
        timestamp,
        email: user ? user.email : "N/A",
      });
    }

    res.status(200).json(logs);
  } catch (error) {
    next(error);
  }
};

export const adminLogsDownload = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const activities = await UserActivity.find().sort({ created_at: -1 }).lean();

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("User Activity Logs");

    worksheet.columns = [
      { header: "Timestamp", key: "timestamp", width: 22 },
      { header: "User Email", key: "email", width: 30 },
      { header: "Action", key: "action", width: 15 },
      { header: "Document ID", key: "documentId", width: 36 },
    ];

    for (const act of activities) {
      const user = await User.findOne({ id: act.user_id }).lean();
      
      const d = new Date(act.created_at);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const hours = String(d.getHours()).padStart(2, "0");
      const minutes = String(d.getMinutes()).padStart(2, "0");
      const seconds = String(d.getSeconds()).padStart(2, "0");
      const timestamp = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;

      worksheet.addRow({
        timestamp,
        email: user ? user.email : "N/A",
        action: act.action,
        documentId: act.document_id || "N/A",
      });
    }

    // Custom Formatting matching Python openpyxl styling exactly:
    const headerRow = worksheet.getRow(1);
    headerRow.font = { name: "Segoe UI", size: 11, bold: true, color: { argb: "FFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "0F2747" }, // Deep Navy
    };
    headerRow.height = 28;
    headerRow.alignment = { horizontal: "left", vertical: "middle", wrapText: true };

    worksheet.views = [{ showGridLines: true }];

    worksheet.eachRow((row, rowNum) => {
      if (rowNum > 1) {
        row.height = 20;
        row.font = { name: "Segoe UI", size: 10 };
        row.eachCell((cell) => {
          cell.alignment = { horizontal: "left", vertical: "middle" };
        });
      }
    });

    // Auto-fit column widths
    worksheet.columns.forEach((col) => {
      let maxLen = 0;
      col.eachCell?.({ includeEmpty: true }, (cell) => {
        const valStr = cell.value ? String(cell.value) : "";
        if (valStr.length > maxLen) {
          maxLen = valStr.length;
        }
      });
      col.width = Math.max(maxLen + 4, 12);
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=User_Activity_Logs.xlsx"
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    next(error);
  }
};
