import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IWorkspace extends Document {
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  position: number;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const WorkspaceSchema = new Schema<IWorkspace>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    icon: { type: String, default: "Folder" },
    color: { type: String, default: "#3b82f6" },
    position: { type: Number, default: 0 },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "workspaces" }
);

WorkspaceSchema.index({ slug: 1 }, { unique: true });
WorkspaceSchema.index({ isArchived: 1, position: 1 });

export const Workspace: Model<IWorkspace> =
  mongoose.models.Workspace ||
  mongoose.model<IWorkspace>("Workspace", WorkspaceSchema);
