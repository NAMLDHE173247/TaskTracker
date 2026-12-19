import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  ImportJob,
  ImportRow,
  LearningRecord,
  List,
  ListView,
  MasteryLevel,
  RecurrenceRule,
  Status,
  Task,
  TaskOccurrence,
  Workspace,
} from "@/lib/db/models";
import {
  DEFAULT_TABLE_COLUMNS,
  DEFAULT_WORKSPACE_STATUSES,
} from "@/lib/db/seed";
import { slugify } from "@/lib/domain/dates";
import { isValidObjectId } from "@/lib/domain/validation";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/lib/services/errors";

function assertObjectId(id: string, label: string) {
  if (!isValidObjectId(id)) {
    throw new BadRequestError(`Invalid ${label} ObjectId`);
  }
}

async function generateUniqueWorkspaceSlug(baseName: string): Promise<string> {
  const base = slugify(baseName);
  let candidate = base;
  let counter = 1;
  while (await Workspace.exists({ slug: candidate })) {
    counter++;
    candidate = `${base}-${counter}`;
  }
  return candidate;
}

async function generateUniqueListSlug(
  workspaceId: string,
  baseName: string
): Promise<string> {
  const base = slugify(baseName);
  let candidate = base;
  let counter = 1;
  while (await List.exists({ workspaceId, slug: candidate })) {
    counter++;
    candidate = `${base}-${counter}`;
  }
  return candidate;
}

async function generateUniqueStatusSlug(
  workspaceId: string,
  baseName: string
): Promise<string> {
  const base = slugify(baseName);
  let candidate = base;
  let counter = 1;
  while (await Status.exists({ workspaceId, slug: candidate })) {
    counter++;
    candidate = `${base}-${counter}`;
  }
  return candidate;
}

export async function listWorkspaces(includeArchived = false) {
  await connectDB();
  const filter = includeArchived ? {} : { isArchived: false };
  return Workspace.find(filter).sort({ position: 1, createdAt: 1 }).lean();
}

export async function createWorkspaceWithDefaults(input: {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
}) {
  await connectDB();
  const slug = await generateUniqueWorkspaceSlug(input.name);
  const count = await Workspace.countDocuments();

  return withTransaction(async (session) => {
    const [workspace] = await Workspace.create(
      [
        {
          name: input.name,
          slug,
          description: input.description ?? "",
          icon: input.icon ?? "Folder",
          color: input.color ?? "#3b82f6",
          position: count,
          isArchived: false,
        },
      ],
      { session }
    );

    await Status.insertMany(
      DEFAULT_WORKSPACE_STATUSES.map((st) => ({
        workspaceId: workspace._id,
        ...st,
      })),
      { session }
    );

    return workspace.toObject();
  });
}

export async function updateWorkspace(
  id: string,
  input: {
    name?: string;
    description?: string;
    icon?: string;
    color?: string;
    position?: number;
  }
) {
  assertObjectId(id, "workspace");
  await connectDB();
  const ws = await Workspace.findByIdAndUpdate(
    id,
    { $set: input },
    { returnDocument: "after" }
  ).lean();
  if (!ws) throw new NotFoundError("Workspace not found");
  return ws;
}

export async function setWorkspaceArchived(id: string, archived: boolean) {
  assertObjectId(id, "workspace");
  await connectDB();
  const ws = await Workspace.findByIdAndUpdate(
    id,
    {
      $set: {
        isArchived: archived,
        archivedAt: archived ? new Date() : null,
      },
    },
    { returnDocument: "after" }
  ).lean();
  if (!ws) throw new NotFoundError("Workspace not found");
  return ws;
}

