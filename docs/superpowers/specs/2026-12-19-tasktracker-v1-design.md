# Personal Learning & Task Management (V1) — Design Specification (Revised)

**Date:** 2026-12-19  
**Workspace:** `c:/Users/namle/Downloads/TaskTracker`  
**Status:** Revised per Review — Awaiting Approval

---

## 1. Intent & Why

Build a **Personal Learning & Task Management** system using **Next.js (App Router, TypeScript)** and **MongoDB Atlas (`Cluster0`)** that replaces fragile Google Sheets study logs while combining Notion's customizable tables and TickTick's daily habit execution.

The core differentiator is **structured learning history**: tracking what was studied in each session, exercises/code, Q&A, recurring mistakes, review points, and evidence-backed mastery progression (`0–4`) separately from each task's current state—without ever hardcoding domain-specific columns (such as C# or English) into the database schema.

---

## 2. Tech Stack & Foundation Decisions (Locked)

- **Frontend & Backend:** Next.js (App Router, TypeScript), React, Tailwind CSS, Lucide icons.
- **Database:** MongoDB Atlas `Cluster0` (`tasktracker` database) via **Mongoose** (using replica-set multi-document transactions for atomic writes).
- **Validation:** **Zod** schemas + strict `ObjectId` and relational parent-child checks.
- **Auth (Single-User):** Cookie-based signed session (`HMAC-SHA256` with `AUTH_SECRET`, password verified via `crypto.timingSafeEqual` against `APP_PASSWORD` in `.env.local`).
- **Testing:** **Vitest** (unit + API/integration tests).

---

## 3. Revised V1 Scope

### Included in V1
1. **Phase 0 – Foundation & Security:** Next.js + MongoDB Atlas setup, all 14 Mongoose schemas & indexes, single-user login & API protection, `.env.local` security (`.env*` ignored except `!.env.example`), idempotent dev-safe seed.
2. **Phase 1 – Task Management:**
   - `Workspaces -> Lists -> Groups -> Tasks` (archive & restore only; no destructive hard cascade deletes of history).
   - Custom `Statuses` per Workspace (with partial unique `isDefault` index and `409` delete guard).
   - `Main Tasks` with embedded `checklistItems` (progress display; completing checklist never auto-promotes mastery).
   - `Daily Tasks` with `RecurrenceRule`, `relatedTaskIds` (linking Daily Task <-> Main Task), `taskSnapshot` in `TaskOccurrence`, strict separation of read (`GET`) vs `POST materialize` (today only) vs manual `POST backfill` (past) vs projection (future), and unified checklist-completion sync rules.
3. **Phase 2 – Learning Journal:**
   - `LearningSessions` (one study session -> multiple topics/records) and `LearningRecords` (`activities`, `results`, `mistakes`, `reviewPoints`, `assessment`, `masteryBefore/After`, `assistanceLevel`, `nextReviewDate`, `exercises`, `questions`).
   - Task-level Learning History timeline inside Task Detail Drawer (`tasks.notes` stays general/static; session history lives in `learning_records`).
   - Mastery Level (`0–4`) promotion rule: checks for **2 independent sessions on distinct calendar dates with `assistanceLevel === "none"`** before promoting to `Mức 3` or `Mức 4`, warns if insufficient, and requires explicit override reason if forced.
4. **Phase 3 – Flexible Tables, Import/Export & Testing:**
   - `CustomFields` (`text`, `number`, `date`, `checkbox`, `select`, `multi_select`, `url`) with runtime type validation of `tasks.customValues`.
   - `ListViews` (`table | list | daily`) supporting column show/hide, column ordering, and multiple saved views per List (e.g., `Đầy đủ`, `Ôn tập`, `Tiến độ`).
   - Import via **Google Sheets paste**, **CSV**, and **TSV** (`import_jobs` + `import_rows` preserving `rawData`, duplicate detection by title, optional new Custom Field creation, no fabricating undated sessions or auto-promoting mastery).
   - Export **full JSON backup** and **CSV per List**.

