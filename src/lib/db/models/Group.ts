import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IGroup extends Document {
  workspaceId: Types.ObjectId;
  listId: Types.ObjectId;
  name: string;
  description: string;
  color: string;
  position: number;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const GroupSchema = new Schema<IGroup>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    listId: { type: Schema.Types.ObjectId, ref: "List", required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    color: { type: String, default: "#64748b" },
    position: { type: Number, default: 0 },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "groups" }
);

GroupSchema.index({ listId: 1, isArchived: 1, position: 1 });

export const Group: Model<IGroup> =
  mongoose.models.Group || mongoose.model<IGroup>("Group", GroupSchema);
