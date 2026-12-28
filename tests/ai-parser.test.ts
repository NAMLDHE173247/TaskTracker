import { describe, it, expect } from "vitest";
import {
  parseAiStructurePayload,
  parseAiUpdatePayload,
} from "@/lib/services/ai-update";

describe("AI Update & Structure JSON Parsers", () => {
  it("parses stringified numbers and booleans safely without turning 'false' into true or '' into 0", () => {
    const raw = `\`\`\`json
    {
      "session": {
        "title": "Buổi ôn Method",
        "sessionDate": "2026-12-28",
        "durationMinutes": "",
        "effortScore": "8",
        "resultScore": null
      },
      "updates": [
        {
          "taskTitle": "Hàm & Phương thức",
          "masteryAfter": "2",
          "nextReviewDate": "",
          "checklistUpdates": [
            { "title": "Return", "isCompleted": "true" },
            { "title": "Out", "isCompleted": "false" }
          ],
          "newChecklistItems": [],
          "exercises": [
            {
              "title": "Bài 1",
              "score": "85",
              "executionVerified": "false"
            },
            {
              "title": "Bài 2",
              "score": "",
              "executionVerified": "true"
            }
          ],
          "questions": []
        }
      ]
    }
    \`\`\``;

    const parsed = parseAiUpdatePayload(raw);
    expect(parsed.session?.durationMinutes).toBeNull();
    expect(parsed.session?.effortScore).toBe(8);
    expect(parsed.session?.resultScore).toBeNull();
    expect(parsed.updates[0].masteryAfter).toBe(2);
    expect(parsed.updates[0].nextReviewDate).toBeNull();
    expect(parsed.updates[0].checklistUpdates?.[0].isCompleted).toBe(true);
    expect(parsed.updates[0].checklistUpdates?.[1].isCompleted).toBe(false);
    expect(parsed.updates[0].exercises?.[0].score).toBe(85);
    expect(parsed.updates[0].exercises?.[0].executionVerified).toBe(false);
    expect(parsed.updates[0].exercises?.[1].score).toBeNull();
    expect(parsed.updates[0].exercises?.[1].executionVerified).toBe(true);
    expect(parsed.updates[0].newChecklistItems).toEqual([]);
    expect(parsed.updates[0].questions).toEqual([]);
  });

  it("rejects out-of-range masteryAfter (>4 or <0) and invalid sessionDate", () => {
    expect(() =>
      parseAiUpdatePayload(
        JSON.stringify({
          session: { title: "Test", sessionDate: "<ngày ở đầu chat>" },
          updates: [{ taskTitle: "Task A", masteryAfter: 2 }],
        })
      )
    ).toThrow();

    expect(() =>
      parseAiUpdatePayload(
        JSON.stringify({
          updates: [{ taskTitle: "Task A", masteryAfter: 5 }],
        })
      )
    ).toThrow();

    expect(() =>
      parseAiUpdatePayload(
        JSON.stringify({
          updates: [{ taskTitle: "Task A", masteryAfter: -1 }],
        })
      )
    ).toThrow();
  });

  it("parses structure JSON with omitted optional fields, string position, and empty arrays", () => {
    const raw = JSON.stringify({
      summary: "Đổi tên và chuyển nhóm",
      groups: [],
      tasks: [
        {
          action: "move",
          taskId: "507f1f77bcf86cd799439011",
          title: "Method",
          groupName: "C# Core",
          position: "3",
        },
      ],
    });

    const parsed = parseAiStructurePayload(raw);
    expect(parsed.groups).toEqual([]);
    expect(parsed.tasks?.[0].position).toBe(3);
  });
});
