import { Request, Response, NextFunction } from "express";
import { userService } from "./user.service";

export const signup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { full_name, company_name, email, password } = req.body;
    const emailResult = await userService.signup(full_name, company_name, email, password);
    res.status(200).json({ status: "success", email: emailResult });
  } catch (error) {
    next(error);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password } = req.body;
    await userService.login(email, password);
    res.status(200).json({ status: "success" });
  } catch (error) {
    next(error);
  }
};

export const getProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const email = req.headers["x-user-email"] as string;
    if (!email) {
      res.status(400).json({ error: "Missing x-user-email header" });
      return;
    }
    const profile = await userService.getProfile(email);
    res.status(200).json({ status: "success", data: profile });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const email = req.headers["x-user-email"] as string;
    if (!email) {
      res.status(400).json({ error: "Missing x-user-email header" });
      return;
    }
    const { first_name, last_name, password, new_password } = req.body;
    const profile = await userService.updateProfile(email, first_name, last_name, password, new_password);
    res.status(200).json({ status: "success", data: profile });
  } catch (error) {
    next(error);
  }
};

export const userReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const format = req.query.format as string;
    if (format === "excel") {
      const workbook = await userService.generateUserDirectoryExcel();
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=User_Activity_Report.xlsx"
      );
      await workbook.xlsx.write(res);
      res.end();
      return;
    }

    const stats = await userService.getReportStats();
    res.status(200).json(stats);
  } catch (error) {
    next(error);
  }
};