export async function deleteWorkspacePermanently(id: string) {
  assertObjectId(id, "workspace");
  await connectDB();

  return withTransaction(async (session) => {
    const ws = await Workspace.findById(id).session(session).lean();
    if (!ws) throw new NotFoundError("Workspace not found");

    const lists = await List.find({ workspaceId: id })
      .select("_id")
      .session(session)
      .lean();
    const listIds = lists.map((l) => l._id);

    const tasks = await Task.find({ workspaceId: id })
      .select("_id")
      .session(session)
      .lean();
    const taskIds = tasks.map((t) => t._id);

    const jobs = await ImportJob.find({ workspaceId: id })
      .select("_id")
      .session(session)
      .lean();
    const jobIds = jobs.map((j) => j._id);

    await Promise.all([
      ImportRow.deleteMany({ jobId: { $in: jobIds } }, { session }),
      ImportJob.deleteMany({ _id: { $in: jobIds } }, { session }),
      LearningRecord.deleteMany({ taskId: { $in: taskIds } }, { session }),
      TaskOccurrence.deleteMany({ taskId: { $in: taskIds } }, { session }),
      RecurrenceRule.deleteMany({ taskId: { $in: taskIds } }, { session }),
      Task.deleteMany({ workspaceId: id }, { session }),
      CustomField.deleteMany({ listId: { $in: listIds } }, { session }),
      ListView.deleteMany({ listId: { $in: listIds } }, { session }),
      Group.deleteMany({ listId: { $in: listIds } }, { session }),
      Status.deleteMany({ workspaceId: id }, { session }),
      List.deleteMany({ workspaceId: id }, { session }),
      Workspace.deleteOne({ _id: id }, { session }),
    ]);

    return { deleted: true, id };
  });
}

export async function listLists(options?: {
  workspaceId?: string;
  includeArchived?: boolean;
}) {
  await connectDB();
  const filter: Record<string, unknown> = options?.includeArchived
    ? {}
    : { isArchived: false };
  if (options?.workspaceId) {
    assertObjectId(options.workspaceId, "workspaceId");
    filter.workspaceId = options.workspaceId;
  }
  return List.find(filter).sort({ position: 1, createdAt: 1 }).lean();
}

export async function getListById(id: string) {
  assertObjectId(id, "list");
  await connectDB();
  const list = await List.findById(id).lean();
  if (!list) throw new NotFoundError("List not found");
  return list;
}

export async function createListWithDefaultView(input: {
  workspaceId: string;
  name: string;
  description?: string;
  defaultView?: "table" | "list" | "daily";
}) {
  assertObjectId(input.workspaceId, "workspaceId");
  await connectDB();
  const workspace = await Workspace.findOne({
    _id: input.workspaceId,
    isArchived: false,
  }).lean();
  if (!workspace) {
    throw new NotFoundError("Target workspace not found or archived");
  }

  const slug = await generateUniqueListSlug(input.workspaceId, input.name);
  const count = await List.countDocuments({ workspaceId: input.workspaceId });

  return withTransaction(async (session) => {
    const [list] = await List.create(
      [
        {
          workspaceId: input.workspaceId,
          name: input.name,
          slug,
          description: input.description ?? "",
          defaultView: input.defaultView ?? "table",
          position: count,
          isArchived: false,
        },
      ],
      { session }
    );

    await ListView.create(
      [
        {
          listId: list._id,
          name: "Đầy đủ",
          type: input.defaultView ?? "table",
          columns: DEFAULT_TABLE_COLUMNS,
          isDefault: true,
        },
      ],
      { session }
    );

    return list.toObject();
  });
}

export async function updateList(
  id: string,
  input: {
    name?: string;
    description?: string;
    defaultView?: "table" | "list" | "daily";
    position?: number;
  }
) {
  assertObjectId(id, "list");
  await connectDB();
  const list = await List.findByIdAndUpdate(
    id,
    { $set: input },
    { returnDocument: "after" }
  ).lean();
  if (!list) throw new NotFoundError("List not found");
  return list;
}

export async function setListArchived(id: string, archived: boolean) {
  assertObjectId(id, "list");
  await connectDB();
  const list = await List.findByIdAndUpdate(
    id,
    {
      $set: {
        isArchived: archived,
        archivedAt: archived ? new Date() : null,
      },
    },
    { returnDocument: "after" }
  ).lean();
  if (!list) throw new NotFoundError("List not found");
  return list;
}

