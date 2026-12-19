# Personal Learning & Task Management (V1) — Revised Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build V1 of the Personal Learning & Task Management system using Next.js (App Router, TypeScript, Tailwind CSS) and MongoDB Atlas (`Cluster0`, database `tasktracker`) across four acceptance phases: Foundation & Security, Task Management, Learning Journal, and Flexible Tables + Import/Export.

**Architecture:** Next.js App Router serves a cookie-authenticated personal workspace UI and REST Route Handlers (`src/app/api/**`) backed by 14 Mongoose collections (`src/lib/db/models/**`) with multi-document MongoDB transactions for atomic writes. Pure domain modules (`src/lib/domain/**`) handle calendar-date recurrence, mastery promotion validation, custom field type checking, and CSV/TSV parsing so core rules are unit-tested independently before API and UI integration.

**Tech Stack:** Next.js (App Router, TypeScript), React, Tailwind CSS, Lucide React, Mongoose (MongoDB Atlas `Cluster0`), Zod, Vitest, `tsx`.

**Spec:** [2026-12-19-tasktracker-v1-design.md](file:///c:/Users/namle/Downloads/TaskTracker/docs/superpowers/specs/2026-12-19-tasktracker-v1-design.md)

## Global Constraints

- Database: MongoDB Atlas `Cluster0` (`tasktracker`) via `MONGODB_URI` in `.env.local`; `.gitignore` ignores `.env*` with explicit `!.env.example` exception.
- Auth: Single-user authentication (`APP_PASSWORD`, `AUTH_SECRET`) protecting pages and `/api/*` (`401` when unauthenticated; `/api/auth/*` and `/api/health` exempt).
- Archive & Restore only in V1 (`isArchived: true`, `archivedAt`); never cascade-delete learning history.
- Strict separation: `tasks.notes` stores general static notes; session-by-session study history lives in `learning_sessions` and `learning_records`.
- Calendar dates (`sessionDate`, `occurrenceDate`, `nextReviewDate`, `startDate`, `endDate`) are strict `YYYY-MM-DD` strings; event timestamps are UTC `Date`.
- Multi-collection writes (Workspace+Statuses, List+DefaultView, DailyTask+RecurrenceRule, Default flag switch, LearningRecord+Task update, Import commit) run inside Mongoose transactions.

## Review Focus

1. Unauthenticated requests to any protected `/api/*` endpoint (e.g., `GET /api/tasks`, `GET /api/export/json`) must return `401 Unauthorized` (pinned in Task 2).
2. Cross-workspace/list mismatches (e.g., creating a Task with a `listId` from Workspace A and `statusId` from Workspace B) must fail with `400`/`422`, never saving corrupted references (pinned in Task 5 & Task 6).
3. `GET /api/daily?date=...` must be read-only (`0` DB writes), returning only stored `taskSnapshot` history on past dates even after task rename or archive, while invalid calendar dates (`2026-02-30`) return `400` (pinned in Task 7).
4. Promoting `masteryLevel` / `masteryAfter >= 3` without 2 distinct `sessionDate` `learning_records` having `assistanceLevel === "none"` must warn/block (`422`) unless `confirmOverride: true` + `masteryOverrideReason` are provided; completing a checklist never promotes mastery (pinned in Task 9).
5. Importing the same CSV/TSV/paste twice must skip duplicate titles cleanly while preserving original `rawData` in `import_rows` and rejecting invalid `customValues` types (`400`) (pinned in Task 11 & Task 12).

---

## Phase 0 – Foundation & Security

### Task 1: Project Scaffolding, Env Security & MongoDB Connection

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example`, `.env.local`
- Create: `src/app/globals.css`, `src/app/layout.tsx`, `src/lib/db/mongoose.ts`, `src/app/api/health/route.ts`
- Test: `tests/health.test.ts`

**Interfaces:**
- Produces: `connectDB(): Promise<typeof import("mongoose")>`, `withTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T>`

- [ ] **Step 1:** Initialize Next.js App Router (TypeScript, Tailwind CSS, `src/`), install `mongoose`, `zod`, `lucide-react` and dev deps `vitest`, `tsx`, `dotenv`.
- [ ] **Step 2:** Configure `.gitignore` with `.env*` and `!.env.example`. Write `.env.example` (`MONGODB_URI`, `APP_PASSWORD`, `AUTH_SECRET`) and `.env.local` with `Cluster0` URI + local dev auth secrets.
- [ ] **Step 3:** Write failing test in `tests/health.test.ts` verifying `connectDB()` throws when `MONGODB_URI` is missing.
- [ ] **Step 4:** Run `npx vitest run tests/health.test.ts` -> expect FAIL.
- [ ] **Step 5:** Implement `connectDB()` and `withTransaction()` in `src/lib/db/mongoose.ts`, plus `GET /api/health` in `src/app/api/health/route.ts` (minimal `{ ok: true }` response without leaking secrets).
- [ ] **Step 6:** Run `npx vitest run tests/health.test.ts` -> PASS; commit.

### Task 2: Single-User Authentication & Request Guards

**Files:**
- Create: `src/lib/auth/session.ts`, `src/lib/auth/guard.ts`, `src/middleware.ts`
- Create: `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts`, `src/app/api/auth/me/route.ts`, `src/app/login/page.tsx`
- Test: `tests/auth.test.ts`

**Interfaces:**
- Produces: `signSessionToken()`, `verifySessionToken(token)`, `requireAuth(request): Promise<NextResponse | null>`

- [ ] **Step 1:** Write failing tests in `tests/auth.test.ts` covering token signing/tamper rejection, `requireAuth` returning `401` when cookie is missing/invalid (Review Focus #1), and timing-safe password check.
- [ ] **Step 2:** Run `npx vitest run tests/auth.test.ts` -> FAIL.
- [ ] **Step 3:** Implement HMAC-SHA256 cookie auth (`httpOnly`, `SameSite=Lax`, `Secure` in production), `middleware.ts` redirecting unauthenticated UI pages to `/login`, `requireAuth()` returning `401` on API routes, and `/login` UI.
- [ ] **Step 4:** Run `npx vitest run tests/auth.test.ts` -> PASS; commit.

### Task 3: Pure Domain Helpers (Dates, Recurrence, Mastery Rules, Custom Fields, CSV/TSV)

**Files:**
- Create: `src/lib/domain/dates.ts`, `src/lib/domain/recurrence.ts`, `src/lib/domain/progress.ts`, `src/lib/domain/mastery.ts`, `src/lib/domain/custom-fields.ts`, `src/lib/domain/tabular.ts`, `src/lib/domain/validation.ts`
- Test: `tests/domain.test.ts`

**Interfaces:**
- Produces:
  - `isValidDateString`, `getTodayDateString`, `shiftDateString`, `compareDateStrings`
  - `doesRuleMatchDate`
  - `computeChecklistProgress`
  - `evaluateMasteryPromotion(targetLevel, existingRecords, candidateRecord?)`
  - `validateCustomValues(fields, values)`
  - `parseTabularInput(rawText, delimiter?)` (handles quoted CSV, TSV, and Google Sheets clipboard tab-separated paste)
  - `isValidObjectId`, Zod schemas for all entities

- [ ] **Step 1:** Write failing unit tests in `tests/domain.test.ts` covering invalid dates (`2026-02-30`), recurrence matching, mastery 2-distinct-date `assistanceLevel: "none"` check, custom field type enforcement (`number`, `date`, `select`, `multi_select`, `url`), and CSV/TSV quoted multiline cell parsing.
- [ ] **Step 2:** Run `npx vitest run tests/domain.test.ts` -> FAIL.
- [ ] **Step 3:** Implement all domain helpers cleanly with zero external runtime dependencies beyond `zod`.
- [ ] **Step 4:** Run `npx vitest run tests/domain.test.ts` -> PASS; commit.

### Task 4: All 14 Mongoose Models, Indexes & Dev-Safe Idempotent Seed

**Files:**
- Create: `src/lib/db/models/Workspace.ts`, `List.ts`, `Group.ts`, `Status.ts`, `MasteryLevel.ts`, `Task.ts`, `RecurrenceRule.ts`, `TaskOccurrence.ts`, `LearningSession.ts`, `LearningRecord.ts`, `CustomField.ts`, `ListView.ts`, `ImportJob.ts`, `ImportRow.ts`, `index.ts`
- Create: `src/lib/db/seed.ts`, `src/scripts/seed.ts`
- Modify: `package.json` (`"db:seed": "tsx src/scripts/seed.ts"`, `"typecheck": "tsc --noEmit"`)
- Test: `tests/models-seed.test.ts`

**Interfaces:**
- Produces: All 14 Mongoose models with exact indexes (including partial unique indexes on `statuses.isDefault` and `list_views.isDefault`) and `seedDatabase()`.

- [ ] **Step 1:** Write failing tests in `tests/models-seed.test.ts` verifying model validation constraints and `NODE_ENV=production` seed guard.
- [ ] **Step 2:** Run `npx vitest run tests/models-seed.test.ts` -> FAIL.
- [ ] **Step 3:** Implement all 14 models in `src/lib/db/models/`.
- [ ] **Step 4:** Implement idempotent `seedDatabase()` (insert-only missing defaults: Mastery 0–4, Workspaces `Lập trình`/`Tiếng Anh`/`Đọc sách`/`Daily`, `C# Core` -> `Method` -> `Hàm & Phương thức` with `3/7` checklist + sample `LearningSession` & `LearningRecord` + 3 Daily Tasks for `2026-12-19` with `taskSnapshot`).
- [ ] **Step 5:** Run `npm run db:seed` against MongoDB Atlas `Cluster0` twice to verify idempotency + `npx vitest run tests/models-seed.test.ts` -> PASS; commit.

---

## Phase 1 – Task Management

### Task 5: Hierarchy APIs (Workspaces, Lists, Groups, Statuses, Mastery Levels)

**Files:**
- Create: `src/lib/services/hierarchy.ts`
- Create: `src/app/api/workspaces/route.ts`, `workspaces/[id]/route.ts`, `workspaces/[id]/restore/route.ts`
- Create: `src/app/api/lists/route.ts`, `lists/[id]/route.ts`, `lists/[id]/restore/route.ts`
- Create: `src/app/api/groups/route.ts`, `groups/[id]/route.ts`, `groups/[id]/restore/route.ts`
- Create: `src/app/api/statuses/route.ts`, `statuses/[id]/route.ts`
- Create: `src/app/api/mastery-levels/route.ts`
- Test: `tests/api-hierarchy.test.ts`

**Interfaces:**
- Produces: Transactional Workspace creation (auto-seeding 5 Statuses), transactional List creation (auto-seeding default `ListView`), atomic `isDefault` status swap, `409` status deletion guard, archive/restore (no hard delete), and relational workspace/list checks.

- [ ] **Step 1:** Write failing tests in `tests/api-hierarchy.test.ts` covering transactional default status/view creation, `409` status guard, `400` malformed `ObjectId`, cross-workspace `400/422` rejection (Review Focus #2), and archive + restore preserving records.
- [ ] **Step 2:** Run `npx vitest run tests/api-hierarchy.test.ts` -> FAIL.
- [ ] **Step 3:** Implement `src/lib/services/hierarchy.ts` and all hierarchy route handlers (all guarded with `requireAuth`).
- [ ] **Step 4:** Run `npx vitest run tests/api-hierarchy.test.ts` -> PASS; commit.

### Task 6: Main Tasks & Checklist APIs

**Files:**
- Create: `src/lib/services/tasks.ts`
- Create: `src/app/api/tasks/route.ts`, `tasks/[id]/route.ts`, `tasks/[id]/restore/route.ts`, `tasks/[id]/checklist/route.ts`
- Test: `tests/api-tasks.test.ts`

**Interfaces:**
- Produces:
  - `createTask(input)` (validates `list.workspaceId`, `group.listId`, `status.workspaceId`, `relatedTaskIds`, `customValues`, and uses transaction if `taskType === "daily"` to create `RecurrenceRule` atomically)
  - `mutateChecklist(taskId, action)` (item-level atomic `$set`/`$push`/`$pull` + optional `expectedUpdatedAt` concurrency check)

- [ ] **Step 1:** Write failing tests in `tests/api-tasks.test.ts` covering relational validation, atomic `Task`+`RecurrenceRule` rollback on failure, item-level checklist updates (two concurrent item toggles don't overwrite each other), and archive/restore.
- [ ] **Step 2:** Run `npx vitest run tests/api-tasks.test.ts` -> FAIL.
- [ ] **Step 3:** Implement `src/lib/services/tasks.ts` and task route handlers.
- [ ] **Step 4:** Run `npx vitest run tests/api-tasks.test.ts` -> PASS; commit.

### Task 7: Daily Task Occurrence APIs (Read vs Materialize vs Backfill & Snapshots)

**Files:**
- Create: `src/lib/services/daily.ts`
- Create: `src/app/api/daily/route.ts`, `src/app/api/daily/materialize/route.ts`, `src/app/api/daily/backfill/route.ts`, `src/app/api/daily/[occurrenceId]/route.ts`
- Test: `tests/api-daily.test.ts`

**Interfaces:**
- Produces:
  - `getDailyView(dateStr, listId?)` (pure read: past = saved occurrences + missed eligible tasks; today = saved + pendingToMaterialize; future = projected `plannedTasks`)
  - `materializeDailyOccurrences(dateStr)` (today only, `$setOnInsert` with `taskSnapshot` + `checks` snapshot, `E11000`-safe)
  - `backfillDailyOccurrence(taskId, dateStr)` (past only, `isManualBackfill: true`)
  - `updateDailyOccurrence(occurrenceId, patch)` (auto-syncs `isCompleted` when `checks.length > 0`, returns `relatedTasks` summary)

- [ ] **Step 1:** Write failing tests in `tests/api-daily.test.ts` pinning Review Focus #3 & Daily Error Cases 1–4:
  - `GET /api/daily?date=2026-02-30` -> `400`
  - `GET /api/daily` performs `0` writes on past/today/future
  - Renaming or archiving Daily Task does NOT alter `taskSnapshot.title` on past `task_occurrences`
  - Completing all `checks` auto-completes occurrence; unchecking one reverts `isCompleted` to `false`
  - Concurrent `materializeDailyOccurrences` handles `E11000` cleanly without resetting existing checks
- [ ] **Step 2:** Run `npx vitest run tests/api-daily.test.ts` -> FAIL.
- [ ] **Step 3:** Implement `src/lib/services/daily.ts` and `/api/daily/*` route handlers.
- [ ] **Step 4:** Run `npx vitest run tests/api-daily.test.ts` -> PASS; commit.

### Task 8: AppShell, Sidebar, Daily Board & Task Management UI

**Files:**
- Create: `src/types/tracker.ts`
- Create: `src/components/AppShell.tsx`, `Sidebar.tsx`, `WorkspaceModal.tsx`, `ListModal.tsx`, `StatusManagerModal.tsx`, `DailyBoard.tsx`, `DailyTaskModal.tsx`, `DailyTaskDrawer.tsx`, `TaskDetailDrawer.tsx`, `NewTaskModal.tsx`, `GroupManagerBar.tsx`
- Create: `src/app/page.tsx`, `src/app/daily/page.tsx`, `src/app/lists/[listId]/page.tsx`

- [ ] **Step 1:** Create shared TypeScript DTOs in `src/types/tracker.ts`.
- [ ] **Step 2:** Build `AppShell`, `Sidebar` (Workspaces + Lists + Archive toggle + Daily badge + Logout), and Workspace/List/Status management modals.
- [ ] **Step 3:** Build `/daily` (`DailyBoard` calling `GET /api/daily` and explicit `POST /api/daily/materialize` only for today, supporting past backfill button, future preview state, sub-checklists, related Main Task prompt, and `DailyTaskDrawer` for template/recurrence editing).
- [ ] **Step 4:** Build initial `/lists/[listId]` grouped list & `TaskDetailDrawer` (Main Task editing, interactive Checklist, Archive/Restore, `relatedTaskIds`).
- [ ] **Step 5:** Run `npm run typecheck` -> 0 errors; commit.

---

## Phase 2 – Learning Journal

### Task 9: Learning Sessions & Learning Records APIs + Mastery Guard

**Files:**
- Create: `src/lib/services/learning.ts`
- Create: `src/app/api/learning-sessions/route.ts`, `learning-sessions/[id]/route.ts`
- Create: `src/app/api/learning-records/route.ts`, `learning-records/[id]/route.ts`
- Create: `src/app/api/tasks/[id]/learning-history/route.ts`
- Test: `tests/api-learning.test.ts`

**Interfaces:**
- Produces:
  - `createLearningSession(input)`
  - `createLearningRecordWithTaskSync(input)` (runs inside transaction: checks mastery eligibility via `evaluateMasteryPromotion`, writes `LearningRecord`, updates `Task.masteryLevel` / `Task.nextReviewDate` / `Task.statusId` without touching `Task.notes`)
  - `getTaskLearningHistory(taskId)` (returns chronological records populated with `sessionDate` & `sessionTitle`, plus `masteryEligibility`)

- [ ] **Step 1:** Write failing tests in `tests/api-learning.test.ts` pinning Review Focus #4:
  - One session holds multiple `learning_records` for different tasks
  - Attempting `masteryAfter: 3` after 0 or 1 independent `assistanceLevel: "none"` sessions (or 2 records on the *same* `sessionDate`) returns `422` warning
  - Two `assistanceLevel: "none"` records across 2 distinct `sessionDate`s succeeds cleanly
  - `confirmOverride: true` with `masteryOverrideReason` succeeds and persists reason
  - `tasks.notes` remains untouched when adding learning records
- [ ] **Step 2:** Run `npx vitest run tests/api-learning.test.ts` -> FAIL.
- [ ] **Step 3:** Implement `src/lib/services/learning.ts` and route handlers.
- [ ] **Step 4:** Run `npx vitest run tests/api-learning.test.ts` -> PASS; commit.

### Task 10: Learning Journal UI (`/sessions` & Task History Timeline)

**Files:**
- Create: `src/app/sessions/page.tsx`, `src/components/SessionsView.tsx`, `src/components/SessionModal.tsx`, `src/components/LearningRecordForm.tsx`, `src/components/TaskLearningTimeline.tsx`
- Modify: `src/components/Sidebar.tsx`, `src/components/TaskDetailDrawer.tsx`, `src/components/DailyBoard.tsx`

- [ ] **Step 1:** Add `Nhật ký buổi học` (`/sessions`) nav item to `Sidebar`.
- [ ] **Step 2:** Build `SessionsView` & `SessionModal` (session metadata, effort/result scores, forgetting risk, homework, next session plan, plus adding multiple topic `LearningRecords` under one session).
- [ ] **Step 3:** Build `TaskLearningTimeline` & `LearningRecordForm` inside `TaskDetailDrawer` matching the review mockup (`Đã làm gì?`, `Kết quả`, `Lỗi sai`, `Đánh giá`, `Cần ôn tiếp`, `Ngày ôn tiếp theo`, expandable `exercises` with code/score & `questions` Q&A, `+ Thêm buổi học`, and mastery 2-session warning + override prompt).
- [ ] **Step 4:** Wire the Daily Task completion prompt in `DailyBoard` to open `LearningRecordForm` pre-linked to `relatedTaskIds`.
- [ ] **Step 5:** Run `npm run typecheck` -> 0 errors; commit.

---

## Phase 3 – Flexible Tables, Import/Export & End-to-End Testing

### Task 11: Custom Fields & List Views APIs

**Files:**
- Create: `src/lib/services/views.ts`
- Create: `src/app/api/custom-fields/route.ts`, `custom-fields/[id]/route.ts`
- Create: `src/app/api/list-views/route.ts`, `list-views/[id]/route.ts`
- Test: `tests/api-views-customfields.test.ts`

**Interfaces:**
- Produces: Custom field CRUD (`text`, `number`, `date`, `checkbox`, `select`, `multi_select`, `url`), strict `customValues` validation integration in `createTask`/`updateTask`, and `ListView` CRUD with atomic `isDefault` switching.

- [ ] **Step 1:** Write failing tests in `tests/api-views-customfields.test.ts` verifying invalid `customValues` types are rejected (`400`, Review Focus #5), `select` options enforce valid IDs, and `ListView` `isDefault` stays unique per List.
- [ ] **Step 2:** Run `npx vitest run tests/api-views-customfields.test.ts` -> FAIL.
- [ ] **Step 3:** Implement `src/lib/services/views.ts`, route handlers, and wire `validateCustomValues` into `src/lib/services/tasks.ts`.
- [ ] **Step 4:** Run `npx vitest run tests/api-views-customfields.test.ts` -> PASS; commit.

### Task 12: Import (Google Sheets Paste / CSV / TSV) & Export (JSON / CSV) APIs

**Files:**
- Create: `src/lib/services/import-export.ts`
- Create: `src/app/api/import/preview/route.ts`, `src/app/api/import/commit/route.ts`, `src/app/api/import/jobs/route.ts`
- Create: `src/app/api/export/json/route.ts`, `src/app/api/export/csv/route.ts`
- Test: `tests/api-import-export.test.ts`

**Interfaces:**
- Produces:
  - `previewImport({ listId, sourceType, rawText, fileName?, columnMapping? })` -> detects headers, validates rows, flags duplicate `title`s, creates `ImportJob` (`preview`) + `ImportRow`s with `rawData`
  - `commitImport(jobId, columnMapping, duplicatePolicy)` -> transactional creation of new `CustomFields`, non-duplicate `Tasks`, and optional `LearningRecord` ONLY when `sessionDate` is explicitly valid
  - `exportFullJson()`, `exportListCsv(listId)`

- [ ] **Step 1:** Write failing tests in `tests/api-import-export.test.ts` pinning Review Focus #5 & Acceptance Criteria #3, #8, #12:
  - Preview parses TSV/CSV/Google Sheets paste and preserves `rawData`
  - Importing same data twice skips duplicates on second run (`skippedDuplicateCount > 0`, `importedCount === 0`)
  - Undated notes do NOT fabricate `learning_sessions`/`learning_records` and mastery stays `0` unless explicitly valid `0..4`
  - JSON export contains all collections; CSV export includes custom fields
- [ ] **Step 2:** Run `npx vitest run tests/api-import-export.test.ts` -> FAIL.
- [ ] **Step 3:** Implement `src/lib/services/import-export.ts` and route handlers.
- [ ] **Step 4:** Run `npx vitest run tests/api-import-export.test.ts` -> PASS; commit.

### Task 13: Flexible Table UI, View Customizer, Import Wizard & Export Controls

**Files:**
- Create: `src/components/ListTasksView.tsx`, `src/components/ViewColumnsModal.tsx`, `src/components/CustomFieldModal.tsx`, `src/components/ImportWizardModal.tsx`
- Modify: `src/app/lists/[listId]/page.tsx`, `src/components/TaskDetailDrawer.tsx`, `src/components/Sidebar.tsx`

- [ ] **Step 1:** Build `ListTasksView` with view tabs (`Đầy đủ`, `Ôn tập`, `Tiến độ` + `+ View`), dynamic column rendering from active `ListView.columns`, inline editing for built-in and `CustomField` cells, and latest `LearningRecord` summary column.
- [ ] **Step 2:** Build `ViewColumnsModal` (show/hide columns, move up/down reorder) and `CustomFieldModal` (create/edit/archive custom columns).
- [ ] **Step 3:** Build `ImportWizardModal` (Step 1: Paste from Google Sheets or upload `.csv`/`.tsv`; Step 2: Map columns to built-in fields, existing custom fields, or create new custom field; Step 3: Preview table showing valid/duplicate/error badges; Step 4: Commit import & show job summary).
- [ ] **Step 4:** Add Export JSON (Sidebar) and Export CSV (List header) download actions.
- [ ] **Step 5:** Run `npm run typecheck` -> 0 errors; commit.

### Task 14: End-to-End Verification Against Acceptance Criteria

**Files:**
- Create: `tests/e2e-acceptance.test.ts`

- [ ] **Step 1:** Write automated integration test suite `tests/e2e-acceptance.test.ts` verifying all 12 Acceptance Criteria from Spec Section 7 (English workspace, Grammar list custom columns, C# paste import preserving `rawData`, 3 learning records on `Method`, Daily task isolation across `19/12` & `20/12`, snapshot title immutability on rename, archive preserves history, duplicate import skip, mastery level `3` warning without 2 independent sessions, unauthenticated `401` rejection, JSON & CSV export).
- [ ] **Step 2:** Run full verification:
  - `npx vitest run`
  - `npm run typecheck`
  - `npm run build`
  - `npm run db:seed` against MongoDB Atlas `Cluster0`
- [ ] **Step 3:** Start app and verify live UI in browser (login, `/daily`, `/lists/[id]`, `/sessions`, Task Detail learning timeline, Import wizard, Export download).
- [ ] **Step 4:** Final commit.
