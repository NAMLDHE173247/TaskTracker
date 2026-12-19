import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export type StatusCategory = "todo" | "in_progress" | "done" | "paused";

export interface IStatus extends Document {
  workspaceId: Types.ObjectId;
  name: string;
  slug: string;
  color: string;
  category: StatusCategory;
  isDefault: boolean;
  position: number;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const StatusSchema = new Schema<IStatus>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    color: { type: String, default: "#64748b" },
    category: {
      type: String,
      enum: ["todo", "in_progress", "done", "paused"],
      required: true,
    },
    isDefault: { type: Boolean, default: false },
    position: { type: Number, default: 0 },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "statuses" }
);

StatusSchema.index({ workspaceId: 1, slug: 1 }, { unique: true });
StatusSchema.index({ workspaceId: 1, position: 1 });
StatusSchema.index(
  { workspaceId: 1 },
  { unique: true, partialFilterExpression: { isDefault: true } }
);

export const Status: Model<IStatus> =
  mongoose.models.Status || mongoose.model<IStatus>("Status", StatusSchema);