export async function deleteListPermanently(id: string) {
  assertObjectId(id, "list");
  await connectDB();

  return withTransaction(async (session) => {
    const list = await List.findById(id).session(session).lean();
    if (!list) throw new NotFoundError("List not found");

    const tasks = await Task.find({ listId: id })
      .select("_id")
      .session(session)
      .lean();
    const taskIds = tasks.map((t) => t._id);

    const jobs = await ImportJob.find({ listId: id })
      .select("_id")
      .session(session)
      .lean();
    const jobIds = jobs.map((j) => j._id);

    await Promise.all([
      ImportRow.deleteMany({ jobId: { $in: jobIds } }, { session }),
      ImportJob.deleteMany({ _id: { $in: jobIds } }, { session }),
      LearningRecord.deleteMany({ taskId: { $in: taskIds } }, { session }),
      TaskOccurrence.deleteMany({ taskId: { $in: taskIds } }, { session }),
      RecurrenceRule.deleteMany({ taskId: { $in: taskIds } }, { session }),
      Task.deleteMany({ listId: id }, { session }),
      CustomField.deleteMany({ listId: id }, { session }),
      ListView.deleteMany({ listId: id }, { session }),
      Group.deleteMany({ listId: id }, { session }),
      List.deleteOne({ _id: id }, { session }),
    ]);

    return { deleted: true, id };
  });
}

export async function listGroups(listId: string, includeArchived = false) {
  assertObjectId(listId, "listId");
  await connectDB();
  const filter: Record<string, unknown> = { listId };
  if (!includeArchived) filter.isArchived = false;
  return Group.find(filter).sort({ position: 1, createdAt: 1 }).lean();
}

export async function createGroup(input: {
  workspaceId: string;
  listId: string;
  name: string;
  description?: string;
  color?: string;
}) {
  assertObjectId(input.workspaceId, "workspaceId");
  assertObjectId(input.listId, "listId");
  await connectDB();

  const list = await List.findById(input.listId).lean();
  if (!list) throw new NotFoundError("List not found");
  if (String(list.workspaceId) !== input.workspaceId) {
    throw new BadRequestError("List does not belong to the specified workspace");
  }

  const count = await Group.countDocuments({ listId: input.listId });
  const group = await Group.create({
    workspaceId: input.workspaceId,
    listId: input.listId,
    name: input.name,
    description: input.description ?? "",
    color: input.color ?? "#64748b",
    position: count,
    isArchived: false,
  });
  return group.toObject();
}

export async function updateGroup(
  id: string,
  input: {
    name?: string;
    description?: string;
    color?: string;
    position?: number;
  }
) {
  assertObjectId(id, "group");
  await connectDB();
  const group = await Group.findByIdAndUpdate(
    id,
    { $set: input },
    { returnDocument: "after" }
  ).lean();
  if (!group) throw new NotFoundError("Group not found");
  return group;
}

export async function setGroupArchived(id: string, archived: boolean) {
  assertObjectId(id, "group");
  await connectDB();

  return withTransaction(async (session) => {
    const group = await Group.findByIdAndUpdate(
      id,
      {
        $set: {
          isArchived: archived,
          archivedAt: archived ? new Date() : null,
        },
      },
      { returnDocument: "after", session }
    ).lean();
    if (!group) throw new NotFoundError("Group not found");

    if (archived) {
      await Task.updateMany(
        { groupId: group._id },
        { $set: { groupId: null } },
        { session }
      );
    }

    return group;
  });
}

export async function listStatuses(workspaceId: string) {
  assertObjectId(workspaceId, "workspaceId");
  await connectDB();
  return Status.find({ workspaceId, isArchived: false })
    .sort({ position: 1, createdAt: 1 })
    .lean();
}

