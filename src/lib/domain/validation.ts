import mongoose from "mongoose";
import { z } from "zod";
import { isValidDateString } from "@/lib/domain/dates";

export function isValidObjectId(id: string | undefined | null): id is string {
  return typeof id === "string" && mongoose.Types.ObjectId.isValid(id);
}

export const objectIdSchema = z
  .string()
  .refine((val) => isValidObjectId(val), "Invalid ObjectId");

export const calendarDateSchema = z
  .string()
  .refine((val) => isValidDateString(val), "Invalid calendar date (YYYY-MM-DD)");

export const timeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Invalid time format (HH:mm)");

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1, "Workspace name is required").max(100),
  description: z.string().trim().max(500).optional(),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(20).optional(),
});

export const updateWorkspaceSchema = createWorkspaceSchema.partial().extend({
  position: z.number().int().min(0).optional(),
});

export const createListSchema = z.object({
  workspaceId: objectIdSchema,
  name: z.string().trim().min(1, "List name is required").max(120),
  description: z.string().trim().max(500).optional(),
  defaultView: z.enum(["table", "list", "daily"]).optional(),
});

export const updateListSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  defaultView: z.enum(["table", "list", "daily"]).optional(),
  position: z.number().int().min(0).optional(),
});

export const createGroupSchema = z.object({
  workspaceId: objectIdSchema,
  listId: objectIdSchema,
  name: z.string().trim().min(1, "Group name is required").max(120),
  description: z.string().trim().max(500).optional(),
  color: z.string().trim().max(20).optional(),
});

export const updateGroupSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  color: z.string().trim().max(20).optional(),
  position: z.number().int().min(0).optional(),
});

export const createStatusSchema = z.object({
  workspaceId: objectIdSchema,
  name: z.string().trim().min(1, "Status name is required").max(60),
  color: z.string().trim().max(20).optional(),
  category: z.enum(["todo", "in_progress", "done", "paused"]),
  isDefault: z.boolean().optional(),
});

export const updateStatusSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  color: z.string().trim().max(20).optional(),
  category: z.enum(["todo", "in_progress", "done", "paused"]).optional(),
  isDefault: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

export const recurrenceInputSchema = z.object({
  frequency: z.enum(["daily", "weekly", "once"]),
  interval: z.number().int().min(1).max(365).default(1),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  startDate: calendarDateSchema,
  endDate: calendarDateSchema.nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createTaskSchema = z.object({
  workspaceId: objectIdSchema,
  listId: objectIdSchema,
  groupId: objectIdSchema.nullable().optional(),
  statusId: objectIdSchema.nullable().optional(),
  masteryLevel: z.number().int().min(0).max(4).optional(),
  taskType: z.enum(["main", "daily"]).default("main"),
  title: z.string().trim().min(1, "Task title is required").max(250),
  description: z.string().max(4000).optional(),
  knowledge: z.string().max(4000).optional(),
  practice: z.string().max(4000).optional(),
  notes: z.string().max(8000).optional(),
  nextReviewDate: calendarDateSchema.nullable().optional(),
  dueDate: calendarDateSchema.nullable().optional(),
  startTime: timeOfDaySchema.nullable().optional(),
  endTime: timeOfDaySchema.nullable().optional(),
  relatedTaskIds: z.array(objectIdSchema).optional(),
  checklistItems: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(300),
        isCompleted: z.boolean().optional(),
      })
    )
    .optional(),
  customValues: z.record(z.string(), z.unknown()).optional(),
  recurrence: recurrenceInputSchema.optional(),
});

export const updateTaskSchema = z.object({
  groupId: objectIdSchema.nullable().optional(),
  statusId: objectIdSchema.nullable().optional(),
  masteryLevel: z.number().int().min(0).max(4).optional(),
  confirmOverride: z.boolean().optional(),
  masteryOverrideReason: z.string().trim().max(500).optional(),
  title: z.string().trim().min(1).max(250).optional(),
  description: z.string().max(4000).optional(),
  knowledge: z.string().max(4000).optional(),
  practice: z.string().max(4000).optional(),
  notes: z.string().max(8000).optional(),
  nextReviewDate: calendarDateSchema.nullable().optional(),
  dueDate: calendarDateSchema.nullable().optional(),
  startTime: timeOfDaySchema.nullable().optional(),
  endTime: timeOfDaySchema.nullable().optional(),
  position: z.number().int().min(0).optional(),
  relatedTaskIds: z.array(objectIdSchema).optional(),
  customValues: z.record(z.string(), z.unknown()).optional(),
  recurrence: recurrenceInputSchema.partial().optional(),
});

