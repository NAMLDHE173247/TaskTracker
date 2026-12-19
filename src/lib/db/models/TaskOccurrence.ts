import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IOccurrenceCheck {
  checklistItemId: Types.ObjectId;
  title: string;
  position: number;
  isCompleted: boolean;
  completedAt: Date | null;
}

export interface ITaskSnapshot {
  title: string;
  notes: string;
  workspaceName: string;
  listName: string;
  startTime: string | null;
  endTime: string | null;
}

export interface ITaskOccurrence extends Document {
  taskId: Types.ObjectId;
  workspaceId: Types.ObjectId;
  listId: Types.ObjectId;
  occurrenceDate: string;
  isManualBackfill: boolean;
  taskSnapshot: ITaskSnapshot;
  isCompleted: boolean;
  completedAt: Date | null;
  checks: IOccurrenceCheck[];
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

const OccurrenceCheckSchema = new Schema<IOccurrenceCheck>(
  {
    checklistItemId: { type: Schema.Types.ObjectId, required: true },
    title: { type: String, required: true },
    position: { type: Number, default: 0 },
    isCompleted: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const TaskSnapshotSchema = new Schema<ITaskSnapshot>(
  {
    title: { type: String, required: true },
    notes: { type: String, default: "" },
    workspaceName: { type: String, required: true },
    listName: { type: String, required: true },
    startTime: { type: String, default: null },
    endTime: { type: String, default: null },
  },
  { _id: false }
);

const TaskOccurrenceSchema = new Schema<ITaskOccurrence>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: "Task", required: true },
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    listId: { type: Schema.Types.ObjectId, ref: "List", required: true },
    occurrenceDate: { type: String, required: true },
    isManualBackfill: { type: Boolean, default: false },
    taskSnapshot: { type: TaskSnapshotSchema, required: true },
    isCompleted: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    checks: { type: [OccurrenceCheckSchema], default: [] },
    note: { type: String, default: "" },
  },
  { timestamps: true, collection: "task_occurrences" }
);

TaskOccurrenceSchema.index({ taskId: 1, occurrenceDate: 1 }, { unique: true });
TaskOccurrenceSchema.index({ occurrenceDate: 1, workspaceId: 1 });
TaskOccurrenceSchema.index({ occurrenceDate: 1, listId: 1 });

export const TaskOccurrence: Model<ITaskOccurrence> =
  mongoose.models.TaskOccurrence ||
  mongoose.model<ITaskOccurrence>("TaskOccurrence", TaskOccurrenceSchema);
