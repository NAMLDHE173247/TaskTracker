import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IColumnMappingEntry {
  sourceHeader: string;
  targetType: "builtin" | "custom_field" | "ignore";
  targetKey: string;
  newFieldType?: string;
}

export interface IImportJob extends Document {
  workspaceId: Types.ObjectId;
  listId: Types.ObjectId;
  sourceType: "paste" | "csv" | "tsv";
  fileName: string;
  status: "preview" | "completed" | "failed";
  columnMapping: IColumnMappingEntry[];
  totalRows: number;
  importedCount: number;
  skippedDuplicateCount: number;
  errorCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const ColumnMappingSchema = new Schema<IColumnMappingEntry>(
  {
    sourceHeader: { type: String, required: true },
    targetType: {
      type: String,
      enum: ["builtin", "custom_field", "ignore"],
      required: true,
    },
    targetKey: { type: String, default: "" },
    newFieldType: { type: String, default: "text" },
  },
  { _id: false }
);

const ImportJobSchema = new Schema<IImportJob>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    listId: { type: Schema.Types.ObjectId, ref: "List", required: true },
    sourceType: {
      type: String,
      enum: ["paste", "csv", "tsv"],
      required: true,
    },
    fileName: { type: String, default: "" },
    status: {
      type: String,
      enum: ["preview", "completed", "failed"],
      default: "preview",
    },
    columnMapping: { type: [ColumnMappingSchema], default: [] },
    totalRows: { type: Number, default: 0 },
    importedCount: { type: Number, default: 0 },
    skippedDuplicateCount: { type: Number, default: 0 },
    errorCount: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "import_jobs" }
);

ImportJobSchema.index({ listId: 1, createdAt: -1 });

export const ImportJob: Model<IImportJob> =
  mongoose.models.ImportJob ||
  mongoose.model<IImportJob>("ImportJob", ImportJobSchema);
