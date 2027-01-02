# Tách bạch & Mở rộng Cập nhật bằng Prompt AI (Thành phần & Tiến độ) — Implementation Plan (v4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tách bạch hoàn toàn 2 luồng **Cập nhật thành phần bằng Prompt AI** và **Cập nhật tiến độ học bằng Prompt AI** theo **quyền ghi dữ liệu nghiêm ngặt (R1)**, bỏ hoàn toàn `/end` khỏi `Copy Học tiếp` (và khỏi bản `PromptTemplate` mặc định chưa chỉnh sửa trong DB), cung cấp bộ chọn phạm vi đa lựa chọn kèm khối **"Trong prompt có gì" (`manifest`)** (R2), thay nút `Kết thúc buổi (dự phòng)` bằng một nút **`Copy cập nhật tiến độ`** duy nhất đầy đủ hướng dẫn + quy tắc + JSON ID thật (R3), và chặn mọi rủi ro mất checklist / tạo trùng buổi học (R4).

**Architecture:** Xóa hẳn monolith gộp (`AiUpdateModal.tsx`, `ai-update.ts`, `/api/ai-update/*`) sau khi di chuyển sang 2 luồng độc lập ở cả Schema, Service, API và UI:
- **Thành phần (`kind: "structure"`):** `ai-structure-update.ts` + `/api/ai-structure/{prompt,preview,apply}` + `AiStructureUpdateModal.tsx` (`#007aff`).
- **Tiến độ (`kind: "progress"`):** `ai-progress-update.ts` + `/api/ai-progress/{prompt,preview,apply}` + `AiProgressUpdateModal.tsx` (`#5856d6`).
- **Dùng chung thuần túy (không chứa quyền ghi):** `ai-shared.ts`, `progress-scopes.ts`, `ai-context.ts` (`GET /api/ai-context`), `AiScopeSelector.tsx`, `AiPromptCopyBox.tsx`.

**Tech Stack:** Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript `5.9.3`, Zod `4.6.7`, Mongoose `9.13.6`, Tailwind CSS `4`, `lucide-react`, Vitest `5.1.2`.

**Spec:** Yêu cầu trực tiếp của người dùng (kèm 5 ảnh chụp màn hình) + bản rà soát nghiêm ngặt R1–R5.

---

## Kết quả kiểm chứng trực tiếp trên mã nguồn hiện tại

Các nhận định trong bản nháp v2 đã được đối chiếu trực tiếp với code trong workspace:

1. **Template đã lưu trong DB có còn `/end` không?**
   - `src/lib/services/ai-update.ts` hiện **KHÔNG đọc** `PromptTemplate` từ DB — nó import thẳng `DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT` & `DEFAULT_CSHARP_UNITY_START_PROMPT` từ `src/lib/domain/default-prompts.ts`.
   - `src/components/PromptLearnView.tsx` (`/prompts`) **CÓ đọc** `PromptTemplate` từ DB qua `src/lib/services/prompts.ts`.
   - `ensureDefaultTemplateIfEmpty()` (`src/lib/services/prompts.ts:47-61`) hiện chỉ nâng cấp tự động bản **v1 đầu tiên** (`LEGACY_*_MARKER`), **chưa** nâng cấp bản mặc định hiện hành (đang chứa `/end → chạy KẾT THÚC BUỔI` và `END_SESSION_INSTRUCTIONS_BLOCK`). Nếu DB đã lưu bản mặc định hiện hành, trang `/prompts` vẫn sẽ còn `/end` nếu không thêm marker nâng cấp mới (đã xử lý ở **Task 1**).
2. **Nơi gọi `ai-update` duy nhất trong toàn repo:**
   - API: `src/components/AiUpdateModal.tsx` (lines 308, 383, 412, 460) và `src/components/PromptLearnView.tsx` (line 140).
   - Service: `tests/ai-parser.test.ts` và `tests/ai-update.test.ts`.
   - Vì không có nơi gọi bên ngoài nào khác, **xóa hẳn** `src/lib/services/ai-update.ts`, `src/app/api/ai-update/*`, và `src/components/AiUpdateModal.tsx` sau khi chuyển hết import — không giữ re-export barrel hay đường ghi gộp.
3. **Bug ẩn từ `preview: true`:** `ListTasksView.tsx` tải từ `/api/lists/[id]/bundle` có `preview: true` → `src/lib/services/tasks.ts:179` ép `checklistItems: []` và cắt ngắn `description`, `knowledge`, `practice`, `notes` ở 250 ký tự. Đã giải quyết bằng `GET /api/ai-context`.
4. **Trường DB bị bỏ sót hoàn toàn trong `ai-update.ts` hiện tại:** `startedAt`, `endedAt`, `relatedTaskIds`, `dueDate`, `startTime`, `endTime`, `exercises.codeUrl`, và `mastery_levels` definitions đều chưa được nạp hoặc map.
5. **Loại trừ `taskType: "daily"`:** Cả `generateAiProgressPrompt` (`ai-update.ts:269`) và `generateAiStructurePrompt` (`ai-update.ts:917`) đều hardcode `taskType: "main"`, loại bỏ toàn bộ task `"daily"`.
6. **Chống trùng `LearningRecord`:** `src/lib/db/models/LearningRecord.ts:100` có index `{ sessionId: 1, taskId: 1 }` nhưng **không unique** — code apply phải chủ động `findOne({ sessionId, taskId, isArchived: false })` và cập nhật tại chỗ khi có `session.sessionId`.
7. **Copy cũ trong `PromptLearnView.tsx`:** dòng 154 cắt chuỗi `ad.prompt.indexOf("=== CẤU TRÚC JSON")`; dòng 290 hiển thị `"Dán JSON kết thúc buổi để cập nhật"`; dòng 635 ghi `"2. Prompt Kết thúc buổi học"`. Cả 3 dòng này phải được cập nhật ở **Task 7**.

---

## Global Constraints

- **Không sửa code trong bước lập kế hoạch này** — chờ người dùng xác nhận các quyết định mở ở cuối file trước khi triển khai.
- Copy tiếng Việt tự nhiên, giữ màu nhận diện:
  - **Cập nhật thành phần (`kind: "structure"`):** `#007aff`.
  - **Cập nhật tiến độ học (`kind: "progress"`):** `#5856d6` (nút xác nhận áp dụng `#34c759`).
- **Tách bạch hoàn toàn 2 luồng:** không có segmented tab chuyển đổi `Dạng 1` / `Dạng 2`; không có đường ghi gộp `/api/ai-update/*` hay `ai-update.ts`.
- **Không cần đổi schema hay chạy migration MongoDB:** mọi trường mở rộng đều đã có sẵn trong `src/lib/db/models/*.ts`.
- **Mọi cập nhật DB thực hiện trong `withTransaction`.**
- **Không thêm dependency mới.**
- **Quy tắc bảo toàn legacy:** giữ nguyên các export `LEGACY_SYSTEM_PROMPT_MARKER`, `LEGACY_START_PROMPT_MARKER`, `LEGACY_END_PROMPT_MARKER` trong `default-prompts.ts` (phục vụ auto-upgrade bản v1 cũ trong `prompts.ts`), đồng thời thêm marker v2 để nâng cấp bản mặc định hiện hành đang có `/end` mà **không** ghi đè template người dùng đã tự sửa.

---

## Quy tắc bắt buộc R1–R5 (nguồn sự thật duy nhất của plan)

### R1. Tách bạch theo quyền ghi dữ liệu (`.strict()` + `kind` bắt buộc)

| Dữ liệu | Thành phần (`kind: "structure"`) | Tiến độ (`kind: "progress"`) |
|---|---|---|
| `Group`: `create` / `update` / `rename` / `archive` / `restore` | **Ghi** | Chỉ đọc |
| `CustomField` (định nghĩa): `create` / `update` / `archive` | **Ghi** | Chỉ đọc |
| `Task`: `title` / `newTitle`, `groupId` / `groupName`, `position`, `description`, `knowledge`, `practice`, `dueDate`, `startTime`, `endTime`, `relatedTaskIds`, `isArchived` (`archive` / `restore`) | **Ghi** | Chỉ đọc |
| `ChecklistItem`: đổi tên (`newTitle`), đổi `position`, xóa (`removeChecklistItems`) | **Ghi** | **Cấm** |
| `ChecklistItem`: thêm mục (`addChecklistItems`) | **Ghi** (`{ title, position? }` hoặc string, mặc định `isCompleted: false`) | **Ghi** (chỉ thêm; nhận alias `newChecklistItems`, mặc định `isCompleted: false`) |
| `ChecklistItem`: `isCompleted` / `completedAt` | **Cấm** | **Ghi** (chỉ qua `checklistUpdates: [{ id, isCompleted }]` — fallback match `title` nếu thiếu `id` chỉ khi khớp duy nhất 1 mục) |
| `Task`: `statusId` / `statusName`, `masteryLevel` / `masteryAfter`, `nextReviewDate`, `notes` | **Cấm** | **Ghi** (nâng `masteryAfter >= 3` phải qua `evaluateMasteryPromotion`) |
| `Task.customValues` *(ngoại lệ duy nhất dùng chung)* | **Ghi** | **Ghi** |
| `LearningSession`, `LearningRecord` (`exercises`, `questions`) | **Cấm** | **Ghi** |

