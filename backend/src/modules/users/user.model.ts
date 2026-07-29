import mongoose, { Schema, Document } from "mongoose";

// User Interface
export interface IUser extends Document {
  id: string; // Keep as custom string ID for compatibility with existing SQLite UUIDs
  full_name: string;
  email: string;
  password?: string; // Optional for backward compatibility with initial seeding or partial updates, but required in schema
  company_name?: string;
  role?: string;
  is_active: boolean;
  created_at: Date;
  last_login?: Date;
}

// User Schema
const UserSchema = new Schema<IUser>({
  id: { type: String, required: true, unique: true, index: true },
  full_name: { type: String, required: true },
  email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
  password: { type: String, required: true, default: "password" },
  company_name: { type: String },
  role: { type: String, default: "User" },
  is_active: { type: Boolean, default: true },
  created_at: { type: Date, default: Date.now },
  last_login: { type: Date },
});

export const User = mongoose.model<IUser>("User", UserSchema);

// UserStats Interface
export interface IUserStats extends Document {
  user_id: string; // References User.id string UUID
  login_count: number;
  upload_count: number;
  mask_count: number;
  unmask_count: number;
  download_count: number;
  last_activity?: Date;
}

// UserStats Schema
const UserStatsSchema = new Schema<IUserStats>({
  user_id: { type: String, required: true, unique: true, index: true },
  login_count: { type: Number, default: 0 },
  upload_count: { type: Number, default: 0 },
  mask_count: { type: Number, default: 0 },
  unmask_count: { type: Number, default: 0 },
  download_count: { type: Number, default: 0 },
  last_activity: { type: Date },
});

export const UserStats = mongoose.model<IUserStats>("UserStats", UserStatsSchema);
