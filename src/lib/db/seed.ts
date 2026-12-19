import type { Types } from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  LearningRecord,
  LearningSession,
  List,
  ListView,
  MasteryLevel,
  PromptTemplate,
  RecurrenceRule,
  Status,
  Task,
  TaskOccurrence,
  Workspace,
} from "@/lib/db/models";
import {
  DEFAULT_CSHARP_UNITY_END_PROMPT,
  DEFAULT_CSHARP_UNITY_START_PROMPT,
  DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
} from "@/lib/domain/default-prompts";
import { getTodayDateString, slugify } from "@/lib/domain/dates";

export const DEFAULT_WORKSPACE_STATUSES = [
  {
    name: "Chưa học",
    slug: "chua-hoc",
    color: "#64748b",
    category: "todo" as const,
    isDefault: true,
    position: 0,
  },
  {
    name: "Đang học",
    slug: "dang-hoc",
    color: "#3b82f6",
    category: "in_progress" as const,
    isDefault: false,
    position: 1,
  },
  {
    name: "Ôn tập",
    slug: "on-tap",
    color: "#f59e0b",
    category: "in_progress" as const,
    isDefault: false,
    position: 2,
  },
  {
    name: "Hoàn thành",
    slug: "hoan-thanh",
    color: "#10b981",
    category: "done" as const,
    isDefault: false,
    position: 3,
  },
  {
    name: "Tạm dừng",
    slug: "tam-dung",
    color: "#94a3b8",
    category: "paused" as const,
    isDefault: false,
    position: 4,
  },
];

export const DEFAULT_MASTERY_LEVELS = [
  {
    level: 0,
    name: "Mức 0 – Chưa học",
    description: "Chưa tiếp cận hoặc mới ghi nhận chủ đề.",
    color: "#64748b",
  },
  {
    level: 1,
    name: "Mức 1 – Hiểu lý thuyết",
    description: "Hiểu khái niệm cơ bản nhưng chưa tự thực hành độc lập.",
    color: "#3b82f6",
  },
  {
    level: 2,
    name: "Mức 2 – Cần xem mẫu code",
    description: "Làm được bài tập khi có gợi ý hoặc tham khảo ví dụ.",
    color: "#f59e0b",
  },
  {
    level: 3,
    name: "Mức 3 – Tự code độc lập",
    description: "Tự viết và giải quyết bài toán qua ít nhất 2 buổi không dùng gợi ý.",
    color: "#10b981",
  },
  {
    level: 4,
    name: "Mức 4 – Làm chủ và tối ưu",
    description: "Thành thạo, giải thích lại được và biết cách tối ưu.",
    color: "#8b5cf6",
  },
];

export const DEFAULT_TABLE_COLUMNS = [
  { fieldKey: "title", visible: true, position: 0, width: 240 },
  { fieldKey: "group", visible: true, position: 1, width: 140 },
  { fieldKey: "mastery", visible: true, position: 2, width: 170 },
  { fieldKey: "status", visible: true, position: 3, width: 140 },
  { fieldKey: "checklist", visible: true, position: 4, width: 120 },
  { fieldKey: "nextReviewDate", visible: true, position: 5, width: 130 },
  { fieldKey: "latestResult", visible: true, position: 6, width: 220 },
];

export function assertSeedAllowed() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_DEV_SEED !== "true"
  ) {
    throw new Error(
      "Seeding is disabled in production unless ALLOW_DEV_SEED=true"
    );
  }
}

