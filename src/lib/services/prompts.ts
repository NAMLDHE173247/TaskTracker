import { connectDB } from "@/lib/db/mongoose";
import { PromptTemplate } from "@/lib/db/models";
import { slugify } from "@/lib/domain/dates";
import {
  DEFAULT_CSHARP_UNITY_END_PROMPT,
  DEFAULT_CSHARP_UNITY_START_PROMPT,
  DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
} from "@/lib/domain/default-prompts";
import { isValidObjectId } from "@/lib/domain/validation";
import { BadRequestError, NotFoundError } from "@/lib/services/errors";

async function ensureDefaultTemplateIfEmpty() {
  const count = await PromptTemplate.countDocuments({ isArchived: false });
  if (count === 0) {
    await PromptTemplate.findOneAndUpdate(
      { slug: "csharp-unity-mentor" },
      {
        $setOnInsert: {
          name: "C# / Unity Mentor",
          slug: "csharp-unity-mentor",
          domain: "programming",
          description:
            "Bộ prompt kỷ luật cho C# & Unity: tự co giãn theo 30/60/90 phút, tách check Play Mode/Console và hỗ trợ lệnh nhanh.",
          systemPrompt: DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
          startSessionPrompt: DEFAULT_CSHARP_UNITY_START_PROMPT,
          endSessionPrompt: DEFAULT_CSHARP_UNITY_END_PROMPT,
          isDefault: true,
          isArchived: false,
        },
      },
      { upsert: true, returnDocument: "after" }
    );
  }
}

export async function listPromptTemplates() {
  await connectDB();
  await ensureDefaultTemplateIfEmpty();
  return PromptTemplate.find({ isArchived: false })
    .sort({ isDefault: -1, createdAt: 1 })
    .lean();
}

export async function createPromptTemplate(input: {
  name: string;
  domain?: string;
  description?: string;
  systemPrompt?: string;
  startSessionPrompt?: string;
  endSessionPrompt?: string;
}) {
  await connectDB();
  const base = slugify(input.name);
  let slug = base;
  let counter = 1;
  while (await PromptTemplate.exists({ slug })) {
    counter++;
    slug = `${base}-${counter}`;
  }

  const created = await PromptTemplate.create({
    name: input.name,
    slug,
    domain: input.domain || "general",
    description: input.description || "",
    systemPrompt: input.systemPrompt || "",
    startSessionPrompt: input.startSessionPrompt || "",
    endSessionPrompt: input.endSessionPrompt || "",
    isDefault: false,
    isArchived: false,
  });
  return created.toObject();
}

export async function updatePromptTemplate(
  id: string,
  input: {
    name?: string;
    domain?: string;
    description?: string;
    systemPrompt?: string;
    startSessionPrompt?: string;
    endSessionPrompt?: string;
  }
) {
  if (!isValidObjectId(id)) {
    throw new BadRequestError("Invalid prompt template ObjectId");
  }
  await connectDB();
  const updated = await PromptTemplate.findByIdAndUpdate(
    id,
    { $set: input },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Prompt template not found");
  return updated;
}

export async function deletePromptTemplate(id: string) {
  if (!isValidObjectId(id)) {
    throw new BadRequestError("Invalid prompt template ObjectId");
  }
  await connectDB();
  const updated = await PromptTemplate.findByIdAndUpdate(
    id,
    { $set: { isArchived: true } },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Prompt template not found");
  return updated;
}
