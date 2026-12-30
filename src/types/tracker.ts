export interface WorkspaceDTO {
  _id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  position: number;
  isArchived: boolean;
}

export interface ListDTO {
  _id: string;
  workspaceId: string;
  name: string;
  slug: string;
  description: string;
  defaultView: "table" | "list" | "daily";
  position: number;
  isArchived: boolean;
}

export interface GroupDTO {
  _id: string;
  workspaceId: string;
  listId: string;
  name: string;
  description: string;
  color: string;
  position: number;
  isArchived: boolean;
}

export interface StatusDTO {
  _id: string;
  workspaceId: string;
  name: string;
  slug: string;
  color: string;
  category: "todo" | "in_progress" | "done" | "paused";
  isDefault: boolean;
  position: number;
}

export interface MasteryLevelDTO {
  _id: string;
  level: number;
  name: string;
  description: string;
  color: string;
}

export interface ChecklistItemDTO {
  _id: string;
  title: string;
  isCompleted: boolean;
  position: number;
  completedAt: string | null;
}

export interface RecurrenceRuleDTO {
  _id: string;
  taskId: string;
  frequency: "daily" | "weekly" | "once";
  interval: number;
  daysOfWeek: number[];
  startDate: string;
  endDate: string | null;
  isActive: boolean;
}

export interface TaskDTO {
  _id: string;
  workspaceId: string;
  listId: string;
  groupId: string | null;
  statusId: string | null;
  masteryLevel: number;
  taskType: "main" | "daily";
  title: string;
  description: string;
  knowledge: string;
  practice: string;
  notes: string;
  nextReviewDate: string | null;
  dueDate: string | null;
  startTime: string | null;
  endTime: string | null;
  position: number;
  relatedTaskIds: string[];
  checklistItems: ChecklistItemDTO[];
  checklistProgress: { completed: number; total: number; percent: number };
  customValues: Record<string, unknown>;
  latestResult?: string;
  recurrence?: RecurrenceRuleDTO | null;
  isArchived: boolean;
  updatedAt: string;
}

export interface OccurrenceCheckDTO {
  checklistItemId: string;
  title: string;
  position: number;
  isCompleted: boolean;
  completedAt: string | null;
}

export interface DailyOccurrenceDTO {
  _id: string;
  taskId: string;
  workspaceId: string;
  listId: string;
  occurrenceDate: string;
  isManualBackfill: boolean;
  taskSnapshot: {
    title: string;
    notes: string;
    workspaceName: string;
    listName: string;
    startTime: string | null;
    endTime: string | null;
  };
  isCompleted: boolean;
  completedAt: string | null;
  checks: OccurrenceCheckDTO[];
  note: string;
  parentArchived?: boolean;
  relatedTasks?: Array<{
    _id: string;
    title: string;
    masteryLevel: number;
    nextReviewDate: string | null;
    listId: string;
    workspaceId: string;
  }>;
}

export interface LearningExerciseDTO {
  _id?: string;
  title: string;
  description: string;
  code: string;
  codeUrl: string;
  result: string;
  score: number | null;
  executionVerified: boolean;
}

export interface LearningQuestionDTO {
  _id?: string;
  question: string;
  userAnswer: string;
  expectedAnswer: string;
  result: string;
  feedback: string;
}

export interface LearningSessionDTO {
  _id: string;
  workspaceId: string | null;
  title: string;
  sessionDate: string;
  durationMinutes: number | null;
  summary: string;
  strengths: string;
  weaknesses: string;
  effortScore: number | null;
  resultScore: number | null;
  forgettingRisk: "low" | "medium" | "high";
  forgettingReason: string;
  homework: string;
  nextSessionPlan: string;
  commitMessage: string;
  auditNotes: string;
  recordCount?: number;
  createdAt: string;
}

export interface LearningRecordDTO {
  _id: string;
  sessionId: string;
  taskId: string;
  activities: string;
  results: string;
  mistakes: string;
  reviewPoints: string;
  assessment: string;
  masteryBefore: number;
  masteryAfter: number;
  masteryEvidence: string;
  masteryOverrideReason: string;
  assistanceLevel: "none" | "hint" | "guided" | "solution" | "unknown";
  nextReviewDate: string | null;
  exercises: LearningExerciseDTO[];
  questions: LearningQuestionDTO[];
  createdAt: string;
  session?: {
    _id: string;
    title: string;
    sessionDate: string;
    effortScore: number | null;
    resultScore: number | null;
    forgettingRisk: string;
  } | null;
  task?: {
    _id: string;
    title: string;
    listId: string;
    workspaceId: string;
    masteryLevel: number;
  } | null;
}

export interface CustomFieldDTO {
  _id: string;
  listId: string;
  key: string;
  name: string;
  type: "text" | "number" | "date" | "checkbox" | "select" | "multi_select" | "url";
  options: Array<{ id: string; label: string; color: string }>;
  position: number;
  isRequired: boolean;
}

export interface ViewColumnDTO {
  fieldKey: string;
  visible: boolean;
  position: number;
  width: number;
}

export interface ListViewDTO {
  _id: string;
  listId: string;
  name: string;
  type: "table" | "list" | "daily" | "timeline";
  columns: ViewColumnDTO[];
  isDefault: boolean;
}
