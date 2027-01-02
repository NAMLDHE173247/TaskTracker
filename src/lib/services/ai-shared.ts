import { z } from "zod";
import type { CustomFieldDefinition } from "@/lib/domain/custom-fields";
import { isValidDateString } from "@/lib/domain/dates";
import { isValidObjectId } from "@/lib/domain/validation";
import { BadRequestError } from "@/lib/services/errors";

export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function extractJsonFromAiResponse(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new BadRequestError(
      "Không thể đọc JSON từ nội dung đã dán. Hãy đảm bảo AI trả về đúng khối JSON hợp lệ."
    );
  }
}

// ============================================================================
// Pure preprocessors — NEVER clear existing data via "" or null (R5.2 & R5.8)
// ============================================================================

function toOptionalNumber(val: unknown): unknown {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "string") {
    const t = val.trim();
    if (t === "" || t.toLowerCase() === "null") return undefined;
    const n = Number(t);
    return Number.isFinite(n) ? n : val;
  }
  return val;
}

function toOptionalBoolean(val: unknown): unknown {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const t = val.trim().toLowerCase();
    if (t === "" || t === "null") return undefined;
    if (t === "true") return true;
    if (t === "false") return false;
  }
  return val;
}

function toOptionalString(val: unknown): unknown {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "string") {
    const t = val.trim();
    if (t === "" || t.toLowerCase() === "null") return undefined;
    return val;
  }
  return val;
}

function toOptionalDateStr(val: unknown): unknown {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "string") {
    const t = val.trim();
    if (t === "" || t.toLowerCase() === "null") return undefined;
    return t;
  }
  return val;
}

export function isValidIsoDateTime(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(val)) {
    return false;
  }
  const dt = new Date(val);
  return !Number.isNaN(dt.getTime());
}

export const optionalInt = (min: number, max?: number) => {
  let num = z.number().int().min(min);
  if (max !== undefined) num = num.max(max);
  return z.preprocess(toOptionalNumber, num.optional());
};

export const optionalFloat = (min: number, max: number) =>
  z.preprocess(toOptionalNumber, z.number().min(min).max(max).optional());

export const safeOptionalBoolean = z.preprocess(
  toOptionalBoolean,
  z.boolean().optional()
);

export const optionalNonEmptyString = (max: number) =>
  z.preprocess(toOptionalString, z.string().max(max).optional());

export const optionalDateString = z.preprocess(
  toOptionalDateStr,
  z
    .string()
    .refine((d) => isValidDateString(d), "Ngày phải có định dạng YYYY-MM-DD")
    .optional()
);

export const optionalIsoDateTime = z.preprocess(
  toOptionalDateStr,
  z
    .string()
    .refine(
      (d) => isValidIsoDateTime(d),
      "Thời gian phải có định dạng ISO datetime hợp lệ (vd: 2027-01-02T19:00:00+07:00)"
    )
    .optional()
);

export const optionalTimeString = z.preprocess(
  toOptionalDateStr,
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ phải có định dạng HH:mm")
    .optional()
);

export function optionalEnum<const T extends readonly [string, ...string[]]>(
  values: T
) {
  return z.preprocess((val) => {
    if (val === undefined || val === null) return undefined;
    if (typeof val === "string") {
      const t = val.trim();
      if (t === "" || t.toLowerCase() === "null") return undefined;
      return t;
    }
    return val;
  }, z.enum(values).optional());
}

/**
 * Filter customValues patch for Progress mode (R5.8):
 * ignore keys whose value is undefined, null, "", or [] — while KEEPING false and 0!
 */
export function filterProgressCustomValuesPatch(
  raw: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!raw) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && v.trim() === "") continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  return out;
}

// ============================================================================
// Strict reference resolution helpers (R5.5)
// ============================================================================

export type RefResolution<T> =
  | { matched: true; item: T }
  | { matched: false; ambiguous: boolean; reason: string };

export function buildByNormMap<T>(
  items: T[],
  getText: (item: T) => string
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = normalizeText(getText(item));
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return map;
}