### Deferred to V2–V4
- **V2:** Kanban board (`board` view), Calendar view, XLSX binary import, Recurrence rule versioning / background cron, formula/relation/rollup fields.
- **V3:** Standalone cross-task question/mistake bank explorer, code version diff viewer, automated SRS scheduler.
- **V4:** Analytics dashboard charts, AI session analyzer & review recommender.

---

## 4. Database Schema & Indexes (14 Collections in `tasktracker`)

Calendar dates use strict `YYYY-MM-DD` strings (`Asia/Ho_Chi_Minh`); event timestamps use UTC `Date`.

### 4.1 `workspaces`
- `name`: string (required, trimmed)
- `slug`: string (required, unique)
- `description`: string (default `""`)
- `icon`: string (default `"Folder"`)
- `color`: string (default `"#3b82f6"`)
- `position`: number (default `0`)
- `isArchived`: boolean (default `false`)
- `archivedAt`: Date (nullable)
- Indexes: `{ slug: 1 }` (unique), `{ isArchived: 1, position: 1 }`

### 4.2 `lists`
- `workspaceId`: ObjectId ref `Workspace` (required)
- `name`: string (required, trimmed)
- `slug`: string (required)
- `description`: string (default `""`)
- `defaultView`: `"table" | "list" | "daily"` (default `"table"`)
- `position`: number (default `0`)
- `isArchived`: boolean (default `false`)
- `archivedAt`: Date (nullable)
- Indexes: `{ workspaceId: 1, slug: 1 }` (unique), `{ workspaceId: 1, isArchived: 1, position: 1 }`

### 4.3 `groups`
- `workspaceId`: ObjectId ref `Workspace` (required — validated to match `list.workspaceId`)
- `listId`: ObjectId ref `List` (required)
- `name`: string (required, trimmed)
- `description`: string (default `""`)
- `color`: string (default `"#64748b"`)
- `position`: number (default `0`)
- `isArchived`: boolean (default `false`)
- `archivedAt`: Date (nullable)
- Indexes: `{ listId: 1, isArchived: 1, position: 1 }`

### 4.4 `statuses`
- `workspaceId`: ObjectId ref `Workspace` (required)
- `name`: string (required, trimmed)
- `slug`: string (required)
- `color`: string (default `"#64748b"`)
- `category`: `"todo" | "in_progress" | "done" | "paused"` (required)
- `isDefault`: boolean (default `false`)
- `position`: number (default `0`)
- `isArchived`: boolean (default `false`)
- Indexes:
  - `{ workspaceId: 1, slug: 1 }` (unique)
  - `{ workspaceId: 1, position: 1 }`
  - **Partial Unique Index:** `{ workspaceId: 1 }` with `partialFilterExpression: { isDefault: true }` (guarantees at most 1 default status per workspace)

### 4.5 `mastery_levels`
- `level`: number (`0..4`, unique)
- `name`: string (required)
  - `0`: `Mức 0 – Chưa học`
  - `1`: `Mức 1 – Hiểu lý thuyết`
  - `2`: `Mức 2 – Cần xem mẫu code`
  - `3`: `Mức 3 – Tự code độc lập`
  - `4`: `Mức 4 – Làm chủ và tối ưu`
- `description`: string
- `color`: string
- Indexes: `{ level: 1 }` (unique)

