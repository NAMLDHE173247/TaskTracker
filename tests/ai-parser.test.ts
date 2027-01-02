import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { describe, it, expect, afterAll } from "vitest";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import { PromptTemplate } from "@/lib/db/models";
import {
  DEFAULT_CSHARP_UNITY_END_PROMPT,
  DEFAULT_CSHARP_UNITY_START_PROMPT,
  DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
  PROGRESS_JSON_TEMPLATE,
  STRUCTURE_JSON_TEMPLATE,
  V2_END_PROMPT_MARKER,
  V2_START_PROMPT_END_MARKER,
  V2_SYSTEM_PROMPT_END_MARKER,
} from "@/lib/domain/default-prompts";
import {
  detectLegacyEndInTemplate,
  listPromptTemplates,
} from "@/lib/services/prompts";
import {
  buildByNormMap,
  formatCustomValuesForPrompt,
  mergeByIdOrKey,
  optionalIsoDateTime,
  resolveChecklistItemByRef,
  resolveTaskByRef,
} from "@/lib/services/ai-shared";
import { parseProgressPayload } from "@/lib/services/ai-progress-update";
import { parseStructurePayload } from "@/lib/services/ai-structure-update";

describe("Prompt templates & shared AI helpers (R1/R3/R5)", () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    if (createdIds.length > 0) {
      await connectDB();
      await PromptTemplate.deleteMany({ _id: { $in: createdIds } });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it("removes /end from Copy Học tiếp default prompts and separates R1 JSON templates", () => {
    expect(DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT).not.toContain("/end");
    expect(DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT).not.toContain("KẾT THÚC BUỔI");
    expect(DEFAULT_CSHARP_UNITY_START_PROMPT).not.toContain("/end");
    expect(DEFAULT_CSHARP_UNITY_START_PROMPT).not.toContain("KẾT THÚC BUỔI");

    // END_PROMPT reuses PROGRESS_UPDATE_GUIDE + PROGRESS_JSON_TEMPLATE with kind: "progress"
    expect(DEFAULT_CSHARP_UNITY_END_PROMPT).not.toContain("/end");
    expect(DEFAULT_CSHARP_UNITY_END_PROMPT).toContain('"kind": "progress"');

    // Structure template obeys R1 strictly
    for (const key of [
      '"kind": "structure"',
      '"customFields"',
      '"customValues"',
      '"checklistUpdates"',
      '"addChecklistItems"',
      '"removeChecklistItems"',
      '"dueDate"',
      '"startTime"',
      '"endTime"',
      '"relatedTasks"',
    ]) {
      expect(STRUCTURE_JSON_TEMPLATE).toContain(key);
    }
    for (const forbidden of [
      '"masteryLevel"',
      '"masteryAfter"',
      '"statusName"',
      '"nextReviewDate"',
      '"notes"',
      '"isCompleted"',
      '"session"',
    ]) {
      expect(STRUCTURE_JSON_TEMPLATE).not.toContain(forbidden);
    }

    // Progress template obeys R1/R3/R5 strictly
    for (const key of [
      '"kind": "progress"',
      '"sessionId"',
      '"startedAt"',
      '"endedAt"',
      '"durationMinutes"',
      '"effortScore"',
      '"resultScore"',
      '"forgettingRisk"',
      '"forgettingReason"',
      '"commitMessage"',
      '"auditNotes"',
      '"notes"',
      '"customValues"',
      '"checklistUpdates"',
      '"addChecklistItems"',
      '"codeUrl"',
    ]) {
      expect(PROGRESS_JSON_TEMPLATE).toContain(key);
    }
    for (const forbidden of [
      '"removeChecklistItems"',
      '"dueDate"',
      '"startTime"',
      '"endTime"',
      '"knowledge"',
      '"practice"',
      '"newTitle"',
      '"groupName"',
      '"customFields"',
      '"confirmOverride"',
      '"masteryOverrideReason"',
      '"allowDuplicateSession"',
    ]) {
      expect(PROGRESS_JSON_TEMPLATE).not.toContain(forbidden);
    }
  });

  it("parses Progress safely: undefined, '' and null become undefined (never delete data)", () => {
    const raw = `\`\`\`json
    {
      "kind": "progress",
      "session": {
        "title": "Buổi ôn Method",
        "sessionDate": "2026-12-28",
        "durationMinutes": "",
        "effortScore": null,
        "resultScore": "8.5",
        "startedAt": null,
        "endedAt": "2026-12-28T20:00:00+07:00"
      },
      "updates": [
        {
          "taskTitle": "Hàm & Phương thức",
          "masteryAfter": "2",
          "nextReviewDate": "",
          "notes": "",
          "checklistUpdates": [
            { "title": "Return", "isCompleted": "true" },
            { "title": "Out", "isCompleted": null }
          ],
          "exercises": [
            { "title": "Bài 1", "score": "85", "executionVerified": "false" },
            { "title": "Bài 2", "score": null, "executionVerified": "" }
          ],
          "questions": []
        }
      ]
    }
    \`\`\``;

    const parsed = parseProgressPayload(raw);
    expect(parsed.session?.durationMinutes).toBeUndefined();
    expect(parsed.session?.effortScore).toBeUndefined();
    expect(parsed.session?.resultScore).toBe(8.5);
    expect(parsed.session?.startedAt).toBeUndefined();
    expect(parsed.session?.endedAt).toBe("2026-12-28T20:00:00+07:00");
    expect(parsed.updates[0].masteryAfter).toBe(2);
    expect(parsed.updates[0].nextReviewDate).toBeUndefined();
    expect(parsed.updates[0].notes).toBeUndefined();
    expect(parsed.session?.forgettingRisk).toBeUndefined();
    expect(parsed.updates[0].assistanceLevel).toBeUndefined();
    expect(parsed.updates[0].checklistUpdates?.[0].isCompleted).toBe(true);
    expect(parsed.updates[0].checklistUpdates?.[1].isCompleted).toBeUndefined();
    expect(parsed.updates[0].exercises?.[0].score).toBe(85);
    expect(parsed.updates[0].exercises?.[0].executionVerified).toBe(false);
    expect(parsed.updates[0].exercises?.[1].score).toBeUndefined();
    expect(parsed.updates[0].exercises?.[1].executionVerified).toBeUndefined();
  });

  it("enforces strict kind and rejects forbidden fields in both flows (R1 & R5.1)", () => {
    // Structure JSON rejected in Progress
    expect(() =>
      parseProgressPayload(
        JSON.stringify({
          kind: "structure",
          tasks: [{ title: "A" }],
        })
      )
    ).toThrow(/kind/i);

    // AI self-override / allowDuplicateSession rejected in Progress
    expect(() =>
      parseProgressPayload(
        JSON.stringify({
          kind: "progress",
          allowDuplicateSession: true,
          updates: [{ taskTitle: "A" }],
        })
      )
    ).toThrow();
    expect(() =>
      parseProgressPayload(
        JSON.stringify({
          kind: "progress",
          updates: [{ taskTitle: "A", confirmOverride: true }],
        })
      )
    ).toThrow();

    // Progress-only fields rejected in Structure
    expect(() =>
      parseStructurePayload(
        JSON.stringify({
          kind: "structure",
          tasks: [{ title: "A", masteryLevel: 3 }],
        })
      )
    ).toThrow();
    expect(() =>
      parseStructurePayload(
        JSON.stringify({
          kind: "structure",
          tasks: [{ title: "A", notes: "should fail" }],
        })
      )
    ).toThrow();
    expect(() =>
      parseStructurePayload(
        JSON.stringify({
          kind: "structure",
          tasks: [
            {
              title: "A",
              checklistUpdates: [{ title: "X", isCompleted: true }],
            },
          ],
        })
      )
    ).toThrow();
  });

  it("validates shared helpers: optionalIsoDateTime, strict ref resolution, customValues formatting, mergeByIdOrKey", () => {
    expect(optionalIsoDateTime.parse("2027-01-02T19:30:00+07:00")).toBe(
      "2027-01-02T19:30:00+07:00"
    );
    expect(optionalIsoDateTime.parse("")).toBeUndefined();
    expect(optionalIsoDateTime.parse(null)).toBeUndefined();
    expect(() => optionalIsoDateTime.parse("not-a-date")).toThrow();

    // Checklist ref prioritizes id, flags ambiguity on duplicate titles
    const clItems = [
      { _id: "c1", title: "Return" },
      { _id: "c2", title: "Ref" },
      { _id: "c3", title: "ref" },
    ];
    expect(
      resolveChecklistItemByRef(clItems, { id: "c1", title: "Renamed" })
    ).toEqual({ matched: true, item: clItems[0] });
    const ambCheck = resolveChecklistItemByRef(clItems, { title: "Ref" });
    expect(ambCheck.matched).toBe(false);
    if (!ambCheck.matched) expect(ambCheck.ambiguous).toBe(true);

    // Task ref rejects bad taskId without falling back to title & flags duplicate titles
    const idA = "507f1f77bcf86cd799439011";
    const idB = "507f1f77bcf86cd799439012";
    const taskList = [
      { _id: idA, title: "Ôn Method" },
      { _id: idB, title: "ôn  method" },
    ];
    const tById = new Map(taskList.map((t) => [t._id, t]));
    const tByNorm = buildByNormMap(taskList, (t) => t.title);
    const badId = resolveTaskByRef(tById, tByNorm, {
      taskId: "507f1f77bcf86cd799439099",
      taskTitle: "Ôn Method",
    });
    expect(badId.matched).toBe(false);
    const ambTask = resolveTaskByRef(tById, tByNorm, {
      taskTitle: "Ôn Method",
    });
    expect(ambTask.matched).toBe(false);
    if (!ambTask.matched) expect(ambTask.ambiguous).toBe(true);

    // formatCustomValuesForPrompt resolves select/multi_select labels
    const lines = formatCustomValuesForPrompt(
      [
        {
          key: "level",
          name: "Độ khó",
          type: "select",
          options: [{ id: "hard", label: "Khó", color: "#f00" }],
          isRequired: false,
        },
        {
          key: "tags",
          name: "Nhãn",
          type: "multi_select",
          options: [
            { id: "t1", label: "Lý thuyết", color: "#00f" },
            { id: "t2", label: "Thực hành", color: "#0f0" },
          ],
          isRequired: false,
        },
      ],
      { level: "hard", tags: ["t1", "t2"] }
    );
    expect(lines).toEqual([
      '  - Độ khó (key="level"): Khó',
      '  - Nhãn (key="tags"): Lý thuyết, Thực hành',
    ]);

    // mergeByIdOrKey keeps existing untouched items & updates matching in place
    const merged = mergeByIdOrKey(
      [
        { _id: "e1", title: "Bài 1", score: 80 },
        { _id: "e2", title: "Bài 2", score: 90 },
      ],
      [
        { id: "e1", title: "Bài 1", score: undefined },
        { title: "Bài 3", score: 75 },
      ],
      {
        getExistingKey: (e) => e.title,
        getIncomingKey: (e) => e.title,
        mergeItem: (oldE, inc) => ({
          ...oldE,
          score: inc.score !== undefined ? inc.score : oldE.score,
        }),
        createItem: (inc) => ({
          _id: "new",
          title: inc.title,
          score: inc.score ?? 0,
        }),
      }
    );
    expect(merged).toHaveLength(3);
    expect(merged[0].score).toBe(80);
    expect(merged[1].title).toBe("Bài 2");
    expect(merged[2].title).toBe("Bài 3");
  });

  it("auto-upgrades untouched v2 DB default (incl. endSessionPrompt to kind: progress) and only warns on user-edited templates", async () => {
    await connectDB();

    // Backup existing default template if present
    const orig = await PromptTemplate.findOne({
      slug: "csharp-unity-mentor",
      isArchived: false,
    }).lean();

    try {
      const v2System = `Bạn là mentor C#/Unity nghiêm khắc nhưng công bằng.\n${V2_SYSTEM_PROMPT_END_MARKER}`;
      const v2Start = `Start\n${V2_START_PROMPT_END_MARKER}`;
      const v2End = `${V2_END_PROMPT_MARKER}\n{ "session": {}, "updates": [] }`;

      if (orig) {
        await PromptTemplate.findByIdAndUpdate(orig._id, {
          $set: {
            systemPrompt: v2System,
            startSessionPrompt: v2Start,
            endSessionPrompt: v2End,
          },
        });
      } else {
        const doc = await PromptTemplate.create({
          name: "C# / Unity Mentor",
          slug: "csharp-unity-mentor",
          domain: "programming",
          systemPrompt: v2System,
          startSessionPrompt: v2Start,
          endSessionPrompt: v2End,
          isDefault: true,
          isArchived: false,
        });
        createdIds.push(String(doc._id));
      }

      const upgradedList = await listPromptTemplates();
      const def = upgradedList.find((t) => t.slug === "csharp-unity-mentor")!;
      expect(def.systemPrompt).not.toContain("/end");
      expect(def.startSessionPrompt).not.toContain("/end");
      expect(def.endSessionPrompt).not.toContain("/end");
      expect(def.endSessionPrompt).toContain('"kind": "progress"');
      expect(detectLegacyEndInTemplate(def)).toBe(false);

      // Now simulate a user-edited template still containing /end
      const customDoc = await PromptTemplate.create({
        name: `User Custom ${Date.now()}`,
        slug: `user-custom-${Date.now()}`,
        domain: "general",
        systemPrompt: "My custom prompt with /end",
        startSessionPrompt: "Start custom",
        endSessionPrompt: '{ "updates": [] }',
        isDefault: false,
        isArchived: false,
      });
      createdIds.push(String(customDoc._id));

      const reloaded = await listPromptTemplates();
      const foundCustom = reloaded.find((t) => String(t._id) === String(customDoc._id))!;
      expect(foundCustom.systemPrompt).toBe("My custom prompt with /end");
      expect(detectLegacyEndInTemplate(foundCustom)).toBe(true);
    } finally {
      if (orig) {
        await PromptTemplate.findByIdAndUpdate(orig._id, {
          $set: {
            description: orig.description,
            systemPrompt: orig.systemPrompt,
            startSessionPrompt: orig.startSessionPrompt,
            endSessionPrompt: orig.endSessionPrompt,
          },
        });
      }
    }
  });
});
