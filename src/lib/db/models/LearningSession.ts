import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface ILearningSession extends Document {
  workspaceId: Types.ObjectId | null;
  title: string;
  sessionDate: string;
  startedAt: Date | null;
  endedAt: Date | null;
  durationMinutes: number | null;
  summary: string;
  strengths: string;
  weaknesses: string;
  effortScore: number | null;
  resultScore: number | null;
  forgettingRisk: "low" | "medium" | "high";
  forgettingReason: string;
  homework: string;
  nextSessionPlan: string;
  commitMessage: string;
  auditNotes: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const LearningSessionSchema = new Schema<ILearningSession>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      default: null,
    },
    title: { type: String, required: true, trim: true },
    sessionDate: { type: String, required: true },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    durationMinutes: { type: Number, min: 0, default: null },
    summary: { type: String, default: "" },
    strengths: { type: String, default: "" },
    weaknesses: { type: String, default: "" },
    effortScore: { type: Number, min: 0, max: 10, default: null },
    resultScore: { type: Number, min: 0, max: 10, default: null },
    forgettingRisk: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    forgettingReason: { type: String, default: "" },
    homework: { type: String, default: "" },
    nextSessionPlan: { type: String, default: "" },
    commitMessage: { type: String, default: "" },
    auditNotes: { type: String, default: "" },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "learning_sessions" }
);

LearningSessionSchema.index({ sessionDate: -1, createdAt: -1 });
LearningSessionSchema.index({ isArchived: 1, sessionDate: -1 });
LearningSessionSchema.index({ workspaceId: 1, isArchived: 1, sessionDate: -1 });

export const LearningSession: Model<ILearningSession> =
  mongoose.models.LearningSession ||
  mongoose.model<ILearningSession>("LearningSession", LearningSessionSchema);