Quy tắc kỹ thuật bắt buộc:
- Mọi payload JSON đều bắt buộc có `"kind": "structure"` hoặc `"kind": "progress"`.
- **Tất cả Zod object schema ở cả 2 luồng phải dùng `.strict()`** — dán nhầm loại JSON hoặc chứa bất kỳ trường nào ngoài quyền ghi (kể cả `confirmOverride`, `masteryOverrideReason`, `allowDuplicateSession` — xem R5) thì Preview **báo lỗi rõ ràng bằng tiếng Việt** (nêu đúng tên trường bị từ chối) và **chặn nút Áp dụng**; DB không đổi.
- **Cấm xóa ngầm checklist:** ở Thành phần, `checklistItems` (mảng khung tùy chọn) chỉ **cập nhật/bổ sung/sắp xếp lại** những mục xuất hiện trong mảng và **giữ nguyên** các mục cũ không được liệt kê. Muốn xóa mục nào bắt buộc phải ghi rõ trong `removeChecklistItems`. Ở Tiến độ, hoàn toàn **không có** `checklistItems` và **không có** `removeChecklistItems`.

### R2. `Copy Học tiếp` chứa đủ thông tin và nhìn thấy được qua `manifest`

Với **mọi** học phần đang hoạt động (`isArchived: false`, bao gồm cả `taskType: "main"` và `taskType: "daily"`) nằm trong phạm vi đã chọn:
- Tên `workspace`, `list`, `group`; bảng định nghĩa đầy đủ **`mastery_levels`** (từ DB) và **`statuses`** (từ DB); định nghĩa **`custom_fields`** của List.
- Từng học phần: `taskId`, `taskType`, `title`, `groupName`, `statusName`, `masteryLevel`, `nextReviewDate`, `dueDate`, `startTime`, `endTime`, `description`, `knowledge`, `practice`, `notes`, `relatedTasks` (danh sách `id + title`), và **giá trị thực tế của `customValues`** (hiển thị tên trường + giá trị đã format theo nhãn option nếu là `select`/`multi_select`).
- **Toàn bộ `checklistItems`** (kể cả mục đã hoàn thành — `includeCompletedChecklist` mặc định **`true`**), định dạng `id="<_id>" | [x]/[ ] <title>`. Mục nằm trong `checklistItemIds` được đánh dấu **`★ TRỌNG TÂM`**, **không loại bỏ** các mục còn lại.
- **Lịch sử học tập (R2 + R5):** **KHÔNG** cắt từ danh sách 20 `recentSessions` chung của toàn List. Truy vấn `learning_records` **trực tiếp theo từng `taskId` trong phạm vi** (`isArchived: false`), join `learning_sessions` (`isArchived: false`), lấy các `sessionIds` người dùng chọn hoặc mặc định tối đa **3 buổi gần nhất của từng học phần**. Các buổi cũ hơn bị cắt bởi giới hạn 3 buổi/task phải được ghi vào `manifest.excluded[]` kèm lý do. Nội dung gồm: `sessionDate`, `title`, `homework`, `nextSessionPlan`, `activities`, `results`, `mistakes`, `reviewPoints`, `assessment`, danh sách `exercises` (`id`, tên, `score`, `result`, `executionVerified`), và các `questions` **chưa đúng** (`result` khác rỗng và khác `"Đúng"`, để không sót giá trị tự do trong dữ liệu cũ).
- **Không cắt ngầm nội dung:** nếu bỏ qua mục nào (ví dụ task đã lưu trữ, buổi học không thuộc task trong phạm vi, hoặc người dùng tự tắt `includeCompletedChecklist`), bắt buộc liệt kê rõ trong `manifest.excluded[]` kèm `reason`.
- API `/api/ai-progress/prompt` trả thêm **`manifest`**, sinh từ **cùng một hàm dựng dữ liệu** với `prompt`:
  - Cây `groups[] → tasks[] → checklistItems[]` (kèm cờ `isFocus`, `isCompleted`).
  - `sessionCount`, `sessions[]` (id, ngày, tiêu đề).
  - `fieldStats`: danh sách trường **có dữ liệu** vs **đang trống** theo toàn phạm vi.
  - `excluded[]`: `{ kind, id?, label, reason }`.
  - `totalChars: number` (= `prompt.length`).
- Giao diện modal hiển thị khối **"Trong prompt có gì"** (collapsible cây Nhóm → Buổi/Bài → Checklist, badge trường có dữ liệu / trống, phần bị loại + lý do, tổng số ký tự).

### R3. Nút `Copy cập nhật tiến độ` (thay cả `Kết thúc buổi (dự phòng)` & `Copy mẫu JSON trả về` ở luồng Tiến độ)