export function resolveTaskByRef<T extends { _id: unknown; title: string }>(
  taskById: Map<string, T>,
  tasksByNormTitle: Map<string, T[]>,
  ref: { taskId?: string; taskTitle: string }
): RefResolution<T> {
  if (ref.taskId && ref.taskId.trim() !== "") {
    const id = ref.taskId.trim();
    if (!isValidObjectId(id)) {
      return {
        matched: false,
        ambiguous: false,
        reason: `taskId "${id}" không phải ObjectId hợp lệ`,
      };
    }
    const found = taskById.get(id);
    if (!found) {
      return {
        matched: false,
        ambiguous: false,
        reason: `Không tìm thấy taskId "${id}" trong List này`,
      };
    }
    return { matched: true, item: found };
  }

  const matches = tasksByNormTitle.get(normalizeText(ref.taskTitle)) ?? [];
  if (matches.length === 1) {
    return { matched: true, item: matches[0] };
  }
  if (matches.length > 1) {
    return {
      matched: false,
      ambiguous: true,
      reason: `Trùng tên task "${ref.taskTitle}" (${matches.length} mục) — cần cung cấp taskId`,
    };
  }
  return {
    matched: false,
    ambiguous: false,
    reason: `Không tìm thấy task "${ref.taskTitle}" trong List này`,
  };
}

export function resolveGroupByRef<T extends { _id: unknown; name: string }>(
  groupById: Map<string, T>,
  groupsByNormName: Map<string, T[]>,
  ref: { groupId?: string; name: string }
): RefResolution<T> {
  if (ref.groupId && ref.groupId.trim() !== "") {
    const id = ref.groupId.trim();
    if (!isValidObjectId(id)) {
      return {
        matched: false,
        ambiguous: false,
        reason: `groupId "${id}" không phải ObjectId hợp lệ`,
      };
    }
    const found = groupById.get(id);
    if (!found) {
      return {
        matched: false,
        ambiguous: false,
        reason: `Không tìm thấy groupId "${id}" trong List này`,
      };
    }
    return { matched: true, item: found };
  }

  const matches = groupsByNormName.get(normalizeText(ref.name)) ?? [];
  if (matches.length === 1) {
    return { matched: true, item: matches[0] };
  }
  if (matches.length > 1) {
    return {
      matched: false,
      ambiguous: true,
      reason: `Trùng tên nhóm "${ref.name}" (${matches.length} mục) — cần cung cấp groupId`,
    };
  }
  return {
    matched: false,
    ambiguous: false,
    reason: `Không tìm thấy nhóm "${ref.name}" trong List này`,
  };
}

export function resolveChecklistItemByRef<
  T extends { _id: unknown; title: string },
>(
  items: T[],
  ref: { id?: string; title?: string }
): RefResolution<T> {
  if (ref.id && ref.id.trim() !== "") {
    const id = ref.id.trim();
    const found = items.find((ci) => String(ci._id) === id);
    if (found) return { matched: true, item: found };
    return {
      matched: false,
      ambiguous: false,
      reason: `Không tìm thấy checklist id "${id}"`,
    };
  }

  if (ref.title && ref.title.trim() !== "") {
    const norm = normalizeText(ref.title);
    const matches = items.filter((ci) => normalizeText(ci.title) === norm);
    if (matches.length === 1) return { matched: true, item: matches[0] };
    if (matches.length > 1) {
      return {
        matched: false,
        ambiguous: true,
        reason: `Trùng tên checklist "${ref.title}" (${matches.length} mục) — cần cung cấp id`,
      };
    }
    return {
      matched: false,
      ambiguous: false,
      reason: `Không tìm thấy checklist "${ref.title}"`,
    };
  }

  return {
    matched: false,
    ambiguous: false,
    reason: "Thiếu cả id và title cho mục checklist",
  };
}

// ============================================================================
// Pure non-destructive merge helper for exercises[] / questions[] (R5.2)
// ============================================================================

export function mergeByIdOrKey<
  TExisting extends { _id?: unknown },
  TIncoming extends { id?: string },
>(
  existing: TExisting[],
  incoming: TIncoming[] | undefined,
  opts: {
    getExistingKey: (item: TExisting) => string;
    getIncomingKey: (item: TIncoming) => string;
    mergeItem: (oldItem: TExisting, patch: TIncoming) => TExisting;
    createItem: (item: TIncoming) => TExisting;
  }
): TExisting[] {
  const result = existing.map((item) => ({ ...item }));
  if (!incoming || incoming.length === 0) return result;

  for (const inc of incoming) {
    let matchIdx = -1;
    if (inc.id && inc.id.trim() !== "") {
      const targetId = inc.id.trim();
      matchIdx = result.findIndex((e) => String(e._id ?? "") === targetId);
    }
    if (matchIdx === -1) {
      const incKey = normalizeText(opts.getIncomingKey(inc));
      const matchedIndices: number[] = [];
      result.forEach((e, idx) => {
        if (normalizeText(opts.getExistingKey(e)) === incKey) {
          matchedIndices.push(idx);
        }
      });
      if (matchedIndices.length === 1) {
        matchIdx = matchedIndices[0];
      }
    }

    if (matchIdx !== -1) {
      result[matchIdx] = opts.mergeItem(result[matchIdx], inc);
    } else {
      result.push(opts.createItem(inc));
    }
  }

  return result;
}

