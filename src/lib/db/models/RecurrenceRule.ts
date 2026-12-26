import type { ScheduleFields } from "@/lib/domain/schedule";
import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IRecurrenceRule extends Document {
  taskId: Types.ObjectId;
  frequency: "daily" | "weekly" | "once";
  interval: number;
  daysOfWeek: number[];
  startDate: string;
  endDate: string | null;
  overrides?: Record<string, Partial<ScheduleFields>>;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const RecurrenceRuleSchema = new Schema<IRecurrenceRule>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: "Task", required: true },
    frequency: {
      type: String,
      enum: ["daily", "weekly", "once"],
      required: true,
      default: "daily",
    },
    interval: { type: Number, default: 1, min: 1 },
    daysOfWeek: { type: [Number], default: [] },
    startDate: { type: String, required: true },
    endDate: { type: String, default: null },
    overrides: { type: Schema.Types.Mixed, default: undefined },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "recurrence_rules" }
);

RecurrenceRuleSchema.index({ taskId: 1 }, { unique: true });
RecurrenceRuleSchema.index({ isActive: 1, startDate: 1 });

export const RecurrenceRule: Model<IRecurrenceRule> =
  mongoose.models.RecurrenceRule ||
  mongoose.model<IRecurrenceRule>("RecurrenceRule", RecurrenceRuleSchema);
