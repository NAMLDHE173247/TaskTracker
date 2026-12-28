export interface RecordStatsInput {
  sessionDate: string;
  assistanceLevel?: string;
  exercises?: Array<{ score?: number | null }>;
  questions?: Array<{ result?: string }>;
  createdAt?: Date | string;
}

export interface TaskLearningStats {
  independentDays: number;
  reviewStreak: number;
  lastEvaluatedRecordFailed: boolean;
}

export type RecordOutcome = "pass" | "fail" | "skip";

export function evaluateRecordOutcome(rec: RecordStatsInput): RecordOutcome {
  const exercises = rec.exercises ?? [];
  const questions = rec.questions ?? [];

  if (exercises.length > 0) {
    if (rec.assistanceLevel === "solution") return "fail";
    const allPass = exercises.every(
      (ex) => typeof ex.score === "number" && ex.score >= 70
    );
    return allPass ? "pass" : "fail";
  }

  if (questions.length > 0) {
    const allCorrect = questions.every(
      (q) => (q.result ?? "").trim().toLowerCase() === "đúng"
    );
    return allCorrect ? "pass" : "fail";
  }

  return "skip";
}

export function computeTaskLearningStats(
  records: RecordStatsInput[],
  today: string
): TaskLearningStats {
  const independentDateSet = new Set<string>();
  const dayOutcomes = new Map<string, RecordOutcome[]>();

  // Sort newest first for latest-evaluated check
  const sorted = [...records].sort((a, b) => {
    if (a.sessionDate !== b.sessionDate) {
      return a.sessionDate > b.sessionDate ? -1 : 1;
    }
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });

  let lastEvaluatedRecordFailed = false;
  let foundEvaluated = false;

  for (const rec of sorted) {
    if (rec.assistanceLevel === "none" && rec.sessionDate) {
      independentDateSet.add(rec.sessionDate);
    }

    const outcome = evaluateRecordOutcome(rec);
    if (!foundEvaluated && outcome !== "skip") {
      foundEvaluated = true;
      lastEvaluatedRecordFailed = outcome === "fail";
    }

    if (rec.sessionDate && rec.sessionDate < today && outcome !== "skip") {
      const list = dayOutcomes.get(rec.sessionDate) ?? [];
      list.push(outcome);
      dayOutcomes.set(rec.sessionDate, list);
    }
  }

  const pastDatesDesc = Array.from(dayOutcomes.keys()).sort((a, b) =>
    a > b ? -1 : a < b ? 1 : 0
  );

  let reviewStreak = 0;
  for (const d of pastDatesDesc) {
    const outcomes = dayOutcomes.get(d) ?? [];
    if (outcomes.some((o) => o === "fail")) {
      break;
    }
    if (outcomes.some((o) => o === "pass")) {
      reviewStreak++;
    }
  }

  return {
    independentDays: independentDateSet.size,
    reviewStreak,
    lastEvaluatedRecordFailed,
  };
}

export interface FocusTaskCandidate {
  _id: string;
  groupId?: string | null;
  position: number;
  nextReviewDate?: string | null;
  statusName: string;
  lastEvaluatedRecordFailed: boolean;
}

export function selectFocusTasks<T extends FocusTaskCandidate>(
  tasks: T[],
  options: {
    today: string;
    mode?: string;
    topicGroupId?: string;
    topicTaskId?: string;
    maxCount?: number;
  }
): T[] {
  const maxCount = options.maxCount ?? 5;
  const isNewStudyMode =
    (options.mode ?? "").trim().toLowerCase() === "học mới";

  const picked: T[] = [];
  const pickedIds = new Set<string>();

  if (isNewStudyMode && (options.topicTaskId || options.topicGroupId)) {
    const topicMatches = tasks.filter((t) => {
      if (options.topicTaskId) return t._id === options.topicTaskId;
      if (options.topicGroupId) return t.groupId === options.topicGroupId;
      return false;
    });
    for (const t of topicMatches.slice(0, 2)) {
      picked.push(t);
      pickedIds.add(t._id);
    }
  }

  const remaining = tasks.filter((t) => !pickedIds.has(t._id));
  remaining.sort((a, b) => {
    const score = (t: T) => {
      const isOverdue = Boolean(
        t.nextReviewDate && t.nextReviewDate <= options.today
      );
      if (isOverdue) return 0;
      if (t.lastEvaluatedRecordFailed) return 1;
      if (t.statusName.trim().toLowerCase() === "đang học") return 2;
      return 3;
    };
    const sa = score(a);
    const sb = score(b);
    if (sa !== sb) return sa - sb;
    return a.position - b.position;
  });

  for (const t of remaining) {
    if (picked.length >= maxCount) break;
    picked.push(t);
    pickedIds.add(t._id);
  }

  return picked;
}