// ============================================================================
// Prompt formatting helpers
// ============================================================================

export function formatCustomFieldsForPrompt(
  customFields: CustomFieldDefinition[]
): string {
  const active = customFields.filter((f) => !f.isArchived);
  if (active.length === 0) return "(Chưa có thuộc tính riêng nào)";
  return active
    .map((f) => {
      const opts =
        f.options && f.options.length > 0
          ? ` | options=[${f.options.map((o) => `${o.id}:${o.label}`).join(", ")}]`
          : "";
      const req = f.isRequired ? " | bắt buộc" : "";
      return `- key="${f.key}" | tên="${f.name}" | type=${f.type}${req}${opts}`;
    })
    .join("\n");
}

export function formatCustomValuesForPrompt(
  customFields: CustomFieldDefinition[],
  values: Record<string, unknown> | undefined | null
): string[] {
  if (!values) return [];
  const active = customFields.filter((f) => !f.isArchived);
  const lines: string[] = [];
  for (const field of active) {
    const raw = values[field.key];
    if (raw === undefined || raw === null || raw === "") continue;
    if (Array.isArray(raw) && raw.length === 0) continue;

    let display: string;
    if (field.type === "select" && typeof raw === "string") {
      const opt = field.options.find((o) => o.id === raw || o.label === raw);
      display = opt ? opt.label : raw;
    } else if (field.type === "multi_select" && Array.isArray(raw)) {
      display = raw
        .map((r) => {
          const s = String(r);
          const opt = field.options.find((o) => o.id === s || o.label === s);
          return opt ? opt.label : s;
        })
        .join(", ");
    } else if (typeof raw === "boolean") {
      display = raw ? "Có" : "Không";
    } else {
      display = String(raw);
    }
    lines.push(`  - ${field.name} (key="${field.key}"): ${display}`);
  }
  return lines;
}

export function formatChecklistForPrompt(
  items: Array<{ _id: unknown; title: string; isCompleted: boolean }>,
  opts?: {
    focusIds?: Set<string>;
    includeCompleted?: boolean;
  }
): { lines: string[]; excludedCompleted: Array<{ id: string; title: string }> } {
  const includeCompleted = opts?.includeCompleted !== false;
  const focusIds = opts?.focusIds;
  const lines: string[] = [];
  const excludedCompleted: Array<{ id: string; title: string }> = [];

  for (const ci of items) {
    const id = String(ci._id);
    if (!includeCompleted && ci.isCompleted) {
      excludedCompleted.push({ id, title: ci.title });
      continue;
    }
    const checkMark = ci.isCompleted ? "x" : " ";
    const focusBadge = focusIds?.has(id) ? " ★ TRỌNG TÂM" : "";
    lines.push(`  - id="${id}" | [${checkMark}] ${ci.title}${focusBadge}`);
  }
  return { lines, excludedCompleted };
}

// ============================================================================
// Manifest contract (R2)
// ============================================================================

export interface AiPromptManifestChecklistItem {
  id: string;
  title: string;
  isCompleted: boolean;
  isFocus: boolean;
}

export interface AiPromptManifestTask {
  id: string;
  title: string;
  taskType: "main" | "daily";
  isFocus: boolean;
  checklistItems: AiPromptManifestChecklistItem[];
}

export interface AiPromptManifestGroup {
  id: string | null;
  name: string;
  tasks: AiPromptManifestTask[];
}

export interface AiPromptManifestSession {
  id: string;
  sessionDate: string;
  title: string;
}

export interface AiPromptManifest {
  groups: AiPromptManifestGroup[];
  sessions: AiPromptManifestSession[];
  fieldStats: {
    filled: string[];
    empty: string[];
  };
  excluded: Array<{
    kind: string;
    id?: string;
    label: string;
    reason: string;
  }>;
  totalChars: number;
}
