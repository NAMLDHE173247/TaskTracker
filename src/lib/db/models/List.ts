import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export type ListDefaultView = "table" | "list" | "daily";

export interface IList extends Document {
  workspaceId: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  defaultView: ListDefaultView;
  position: number;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ListSchema = new Schema<IList>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    defaultView: {
      type: String,
      enum: ["table", "list", "daily"],
      default: "table",
    },
    position: { type: Number, default: 0 },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "lists" }
);

ListSchema.index({ workspaceId: 1, slug: 1 }, { unique: true });
ListSchema.index({ workspaceId: 1, isArchived: 1, position: 1 });

export const List: Model<IList> =
  mongoose.models.List || mongoose.model<IList>("List", ListSchema);
