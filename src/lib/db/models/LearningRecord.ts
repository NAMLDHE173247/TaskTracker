import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AssistanceLevel } from "@/lib/domain/mastery";

export interface ILearningExercise {
  _id: Types.ObjectId;
  title: string;
  description: string;
  code: string;
  codeUrl: string;
  result: string;
  score: number | null;
  executionVerified: boolean;
}

export interface ILearningQuestion {
  _id: Types.ObjectId;
  question: string;
  userAnswer: string;
  expectedAnswer: string;
  result: string;
  feedback: string;
}

export interface ILearningRecord extends Document {
  sessionId: Types.ObjectId;
  taskId: Types.ObjectId;
  activities: string;
  results: string;
  mistakes: string;
  reviewPoints: string;
  assessment: string;
  masteryBefore: number;
  masteryAfter: number;
  masteryEvidence: string;
  masteryOverrideReason: string;
  assistanceLevel: AssistanceLevel;
  nextReviewDate: string | null;
  exercises: ILearningExercise[];
  questions: ILearningQuestion[];
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ExerciseSchema = new Schema<ILearningExercise>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    code: { type: String, default: "" },
    codeUrl: { type: String, default: "" },
    result: { type: String, default: "" },
    score: { type: Number, min: 0, max: 100, default: null },
    executionVerified: { type: Boolean, default: false },
  },
  { _id: true }
);

const QuestionSchema = new Schema<ILearningQuestion>(
  {
    question: { type: String, required: true, trim: true },
    userAnswer: { type: String, default: "" },
    expectedAnswer: { type: String, default: "" },
    result: { type: String, default: "" },
    feedback: { type: String, default: "" },
  },
  { _id: true }
);

const LearningRecordSchema = new Schema<ILearningRecord>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "LearningSession",
      required: true,
    },
    taskId: { type: Schema.Types.ObjectId, ref: "Task", required: true },
    activities: { type: String, default: "" },
    results: { type: String, default: "" },
    mistakes: { type: String, default: "" },
    reviewPoints: { type: String, default: "" },
    assessment: { type: String, default: "" },
    masteryBefore: { type: Number, required: true, min: 0, max: 4 },
    masteryAfter: { type: Number, required: true, min: 0, max: 4 },
    masteryEvidence: { type: String, default: "" },
    masteryOverrideReason: { type: String, default: "" },
    assistanceLevel: {
      type: String,
      enum: ["none", "hint", "guided", "solution", "unknown"],
      default: "unknown",
    },
    nextReviewDate: { type: String, default: null },
    exercises: { type: [ExerciseSchema], default: [] },
    questions: { type: [QuestionSchema], default: [] },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "learning_records" }
);

LearningRecordSchema.index({ taskId: 1, createdAt: -1 });
LearningRecordSchema.index({ sessionId: 1, taskId: 1 });

export const LearningRecord: Model<ILearningRecord> =
  mongoose.models.LearningRecord ||
  mongoose.model<ILearningRecord>("LearningRecord", LearningRecordSchema);