export const checklistActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add"),
    title: z.string().trim().min(1).max(300),
    expectedUpdatedAt: z.string().optional(),
  }),
  z.object({
    action: z.literal("toggle"),
    itemId: objectIdSchema,
    isCompleted: z.boolean(),
    expectedUpdatedAt: z.string().optional(),
  }),
  z.object({
    action: z.literal("rename"),
    itemId: objectIdSchema,
    title: z.string().trim().min(1).max(300),
    expectedUpdatedAt: z.string().optional(),
  }),
  z.object({
    action: z.literal("delete"),
    itemId: objectIdSchema,
    expectedUpdatedAt: z.string().optional(),
  }),
  z.object({
    action: z.literal("reorder"),
    orderedItemIds: z.array(objectIdSchema).min(1),
    expectedUpdatedAt: z.string().optional(),
  }),
]);

export const updateOccurrenceSchema = z.object({
  isCompleted: z.boolean().optional(),
  note: z.string().max(4000).optional(),
  toggleCheckItemId: objectIdSchema.optional(),
  checkCompleted: z.boolean().optional(),
});

export const createSessionSchema = z.object({
  workspaceId: objectIdSchema.nullable().optional(),
  title: z.string().trim().min(1, "Session title is required").max(200),
  sessionDate: calendarDateSchema,
  startedAt: z.string().datetime().nullable().optional(),
  endedAt: z.string().datetime().nullable().optional(),
  durationMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  summary: z.string().max(8000).optional(),
  strengths: z.string().max(4000).optional(),
  weaknesses: z.string().max(4000).optional(),
  effortScore: z.number().min(0).max(10).nullable().optional(),
  resultScore: z.number().min(0).max(10).nullable().optional(),
  forgettingRisk: z.enum(["low", "medium", "high"]).optional(),
  forgettingReason: z.string().max(2000).optional(),
  homework: z.string().max(4000).optional(),
  nextSessionPlan: z.string().max(4000).optional(),
  commitMessage: z.string().max(1000).optional(),
  auditNotes: z.string().max(4000).optional(),
});

export const updateSessionSchema = createSessionSchema.partial();

export const exerciseInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).optional(),
  code: z.string().max(20000).optional(),
  codeUrl: z.string().max(500).optional(),
  result: z.string().max(2000).optional(),
  score: z.number().min(0).max(100).nullable().optional(),
  executionVerified: z.boolean().optional(),
});

export const questionInputSchema = z.object({
  question: z.string().trim().min(1).max(2000),
  userAnswer: z.string().max(4000).optional(),
  expectedAnswer: z.string().max(4000).optional(),
  result: z.string().max(1000).optional(),
  feedback: z.string().max(4000).optional(),
});

export const createLearningRecordSchema = z.object({
  sessionId: objectIdSchema,
  taskId: objectIdSchema,
  activities: z.string().max(8000).optional(),
  results: z.string().max(8000).optional(),
  mistakes: z.string().max(8000).optional(),
  reviewPoints: z.string().max(4000).optional(),
  assessment: z.string().max(4000).optional(),
  masteryBefore: z.number().int().min(0).max(4).optional(),
  masteryAfter: z.number().int().min(0).max(4),
  masteryEvidence: z.string().max(2000).optional(),
  confirmOverride: z.boolean().optional(),
  masteryOverrideReason: z.string().trim().max(500).optional(),
  assistanceLevel: z
    .enum(["none", "hint", "guided", "solution", "unknown"])
    .default("unknown"),
  nextReviewDate: calendarDateSchema.nullable().optional(),
  updateTaskStatusId: objectIdSchema.nullable().optional(),
  exercises: z.array(exerciseInputSchema).optional(),
  questions: z.array(questionInputSchema).optional(),
});

export const updateLearningRecordSchema = createLearningRecordSchema
  .omit({ sessionId: true, taskId: true })
  .partial();

export const createCustomFieldSchema = z.object({
  listId: objectIdSchema,
  name: z.string().trim().min(1, "Field name is required").max(80),
  type: z.enum([
    "text",
    "number",
    "date",
    "checkbox",
    "select",
    "multi_select",
    "url",
  ]),
  options: z
    .array(
      z.object({
        id: z.string().trim().min(1).optional(),
        label: z.string().trim().min(1).max(80),
        color: z.string().trim().max(20).optional(),
      })
    )
    .optional(),
  isRequired: z.boolean().optional(),
});

export const updateCustomFieldSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  options: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        label: z.string().trim().min(1).max(80),
        color: z.string().trim().max(20),
      })
    )
    .optional(),
  position: z.number().int().min(0).optional(),
  isRequired: z.boolean().optional(),
});

export const viewColumnSchema = z.object({
  fieldKey: z.string().trim().min(1),
  visible: z.boolean(),
  position: z.number().int().min(0),
  width: z.number().int().min(60).max(800).optional(),
});

export const createListViewSchema = z.object({
  listId: objectIdSchema,
  name: z.string().trim().min(1, "View name is required").max(80),
  type: z.enum(["table", "list", "daily", "timeline"]).default("table"),
  columns: z.array(viewColumnSchema).min(1),
  isDefault: z.boolean().optional(),
});

export const updateListViewSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  type: z.enum(["table", "list", "daily", "timeline"]).optional(),
  columns: z.array(viewColumnSchema).min(1).optional(),
  isDefault: z.boolean().optional(),
});