export async function createStatus(input: {
  workspaceId: string;
  name: string;
  color?: string;
  category: "todo" | "in_progress" | "done" | "paused";
  isDefault?: boolean;
}) {
  assertObjectId(input.workspaceId, "workspaceId");
  await connectDB();

  const workspace = await Workspace.findById(input.workspaceId).lean();
  if (!workspace) throw new NotFoundError("Workspace not found");

  const slug = await generateUniqueStatusSlug(input.workspaceId, input.name);
  const count = await Status.countDocuments({
    workspaceId: input.workspaceId,
    isArchived: false,
  });

  return withTransaction(async (session) => {
    if (input.isDefault) {
      await Status.updateMany(
        { workspaceId: input.workspaceId, isDefault: true },
        { $set: { isDefault: false } },
        { session }
      );
    }

    const [status] = await Status.create(
      [
        {
          workspaceId: input.workspaceId,
          name: input.name,
          slug,
          color: input.color ?? "#64748b",
          category: input.category,
          isDefault: Boolean(input.isDefault),
          position: count,
          isArchived: false,
        },
      ],
      { session }
    );
    return status.toObject();
  });
}

export async function updateStatus(
  id: string,
  input: {
    name?: string;
    color?: string;
    category?: "todo" | "in_progress" | "done" | "paused";
    isDefault?: boolean;
    position?: number;
  }
) {
  assertObjectId(id, "status");
  await connectDB();

  return withTransaction(async (session) => {
    const existing = await Status.findById(id).session(session);
    if (!existing) throw new NotFoundError("Status not found");

    if (input.isDefault === true) {
      await Status.updateMany(
        {
          workspaceId: existing.workspaceId,
          _id: { $ne: existing._id },
          isDefault: true,
        },
        { $set: { isDefault: false } },
        { session }
      );
    }

    const updated = await Status.findByIdAndUpdate(
      id,
      { $set: input },
      { returnDocument: "after", session }
    ).lean();
    return updated;
  });
}

export async function deleteStatusSafely(
  id: string,
  reassignToStatusId?: string | null
) {
  assertObjectId(id, "status");
  if (reassignToStatusId) {
    assertObjectId(reassignToStatusId, "reassignToStatusId");
    if (reassignToStatusId === id) {
      throw new BadRequestError("Cannot reassign to the same status");
    }
  }
  await connectDB();

  return withTransaction(async (session) => {
    const target = await Status.findById(id).session(session);
    if (!target || target.isArchived) {
      throw new NotFoundError("Status not found");
    }

    const activeCount = await Status.countDocuments({
      workspaceId: target.workspaceId,
      isArchived: false,
    }).session(session);
    if (activeCount <= 1) {
      throw new ConflictError("Không thể xóa trạng thái cuối cùng của Workspace");
    }

    const referencingCount = await Task.countDocuments({
      statusId: target._id,
      isArchived: false,
    }).session(session);

    if (referencingCount > 0 && !reassignToStatusId) {
      throw new ConflictError(
        `Đang có ${referencingCount} task sử dụng trạng thái này. Hãy chọn trạng thái thay thế trước khi xóa.`,
        { referencingCount }
      );
    }

    if (reassignToStatusId) {
      const replacement = await Status.findById(reassignToStatusId).session(session);
      if (
        !replacement ||
        replacement.isArchived ||
        String(replacement.workspaceId) !== String(target.workspaceId)
      ) {
        throw new BadRequestError(
          "Trạng thái thay thế không hợp lệ hoặc không thuộc cùng Workspace"
        );
      }

      await Task.updateMany(
        { statusId: target._id },
        { $set: { statusId: replacement._id } },
        { session }
      );

      if (target.isDefault) {
        await Status.updateOne(
          { _id: replacement._id },
          { $set: { isDefault: true } },
          { session }
        );
      }
    } else if (target.isDefault) {
      const fallback = await Status.findOne({
        workspaceId: target.workspaceId,
        _id: { $ne: target._id },
        isArchived: false,
      })
        .sort({ position: 1 })
        .session(session);
      if (fallback) {
        await Status.updateOne(
          { _id: fallback._id },
          { $set: { isDefault: true } },
          { session }
        );
      }
    }

    await Status.updateOne(
      { _id: target._id },
      { $set: { isArchived: true, isDefault: false } },
      { session }
    );

    return { deleted: true, reassigned: referencingCount };
  });
}

export async function listMasteryLevels() {
  await connectDB();
  return MasteryLevel.find().sort({ level: 1 }).lean();
}