### 4.6 `tasks`
- `workspaceId`: ObjectId ref `Workspace` (required)
- `listId`: ObjectId ref `List` (required, must belong to `workspaceId`)
- `groupId`: ObjectId ref `Group` (nullable, must belong to `listId`)
- `statusId`: ObjectId ref `Status` (required for `main`, nullable for `daily`, must belong to `workspaceId`)
- `masteryLevel`: number (`0..4`, default `0`)
- `taskType`: `"main" | "daily"` (required, default `"main"`)
- `title`: string (required, trimmed)
- `description`: string (default `""`)
- `knowledge`: string (default `""`)
- `practice`: string (default `""`)
- `notes`: string (default `""` — general long-lived notes only, never overwritten by learning session logs)
- `nextReviewDate`: string (`YYYY-MM-DD`, nullable)
- `dueDate`: string (`YYYY-MM-DD`, nullable)
- `position`: number (default `0`)
- `relatedTaskIds`: `[ObjectId]` ref `Task` (links Daily <-> Main Tasks)
- `checklistItems`: subdocument array:
  - `_id`: ObjectId
  - `title`: string (required)
  - `isCompleted`: boolean (default `false`)
  - `position`: number (default `0`)
  - `completedAt`: Date (nullable)
- `customValues`: `Schema.Types.Mixed` (default `{}`, validated strictly against `custom_fields` for `listId`)
- `isArchived`: boolean (default `false`)
- `archivedAt`: Date (nullable)
- Indexes:
  - `{ listId: 1, isArchived: 1, position: 1 }`
  - `{ workspaceId: 1, taskType: 1, isArchived: 1 }`
  - `{ listId: 1, title: 1 }`

### 4.7 `recurrence_rules`
- `taskId`: ObjectId ref `Task` (required, unique)
- `frequency`: `"daily" | "weekly" | "once"` (required)
- `interval`: number (default `1`, min `1`)
- `daysOfWeek`: number[] (`0..6`)
- `startDate`: string (`YYYY-MM-DD`, required)
- `endDate`: string (`YYYY-MM-DD`, nullable)
- `isActive`: boolean (default `true`)
- Indexes: `{ taskId: 1 }` (unique), `{ isActive: 1, startDate: 1 }`

### 4.8 `task_occurrences`
- `taskId`: ObjectId ref `Task` (required)
- `workspaceId`: ObjectId ref `Workspace` (required)
- `listId`: ObjectId ref `List` (required)
- `occurrenceDate`: string (`YYYY-MM-DD`, required)
- `isManualBackfill`: boolean (default `false`)
- `taskSnapshot`:
  - `title`: string (required)
  - `notes`: string (default `""`)
  - `workspaceName`: string (required)
  - `listName`: string (required)
- `isCompleted`: boolean (default `false`)
- `completedAt`: Date (nullable)
- `checks`: subdocument array:
  - `checklistItemId`: ObjectId (required)
  - `title`: string (required)
  - `position`: number (default `0`)
  - `isCompleted`: boolean (default `false`)
  - `completedAt`: Date (nullable)
- `note`: string (default `""`)
- Indexes:
  - `{ taskId: 1, occurrenceDate: 1 }` (unique)
  - `{ occurrenceDate: 1, workspaceId: 1 }`
  - `{ occurrenceDate: 1, listId: 1 }`

### 4.9 `learning_sessions`
- `workspaceId`: ObjectId ref `Workspace` (nullable)
- `title`: string (required, trimmed)
- `sessionDate`: string (`YYYY-MM-DD`, required)
- `startedAt`: Date (nullable)
- `endedAt`: Date (nullable)
- `durationMinutes`: number (min `0`, nullable)
- `summary`: string (default `""`)
- `strengths`: string (default `""`)
- `weaknesses`: string (default `""`)
- `effortScore`: number (`0..10`, nullable)
- `resultScore`: number (`0..10`, nullable)
- `forgettingRisk`: `"low" | "medium" | "high"` (default `"medium"`)
- `forgettingReason`: string (default `""`)
- `homework`: string (default `""`)
- `nextSessionPlan`: string (default `""`)
- `commitMessage`: string (default `""`)
- `auditNotes`: string (default `""`)
- `isArchived`: boolean (default `false`)
- Indexes: `{ sessionDate: -1, createdAt: -1 }`, `{ isArchived: 1, sessionDate: -1 }`

