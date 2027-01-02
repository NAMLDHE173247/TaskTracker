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
  V2_END_PROMPT_MARKER,
  V2_START_PROMPT_END_MARKER,
  V2_SYSTEM_PROMPT_END_MARKER,
} from "@/lib/domain/default-prompts";
import { isValidObjectId } from "@/lib/domain/validation";
import { BadRequestError, NotFoundError } from "@/lib/services/errors";

const DEFAULT_DESCRIPTION =
  "Bộ prompt chuẩn C# & Unity: Học tiếp (không /end) và Cập nhật tiến độ bằng JSON (kind: progress).";

export function detectLegacyEndInTemplate(tpl: {
  systemPrompt?: string | null;
  startSessionPrompt?: string | null;
  endSessionPrompt?: string | null;
}): boolean {
  const sys = tpl.systemPrompt ?? "";
  const start = tpl.startSessionPrompt ?? "";
  const end = tpl.endSessionPrompt ?? "";
  const hasEndCmd = (s: string) =>
    /\/end\b/i.test(s) || /KẾT THÚC BUỔI/i.test(s);
  if (hasEndCmd(sys) || hasEndCmd(start) || hasEndCmd(end)) return true;
  if (end.trim() && !/"kind"\s*:\s*"progress"/.test(end)) return true;
  return false;
}

function isUntouchedV1Default(tpl: {
  systemPrompt: string;
  startSessionPrompt: string;
  endSessionPrompt: string;
}): boolean {
  return (
    tpl.systemPrompt.startsWith(LEGACY_SYSTEM_PROMPT_MARKER) &&
    tpl.startSessionPrompt.startsWith(LEGACY_START_PROMPT_MARKER) &&
    tpl.endSessionPrompt.startsWith(LEGACY_END_PROMPT_MARKER)
  );
}

function isUntouchedV2Default(tpl: {
  systemPrompt: string;
  startSessionPrompt: string;
  endSessionPrompt: string;
}): boolean {
  return (
    tpl.systemPrompt.includes(V2_SYSTEM_PROMPT_END_MARKER) &&
    tpl.systemPrompt.includes("Bạn là mentor C#/Unity nghiêm khắc nhưng công bằng.") &&
    tpl.startSessionPrompt.includes(V2_START_PROMPT_END_MARKER) &&
    tpl.endSessionPrompt.startsWith(V2_END_PROMPT_MARKER) &&
    !tpl.endSessionPrompt.includes('"kind": "progress"')
  );
}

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
            description: DEFAULT_DESCRIPTION,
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

  // Only auto-upgrade untouched default records (v1 or v2). Never overwrite user-edited templates.
  if (isUntouchedV1Default(existing) || isUntouchedV2Default(existing)) {
    await PromptTemplate.findByIdAndUpdate(existing._id, {
      $set: {
        description: DEFAULT_DESCRIPTION,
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
        description: DEFAULT_DESCRIPTION,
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