Trong `AiProgressUpdateModal`, chỉ còn **2 nút copy chính**:
1. **`Copy Học tiếp`** — thuần học tập/mentor, **không** chứa `/end`, **không** chứa `END_SESSION_INSTRUCTIONS_BLOCK`, **không** chứa mẫu JSON.
2. **`Copy cập nhật tiến độ`** — 1 lần copy sinh từ `progressUpdatePrompt` (trả về bởi `/api/ai-progress/prompt`), gồm đủ 3 phần:
   1. **Hướng dẫn chấm:** cách chấm, thang điểm & enum hợp lệ (`effortScore`/`resultScore`: `0–10`, `exercises[].score`: `0–100`, `masteryLevel`: `0–4`, `forgettingRisk`: `low | medium | high`, `assistanceLevel`: `none | hint | guided | solution | unknown`), quy tắc mức ≥ 3 (≥ 2 ngày khác nhau đạt `assistanceLevel = "none"`).
   2. **Quy tắc trả JSON:** chỉ ghi điều có bằng chứng thật trong buổi; trường không đổi thì **bỏ hẳn** (không chép placeholder/giá trị mẫu); **chỉ trả về đúng 1 khối ` ```json `**, không viết thêm chữ ngoài khối JSON.
   3. **Mẫu JSON thật của phạm vi đang chọn:** chứa `"kind": "progress"`, `taskId`, checklist `id`, `customValues` key, và `statusName` hợp lệ **lấy từ dữ liệu thật của phạm vi** (nếu có `targetSessionId` thì điền sẵn `session.sessionId`).

Chỉ số **bắt buộc** hỗ trợ ghi & Preview & test đọc lại DB ở luồng Tiến độ:
- `session`: `sessionId?`, `title`, `sessionDate`, `startedAt?`, `endedAt?`, `durationMinutes?`, `summary?`, `strengths?`, `weaknesses?`, `effortScore?`, `resultScore?`, `forgettingRisk?`, `forgettingReason?`, `homework?`, `nextSessionPlan?`, `commitMessage?`, `auditNotes?`.
- `updates[]`: `taskId?`, `taskTitle`, `masteryAfter?`, `statusName?`, `nextReviewDate?`, `notes?`, `customValues?`, `checklistUpdates?` (`{ id?, title?, isCompleted }`), `addChecklistItems?` / `newChecklistItems?`, `activities?`, `results?`, `mistakes?`, `reviewPoints?`, `assessment?`, `assistanceLevel?`, `masteryEvidence?`, `exercises?` (`id?`, `title`, `description?`, `code?`, `codeUrl?`, `result?`, `score?`, `executionVerified?`), `questions?` (`id?`, `question`, `userAnswer?`, `expectedAnswer?`, `result?: "Đúng" | "Đúng một phần" | "Sai" | ""`, `feedback?`).
- **Tách quyền xác nhận khỏi AI JSON (xem R5):** `confirmOverride`, `masteryOverrideReason`, và `allowDuplicateSession` **KHÔNG** nằm trong schema JSON mà AI trả về — chỉ là tham số cấp API body do **người dùng tự bấm xác nhận trên UI**.

### R5. An toàn dữ liệu, chống AI tự vượt quyền & đồng bộ `/prompts` (bắt buộc)

1. **Quyền xác nhận chỉ thuộc người dùng (không nằm trong JSON của AI):**
   - Loại bỏ `confirmOverride`, `masteryOverrideReason`, và `allowDuplicateSession` khỏi **mọi** schema JSON AI (vì `.strict()`, nếu AI tự trả chúng thì Preview **báo lỗi từ chối**).
   - API `POST /api/ai-progress/apply` nhận body `.strict()` riêng:
     ```ts
     {
       payload: ProgressPayload, // JSON AI đã parse (strict)
       overrides?: Record<string, { confirm: true; reason: string }>, // key = taskId
       allowDuplicateSession?: boolean,
     }
     ```
2. **Quy tắc `undefined` / `null` / `""` & merge mảng khi cập nhật bản ghi cũ (không xóa ngầm):**
   - **Ở luồng Tiến độ (`kind: "progress"`): JSON của AI KHÔNG được xóa bất kỳ trường nào.** Cả `undefined`, `""` **lẫn literal `null`** đều **giữ nguyên dữ liệu đang có trong DB** khi cập nhật bản ghi cũ (khi tạo mới, trường chuỗi mặc định `""` và trường nullable mặc định `null`). *(Mọi preprocessor cho Tiến độ chuyển cả `""` và `null` về `undefined`; không có trường hợp `patch[key] = null` hay `patch[key] = ""` khi cập nhật.)*
   - **Ở luồng Thành phần (`kind: "structure"`):** `undefined` và `""` giữ nguyên dữ liệu cũ (chỉ ghi đè chuỗi khi trim không rỗng); ngoại lệ duy nhất có chủ đích là `groupName: null` để chuyển bài về *"Chưa phân nhóm"* (và `archive`/`restore` cho `isArchived`).
   - **`exercises[]` khi cập nhật `LearningRecord` cũ:** **không** ghi đè toàn bộ mảng bằng mảng mới hoặc `[]`. Khớp theo `id` (nếu có) hoặc `normalizeText(title)` (chỉ khi duy nhất): khớp thì merge từng field theo quy tắc giữ nguyên khi `undefined`/`""`/`null`; không khớp thì **append**; bài tập cũ không xuất hiện vẫn **giữ nguyên**.
   - **`questions[]` khi cập nhật `LearningRecord` cũ:** tương tự — khớp theo `id` (nếu có) hoặc `normalizeText(question)`; khớp thì merge; không khớp thì **append**; câu hỏi cũ không xuất hiện vẫn **giữ nguyên**.
   - **`questions[].result`:** chuẩn hóa/validate enum `"Đúng" | "Đúng một phần" | "Sai" | ""`.
3. **Đồng bộ & nâng cấp `endSessionPrompt` ở `/prompts` (`PromptLearnView` & DB `PromptTemplate`):**
   - `DEFAULT_CSHARP_UNITY_END_PROMPT` (lưu vào `endSessionPrompt` của `PromptTemplate`) phải **dùng chung chính `PROGRESS_UPDATE_GUIDE` + `PROGRESS_JSON_TEMPLATE`** (có `"kind": "progress"`, không dùng `END_SESSION_JSON_TEMPLATE` cũ thiếu `kind` và không dùng `/end`).
   - `ensureDefaultTemplateIfEmpty()` (`src/lib/services/prompts.ts`) nhận diện cả bản mặc định cũ (v1 `LEGACY_*_MARKER` **và** v2 `V2_*_MARKER` gồm **`V2_END_PROMPT_MARKER`**). Nếu `systemPrompt`, `startSessionPrompt`, `endSessionPrompt` còn nguyên trạng mặc định (chưa sửa tay) → **tự nâng cấp** cả 3 trường trong DB, bao gồm nâng `endSessionPrompt` sang mẫu có `"kind": "progress"`. Nếu người dùng **đã tự chỉnh sửa** bất kỳ trường nào → **KHÔNG ghi đè**, chỉ bật cờ cảnh báo qua `detectLegacyEndInTemplate(tpl)` (kiểm tra `/end`, `KẾT THÚC BUỔI`, hoặc thiếu `"kind": "progress"` trong JSON).
   - `PromptLearnView.tsx` phần 2 (*"2. Prompt cập nhật tiến độ"*) render trực tiếp từ `progressUpdatePrompt` của `/api/ai-progress/prompt` khi chọn chế độ JSON App, đảm bảo không bao giờ xuất JSON thiếu `kind`.
4. **Thứ tự xử lý & chống trùng checklist khi apply:**
   - **Thứ tự bắt buộc:** chạy **`addChecklistItems` / `newChecklistItems` TRƯỚC**, rồi mới chạy **`checklistUpdates`** trên danh sách sau khi đã thêm (để mục vừa thêm trong cùng JSON có thể được tick `isCompleted: true` ở Tiến độ, hoặc đổi vị trí/đổi tên ở Thành phần). *(Ở Thành phần, thứ tự đầy đủ: `addChecklistItems` → `checklistItems` merge (không xóa ngầm) → `checklistUpdates` → `removeChecklistItems` → chuẩn hóa `position: 0..n-1`.)*
   - **Chống trùng khi thêm:** cả `applyStructureChecklistOps` lẫn `applyProgressChecklistOps` đều so sánh `normalizeText(title)` (`trim().replace(/\s+/g, " ").toLowerCase()`) với **tất cả mục đang có trong DB + mục đã thêm trong cùng batch**. Mục trùng **bị bỏ qua**, trả về `skippedDuplicates[]` để Preview hiển thị rõ thay vì nhân đôi.
5. **Khớp Task nghiêm ngặt khi phạm vi gồm cả `"main"` và `"daily"`:**
   - Nếu có `taskId`: **bắt buộc** là ObjectId hợp lệ và tồn tại trong `listId` (sai ID thì báo lỗi ngay, **không** fallback sang `title`).
   - Nếu không có `taskId`: khớp theo `normalizeText(title)` **chỉ khi có duy nhất 1 task** khớp trong `listId`. Nếu ≥ 2 task trùng tên (ví dụ 1 `"main"` + 1 `"daily"`), trả lỗi *"Trùng tên task — cần cung cấp taskId"* và chặn Apply.
6. **Quy ước tab `"Theo tuần"` trong `AiScopeSelector`:**
   - `weekKeys` chỉ là nhóm hiển thị suy ra từ `extractWeekInfo(group.name)`: tick chọn 1 tuần sẽ toggle toàn bộ `groupIds` của tuần đó (API không nhận `weekKeys`). Các group không có tiền tố tuần vẫn chọn được đầy đủ ở tab `"Theo nhóm"`.
7. **Truy vấn lịch sử học tập theo từng Task:**
   - `generateAiProgressPrompt` truy vấn `LearningRecord.find({ taskId: { $in: scopeTaskIds }, isArchived: false }).sort({ createdAt: -1 })` rồi lấy tối đa **3 buổi gần nhất cho từng task** (khi không chỉ định `sessionIds`). Các buổi cũ hơn bị bỏ qua phải được liệt kê rõ trong `manifest.excluded[]`. Danh sách 20 `recentSessions` trong `GET /api/ai-context` **chỉ dùng cho dropdown UI chọn buổi**, không dùng làm nguồn lọc lịch sử prompt.
8. **Không để giá trị rỗng hoặc mặc định ghi đè (bổ sung cho R5.2):**
   - `customValues` ở Tiến độ: merge theo từng key; key có `null`, `""` hoặc `[]` thì bỏ qua (`false` và `0` vẫn ghi).
   - `isCompleted`, `executionVerified`: `null`/`""` thành `undefined`, không ép thành `false`.
   - Schema Tiến độ không dùng `.default()` (nhất là `forgettingRisk`, `assistanceLevel`); mặc định chỉ áp dụng khi tạo bản ghi mới. `assistanceLevel: "unknown"` không ghi đè giá trị cụ thể đang có.
9. **Giữ mốc mức thành thạo:** khi cập nhật `LearningRecord` cũ, `masteryBefore` giữ giá trị gốc.
10. **Tách "buổi tham chiếu" và "buổi đích":** `sessionIds` chỉ chọn lịch sử đưa vào prompt; `targetSessionId` (tham số riêng) mới điền `session.sessionId` vào mẫu JSON. Task không có trong các buổi đã chọn vẫn lấy 3 buổi gần nhất của nó.

### R4. Danh sách Test nghiệm thu bắt buộc

- [ ] `customValues: { key: null }`, `isCompleted: null`, JSON thiếu `forgettingRisk`/`assistanceLevel` khi cập nhật buổi cũ → dữ liệu cũ giữ nguyên (R5.8).
- [ ] Apply lại theo `sessionId` không đổi `masteryBefore` (R5.9).
- [ ] Chọn buổi tham chiếu mà không chọn buổi đích → mẫu JSON không có `session.sessionId` (R5.10).
- [ ] Câu hỏi cũ có `result` khác 3 giá trị chuẩn vẫn xuất hiện trong `Copy Học tiếp`.
- [ ] JSON `kind: "progress"` dán vào Thành phần (và ngược lại) bị từ chối rõ lỗi, DB không đổi.
- [ ] Mọi trường ngoài quyền ghi R1 ở cả 2 luồng bị `.strict()` từ chối rõ tên trường, DB không đổi.
- [ ] JSON AI tự chứa `confirmOverride: true`, `allowDuplicateSession: true`, hoặc `masteryOverrideReason` bị `.strict()` **từ chối**, DB không đổi.
- [ ] Template mặc định **chưa sửa tay** lưu trong DB (cả bản v1 lẫn v2 còn `/end`) sau khi qua `listPromptTemplates()` được **tự nâng cấp** cả `systemPrompt`, `startSessionPrompt`, và **`endSessionPrompt` sang mẫu có `"kind": "progress"`** (không còn `/end`); template do user **tự chỉnh sửa** không bị ghi đè thầm lặng và `detectLegacyEndInTemplate()` trả `true` để hiện cảnh báo.
- [ ] Mọi trường ở R2 có dữ liệu mẫu (kể cả `taskType: "daily"`, `customValues`, `notes`, `dueDate`, `startTime`, `endTime`, `relatedTasks`, `mistakes`, `exercises[].score`, câu hỏi `"Sai"`/`"Đúng một phần"`, `homework`, `nextSessionPlan`, `mastery_levels`) đều xuất hiện trong `prompt` **và** khớp trong `manifest`.
- [ ] Bài học **lâu chưa ôn** (nằm ngoài 20 `recentSessions` toàn List) vẫn có lịch sử 3 buổi gần nhất của chính nó trong `Copy Học tiếp` (R5.7), và các buổi cũ hơn nằm trong `manifest.excluded[]`.
- [ ] Điền đủ mọi chỉ số ở R3 (kể cả `startedAt`, `endedAt`, `exercises[].codeUrl`, `questions[].result`) → Preview → Apply → đọc lại MongoDB khớp từng trường.
- [ ] Cập nhật buổi học cũ với **`effortScore: null`**, `resultScore: ""`, trường vắng mặt, `startedAt: null`, `nextReviewDate: null`, `exercises: []`, hoặc 1 bài tập mới → **không xóa** điểm `effortScore` đang có, không xóa ngày/bài tập/câu hỏi cũ (R5.2 — JSON AI ở luồng Tiến độ không xóa trường nào).
- [ ] Dán lại JSON có `addChecklistItems` trùng tên (khác hoa/thường hoặc thừa khoảng trắng) → bỏ qua, hiện `skippedDuplicates`, không nhân đôi mục; thêm mục mới **và** cập nhật nó qua `checklistUpdates` trong **cùng 1 JSON** → thêm trước, cập nhật sau, áp dụng thành công (R5.4).
- [ ] 2 task (`main` + `daily`) trùng tên mà JSON thiếu `taskId`, hoặc `taskId` sai/khác List → báo lỗi rõ và chặn Apply (R5.5).
- [ ] Gửi một phần `checklistItems` ở Thành phần hoặc một phần `checklistUpdates` ở Tiến độ **không làm mất** các mục còn lại.
- [ ] Dán lại cùng một JSON buổi học (không có `sessionId`) → Preview trả `duplicateWarning` (khớp `workspaceId` + `sessionDate` + `title` chuẩn hóa + trùng `taskIds`), chặn vô tình tạo trùng trừ khi user chọn cập nhật buổi cũ hoặc truyền `allowDuplicateSession: true` qua body API (ngoài JSON AI).
- [ ] Cập nhật theo `session.sessionId` sửa **`LearningRecord` cũ theo cặp `(sessionId, taskId, isArchived: false)`**, không nhân đôi bản ghi.

---

## Cấu trúc Database (MongoDB / Mongoose)

> Không cần đổi schema hay chạy migration DB — toàn bộ trường mở rộng đều đã có sẵn trong `src/lib/db/models/*.ts`.

```mermaid
erDiagram
    workspaces ||--o{ lists : "workspaceId"
    workspaces ||--o{ statuses : "workspaceId"
    workspaces ||--o{ learning_sessions : "workspaceId (nullable)"
    lists ||--o{ groups : "listId"
    lists ||--o{ custom_fields : "listId"
    lists ||--o{ tasks : "listId"
    groups ||--o{ tasks : "groupId (nullable)"
    statuses ||--o{ tasks : "statusId (nullable)"
    mastery_levels ||--o{ tasks : "masteryLevel (0..4)"
    tasks ||--o{ tasks : "relatedTaskIds[]"
    tasks ||--o{ learning_records : "taskId"
    learning_sessions ||--o{ learning_records : "sessionId"
    tasks ||--|{ checklist_item_embedded : "checklistItems[]"
    learning_records ||--o{ exercise_embedded : "exercises[]"
    learning_records ||--o{ question_embedded : "questions[]"
```

| Collection (Model) | Trường dữ liệu | Ràng buộc / Mặc định | Index |
|---|---|---|---|
| `workspaces` (`Workspace.ts`) | `_id`, `name`, `slug`, `description`, `icon`, `color`, `position`, `isArchived`, `archivedAt`, timestamps | `slug` unique | `{ slug: 1 }`, `{ isArchived: 1, position: 1 }` |
| `lists` (`List.ts`) | `_id`, `workspaceId`, `name`, `slug`, `description`, `defaultView`, `position`, `isArchived`, `archivedAt`, timestamps | `defaultView`: `"table" \| "list" \| "daily"` | `{ workspaceId: 1, slug: 1 }`, `{ workspaceId: 1, isArchived: 1, position: 1 }` |
| `statuses` (`Status.ts`) | `_id`, `workspaceId`, `name`, `slug`, `color`, `category`, `isDefault`, `position`, `isArchived`, timestamps | `category`: `"todo" \| "in_progress" \| "done" \| "paused"` | `{ workspaceId: 1, slug: 1 }`, partial unique `isDefault: true` |
| `mastery_levels` (`MasteryLevel.ts`) | `_id`, `level`, `name`, `description`, `color`, timestamps | `level`: `0..4` unique | `{ level: 1 }` |
| `groups` (`Group.ts`) | `_id`, `workspaceId`, `listId`, `name`, `description`, `color`, `position`, `isArchived`, `archivedAt`, timestamps | `color` `"#64748b"` | `{ listId: 1, isArchived: 1, position: 1 }` |
| `custom_fields` (`CustomField.ts`) | `_id`, `listId`, `key`, `name`, `type`, `options[]`, `position`, `isRequired`, `isArchived`, timestamps | `type`: `text \| number \| date \| checkbox \| select \| multi_select \| url` | `{ listId: 1, key: 1 }` unique, `{ listId: 1, isArchived: 1, position: 1 }` |
| `tasks` (`Task.ts`) | `_id`, `workspaceId`, `listId`, `groupId`, `statusId`, `masteryLevel`, `taskType`, `title`, `description`, `knowledge`, `practice`, `notes`, `nextReviewDate`, `dueDate`, `startTime`, `endTime`, `position`, `relatedTaskIds[]`, `checklistItems[]`, `customValues`, `isArchived`, `archivedAt`, timestamps | `masteryLevel`: `0..4`; `taskType`: `"main" \| "daily"`; `customValues`: `Mixed` (`minimize: false`) | `{ listId: 1, isArchived: 1, position: 1 }`, `{ listId: 1, title: 1 }`, `{ taskType: 1, isArchived: 1, position: 1, createdAt: 1 }` |
| `tasks.checklistItems[]` | `_id`, `title`, `isCompleted`, `position`, `completedAt` | `_id: true`, `completedAt: Date \| null` | Embedded |
| `learning_sessions` (`LearningSession.ts`) | `_id`, `workspaceId`, `title`, `sessionDate`, `startedAt`, `endedAt`, `durationMinutes`, `summary`, `strengths`, `weaknesses`, `effortScore`, `resultScore`, `forgettingRisk`, `forgettingReason`, `homework`, `nextSessionPlan`, `commitMessage`, `auditNotes`, `isArchived`, timestamps | `effortScore`/`resultScore`: `0..10 \| null`; `forgettingRisk`: `low \| medium \| high`; `startedAt`/`endedAt`: `Date \| null` | `{ sessionDate: -1, createdAt: -1 }`, `{ isArchived: 1, sessionDate: -1 }`, `{ workspaceId: 1, isArchived: 1, sessionDate: -1 }` |
| `learning_records` (`LearningRecord.ts`) | `_id`, `sessionId`, `taskId`, `activities`, `results`, `mistakes`, `reviewPoints`, `assessment`, `masteryBefore`, `masteryAfter`, `masteryEvidence`, `masteryOverrideReason`, `assistanceLevel`, `nextReviewDate`, `exercises[]`, `questions[]`, `isArchived`, timestamps | `assistanceLevel`: `none \| hint \| guided \| solution \| unknown` | `{ taskId: 1, createdAt: -1 }`, `{ sessionId: 1, taskId: 1 }` *(không unique — phải upsert bằng code)* |
| `learning_records.exercises[]` | `_id`, `title`, `description`, `code`, `codeUrl`, `result`, `score`, `executionVerified` | `score`: `0..100 \| null` | Embedded |
| `learning_records.questions[]` | `_id`, `question`, `userAnswer`, `expectedAnswer`, `result`, `feedback` | `_id: true` | Embedded |
| `prompt_templates` (`PromptTemplate.ts`) | `_id`, `name`, `slug`, `domain`, `description`, `systemPrompt`, `startSessionPrompt`, `endSessionPrompt`, `isDefault`, `isArchived`, timestamps | `slug` unique | `{ slug: 1 }`, `{ isArchived: 1, createdAt: 1 }` |

---

## File Structure

### Tạo mới
- `src/lib/services/ai-shared.ts` — Pure helpers: `extractJsonFromAiResponse`, Zod preprocessors (`optionalInt`, `optionalFloat`, `safeBoolean`, `safeOptionalBoolean`, `optionalDateString`, `optionalIsoDateTime`, `optionalTimeString`), `resolveTaskByRef`, `resolveGroupByRef`, `formatCustomFieldsForPrompt`, `formatCustomValuesForPrompt`, `formatChecklistForPrompt`, `buildChecklistManifest`. **Không** chứa hàm mutation DB hay schema quyền ghi gộp.
- `src/lib/services/ai-context.ts` — `getAiListContext(listId, options?)` trả `list`, `groups` (active + archived list riêng), `statuses`, `masteryLevels`, `customFields`, `tasks` (active `main` + `daily` kèm **full `checklistItems`**, `customValues`, `notes`, `description`, `knowledge`, `practice`, `relatedTaskIds`, `dueDate`, `startTime`, `endTime`), `archivedTasks` (chỉ `{ _id, title, groupId, taskType }` phục vụ `restore` ở Thành phần), và `recentSessions` (max 20).
- `src/lib/services/ai-structure-update.ts` — Strict Zod schema (`kind: "structure"`), `applyStructureChecklistOps` (không chạm `isCompleted`, không xóa ngầm), `generateAiStructurePrompt` (+ `manifest`), `previewAiStructureUpdate`, `applyAiStructureUpdate`.
- `src/lib/services/ai-progress-update.ts` — Strict Zod schema (`kind: "progress"`), `applyProgressChecklistOps` (chỉ toggle `isCompleted` + thêm mục mới), `generateAiProgressPrompt` (trả `prompt` không `/end` + `progressUpdatePrompt` theo R3 + `manifest` theo R2), `previewAiProgressUpdate` (kèm `duplicateWarning`), `applyAiProgressUpdate` (upsert `LearningRecord` theo cặp `(sessionId, taskId, isArchived: false)`).
- `src/app/api/ai-context/route.ts` — `GET /api/ai-context?listId=...`.
- `src/app/api/ai-structure/{prompt,preview,apply}/route.ts`.
- `src/app/api/ai-progress/{prompt,preview,apply}/route.ts`.
- `src/components/AiScopeSelector.tsx` — Bộ chọn phạm vi đa lựa chọn (Tuần / Nhóm / Buổi & Bài học gồm cả `daily` / Checklist / Buổi học đã lưu; `includeCompletedChecklist` mặc định `true`).
- `src/components/AiManifestPanel.tsx` — Khối **"Trong prompt có gì"** theo R2 (cây Nhóm → Buổi/Bài → Checklist, badge trường có dữ liệu / trống, phần bị loại + lý do, tổng ký tự).
- `src/components/AiPromptCopyBox.tsx` — Nút copy chuẩn theo từng luồng (`Copy Prompt thành phần` + `Copy mẫu JSON trả về` cho Thành phần; `Copy Học tiếp` + `Copy cập nhật tiến độ` cho Tiến độ).
- `src/components/AiStructureUpdateModal.tsx` — Modal độc lập theme `#007aff`.
- `src/components/AiProgressUpdateModal.tsx` — Modal độc lập theme `#5856d6`.

### Chỉnh sửa
- `src/lib/domain/default-prompts.ts` — Bỏ `/end` khỏi `DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT` và `DEFAULT_CSHARP_UNITY_START_PROMPT`; thêm marker `V2_SYSTEM_PROMPT_END_MARKER` / `V2_START_PROMPT_END_MARKER` / `V2_END_PROMPT_MARKER` để nhận diện bản mặc định cũ có `/end`; tạo `STRUCTURE_JSON_TEMPLATE` và `PROGRESS_UPDATE_GUIDE` + `PROGRESS_JSON_TEMPLATE` tuân thủ tuyệt đối R1 & R3.
- `src/lib/services/prompts.ts` — Mở rộng `ensureDefaultTemplateIfEmpty()` nâng cấp cả bản mặc định cũ còn `/end` (chỉ khi khớp nguyên trạng mặc định, không đè bản user đã sửa); thêm helper `detectLegacyEndInTemplate(tpl)` trả cờ cảnh báo cho UI `/prompts`.
- `src/lib/domain/progress-scopes.ts` — Mở rộng `ProgressScopeFilter`, `parseProgressScopeParams`, `serializeProgressScopeFilter`, `buildChecklistScopeOptions` (mặc định `includeCompletedChecklist: true`).
- `src/components/ListTasksView.tsx` — Tách `showAiStructure` và `showAiProgress` gọi 2 modal riêng.
- `src/components/TaskDetailPageView.tsx` — Tách nút `Cập nhật bằng AI` thành 2 nút riêng: `Thành phần (AI)` và `Tiến độ (AI)`.
- `src/components/PromptLearnView.tsx` — Chuyển sang `AiProgressUpdateModal` + `/api/ai-progress/prompt`; thay dòng 154 (đọc `ad.progressUpdatePrompt` thay vì cắt chuỗi `"=== CẤU TRÚC JSON"`), sửa copy dòng 290 và 635 bỏ cụm `"kết thúc buổi"`, hiện cảnh báo nếu template user tự sửa vẫn còn `/end`.
- `tests/ai-parser.test.ts`, `tests/ai-update.test.ts` — Chuyển import sang `ai-shared.ts` / `ai-structure-update.ts` / `ai-progress-update.ts` và bổ sung full bộ test R1–R4.
- `tests/ai-scopes.test.ts` (mới) — Test `progress-scopes.ts` + `getAiListContext`.

### Xóa hẳn (sau khi chuyển hết import & pass test)
- `src/components/AiUpdateModal.tsx`
- `src/lib/services/ai-update.ts`
- `src/app/api/ai-update/prompt/route.ts`
- `src/app/api/ai-update/preview/route.ts`
- `src/app/api/ai-update/apply/route.ts`

---

### Task 1: Làm sạch `/end` ở cả hằng mặc định lẫn `PromptTemplate` trong DB & chuẩn hóa mẫu JSON theo R1/R3

**Files:**
- Modify: `src/lib/domain/default-prompts.ts`
- Modify: `src/lib/services/prompts.ts`
- Test: `tests/ai-parser.test.ts`

**Interfaces:**
- Produces:
  - `DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT: string` (không `/end`)
  - `DEFAULT_CSHARP_UNITY_START_PROMPT: string` (không `END_SESSION_INSTRUCTIONS_BLOCK`, không `/end`)
  - `STRUCTURE_JSON_TEMPLATE: string` (`"kind": "structure"`, **chỉ** chứa các trường quyền ghi R1 của Thành phần)
  - `PROGRESS_JSON_TEMPLATE: string` (`"kind": "progress"`, **chỉ** chứa các trường quyền ghi R1 của Tiến độ, gồm cả `startedAt`, `endedAt`, `codeUrl`, `commitMessage`, `auditNotes`, `notes`, `customValues`, `checklistUpdates: [{ id, isCompleted }]`, `addChecklistItems`)
  - `PROGRESS_UPDATE_GUIDE: string` (hướng dẫn chấm, thang điểm, enum, điều kiện mức ≥ 3, quy tắc bỏ trường không đổi)
  - `V2_SYSTEM_PROMPT_END_MARKER`, `V2_START_PROMPT_END_MARKER`, & `V2_END_PROMPT_MARKER` (giữ nguyên 3 hằng `LEGACY_*_MARKER` cũ)
  - `detectLegacyEndInTemplate(tpl): boolean` trong `src/lib/services/prompts.ts` (trả `true` nếu có `/end`, `KẾT THÚC BUỔI`, hoặc `endSessionPrompt` thiếu `"kind": "progress"`)

- [ ] **Step 1: Viết test kiểm tra không còn `/end` & JSON templates tuân thủ đúng R1**

  Assertions trong `tests/ai-parser.test.ts`:
  - `DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT` & `DEFAULT_CSHARP_UNITY_START_PROMPT` không chứa `"/end"` và không chứa `"KẾT THÚC BUỔI"`.
  - `STRUCTURE_JSON_TEMPLATE` chứa `"kind": "structure"`, `"customFields"`, `"customValues"`, `"checklistUpdates"`, `"addChecklistItems"`, `"removeChecklistItems"`, `"dueDate"`, `"startTime"`, `"endTime"`, `"relatedTaskIds"`, và **không** chứa `"masteryLevel"`, `"masteryAfter"`, `"statusName"`, `"nextReviewDate"`, `"notes"`, `"isCompleted"`, `"session"`, `"learning_records"`.
  - `DEFAULT_CSHARP_UNITY_END_PROMPT` được cập nhật để **dùng chung `PROGRESS_UPDATE_GUIDE` + `PROGRESS_JSON_TEMPLATE`** (không còn `/end`, không còn `END_SESSION_JSON_TEMPLATE` thiếu `kind`).
  - `PROGRESS_JSON_TEMPLATE` chứa `"kind": "progress"`, `"sessionId"`, `"startedAt"`, `"endedAt"`, `"durationMinutes"`, `"effortScore"`, `"resultScore"`, `"forgettingRisk"`, `"forgettingReason"`, `"commitMessage"`, `"auditNotes"`, `"notes"`, `"customValues"`, `"checklistUpdates"`, `"addChecklistItems"`, `"codeUrl"`, và **không** chứa `"removeChecklistItems"`, `"dueDate"`, `"startTime"`, `"endTime"`, `"knowledge"`, `"practice"`, `"newTitle"`, `"groupName"`, `"customFields"`, `"confirmOverride"`, `"masteryOverrideReason"`, `"allowDuplicateSession"`.
  - Test `listPromptTemplates()`:
    - Bản DB `csharp-unity-mentor` còn nguyên text mặc định v2 (có `/end`, `endSessionPrompt` thiếu `"kind": "progress"`) → **tự nâng cấp** cả 3 trường, `endSessionPrompt` sau nâng cấp chứa `"kind": "progress"` và không chứa `"/end"`.
    - Bản DB do user **tự chỉnh sửa** `endSessionPrompt` (hoặc `systemPrompt` / `startSessionPrompt`) → **không** bị ghi đè và `detectLegacyEndInTemplate()` trả `true`.

- [ ] **Step 2: Chạy test xác nhận fail**

  Run: `npx vitest run tests/ai-parser.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Cập nhật `default-prompts.ts` và `prompts.ts`**

  - Viết sạch `DEFAULT_CSHARP_UNITY_SYSTEM_PROMPT` và `DEFAULT_CSHARP_UNITY_START_PROMPT`.
  - Xây `STRUCTURE_JSON_TEMPLATE`, `PROGRESS_JSON_TEMPLATE`, `PROGRESS_UPDATE_GUIDE`; viết lại `DEFAULT_CSHARP_UNITY_END_PROMPT` từ hai hằng Tiến độ và thêm `V2_END_PROMPT_MARKER` (R5.3).
  - Trong `prompts.ts`: mở rộng `ensureDefaultTemplateIfEmpty()` nâng cấp cả bản untouched v2 có `/end` sang bản sạch mới; cập nhật `description` mặc định bỏ `/end`.

- [ ] **Step 4: Chạy test xác nhận pass**

  Run: `npx vitest run tests/ai-parser.test.ts`
  Expected: PASS.

---

### Task 2: Mở rộng bộ lọc phạm vi (`progress-scopes.ts`) & API `GET /api/ai-context` (gồm `daily`, `masteryLevels`, archived tách riêng)

**Files:**
- Modify: `src/lib/domain/progress-scopes.ts`
- Create: `src/lib/services/ai-context.ts`
- Create: `src/app/api/ai-context/route.ts`
- Test: `tests/ai-scopes.test.ts`

**Interfaces:**
- Produces in `src/lib/domain/progress-scopes.ts`:
  - `ProgressScopeFilter`: `{ taskId?, taskIds?, groupIds?, checklistItemIds?, sessionIds?, includeCompletedChecklist?: boolean /* default true */, scopeLabel? }`
  - `parseProgressScopeParams(sp: URLSearchParams): ProgressScopeFilter` (`includeCompletedChecklist` mặc định `true` trừ khi truyền `"false"`)
  - `serializeProgressScopeFilter(filter: ProgressScopeFilter): URLSearchParams`
  - `buildChecklistScopeOptions(tasks: TaskDTO[], filter?: { taskIds?: string[]; groupIds?: string[]; onlyIncomplete?: boolean }): ChecklistScopeItem[]`
- Produces in `src/lib/services/ai-context.ts`:
  - `getAiListContext(listId: string)` trả:
    `{ list, groups, archivedGroups, statuses, masteryLevels, customFields, tasks /* main + daily, active, full checklistItems */, archivedTasks /* { _id, title, groupId, taskType } */, recentSessions /* max 20 */ }`

- [ ] **Step 1: Viết test cho `progress-scopes.ts` và `getAiListContext`**

  Assertions:
  - `parseProgressScopeParams` mặc định `includeCompletedChecklist === true` khi param không truyền.
  - `getAiListContext` trả **đầy đủ `checklistItems`** (không bị rỗng như `bundle?preview=true`), bao gồm **cả `taskType: "daily"` lẫn `"main"`**, kèm **`masteryLevels`** từ DB, và tách riêng `archivedTasks` / `archivedGroups` (không lẫn vào `tasks` / `groups`).
  - `GET /api/ai-context` bảo vệ bởi `requireAuth(request)`.

- [ ] **Step 2: Chạy test xác nhận fail**

  Run: `npx vitest run tests/ai-scopes.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `progress-scopes.ts`, `ai-context.ts`, `src/app/api/ai-context/route.ts`**

