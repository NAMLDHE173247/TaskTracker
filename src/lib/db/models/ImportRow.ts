import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IImportRow extends Document {
  jobId: Types.ObjectId;
  rowIndex: number;
  rawData: Record<string, string>;
  normalizedData: Record<string, unknown>;
  action: "insert" | "skip_duplicate" | "error" | "pending";
  errorMessage: string;
  createdTaskId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ImportRowSchema = new Schema<IImportRow>(
  {
    jobId: { type: Schema.Types.ObjectId, ref: "ImportJob", required: true },
    rowIndex: { type: Number, required: true },
    rawData: { type: Schema.Types.Mixed, required: true },
    normalizedData: { type: Schema.Types.Mixed, default: {} },
    action: {
      type: String,
      enum: ["insert", "skip_duplicate", "error", "pending"],
      default: "pending",
    },
    errorMessage: { type: String, default: "" },
    createdTaskId: { type: Schema.Types.ObjectId, ref: "Task", default: null },
  },
  { timestamps: true, collection: "import_rows", minimize: false }
);

ImportRowSchema.index({ jobId: 1, rowIndex: 1 }, { unique: true });

export const ImportRow: Model<IImportRow> =
  mongoose.models.ImportRow ||
  mongoose.model<IImportRow>("ImportRow", ImportRowSchema);
