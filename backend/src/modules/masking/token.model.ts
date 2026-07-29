import mongoose, { Schema, Document } from "mongoose";

export interface IFontOccurrence {
  page: number;
  font_size: number;
  font_name: string;
  color: [number, number, number];
  original_width: number;
}

export interface IToken extends Document {
  id: string; // UUID
  organization_id?: string;
  document_id?: string;
  token_type: string;
  original_value: string;
  masked_value: string;
  font_occurrences?: IFontOccurrence[]; // per-occurrence rendering metadata stored at mask-time
  created_at: Date;
}

const TokenSchema = new Schema<IToken>({
  id: { type: String, required: true, unique: true, index: true },
  organization_id: { type: String, default: "" },
  document_id: { type: String },
  token_type: { type: String, required: true, index: true },
  original_value: { type: String, required: true },
  masked_value: { type: String, required: true, index: true },
  font_occurrences: {
    type: [{
      page:           { type: Number },
      font_size:      { type: Number },
      font_name:      { type: String },
      color:          { type: [Number] },
      original_width: { type: Number },
      _id: false,
    }],
    required: false,
    default: undefined,
  },
  created_at: { type: Date, default: Date.now },
});

// Compound unique index ensuring same value doesn't generate multiple tokens for same org/type
TokenSchema.index({ organization_id: 1, token_type: 1, original_value: 1 }, { unique: true });

export const Token = mongoose.model<IToken>("Token", TokenSchema);