- [ ] **Step 4: Chạy test xác nhận pass**

  Run: `npx vitest run tests/ai-scopes.test.ts`
  Expected: PASS.

---

### Task 3: Tách `ai-shared.ts` (thuần túy, không chứa quyền ghi gộp)

**Files:**
- Create: `src/lib/services/ai-shared.ts`
- Test: `tests/ai-parser.test.ts`

**Interfaces:**
- Produces:
  - `extractJsonFromAiResponse(rawText: string): unknown`
  - `normalizeText(s: string): string` (`trim().replace(/\s+/g, " ").toLowerCase()`)
  - Lookup helpers:
    - `resolveTaskByRef(taskById, tasksByNormTitle, { taskId, taskTitle })`: **có `taskId` thì bắt buộc khớp đúng ObjectId trong List (không fallback sang `title`)**; không có `taskId` thì khớp theo `normalizeText(taskTitle)` **chỉ khi duy nhất 1 task** (trùng tên trả `{ matched: false, ambiguous: true }`).
    - `resolveGroupByRef`, `resolveChecklistItemByRef` (ưu tiên `id`, fallback `normalizeText(title)` **chỉ khi khớp duy nhất 1 mục**).
  - Preprocessors: `optionalInt`, `optionalFloat`, `safeBoolean`, `safeOptionalBoolean`, `optionalDateString`, `optionalIsoDateTime` (ISO hợp lệ; **cả `""` lẫn `null` đều chuyển về `undefined`** để luồng Tiến độ không bao giờ xóa dữ liệu cũ — R5.2), `optionalTimeString` (`HH:mm`). *(Chỉ trường `groupName` ở Thành phần giữ `nullable` riêng để cho phép chuyển bài về `"Chưa phân nhóm"`.)*
  - `mergeByIdOrKey<T>(existing, incoming, keyFn, mergeItem)`: helper thuần túy dùng cho `exercises[]` và `questions[]` (R5.2: update in place nếu khớp duy nhất, append nếu mới, **không bao giờ xóa mục cũ không xuất hiện**).
  - Prompt formatting helpers: `formatCustomFieldsForPrompt`, `formatCustomValuesForPrompt` (map `select`/`multi_select` option id → label), `formatChecklistForPrompt` (in đủ `id="<_id>" | [x]/[ ] <title>` + cờ `★ TRỌNG TÂM`)
  - Manifest types: `AiPromptManifest` (`groups`, `sessions`, `fieldStats: { filled: string[]; empty: string[] }`, `excluded: Array<{ kind: string; id?: string; label: string; reason: string }>`, `totalChars: number`)
  - **Không** đặt `applyChecklistOperations` gộp chung ở đây — tách riêng vào Task 4 và Task 5 để khóa cứng quyền ghi R1.

