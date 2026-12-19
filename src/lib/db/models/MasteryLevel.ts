import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IMasteryLevel extends Document {
  level: number;
  name: string;
  description: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
}

const MasteryLevelSchema = new Schema<IMasteryLevel>(
  {
    level: { type: Number, required: true, min: 0, max: 4 },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    color: { type: String, default: "#6366f1" },
  },
  { timestamps: true, collection: "mastery_levels" }
);

MasteryLevelSchema.index({ level: 1 }, { unique: true });

export const MasteryLevel: Model<IMasteryLevel> =
  mongoose.models.MasteryLevel ||
  mongoose.model<IMasteryLevel>("MasteryLevel", MasteryLevelSchema);
