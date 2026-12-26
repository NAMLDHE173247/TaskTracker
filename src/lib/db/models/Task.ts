import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IChecklistItem {
  _id: Types.ObjectId;
  title: string;
  isCompleted: boolean;
  position: number;
  completedAt: Date | null;
}

export interface ITask extends Document {
  workspaceId: Types.ObjectId;
  listId: Types.ObjectId;
  groupId: Types.ObjectId | null;
  statusId: Types.ObjectId | null;
  masteryLevel: number;
  taskType: "main" | "daily";
  title: string;
  description: string;
  knowledge: string;
  practice: string;
  notes: string;
  nextReviewDate: string | null;
  dueDate: string | null;
  startTime: string | null;
  endTime: string | null;
  position: number;
  relatedTaskIds: Types.ObjectId[];
  checklistItems: IChecklistItem[];
  customValues: Record<string, unknown>;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ChecklistItemSchema = new Schema<IChecklistItem>(
  {
    title: { type: String, required: true, trim: true },
    isCompleted: { type: Boolean, default: false },
    position: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
  },
  { _id: true }
);

const TaskSchema = new Schema<ITask>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    listId: { type: Schema.Types.ObjectId, ref: "List", required: true },
    groupId: { type: Schema.Types.ObjectId, ref: "Group", default: null },
    statusId: { type: Schema.Types.ObjectId, ref: "Status", default: null },
    masteryLevel: { type: Number, min: 0, max: 4, default: 0 },
    taskType: {
      type: String,
      enum: ["main", "daily"],
      default: "main",
      required: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    knowledge: { type: String, default: "" },
    practice: { type: String, default: "" },
    notes: { type: String, default: "" },
    nextReviewDate: { type: String, default: null },
    dueDate: { type: String, default: null },
    startTime: { type: String, default: null },
    endTime: { type: String, default: null },
    position: { type: Number, default: 0 },
    relatedTaskIds: [{ type: Schema.Types.ObjectId, ref: "Task" }],
    checklistItems: { type: [ChecklistItemSchema], default: [] },
    customValues: { type: Schema.Types.Mixed, default: {} },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "tasks", minimize: false }
);

TaskSchema.index({ listId: 1, isArchived: 1, position: 1 });
TaskSchema.index({ taskType: 1, isArchived: 1, position: 1, createdAt: 1 });
TaskSchema.index({ workspaceId: 1, taskType: 1, isArchived: 1 });
TaskSchema.index({ listId: 1, title: 1 });

export const Task: Model<ITask> =
  mongoose.models.Task || mongoose.model<ITask>("Task", TaskSchema);