- [ ] **Step 1: Viết test cho `optionalIsoDateTime`, `resolveChecklistItemByRef`, `formatCustomValuesForPrompt`**

  Assertions:
  - `resolveChecklistItemByRef` ưu tiên `id` trước dù `title` đã đổi; khi thiếu `id` mà có 2 item trùng `title` thì trả `{ matched: false, ambiguous: true }`.
  - `resolveTaskByRef` báo lỗi khi `taskId` sai/không có trong List (không fallback `title`) và báo `ambiguous: true` khi 2 task (`main` + `daily`) trùng tên mà thiếu `taskId`.
  - `formatCustomValuesForPrompt` chuyển option ID của `select` / `multi_select` sang label đọc được cho AI.
  - `optionalIsoDateTime` nhận ISO hợp lệ, từ chối chuỗi rác, và biến **cả `""` lẫn `null` → `undefined`** (R5.2 — Tiến độ không xóa dữ liệu cũ).
  - `mergeByIdOrKey` merge đúng theo `id` / `normalizeText`, append mục mới, giữ nguyên mục cũ không có trong incoming.

- [ ] **Step 2: Chạy test xác nhận fail**

  Run: `npx vitest run tests/ai-parser.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/services/ai-shared.ts`**

- [ ] **Step 4: Chạy test xác nhận pass**

  Run: `npx vitest run tests/ai-parser.test.ts`
  Expected: PASS.

