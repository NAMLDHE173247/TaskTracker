import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { CustomFieldOption, CustomFieldType } from "@/lib/domain/custom-fields";

export interface ICustomField extends Document {
  listId: Types.ObjectId;
  key: string;
  name: string;
  type: CustomFieldType;
  options: CustomFieldOption[];
  position: number;
  isRequired: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const FieldOptionSchema = new Schema<CustomFieldOption>(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    color: { type: String, default: "#64748b" },
  },
  { _id: false }
);

const CustomFieldSchema = new Schema<ICustomField>(
  {
    listId: { type: Schema.Types.ObjectId, ref: "List", required: true },
    key: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: [
        "text",
        "number",
        "date",
        "checkbox",
        "select",
        "multi_select",
        "url",
      ],
      required: true,
    },
    options: { type: [FieldOptionSchema], default: [] },
    position: { type: Number, default: 0 },
    isRequired: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "custom_fields" }
);

CustomFieldSchema.index({ listId: 1, key: 1 }, { unique: true });
CustomFieldSchema.index({ listId: 1, isArchived: 1, position: 1 });

export const CustomField: Model<ICustomField> =
  mongoose.models.CustomField ||
  mongoose.model<ICustomField>("CustomField", CustomFieldSchema);
