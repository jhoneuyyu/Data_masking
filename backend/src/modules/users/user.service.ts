import { User, UserStats } from "./user.model";
import { UserActivity } from "../logs/log.model";
import { v4 as uuidv4 } from "uuid";
import { AppError } from "../../utils/appError";
import logger from "../../utils/logger";
import ExcelJS from "exceljs";
import { scryptSync, randomBytes, timingSafeEqual } from "crypto";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;
  const parts = stored.split(":");
  if (parts.length !== 2) {
    return password === stored;
  }
  const [salt, hash] = parts;
  try {
    const newHash = scryptSync(password, salt, 64).toString("hex");
    return timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(newHash, "hex"));
  } catch {
    return false;
  }
}

export class UserService {
  public async logActivity(action: string, email: string, documentId?: string): Promise<void> {
    try {
      const emailClean = email.trim().toLowerCase();
      let user = await User.findOne({ email: emailClean });

      if (!user) {
        user = await User.create({
          id: uuidv4(),
          full_name: emailClean.split("@")[0].charAt(0).toUpperCase() + emailClean.split("@")[0].slice(1),
          email: emailClean,
          company_name: "Default Co",
          password: hashPassword("password"),
          role: "User",
          is_active: true,
          created_at: new Date(),
          last_login: new Date(),
        });
      }

      let stats = await UserStats.findOne({ user_id: user.id });
      if (!stats) {
        stats = await UserStats.create({
          user_id: user.id,
          login_count: 0,
          upload_count: 0,
          mask_count: 0,
          unmask_count: 0,
          download_count: 0,
          last_activity: new Date(),
        });
      }

      const actionUpper = action.toUpperCase();
      if (actionUpper === "LOGIN") {
        stats.login_count += 1;
        user.last_login = new Date();
        await user.save();
      } else if (actionUpper === "UPLOAD") {
        stats.upload_count += 1;
      } else if (actionUpper === "MASK") {
        stats.mask_count += 1;
      } else if (actionUpper === "UNMASK") {
        stats.unmask_count += 1;
      } else if (actionUpper === "DOWNLOAD") {
        stats.download_count += 1;
      }

      stats.last_activity = new Date();
      await stats.save();

      await UserActivity.create({
        id: uuidv4(),
        user_id: user.id,
        action: actionUpper,
        document_id: documentId,
        created_at: new Date(),
      });
    } catch (err) {
      logger.error(`Failed to log activity for ${email}: ${err}`);
    }
  }

