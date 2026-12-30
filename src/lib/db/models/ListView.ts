import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IViewColumn {
  fieldKey: string;
  visible: boolean;
  position: number;
  width: number;
}

export interface IListView extends Document {
  listId: Types.ObjectId;
  name: string;
  type: "table" | "list" | "daily" | "timeline";
  columns: IViewColumn[];
  filters: Array<{ fieldKey: string; operator: string; value: unknown }>;
  sorting: Array<{ fieldKey: string; direction: "asc" | "desc" }>;
  isDefault: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ViewColumnSchema = new Schema<IViewColumn>(
  {
    fieldKey: { type: String, required: true },
    visible: { type: Boolean, default: true },
    position: { type: Number, default: 0 },
    width: { type: Number, default: 160 },
  },
  { _id: false }
);

const ListViewSchema = new Schema<IListView>(
  {
    listId: { type: Schema.Types.ObjectId, ref: "List", required: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["table", "list", "daily", "timeline"],
      default: "table",
    },
    columns: { type: [ViewColumnSchema], default: [] },
    filters: { type: Schema.Types.Mixed, default: [] },
    sorting: { type: Schema.Types.Mixed, default: [] },
    isDefault: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "list_views" }
);

ListViewSchema.index({ listId: 1, isArchived: 1 });
ListViewSchema.index(
  { listId: 1 },
  { unique: true, partialFilterExpression: { isDefault: true } }
);

export const ListView: Model<IListView> =
  mongoose.models.ListView ||
  mongoose.model<IListView>("ListView", ListViewSchema);