### 4.10 `learning_records`
- `sessionId`: ObjectId ref `LearningSession` (required)
- `taskId`: ObjectId ref `Task` (required)
- `activities`: string (default `""`)
- `results`: string (default `""`)
- `mistakes`: string (default `""`)
- `reviewPoints`: string (default `""`)
- `assessment`: string (default `""`)
- `masteryBefore`: number (`0..4`, required)
- `masteryAfter`: number (`0..4`, required)
- `masteryEvidence`: string (default `""`)
- `masteryOverrideReason`: string (default `""`)
- `assistanceLevel`: `"none" | "hint" | "guided" | "solution" | "unknown"` (default `"unknown"`)
- `nextReviewDate`: string (`YYYY-MM-DD`, nullable)
- `exercises`: `[{ _id, title, description, code, codeUrl, result, score, executionVerified }]`
- `questions`: `[{ _id, question, userAnswer, expectedAnswer, result, feedback }]`
- `isArchived`: boolean (default `false`)
- Indexes: `{ taskId: 1, createdAt: -1 }`, `{ sessionId: 1, taskId: 1 }`

### 4.11 `custom_fields`
- `listId`: ObjectId ref `List` (required)
- `key`: string (required, slugified)
- `name`: string (required, trimmed)
- `type`: `"text" | "number" | "date" | "checkbox" | "select" | "multi_select" | "url"` (required)
- `options`: `[{ id: string, label: string, color: string }]`
- `position`: number (default `0`)
- `isRequired`: boolean (default `false`)
- `isArchived`: boolean (default `false`)
- Indexes: `{ listId: 1, key: 1 }` (unique), `{ listId: 1, isArchived: 1, position: 1 }`

### 4.12 `list_views`
- `listId`: ObjectId ref `List` (required)
- `name`: string (required, trimmed)
- `type`: `"table" | "list" | "daily"` (default `"table"`)
- `columns`: `[{ fieldKey: string, visible: boolean, position: number, width: number }]`
- `filters`: `[{ fieldKey: string, operator: string, value: Mixed }]`
- `sorting`: `[{ fieldKey: string, direction: "asc" | "desc" }]`
- `isDefault`: boolean (default `false`)
- `isArchived`: boolean (default `false`)
- Indexes:
  - `{ listId: 1, isArchived: 1 }`
  - **Partial Unique Index:** `{ listId: 1 }` with `partialFilterExpression: { isDefault: true }`

### 4.13 `import_jobs`
- `workspaceId`: ObjectId ref `Workspace` (required)
- `listId`: ObjectId ref `List` (required)
- `sourceType`: `"paste" | "csv" | "tsv"` (required)
- `fileName`: string (default `""`)
- `status`: `"preview" | "completed" | "failed"` (default `"preview"`)
- `columnMapping`: `[{ sourceHeader: string, targetType: "builtin" | "custom_field" | "ignore", targetKey: string, newFieldType?: string }]`
- `totalRows`: number (default `0`)
- `importedCount`: number (default `0`)
- `skippedDuplicateCount`: number (default `0`)
- `errorCount`: number (default `0`)
- Indexes: `{ listId: 1, createdAt: -1 }`

### 4.14 `import_rows`
- `jobId`: ObjectId ref `ImportJob` (required)
- `rowIndex`: number (required)
- `rawData`: `Schema.Types.Mixed` (required — preserves original row verbatim)
- `normalizedData`: `Schema.Types.Mixed`
- `action`: `"insert" | "skip_duplicate" | "error" | "pending"` (default `"pending"`)
- `errorMessage`: string (default `""`)
- `createdTaskId`: ObjectId ref `Task` (nullable)
- Indexes: `{ jobId: 1, rowIndex: 1 }` (unique)

---

## 5. Business Rules, Edge Cases & Data Integrity

### 5.1 Single-User Authentication & Environment Security
- Every page (except `/login`) and every `/api/*` endpoint (except `/api/auth/*` and `/api/health`) verifies the signed `httpOnly` session cookie using `AUTH_SECRET`.
- Unauthenticated requests to `/api/*` return `401 Unauthorized`.
- `.gitignore` uses `.env*` + `!.env.example` so `.env.local` is never committed while `.env.example` stays versioned.