  public async signup(fullName: string, companyName: string, email: string, password?: string): Promise<string> {
    const emailClean = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: emailClean });
    if (existingUser) {
      throw new AppError("Email already registered", 400);
    }

    const userId = uuidv4();
    const hashedPassword = password ? hashPassword(password) : hashPassword("password");
    await User.create({
      id: userId,
      full_name: fullName,
      email: emailClean,
      company_name: companyName,
      password: hashedPassword,
      role: "User",
      is_active: true,
      created_at: new Date(),
    });

    await UserStats.create({
      user_id: userId,
      login_count: 0,
      upload_count: 0,
      mask_count: 0,
      unmask_count: 0,
      download_count: 0,
    });

    await this.logActivity("LOGIN", emailClean);
    return emailClean;
  }

  public async login(email: string, password?: string): Promise<void> {
    const emailClean = email.trim().toLowerCase();
    let user = await User.findOne({ email: emailClean });
    
    // Auto-create user if not existing yet
    if (!user) {
      const isAdmin = emailClean === "admin@admin.com";
      const userPassword = password || (isAdmin ? "admin" : "password");
      const userId = uuidv4();
      user = await User.create({
        id: userId,
        full_name: isAdmin ? "Admin" : (emailClean.split("@")[0].charAt(0).toUpperCase() + emailClean.split("@")[0].slice(1)),
        email: emailClean,
        company_name: isAdmin ? "SaaS Org" : "Default Co",
        password: hashPassword(userPassword),
        role: isAdmin ? "Admin" : "User",
        is_active: true,
        created_at: new Date(),
        last_login: new Date(),
      });

      await UserStats.create({
        user_id: userId,
        login_count: 0,
        upload_count: 0,
        mask_count: 0,
        unmask_count: 0,
        download_count: 0,
      });
    }

    if (password) {
      let isMatch = false;
      if (user.password) {
        isMatch = verifyPassword(password, user.password);
      }
      
      // Allow fallback for admin@admin.com with either "admin" or "password"
      if (!isMatch && emailClean === "admin@admin.com" && (password === "admin" || password === "password")) {
        isMatch = true;
        user.password = hashPassword(password);
        await user.save();
      }

      // Allow fallback if password in DB was plain text
      if (!isMatch && (user.password === "password" || user.password === "admin")) {
        if (password === user.password || password === "password" || password === "admin") {
          isMatch = true;
          user.password = hashPassword(password);
          await user.save();
        }
      }

      if (!isMatch) {
        throw new AppError("Invalid email or password", 401);
      }
    } else {
      if (emailClean === "admin@admin.com") {
        throw new AppError("Password is required for admin", 401);
      }
    }

    await this.logActivity("LOGIN", emailClean);
  }

  public async getProfile(email: string): Promise<any> {
    const emailClean = email.trim().toLowerCase();
    let user = await User.findOne({ email: emailClean }).lean();
    if (!user) {
      const userId = uuidv4();
      const defaultName = emailClean.split("@")[0];
      const nameParts = defaultName.split(/[\._\-]/);
      const firstName = nameParts[0] ? nameParts[0].charAt(0).toUpperCase() + nameParts[0].slice(1) : "User";
      const lastName = nameParts[1] ? nameParts[1].charAt(0).toUpperCase() + nameParts[1].slice(1) : "";
      
      await User.create({
        id: userId,
        full_name: `${firstName} ${lastName}`.trim(),
        email: emailClean,
        company_name: lastName || "Default Co",
        password: hashPassword("password"),
        role: "User",
        is_active: true,
        created_at: new Date(),
        last_login: new Date(),
      });

      await UserStats.create({
        user_id: userId,
        login_count: 1,
        upload_count: 0,
        mask_count: 0,
        unmask_count: 0,
        download_count: 0,
      });

      user = await User.findOne({ email: emailClean }).lean();
    }

    if (!user) {
      throw new AppError("User not found", 404);
    }

    const nameParts = (user.full_name || "").trim().split(" ");
    const firstName = nameParts[0] || "";
    const lastName = nameParts.slice(1).join(" ") || user.company_name || "";

    return {
      first_name: firstName,
      last_name: lastName,
      email: user.email,
      role: user.role || "User",
      created_at: user.created_at,
    };
  }

  public async updateProfile(
    email: string,
    firstName?: string,
    lastName?: string,
    password?: string,
    newPassword?: string
  ): Promise<any> {
    const emailClean = email.trim().toLowerCase();
    let user = await User.findOne({ email: emailClean });
    if (!user) {
      const userId = uuidv4();
      user = await User.create({
        id: userId,
        full_name: `${firstName || ""} ${lastName || ""}`.trim() || emailClean.split("@")[0],
        email: emailClean,
        company_name: lastName || "Default Co",
        password: hashPassword("password"),
        role: "User",
        is_active: true,
        created_at: new Date(),
        last_login: new Date(),
      });
    }

    if (firstName !== undefined || lastName !== undefined) {
      const currentParts = (user.full_name || "").trim().split(" ");
      const newFirst = firstName !== undefined ? firstName : (currentParts[0] || "");
      const newLast = lastName !== undefined ? lastName : (currentParts.slice(1).join(" ") || "");
      user.full_name = `${newFirst} ${newLast}`.trim();
      if (lastName !== undefined) {
        user.company_name = lastName;
      }
    }

    if (password && newPassword) {
      if (user.password) {
        const isMatch = verifyPassword(password, user.password);
        if (!isMatch) {
          throw new AppError("Incorrect current password", 400);
        }
      } else {
        if (password !== "password") {
          throw new AppError("Incorrect current password", 400);
        }
      }
      user.password = hashPassword(newPassword);
    }

    await user.save();

    const nameParts = (user.full_name || "").trim().split(" ");
    const resFirst = nameParts[0] || "";
    const resLast = nameParts.slice(1).join(" ") || user.company_name || "";

    return {
      first_name: resFirst,
      last_name: resLast,
      email: user.email,
      role: user.role || "User",
      created_at: user.created_at,
    };
  }

  public async getReportStats(): Promise<any> {
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ is_active: true });

    const statsAggregation = await UserStats.aggregate([
      {
        $group: {
          _id: null,
          totalUploads: { $sum: "$upload_count" },
          totalMasks: { $sum: "$mask_count" },
        },
      },
    ]);

    const uploads = statsAggregation[0]?.totalUploads || 0;
    const masks = statsAggregation[0]?.totalMasks || 0;

    return {
      total_users: totalUsers,
      active_users: activeUsers,
      uploads,
      masks,
    };
  }

  public async generateUserDirectoryExcel(): Promise<ExcelJS.Workbook> {
    const users = await User.find().lean();
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("User Directory");

    worksheet.columns = [
      { header: "User", key: "user", width: 25 },
      { header: "Email", key: "email", width: 30 },
      { header: "Company", key: "company", width: 25 },
      { header: "Login Count", key: "loginCount", width: 15 },
      { header: "Uploads", key: "uploads", width: 12 },
      { header: "Masks", key: "masks", width: 12 },
      { header: "Downloads", key: "downloads", width: 12 },
      { header: "Last Login", key: "lastLogin", width: 18 },
    ];

    for (const u of users) {
      const stats = await UserStats.findOne({ user_id: u.id }).lean();
      const lastLoginStr = u.last_login
        ? u.last_login.toISOString().split("T")[0]
        : "";

      worksheet.addRow({
        user: u.full_name,
        email: u.email,
        company: u.company_name || "",
        loginCount: stats?.login_count || 0,
        uploads: stats?.upload_count || 0,
        masks: stats?.mask_count || 0,
        downloads: stats?.download_count || 0,
        lastLogin: lastLoginStr,
      });
    }

    // Styling
    worksheet.getRow(1).font = { name: "Segoe UI", size: 11, bold: true, color: { argb: "FFFFFF" } };
    worksheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "0F2747" },
    };
    worksheet.getRow(1).height = 28;
    worksheet.views = [{ showGridLines: true }];

    worksheet.eachRow((row, rowNum) => {
      if (rowNum > 1) {
        row.height = 20;
        row.font = { name: "Segoe UI", size: 10 };
      }
      row.eachCell((cell) => {
        cell.alignment = { vertical: "middle", horizontal: "left" };
      });
    });

    return workbook;
  }
}
export const userService = new UserService();
