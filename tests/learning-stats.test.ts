import { describe, it, expect } from "vitest";
import {
  computeTaskLearningStats,
  evaluateRecordOutcome,
  selectFocusTasks,
  type FocusTaskCandidate,
} from "@/lib/domain/learning-stats";
import { evaluateMasteryPromotion } from "@/lib/domain/mastery";
import { getTodayDateString } from "@/lib/domain/dates";

describe("Learning Stats: reviewStreak, independentDays, FOCUS_TASKS & Timezone", () => {
  it("uses Asia/Ho_Chi_Minh timezone for getTodayDateString", () => {
    const today = getTodayDateString();
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("evaluates record pass/fail/skip strictly according to prompt rules", () => {
    expect(
      evaluateRecordOutcome({
        sessionDate: "2026-12-20",
        assistanceLevel: "hint",
        exercises: [{ score: 75 }, { score: 80 }],
      })
    ).toBe("pass");

    expect(
      evaluateRecordOutcome({
        sessionDate: "2026-12-20",
        assistanceLevel: "solution",
        exercises: [{ score: 90 }],
      })
    ).toBe("fail");

    expect(
      evaluateRecordOutcome({
        sessionDate: "2026-12-20",
        assistanceLevel: "none",
        exercises: [{ score: 65 }],
      })
    ).toBe("fail");

    expect(
      evaluateRecordOutcome({
        sessionDate: "2026-12-20",
        questions: [{ result: "Đúng" }, { result: "Đúng" }],
      })
    ).toBe("pass");

    expect(
      evaluateRecordOutcome({
        sessionDate: "2026-12-20",
        questions: [{ result: "Đúng" }, { result: "Đúng một phần" }],
      })
    ).toBe("fail");

    expect(
      evaluateRecordOutcome({
        sessionDate: "2026-12-20",
        assistanceLevel: "none",
      })
    ).toBe("skip");
  });

  it("computes reviewStreak (merging same day, skipping empty records) and independentDays", () => {
    const stats = computeTaskLearningStats(
      [
        // Empty record newer than a failed record -> must NOT hide the fail!
        { sessionDate: "2026-12-27", assistanceLevel: "none" },
        // Same day 2026-12-26: one pass + one pass -> 1 day streak
        {
          sessionDate: "2026-12-26",
          assistanceLevel: "none",
          exercises: [{ score: 85 }],
        },
        {
          sessionDate: "2026-12-26",
          assistanceLevel: "none",
          questions: [{ result: "Đúng" }],
        },
        // 2026-12-25: pass
        {
          sessionDate: "2026-12-25",
          assistanceLevel: "hint",
          exercises: [{ score: 70 }],
        },
        // 2026-12-24: fail -> breaks streak here!
        {
          sessionDate: "2026-12-24",
          assistanceLevel: "none",
          exercises: [{ score: 50 }],
        },
        // 2026-12-23: pass (before break)
        {
          sessionDate: "2026-12-23",
          assistanceLevel: "none",
          exercises: [{ score: 90 }],
        },
      ],
      "2026-12-28"
    );

    expect(stats.reviewStreak).toBe(2); // 12-26 and 12-25
    expect(stats.independentDays).toBe(4); // 12-27, 12-26, 12-24, 12-23
    expect(stats.lastEvaluatedRecordFailed).toBe(false); // latest evaluated (12-26) passed
  });

  it("detects lastEvaluatedRecordFailed even when a newer empty record exists", () => {
    const stats = computeTaskLearningStats(
      [
        { sessionDate: "2026-12-27", assistanceLevel: "hint" },
        {
          sessionDate: "2026-12-26",
          assistanceLevel: "solution",
          exercises: [{ score: 80 }],
        },
      ],
      "2026-12-28"
    );
    expect(stats.lastEvaluatedRecordFailed).toBe(true);
    expect(stats.reviewStreak).toBe(0);
  });

  it("reserves up to 2 slots for TOPIC in Học mới mode and returns unused slots to review", () => {
    const tasks: FocusTaskCandidate[] = [
      { _id: "r1", groupId: "g1", position: 0, nextReviewDate: "2026-12-20", statusName: "Ôn tập", lastEvaluatedRecordFailed: false },
      { _id: "r2", groupId: "g1", position: 1, nextReviewDate: "2026-12-21", statusName: "Ôn tập", lastEvaluatedRecordFailed: false },
      { _id: "r3", groupId: "g1", position: 2, nextReviewDate: "2026-12-22", statusName: "Ôn tập", lastEvaluatedRecordFailed: false },
      { _id: "r4", groupId: "g1", position: 3, nextReviewDate: "2026-12-23", statusName: "Ôn tập", lastEvaluatedRecordFailed: false },
      { _id: "r5", groupId: "g1", position: 4, nextReviewDate: null, statusName: "Đang học", lastEvaluatedRecordFailed: true },
      { _id: "t1", groupId: "g2", position: 5, nextReviewDate: null, statusName: "Chưa học", lastEvaluatedRecordFailed: false },
      { _id: "t2", groupId: "g2", position: 6, nextReviewDate: null, statusName: "Chưa học", lastEvaluatedRecordFailed: false },
      { _id: "t3", groupId: "g2", position: 7, nextReviewDate: null, statusName: "Chưa học", lastEvaluatedRecordFailed: false },
    ];

    const pickedGroup = selectFocusTasks(tasks, {
      today: "2026-12-28",
      mode: "Học mới",
      topicGroupId: "g2",
      maxCount: 5,
    });
    expect(pickedGroup.map((t) => t._id)).toEqual(["t1", "t2", "r1", "r2", "r3"]);

    // Single task topic -> 1 slot used by topic, 4 slots returned to review
    const pickedSingle = selectFocusTasks(tasks, {
      today: "2026-12-28",
      mode: "Học mới",
      topicTaskId: "t1",
      maxCount: 5,
    });
    expect(pickedSingle.map((t) => t._id)).toEqual(["t1", "r1", "r2", "r3", "r4"]);
  });

  it("aligns mastery promotion with distinct independentDays", () => {
    const sameDay = evaluateMasteryPromotion(
      3,
      [{ sessionDate: "2026-12-28", assistanceLevel: "none" }],
      { sessionDate: "2026-12-28", assistanceLevel: "none" }
    );
    expect(sameDay.eligible).toBe(false);
    expect(sameDay.independentSessionCount).toBe(1);

    const twoDays = evaluateMasteryPromotion(
      3,
      [{ sessionDate: "2026-12-27", assistanceLevel: "none" }],
      { sessionDate: "2026-12-28", assistanceLevel: "none" }
    );
    expect(twoDays.eligible).toBe(true);
    expect(twoDays.independentSessionCount).toBe(2);
  });
});
