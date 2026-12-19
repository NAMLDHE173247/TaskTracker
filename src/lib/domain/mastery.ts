export type AssistanceLevel =
  | "none"
  | "hint"
  | "guided"
  | "solution"
  | "unknown";

export interface MasteryRecordEvidence {
  sessionDate: string;
  assistanceLevel: AssistanceLevel;
}

export interface MasteryPromotionEvaluation {
  eligible: boolean;
  requiresCheck: boolean;
  independentSessionCount: number;
  distinctDates: string[];
  warning: string | null;
}

export function evaluateMasteryPromotion(
  targetLevel: number,
  existingRecords: MasteryRecordEvidence[],
  candidateRecord?: MasteryRecordEvidence
): MasteryPromotionEvaluation {
  const combined = candidateRecord
    ? [...existingRecords, candidateRecord]
    : existingRecords;

  const distinctDatesSet = new Set<string>();
  for (const rec of combined) {
    if (rec.assistanceLevel === "none" && rec.sessionDate) {
      distinctDatesSet.add(rec.sessionDate);
    }
  }

  const distinctDates = Array.from(distinctDatesSet).sort();
  const independentSessionCount = distinctDates.length;

  if (targetLevel < 3) {
    return {
      eligible: true,
      requiresCheck: false,
      independentSessionCount,
      distinctDates,
      warning: null,
    };
  }

  const eligible = independentSessionCount >= 2;
  const warning = eligible
    ? null
    : `Cần ít nhất 2 buổi thực hành độc lập ở 2 ngày khác nhau không dùng gợi ý (assistanceLevel = "none") để đạt Mức ${targetLevel}. Hiện mới có ${independentSessionCount}/2 buổi đạt chuẩn.`;

  return {
    eligible,
    requiresCheck: true,
    independentSessionCount,
    distinctDates,
    warning,
  };
}