---

### Task 4: Xây `ai-progress-update.ts` & `/api/ai-progress/*` (R1 strict + R2 manifest + R3 Copy cập nhật tiến độ + R4 dedupe/upsert)

**Files:**
- Create: `src/lib/services/ai-progress-update.ts`
- Create: `src/app/api/ai-progress/prompt/route.ts`
- Create: `src/app/api/ai-progress/preview/route.ts`
- Create: `src/app/api/ai-progress/apply/route.ts`
- Test: `tests/ai-update.test.ts`

**Interfaces:**
- Produces:
  - `progressPayloadSchema` (`.strict()`, **bắt buộc `kind: z.literal("progress")`**) — `session` schema `.strict()` (có `sessionId?`, `startedAt?`, `endedAt?`, `durationMinutes?`, `summary?`, `strengths?`, `weaknesses?`, `effortScore?`, `resultScore?`, `forgettingRisk?`, `forgettingReason?`, `homework?`, `nextSessionPlan?`, `commitMessage?`, `auditNotes?`), `updates[]` schema `.strict()` (**chỉ** `taskId?`, `taskTitle`, `masteryAfter?`, `statusName?`, `nextReviewDate?`, `notes?`, `customValues?`, `checklistUpdates?: Array<{ id?, title?, isCompleted }>`, `addChecklistItems?`, `newChecklistItems?`, `activities?`, `results?`, `mistakes?`, `reviewPoints?`, `assessment?`, `assistanceLevel?`, `masteryEvidence?`, `exercises?` (gồm `id?`, `codeUrl?`), `questions?` (gồm `id?`) với `result?: "Đúng" | "Đúng một phần" | "Sai" | ""`). **Không** chứa `confirmOverride`, `masteryOverrideReason`, `allowDuplicateSession` (R5.1)!
  - `POST /api/ai-progress/apply` body `.strict()`: `{ payload, overrides?: Record<string, { confirm: true; reason: string }>, allowDuplicateSession?: boolean }`.
  - `applyProgressChecklistOps(existing, { checklistUpdates, addChecklistItems, newChecklistItems })` — **thứ tự bắt buộc: thêm `addChecklistItems` / `newChecklistItems` TRƯỚC** (`isCompleted: false`, chống trùng theo `normalizeText`, trả `skippedDuplicates[]`), **RỒI MỚI áp dụng `checklistUpdates`** (`isCompleted`/`completedAt`) trên danh sách sau khi thêm (R5.4). Không đổi tên, không xóa, không đổi vị trí mục cũ.
  - `generateAiProgressPrompt(listId, options? /* gồm targetSessionId? */)` → `{ prompt, progressUpdatePrompt, jsonTemplate, manifest, taskCount, groupCount, checklistCount, selectedSessionCount }` — **truy vấn lịch sử trực tiếp theo từng `taskId` trong phạm vi** (R5.7, không lấy từ 20 `recentSessions`).
  - `previewAiProgressUpdate(listId, rawText)` → trả `session` (`isUpdateExisting`), `duplicateWarning`, `items[]` (kèm `skippedDuplicates`, `masteryCheck`, `customError`, `ambiguousTaskOrChecklistWarnings`).
  - `applyAiProgressUpdate(listId, payload, options?: { overrides?; allowDuplicateSession? })`:
    - Nếu `payload.session?.sessionId` được cung cấp: merge từng field theo **R5.2 & R5.8–R5.9** (**`undefined`, `""`, và `null` đều giữ nguyên dữ liệu cũ** — JSON AI không xóa trường nào!; `masteryBefore` giữ nguyên giá trị gốc; `assistanceLevel: "unknown"` không ghi đè giá trị cụ thể; `customValues` bỏ qua key có `null`/`""`/`[]` nhưng vẫn ghi `false`/`0`), và với mỗi task trong `updates[]` **upsert `LearningRecord` theo `{ sessionId, taskId, isArchived: false }`** + merge `exercises[]` / `questions[]` bằng `mergeByIdOrKey` (không bao giờ xóa bài tập/câu hỏi cũ).
    - Nếu không có `sessionId` và phát hiện trùng mà `options?.allowDuplicateSession !== true`: throw `ConflictError` kèm `existingSessionId`.
    - Guard `masteryAfter >= 3` chỉ đọc `options?.overrides?.[taskId]` (do người dùng tick trên UI).

