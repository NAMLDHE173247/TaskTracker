import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IPromptTemplate extends Document {
  name: string;
  slug: string;
  domain: string;
  description: string;
  systemPrompt: string;
  startSessionPrompt: string;
  endSessionPrompt: string;
  isDefault: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PromptTemplateSchema = new Schema<IPromptTemplate>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    domain: { type: String, default: "general" },
    description: { type: String, default: "" },
    systemPrompt: { type: String, default: "" },
    startSessionPrompt: { type: String, default: "" },
    endSessionPrompt: { type: String, default: "" },
    isDefault: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "prompt_templates" }
);

PromptTemplateSchema.index({ slug: 1 }, { unique: true });
PromptTemplateSchema.index({ isArchived: 1, createdAt: 1 });

export const PromptTemplate: Model<IPromptTemplate> =
  mongoose.models.PromptTemplate ||
  mongoose.model<IPromptTemplate>("PromptTemplate", PromptTemplateSchema);