### 5.2 Cross-Collection Relational Validation & Transactions
- Every write validates `ObjectId` format (`400` on invalid ID) AND verifies parent-child ownership:
  - `list.workspaceId === workspaceId`
  - `group.listId === listId`
  - `status.workspaceId === workspaceId`
  - `relatedTaskIds` exist and do not self-reference
- Multi-collection writes use Mongoose `session.withTransaction(...)`:
  1. `POST /api/workspaces` -> creates Workspace + 5 default `Statuses`.
  2. `POST /api/lists` -> creates List + default `ListView` (`Đầy đủ`).
  3. `PATCH /api/statuses/[id]` (setting `isDefault: true`) or `PATCH /api/list-views/[id]` -> clears prior default + sets new default atomically.
  4. `POST /api/tasks` (when `taskType === "daily"`) -> creates `Task` + `RecurrenceRule` atomically.
  5. `POST /api/learning-records` -> creates `LearningRecord` + optionally updates `Task.masteryLevel`, `Task.nextReviewDate`, `Task.statusId` (never overwriting `Task.notes`).
  6. `POST /api/import/commit` -> creates requested `CustomFields` + inserts non-duplicate `Tasks` + updates `ImportRows` & `ImportJob`.

### 5.3 Archive & Restore Only (No Destructive History Loss)
- Workspaces, Lists, Groups, Tasks, LearningSessions, LearningRecords, CustomFields, and ListViews support `isArchived: true` (`POST .../archive` or `DELETE` soft-archives) and `POST .../restore`.
- Archiving a Task or Workspace never deletes its `learning_records` or `task_occurrences`.

### 5.4 Daily Tasks: Read vs Materialize vs Backfill & Snapshot Integrity
- `GET /api/daily?date=YYYY-MM-DD` is a **pure read** (`0` DB writes):
  - **`date < today` (Past):** returns ONLY saved `task_occurrences` for `date` (preserving `taskSnapshot` even if template changed or task archived), plus `missedEligibleTasks` for optional manual backfill.
  - **`date === today` (Today):** returns saved `task_occurrences` plus `pendingTasks` (active rules matching `today` not yet materialized).
  - **`date > today` (Future):** returns projected `plannedTasks` matching `date` (no DB writes).
- `POST /api/daily/materialize` (`{ date }`, strictly `date === today`) atomically upserts missing `task_occurrences` with `$setOnInsert`, capturing `taskSnapshot` and `checks` snapshot, catching `E11000` safely under concurrency.
- `POST /api/daily/backfill` (`{ taskId, date }`, `date < today`) creates a `task_occurrence` marked `isManualBackfill: true` for a missed past date when explicitly requested by the user.
- **Checklist-Completion Sync Rules:**
  - Daily Task with `checks.length === 0`: user toggles `isCompleted` manually.
  - Daily Task with `checks.length > 0`: toggling a sub-check updates that specific item (`arrayFilters` by `checklistItemId`) and automatically sets `isCompleted = checks.every(c => c.isCompleted)`. Unchecking one item reverts `isCompleted` to `false`.
  - Main Task with `checklistItems`: displays progress `completed / total`; reaching `N/N` NEVER auto-promotes `masteryLevel`.
- **Daily <-> Main Link:** Completing a Daily Task with non-empty `relatedTaskIds` surfaces a prompt in the UI to log a `LearningRecord` against the linked Main Task.

### 5.5 Mastery Level (0–4) Promotion Rule
- Promoting `masteryLevel` or recording `masteryAfter >= 3` triggers `checkMasteryPromotionEligibility(taskId, candidateRecord)`:
  - Counts `learning_records` for `taskId` with `assistanceLevel === "none"` across **distinct `sessionDate` values** (`>= 2` distinct dates required for `Mức 3` or `Mức 4`).
  - If `< 2` independent dates: returns a warning (`422` unless `confirmOverride: true` with non-empty `masteryOverrideReason`).

