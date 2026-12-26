import mongoose, { Schema, type Model } from "mongoose";

// This is a single-user app. One ISO calendar date identifies one shared draft.
interface DailyDraftDocument {
  _id: string;
  content: string;
  revision: number;
}

const schema = new Schema<DailyDraftDocument>({
  _id: { type: String, required: true },
  content: { type: String, default: "" },
  revision: { type: Number, required: true },
}, { collection: "daily_drafts", timestamps: true, versionKey: false });

export const DailyDraft: Model<DailyDraftDocument> =
  mongoose.models.DailyDraft || mongoose.model<DailyDraftDocument>("DailyDraft", schema);