async function ensureWorkspace(input: {
  name: string;
  description: string;
  icon: string;
  color: string;
  position: number;
}) {
  const slug = slugify(input.name);
  const ws = await Workspace.findOneAndUpdate(
    { slug },
    {
      $setOnInsert: {
        name: input.name,
        slug,
        description: input.description,
        icon: input.icon,
        color: input.color,
        position: input.position,
        isArchived: false,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  for (const st of DEFAULT_WORKSPACE_STATUSES) {
    await Status.findOneAndUpdate(
      { workspaceId: ws._id, slug: st.slug },
      {
        $setOnInsert: {
          workspaceId: ws._id,
          ...st,
        },
      },
      { upsert: true, returnDocument: "after" }
    );
  }

  return ws;
}

async function ensureListWithDefaultView(input: {
  workspaceId: Types.ObjectId;
  name: string;
  description: string;
  defaultView: "table" | "list" | "daily";
  position: number;
}) {
  const slug = slugify(input.name);
  const list = await List.findOneAndUpdate(
    { workspaceId: input.workspaceId, slug },
    {
      $setOnInsert: {
        workspaceId: input.workspaceId,
        name: input.name,
        slug,
        description: input.description,
        defaultView: input.defaultView,
        position: input.position,
        isArchived: false,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  const existingDefault = await ListView.findOne({
    listId: list._id,
    isDefault: true,
  });
  if (!existingDefault) {
    await ListView.create({
      listId: list._id,
      name: "Đầy đủ",
      type: input.defaultView,
      columns: DEFAULT_TABLE_COLUMNS,
      isDefault: true,
    });
  }

  return list;
}

export async function seedDatabase(options?: { referenceDate?: string }) {
  assertSeedAllowed();
  await connectDB();

  const refDate = options?.referenceDate || getTodayDateString();

  // 1. Mastery levels
  for (const ml of DEFAULT_MASTERY_LEVELS) {
    await MasteryLevel.findOneAndUpdate(
      { level: ml.level },
      { $setOnInsert: ml },
      { upsert: true, returnDocument: "after" }
    );
  }

  // 2. Workspaces & Statuses
  const wsCode = await ensureWorkspace({
    name: "Lập trình",
    description: "Lộ trình C#, Unity và kỹ năng phần mềm",
    icon: "Code2",
    color: "#3b82f6",
    position: 0,
  });
  const wsEnglish = await ensureWorkspace({
    name: "Tiếng Anh",
    description: "Từ vựng, ngữ pháp và luyện nghe nói",
    icon: "Languages",
    color: "#10b981",
    position: 1,
  });
  const wsReading = await ensureWorkspace({
    name: "Đọc sách",
    description: "Ghi chú sách kỹ thuật và tư duy",
    icon: "BookOpen",
    color: "#f59e0b",
    position: 2,
  });
  const wsDaily = await ensureWorkspace({
    name: "Daily",
    description: "Thói quen và công việc lặp lại hằng ngày",
    icon: "CalendarCheck",
    color: "#8b5cf6",
    position: 3,
  });

  // 3. Lists & Views
  const listCSharp = await ensureListWithDefaultView({
    workspaceId: wsCode._id,
    name: "C# Core",
    description: "Kiến thức nền tảng C# và bài tập thực hành",
    defaultView: "table",
    position: 0,
  });

  // Additional preset views for C# Core (idempotent by name)
  for (const extraView of [
    {
      name: "Ôn tập",
      columns: DEFAULT_TABLE_COLUMNS.map((c) => ({
        ...c,
        visible: ["title", "mastery", "nextReviewDate", "latestResult"].includes(
          c.fieldKey
        ),
      })),
    },
    {
      name: "Tiến độ",
      columns: DEFAULT_TABLE_COLUMNS.map((c) => ({
        ...c,
        visible: ["title", "group", "status", "checklist"].includes(c.fieldKey),
      })),
    },
  ]) {
    const exists = await ListView.findOne({
      listId: listCSharp._id,
      name: extraView.name,
    });
    if (!exists) {
      await ListView.create({
        listId: listCSharp._id,
        name: extraView.name,
        type: "table",
        columns: extraView.columns,
        isDefault: false,
      });
    }
  }

  await ensureListWithDefaultView({
    workspaceId: wsEnglish._id,
    name: "Từ vựng & Ngữ pháp",
    description: "Theo dõi chủ điểm tiếng Anh hằng tuần",
    defaultView: "table",
    position: 0,
  });

  await ensureListWithDefaultView({
    workspaceId: wsReading._id,
    name: "Sách đang đọc",
    description: "Tổng hợp ý chính theo từng chương",
    defaultView: "table",
    position: 0,
  });

  const listDaily = await ensureListWithDefaultView({
    workspaceId: wsDaily._id,
    name: "Thói quen hằng ngày",
    description: "Danh sách công việc lặp lại mỗi ngày",
    defaultView: "daily",
    position: 0,
  });

  // 4. Sample Custom Field on C# Core (idempotent)
  await CustomField.findOneAndUpdate(
    { listId: listCSharp._id, key: "code_repo" },
    {
      $setOnInsert: {
        listId: listCSharp._id,
        key: "code_repo",
        name: "Link code / Repo",
        type: "url",
        options: [],
        position: 0,
        isRequired: false,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  // 5. Group & Main Task: Method
  let groupMethod = await Group.findOne({
    listId: listCSharp._id,
    name: "Method",
  });
  if (!groupMethod) {
    groupMethod = await Group.create({
      workspaceId: wsCode._id,
      listId: listCSharp._id,
      name: "Method",
      description: "Hàm, tham số, giá trị trả về",
      color: "#3b82f6",
      position: 0,
    });
  }

  const statusInProgress = await Status.findOne({
    workspaceId: wsCode._id,
    slug: "dang-hoc",
  });

  let methodTask = await Task.findOne({
    listId: listCSharp._id,
    title: "Hàm & Phương thức",
  });
  if (!methodTask) {
    methodTask = await Task.create({
      workspaceId: wsCode._id,
      listId: listCSharp._id,
      groupId: groupMethod._id,
      statusId: statusInProgress?._id ?? null,
      masteryLevel: 1,
      taskType: "main",
      title: "Hàm & Phương thức",
      description: "Nắm cách khai báo và truyền tham số trong C#.",
      knowledge:
        "Khai báo method, tham số & đối số, void/return, static vs instance, pass by value, ref, out, params.",
      practice:
        "Viết SumTo qua 3 phiên bản (Main, void, int) và TakeDamage / TakeDamageRef không nhìn gợi ý.",
      notes: "Tập trung phân biệt pass by value và ref/out trước khi sang OOP.",
      nextReviewDate: "2026-12-20",
      position: 0,
      checklistItems: [
        { title: "Khai báo method", isCompleted: true, position: 0, completedAt: new Date() },
        { title: "Tham số và đối số", isCompleted: true, position: 1, completedAt: new Date() },
        { title: "Return", isCompleted: true, position: 2, completedAt: new Date() },
        { title: "Pass by value", isCompleted: false, position: 3, completedAt: null },
        { title: "Ref", isCompleted: false, position: 4, completedAt: null },
        { title: "Out", isCompleted: false, position: 5, completedAt: null },
        { title: "Params", isCompleted: false, position: 6, completedAt: null },
      ],
    });
  }

  // 6. Sample Learning Session & Record for Method
  let sampleSession = await LearningSession.findOne({
    sessionDate: "2026-12-19",
    title: "Buổi học C# Method — Ngày 19/12",
  });
  if (!sampleSession) {
    sampleSession = await LearningSession.create({
      workspaceId: wsCode._id,
      title: "Buổi học C# Method — Ngày 19/12",
      sessionDate: "2026-12-19",
      durationMinutes: 45,
      summary: "Ôn lại hàm, tách logic SumTo và phân biệt static với instance method.",
      strengths: "Hiểu nhanh return và cách gọi instance method.",
      weaknesses: "Còn nhầm pass by value và cần gợi ý cú pháp ref/out.",
      effortScore: 8,
      resultScore: 7,
      forgettingRisk: "medium",
      forgettingReason: "Chưa tự viết lại ref/out/params độc lập.",
      homework: "Tự viết TakeDamage và TakeDamageRef không dùng gợi ý.",
      nextSessionPlan: "Kiểm tra lại pass by value, ref, out, params.",
    });
  }

  const existingRecord = await LearningRecord.findOne({
    sessionId: sampleSession._id,
    taskId: methodTask._id,
  });
  if (!existingRecord) {
    await LearningRecord.create({
      sessionId: sampleSession._id,
      taskId: methodTask._id,
      activities: "Viết SumTo qua ba phiên bản: Main, void method và int method.",
      results: "Hiểu return, tham số, đối số và cách gọi instance method.",
      mistakes: "Nhầm pass by value, còn cần gợi ý cú pháp.",
      reviewPoints: "ref, out, params và truyền tham số theo giá trị.",
      assessment: "Giữ nguyên mức 1. Chưa đủ hai buổi thực hành độc lập.",
      masteryBefore: 1,
      masteryAfter: 1,
      masteryEvidence: "Viết được 3 phiên bản SumTo nhưng có gợi ý.",
      assistanceLevel: "hint",
      nextReviewDate: "2026-12-20",
      exercises: [
        {
          title: "SumTo (3 phiên bản)",
          description: "Tính tổng từ 1 đến n bằng Main, void method và int method.",
          code: "static int SumTo(int n)\n{\n    int sum = 0;\n    for (int i = 1; i <= n; i++) sum += i;\n    return sum;\n}",
          codeUrl: "",
          result: "Pass — chạy đúng 3/3 trường hợp",
          score: 80,
          executionVerified: true,
        },
      ],
      questions: [
        {
          question: "Khác biệt chính giữa ref và out trong C# là gì?",
          userAnswer: "ref truyền tham chiếu, out trả về nhiều giá trị.",
          expectedAnswer:
            "ref yêu cầu biến khởi tạo trước khi truyền vào; out không cần khởi tạo trước nhưng bắt buộc gán giá trị bên trong method.",
          result: "Đúng một phần",
          feedback: "Nhớ kỹ điều kiện khởi tạo trước và bắt buộc gán trong hàm.",
        },
      ],
    });
  }

  // 7. Daily Tasks & Occurrences for refDate (15 daily schedule blocks)
  const dailySeeds = [
    {
      title: "Thức dậy, vệ sinh, uống nước",
      notes: "Khởi động ngày mới.",
      startTime: "06:30",
      endTime: "07:00",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 0,
    },
    {
      title: "Tập thể dục",
      notes: "",
      startTime: "07:00",
      endTime: "07:25",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 1,
    },
    {
      title: "Ăn sáng",
      notes: "",
      startTime: "07:25",
      endTime: "08:00",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 2,
    },
    {
      title: "Chốt 3 mục tiêu",
      notes: "Xác định 3 việc quan trọng nhất trong ngày.",
      startTime: "08:00",
      endTime: "08:15",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 3,
    },
    {
      title: "Ôn C#",
      notes: "Ôn tập và code thực hành C#.",
      startTime: "08:05",
      endTime: "09:05",
      completed: false,
      relatedTaskIds: [methodTask._id],
      position: 4,
    },
    {
      title: "Nghỉ giải lao",
      notes: "",
      startTime: "09:05",
      endTime: "09:20",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 5,
    },
    {
      title: "Unity – làm project (Sáng)",
      notes: "",
      startTime: "09:20",
      endTime: "11:50",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 6,
    },
    {
      title: "Ăn trưa, nghỉ trưa",
      notes: "",
      startTime: "11:50",
      endTime: "13:30",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 7,
    },
    {
      title: "Unity – làm project (Chiều)",
      notes: "",
      startTime: "13:30",
      endTime: "16:00",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 8,
    },
    {
      title: "Đi bộ, tắm",
      notes: "",
      startTime: "16:00",
      endTime: "17:00",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 9,
    },
    {
      title: "Ăn tối, nghỉ ngơi",
      notes: "",
      startTime: "17:00",
      endTime: "18:30",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 10,
    },
    {
      title: "Tiếng Anh – IELTS và từ vựng game",
      notes: "",
      startTime: "19:00",
      endTime: "19:50",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 11,
    },
    {
      title: "Thời gian tự do",
      notes: "",
      startTime: "19:50",
      endTime: "21:30",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 12,
    },
    {
      title: "Tổng kết ngày",
      notes: "Đánh giá tiến độ 3 mục tiêu và ghi nhật ký học tập.",
      startTime: "21:30",
      endTime: "21:45",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 13,
    },
    {
      title: "Thư giãn, chuẩn bị ngủ",
      notes: "",
      startTime: "21:35",
      endTime: "22:30",
      completed: false,
      relatedTaskIds: [] as Types.ObjectId[],
      position: 14,
    },
  ];

  for (const d of dailySeeds) {
    let dailyTask = await Task.findOne({
      listId: listDaily._id,
      title: d.title,
      taskType: "daily",
    });
    if (!dailyTask) {
      dailyTask = await Task.create({
        workspaceId: wsDaily._id,
        listId: listDaily._id,
        taskType: "daily",
        title: d.title,
        notes: d.notes,
        startTime: d.startTime,
        endTime: d.endTime,
        position: d.position,
        relatedTaskIds: d.relatedTaskIds,
      });
    }

    await RecurrenceRule.findOneAndUpdate(
      { taskId: dailyTask._id },
      {
        $setOnInsert: {
          taskId: dailyTask._id,
          frequency: "daily",
          interval: 1,
          daysOfWeek: [],
          startDate: refDate,
          endDate: null,
          isActive: true,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    await TaskOccurrence.findOneAndUpdate(
      { taskId: dailyTask._id, occurrenceDate: refDate },
      {
        $setOnInsert: {
          taskId: dailyTask._id,
          workspaceId: wsDaily._id,
          listId: listDaily._id,
          occurrenceDate: refDate,
          isManualBackfill: false,
          taskSnapshot: {
            title: dailyTask.title,
            notes: dailyTask.notes,
            workspaceName: wsDaily.name,
            listName: listDaily.name,
            startTime: d.startTime,
            endTime: d.endTime,
          },
          isCompleted: d.completed,
          completedAt: d.completed ? new Date() : null,
          checks: [],
          note: "",
        },
      },
      { upsert: true, returnDocument: "after" }
    );
  }

  // 8. Default Prompt Learn Template (C# / Unity Mentor)
  await PromptTemplate.findOneAndUpdate(
    { slug: "csharp-unity-mentor" },
    {
      $setOnInsert: {
        name: "C# / Unity Mentor",
        slug: "csharp-unity-mentor",
        domain: "programming",
        description:
          "Bộ prompt kỷ luật cho C# & Unity: tự co giãn theo 30/60/90 phút, tách check Play Mode/Console và hỗ trợ lệnh nhanh /nop, /bi, /loi, /hoc, /feynman, /check.",
        systemPrompt: DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT,
        startSessionPrompt: DEFAULT_CSHARP_UNITY_START_PROMPT,
        endSessionPrompt: DEFAULT_CSHARP_UNITY_END_PROMPT,
        isDefault: true,
        isArchived: false,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  return {
    workspaces: await Workspace.countDocuments(),
    lists: await List.countDocuments(),
    tasks: await Task.countDocuments(),
    occurrences: await TaskOccurrence.countDocuments({ occurrenceDate: refDate }),
  };
}