### 5.6 Custom Fields Validation & Import/Export Rules
- `customValues` on `Task` is validated against active `custom_fields` for `listId` (types: `text`, `number`, `date`, `checkbox`, `select`, `multi_select`, `url`; required fields enforced when `isRequired: true`).
- Import (`paste`, `csv`, `tsv`):
  - Saves original row verbatim in `import_rows.rawData`.
  - Detects duplicate `title` within target `listId` and defaults to `skip_duplicate` (never silently overwrites).
  - Never fabricates dated `learning_records` from undated notes and never auto-promotes `masteryLevel` during import.
  - Re-importing the same file/paste skips already-existing titles cleanly.

### 5.7 Seed Safety
- `npm run db:seed` refuses to run in `NODE_ENV === "production"` unless `ALLOW_DEV_SEED=true`, and uses idempotent `findOneAndUpdate(..., { $setOnInsert })` / find-or-create so it only inserts missing sample records and never overwrites user-edited data.

---

## 6. API Contracts Summary

- **Auth:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Health:** `GET /api/health`
- **Hierarchy:** `GET/POST /api/workspaces`, `PATCH/DELETE /api/workspaces/[id]`, `POST /api/workspaces/[id]/restore`; same pattern for `/api/lists`, `/api/groups`, `/api/statuses` (`DELETE` checks `409` if last status or in use unless `reassignToStatusId`), `GET /api/mastery-levels`
- **Tasks & Checklists:** `GET/POST /api/tasks`, `GET/PATCH/DELETE /api/tasks/[id]`, `POST /api/tasks/[id]/restore`, `POST/PATCH/DELETE /api/tasks/[id]/checklist` (uses item-level atomic update / `expectedUpdatedAt` concurrency check)
- **Daily:** `GET /api/daily?date=YYYY-MM-DD`, `POST /api/daily/materialize`, `POST /api/daily/backfill`, `PATCH /api/daily/[occurrenceId]`
- **Learning Journal:** `GET/POST /api/learning-sessions`, `GET/PATCH/DELETE /api/learning-sessions/[id]`, `GET/POST /api/learning-records`, `PATCH/DELETE /api/learning-records/[id]`, `GET /api/tasks/[id]/learning-history` (also returns mastery eligibility status)
- **Custom Fields & Views:** `GET/POST /api/custom-fields`, `PATCH/DELETE /api/custom-fields/[id]`, `GET/POST /api/list-views`, `PATCH/DELETE /api/list-views/[id]`
- **Import & Export:** `POST /api/import/preview`, `POST /api/import/commit`, `GET /api/import/jobs`, `GET /api/export/json`, `GET /api/export/csv?listId=...`

---

## 7. Acceptance Criteria (Mandatory Before V1 Sign-Off)

1. Create an English Workspace without changing DB schema.
2. Create a Grammar List and configure custom visible columns/order via `list_views` & `custom_fields`.
3. Import a C# table (paste from Google Sheets or CSV/TSV) without losing old notes in `rawData`/`notes`.
4. Log 3 separate study sessions on `Method` -> task timeline shows 3 distinct `learning_records`.
5. Tick a Daily Task today (`2026-12-19`) -> tomorrow (`2026-12-20`) stays unaffected.
6. Rename a Daily Task -> past occurrence history (`2026-12-19`) still displays the original `taskSnapshot.title`.
7. Archive a task -> task's past `learning_records` and `task_occurrences` remain viewable.
8. Import the same CSV/paste twice -> duplicate titles are flagged/skipped, no duplicate tasks created.
9. Try promoting `masteryLevel` to `Mức 3` without 2 independent `assistanceLevel: "none"` sessions -> system blocks/warns and requires explicit override reason.
10. Refresh browser -> all state persists in MongoDB Atlas `Cluster0`.
11. Call any protected `/api/*` route without auth cookie -> returns `401 Unauthorized`.
12. Export full JSON backup and List CSV -> downloads complete valid study data.
