import { connectDB } from "@/lib/db/mongoose";
import { PromptTemplate } from "@/lib/db/models";
import { slugify } from "@/lib/domain/dates";
import {
  DEFAULT_CSHARP_UNITY_END_PROMPT,
  DEFAULT_CSHARP_UNITY_START_PROMPT,
  DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
  LEGACY_END_PROMPT_MARKER,
  LEGACY_START_PROMPT_MARKER,
  LEGACY_SYSTEM_PROMPT_MARKER,
} from "@/lib/domain/default-prompts";
import { isValidObjectId } from "@/lib/domain/validation";
import { BadRequestError, NotFoundError } from "@/lib/services/errors";

async function ensureDefaultTemplateIfEmpty() {
  const existing = await PromptTemplate.findOne({
    slug: "csharp-unity-mentor",
    isArchived: false,
  }).lean();

  if (!existing) {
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
              "Bộ prompt mới cho C# & Unity: Học tiếp 1 lần dán, Kết thúc buổi dự phòng (/end) và xuất JSON đồng bộ.",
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
    return;
  }

  // Auto-upgrade untouched legacy default record
  const isUntouchedLegacy =
    existing.systemPrompt.startsWith(LEGACY_SYSTEM_PROMPT_MARKER) &&
    existing.startSessionPrompt.startsWith(LEGACY_START_PROMPT_MARKER) &&
    existing.endSessionPrompt.startsWith(LEGACY_END_PROMPT_MARKER);

  if (isUntouchedLegacy) {
    await PromptTemplate.findByIdAndUpdate(existing._id, {
      $set: {
        description:
          "Bộ prompt mới cho C# & Unity: Học tiếp 1 lần dán, Kết thúc buổi dự phòng (/end) và xuất JSON đồng bộ.",
        systemPrompt: DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
        startSessionPrompt: DEFAULT_CSHARP_UNITY_START_PROMPT,
        endSessionPrompt: DEFAULT_CSHARP_UNITY_END_PROMPT,
      },
    });
  }
}

export async function resetPromptTemplateToDefault(id: string) {
  if (!isValidObjectId(id)) {
    throw new BadRequestError("Invalid prompt template ObjectId");
  }
  await connectDB();
  const updated = await PromptTemplate.findByIdAndUpdate(
    id,
    {
      $set: {
        systemPrompt: DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
        startSessionPrompt: DEFAULT_CSHARP_UNITY_START_PROMPT,
        endSessionPrompt: DEFAULT_CSHARP_UNITY_END_PROMPT,
      },
    },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Prompt template not found");
  return updated;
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