- [ ] **Step 1: Viết toàn bộ test Tiến độ (R1, R2, R3, R4)**

  Assertions trong `tests/ai-update.test.ts`:
  - `generateAiProgressPrompt` với đủ dữ liệu mẫu trên **cả `main` và `daily`** task (`description`, `knowledge`, `practice`, `notes`, `dueDate`, `startTime`, `endTime`, `relatedTasks`, `customValues`, checklist đã xong + chưa xong, lịch sử có `mistakes`, `reviewPoints`, `assessment`, `exercises[].score`, câu hỏi sai, `homework`, `nextSessionPlan`):
    - `prompt` **không** chứa `"/end"` hay `"KẾT THÚC BUỔI"`.
    - Mọi dữ liệu mẫu + `mastery_levels` + `statuses` đều có mặt trong `prompt`.
    - `manifest` liệt kê đúng cây Nhóm → Buổi → Checklist, `fieldStats.filled`/`empty`, `excluded` (khi có task archived), và `manifest.totalChars === prompt.length`.
    - `progressUpdatePrompt` chứa hướng dẫn chấm (`0–10`, `0–100`, `0–4`), quy tắc chỉ trả 1 khối JSON, và mẫu JSON với `"kind": "progress"`, `taskId`, checklist `id`, customField `key` thật.
  - `.strict()` + `kind`: dán JSON `kind: "structure"` vào `previewAiProgressUpdate` bị lỗi; gửi trường cấm (`removeChecklistItems`, `dueDate`, `knowledge`, `practice`, `newTitle`, `groupName`) bị từ chối và DB không đổi.
  - Full round-trip tất cả chỉ số R3 (gồm `startedAt`, `endedAt`, `durationMinutes`, `effortScore`, `resultScore`, `forgettingRisk`, `forgettingReason`, `masteryAfter`, `masteryEvidence`, `assistanceLevel`, `nextReviewDate`, `statusName`, checklist `isCompleted`, `exercises[].score/result/executionVerified/codeUrl`, `questions[].result`, `customValues`, `notes`, `commitMessage`, `auditNotes`) → Preview → Apply → đọc lại MongoDB khớp **từng trường**.
  - Cập nhật buổi học cũ với **`effortScore: null`** (cùng `resultScore: ""`, `startedAt: null`, `nextReviewDate: null`, `notes: ""`, `exercises: []`) → đọc lại DB xác nhận **mọi giá trị cũ vẫn nguyên vẹn**, không bị xóa thành `null` hay `""`.
  - Cập nhật với `customValues: { key: null }`, `isCompleted: null`, thiếu `forgettingRisk`/`assistanceLevel`, hoặc `assistanceLevel: "unknown"` → giữ nguyên giá trị cũ; apply lại theo `sessionId` không đổi `masteryBefore`; chọn `sessionIds` mà không chọn `targetSessionId` → mẫu JSON không có `session.sessionId`.
  - Trong **cùng 1 JSON**, gửi `addChecklistItems: ["[Bài tập] Viết unit test"]` **và** `checklistUpdates: [{ title: "[Bài tập] Viết unit test", isCompleted: true }]` → thêm trước, tick sau, mục mới được tạo và có `isCompleted: true`.
  - Gửi 1 phần `checklistUpdates` không làm mất mục còn lại.
  - Dán lại cùng JSON không có `sessionId` → Preview trả `duplicateWarning`, Apply bị chặn với `ConflictError` nếu thiếu `allowDuplicateSession: true`.
  - Cập nhật với `session.sessionId` → sửa đúng `LearningRecord` cũ theo `(sessionId, taskId)`, tổng số `LearningRecord` không tăng.

