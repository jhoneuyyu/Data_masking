import mongoose, { Schema, Document } from "mongoose";

export interface IUserActivity extends Document {
  id: string; // Custom string ID (UUID)
  user_id: string; // References User.id
  action: string;
  document_id?: string;
  created_at: Date;
}

const UserActivitySchema = new Schema<IUserActivity>({
  id: { type: String, required: true, unique: true, index: true },
  user_id: { type: String, required: true, index: true },
  action: { type: String, required: true },
  document_id: { type: String },
  created_at: { type: Date, default: Date.now },
});

export const UserActivity = mongoose.model<IUserActivity>("UserActivity", UserActivitySchema);