- [ ] **Step 2: Chạy test xác nhận fail**

  Run: `npx vitest run tests/ai-update.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `ai-progress-update.ts` & `/api/ai-progress/{prompt,preview,apply}/route.ts`**

- [ ] **Step 4: Chạy test xác nhận pass**

  Run: `npx vitest run tests/ai-update.test.ts`
  Expected: PASS.

---

### Task 5: Xây `ai-structure-update.ts` & `/api/ai-structure/*` (R1 strict + không xóa ngầm checklist)

**Files:**
- Create: `src/lib/services/ai-structure-update.ts`
- Create: `src/app/api/ai-structure/prompt/route.ts`
- Create: `src/app/api/ai-structure/preview/route.ts`
- Create: `src/app/api/ai-structure/apply/route.ts`
- Test: `tests/ai-update.test.ts`

**Interfaces:**
- Produces:
  - `structurePayloadSchema` (`.strict()`, **bắt buộc `kind: z.literal("structure")`**):
    - `summary?`
    - `groups?: Array<{ action?, groupId?, name, newName?, color?, description?, position? }>` (`.strict()`, `action`: `upsert | create | update | rename | archive | restore`)
    - `customFields?: Array<{ action?, key, name?, newName?, type?, options?, position?, isRequired? }>` (`.strict()`, `action`: `create | update | archive`)
    - `tasks?: Array<{ action?, taskId?, taskType?, title, newTitle?, groupName?, position?, description?, knowledge?, practice?, dueDate?, startTime?, endTime?, relatedTasks?, customValues?, checklistItems?, checklistUpdates?, addChecklistItems?, removeChecklistItems? }>` (`.strict()`, `action`: `upsert | create | update | move | archive | restore`; `checklistUpdates`: `{ id?, title?, newTitle?, position? }` `.strict()` — **không có `isCompleted`**!).
  - `applyStructureChecklistOps(existing, { checklistItems, checklistUpdates, addChecklistItems, removeChecklistItems })`:
    - **Thứ tự bắt buộc (R5.4):** `addChecklistItems` **TRƯỚC** (chống trùng `normalizeText`, trả `skippedDuplicates[]`) → `checklistItems` merge (không xóa ngầm) → **`checklistUpdates`** (đổi tên/đổi vị trí giữ `_id`, `isCompleted`, `completedAt`) → `removeChecklistItems` → đánh lại `position: 0..n-1`.
  - `generateAiStructurePrompt(listId, options?)` → `{ prompt, jsonTemplate, manifest, taskCount, groupCount, checklistCount, customFieldCount }`.
  - `previewAiStructureUpdate(listId, rawText)` → diff `groupChanges`, `customFieldChanges`, `taskChanges` (bao gồm `relatedTasks`, `dueDate`/`startTime`/`endTime`, `customValues`, checklist `+ / ✎ / - / unmatched`).
  - `applyAiStructureUpdate(listId, rawPayload)` → transaction thứ tự `groups` → `customFields` (gộp vào in-memory map ngay để validate `tasks[].customValues` mới tạo trong cùng payload!) → `tasks` (resolve `relatedTaskIds` theo ID hoặc title trong cùng list, chặn self-link).

- [ ] **Step 1: Viết test Thành phần nghiêm ngặt (R1, R4, Review Focus #4)**

  Assertions trong `tests/ai-update.test.ts`:
  - Dán JSON `kind: "progress"` vào `previewAiStructureUpdate` bị từ chối; gửi trường cấm (`masteryLevel`, `masteryAfter`, `statusName`, `nextReviewDate`, `notes`, `isCompleted`, `session`, `exercises`) bị `.strict()` từ chối và DB không đổi.
  - Tạo đồng thời `customFields` mới + gán `tasks[].customValues` dùng key vừa tạo trong cùng payload thành công.
  - Gửi `checklistItems` chỉ chứa 1 phần danh sách cũ → **không làm mất** các mục còn lại; chỉ khi liệt kê trong `removeChecklistItems` mới xóa.
  - `checklistUpdates` đổi tên bằng `id` giữ nguyên `_id`, `isCompleted: true`, `completedAt`.
  - Trong **cùng 1 JSON**, thêm mục qua `addChecklistItems` **và** đổi vị trí/tên qua `checklistUpdates` → thêm trước rồi mới áp dụng `checklistUpdates` thành công.
  - `relatedTasks` nối task hợp lệ theo ID hoặc title và chặn self-link.
  - `groups` và `tasks` hỗ trợ cả `archive` lẫn `restore`.

- [ ] **Step 2: Chạy test xác nhận fail**

  Run: `npx vitest run tests/ai-update.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `ai-structure-update.ts` & `/api/ai-structure/{prompt,preview,apply}/route.ts`**

- [ ] **Step 4: Chạy test xác nhận pass**

  Run: `npx vitest run tests/ai-update.test.ts tests/ai-parser.test.ts`
  Expected: PASS.

---

### Task 6: Xây `AiScopeSelector.tsx`, `AiManifestPanel.tsx` & `AiPromptCopyBox.tsx`

**Files:**
- Create: `src/components/AiScopeSelector.tsx`
- Create: `src/components/AiManifestPanel.tsx`
- Create: `src/components/AiPromptCopyBox.tsx`

**Interfaces:**
- `AiScopeSelector` — multi-select checkboxes qua các tab: `Tất cả` | `Theo tuần` *(chỉ là nhóm hiển thị từ `extractWeekInfo(group.name)`: tick 1 tuần sẽ toggle toàn bộ `groupIds` của tuần đó; group không có tiền tố tuần chọn tại tab `Theo nhóm` — R5.6)* | `Theo nhóm` | `Buổi / Bài học` (gồm cả `daily` có badge `"Hằng ngày"`) | `Checklist` (`includeCompletedChecklist` mặc định **`true`**, chỉ dùng để tick mục **`★ TRỌNG TÂM`**, không ẩn mục còn lại khi xuất Tiến độ) | `Buổi học đã lưu`. Tìm kiếm nhanh + `Chọn tất cả` / `Bỏ chọn`.
- `AiManifestPanel` — nhận `manifest: AiPromptManifest`, render khối collapsible **"Trong prompt có gì"**:
  - Cây `Nhóm → Buổi/Bài → Checklist` (hiện icon `✓`/`○` và badge `★ Trọng tâm`).
  - Danh sách buổi học lịch sử kèm theo.
  - Badge trường **có dữ liệu** vs **đang trống**.
  - Mục **bị loại khỏi prompt** kèm lý do.
  - Tổng số ký tự (`totalChars`).
- `AiPromptCopyBox` — nhận:
  - Thành phần: `Copy Prompt thành phần` + `Copy mẫu JSON trả về`.
  - Tiến độ: `Copy Học tiếp` + **`Copy cập nhật tiến độ`** (thay hẳn `Kết thúc buổi (dự phòng)` & `Copy mẫu JSON trả về` theo R3).
  - 2 link collapsible xem trước nội dung Prompt và nội dung Copy thứ 2 (`progressUpdatePrompt` hoặc `jsonTemplate`) + fallback `Ctrl+C` khi clipboard bị chặn.

- [ ] **Step 1: Implement `AiScopeSelector.tsx`, `AiManifestPanel.tsx`, `AiPromptCopyBox.tsx`**
- [ ] **Step 2: Chạy `npm run typecheck`**

  Expected: 0 errors.

---

### Task 7: Tạo 2 modal độc lập, nối mọi điểm mở & xóa sạch đường ghi gộp cũ

**Files:**
- Create: `src/components/AiStructureUpdateModal.tsx`
- Create: `src/components/AiProgressUpdateModal.tsx`
- Modify: `src/components/ListTasksView.tsx`
- Modify: `src/components/TaskDetailPageView.tsx`
- Modify: `src/components/PromptLearnView.tsx`
- Delete: `src/components/AiUpdateModal.tsx`
- Delete: `src/lib/services/ai-update.ts`
- Delete: `src/app/api/ai-update/prompt/route.ts`
- Delete: `src/app/api/ai-update/preview/route.ts`
- Delete: `src/app/api/ai-update/apply/route.ts`

- [ ] **Step 1: Tạo `AiStructureUpdateModal.tsx` (`#007aff`)**

  - Gọi `/api/ai-context` và `/api/ai-structure/*`. Không có tab `Dạng 1`/`Dạng 2`.
  - Hiển thị `AiScopeSelector`, `AiPromptCopyBox`, `AiManifestPanel`, dán JSON, Preview đầy đủ 3 nhóm (**Giai đoạn / Nhóm**, **Thuộc tính riêng**, **Nội dung học** gồm `description`, `knowledge`, `practice`, `dueDate`/`startTime`/`endTime`, `relatedTasks`, `customValues`, checklist `+ / ✎ / -`).

- [ ] **Step 2: Tạo `AiProgressUpdateModal.tsx` (`#5856d6`)**

  - Gọi `/api/ai-context` và `/api/ai-progress/*`. Không có tab `Dạng 1`/`Dạng 2`, không `/end`.
  - Cấu hình `Thời lượng` (30/45/60/90/120 phút), `Chế độ` (`Ôn tập` / `Học mới` / `Luyện tập`), `Buổi học đích` (`Tạo buổi mới` hoặc chọn 1 `targetSessionId` có sẵn — tách riêng khỏi `sessionIds` tham chiếu theo R5.10).
  - Hiển thị `AiScopeSelector`, `AiPromptCopyBox` (`Copy Học tiếp` + **`Copy cập nhật tiến độ`**), `AiManifestPanel`.
  - Preview hiển thị đầy đủ `duplicateWarning` (nút *"Chuyển sang cập nhật buổi cũ"* hoặc checkbox *"Vẫn tạo buổi học mới"* → gửi `allowDuplicateSession: true` **ngoài `payload`** theo R5.1), toàn bộ trường `session` (gồm `startedAt`, `endedAt`, `commitMessage`, `auditNotes`), toàn bộ diff từng task theo R1 (`status`, `mastery` + ô tick override gửi `overrides[taskId]` **ngoài `payload`**, `nextReviewDate`, `notes`, `customValues`, checklist `+ / ✓ / ○` + `skippedDuplicates`, `exercises` kèm `codeUrl`, `questions`).

- [ ] **Step 3: Nối 2 modal riêng & dọn sạch `/prompts`**

  - `ListTasksView.tsx`: tách `showAiStructure` và `showAiProgress` gọi trực tiếp 2 modal.
  - `TaskDetailPageView.tsx`: tách nút `Cập nhật bằng AI` thành 2 nút **`Thành phần (AI)`** và **`Tiến độ (AI)`** (khóa `taskId`).
  - `PromptLearnView.tsx`:
    - Đổi sang `AiProgressUpdateModal` và `/api/ai-progress/prompt`.
    - Thay dòng 154 đọc thẳng `ad.progressUpdatePrompt`.
    - Sửa copy dòng 290 (`"Dán JSON cập nhật tiến độ"`) và dòng 635 (`"2. Prompt cập nhật tiến độ"`).
    - Section 2 khi chọn JSON App **dùng chung `progressUpdatePrompt`** (có `"kind": "progress"`, tuân thủ R5.3 — không dùng `END_SESSION_JSON_TEMPLATE` cũ).
    - Nếu `detectLegacyEndInTemplate(currentTemplate)` trả `true` (template user tự sửa vẫn còn `/end`), hiện banner cảnh báo nhẹ kèm nút *"Đặt lại mặc định"* — không tự ghi đè.

- [ ] **Step 4: Xóa sạch đường ghi gộp cũ**

  Xóa `AiUpdateModal.tsx`, `src/lib/services/ai-update.ts`, và toàn bộ `src/app/api/ai-update/*`. Kiểm tra lại không còn import nào trỏ tới chúng.

- [ ] **Step 5: Verify toàn diện**

  Run: `npm run typecheck; npm test; npm run build`
  Expected: 0 TypeScript errors, toàn bộ Vitest test (gồm R4 checklist) PASS, Next.js build thành công.

---

## Quyết định mở cần người dùng xác nhận trước khi code

1. **Bảng quyền ghi R1:** Tiến độ **không** sửa `title`, `groupId`, `description`, `knowledge`, `practice`, `dueDate`, `startTime`, `endTime`, `relatedTaskIds`, `isArchived`, đổi tên/xóa checklist. Thành phần **không** sửa `statusId`, `masteryLevel`, `nextReviewDate`, `notes`, `isCompleted`, `learning_sessions`, `learning_records`. Riêng `customValues` cả 2 đều ghi được, và Tiến độ vẫn được **thêm** checklist mới. Bạn đồng ý chứ?
2. **Trang chi tiết Task (ảnh 5):** tách thành 2 nút **`Thành phần (AI)`** và **`Tiến độ (AI)`**?
3. **Chặn trùng buổi học (R4):** khi dán lại JSON không có `sessionId` trùng `(workspaceId, sessionDate, title, taskIds)`, mặc định **cảnh báo và chặn tạo trùng** cho tới khi bạn chọn *"Cập nhật buổi cũ"* hoặc tick *"Vẫn tạo buổi mới"*. Đồng ý chứ?
