import { connectDB, withTransaction } from "@/lib/db/mongoose";
import { CustomField, List, ListView } from "@/lib/db/models";
import type { CustomFieldOption, CustomFieldType } from "@/lib/domain/custom-fields";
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

async function generateUniqueFieldKey(
  listId: string,
  name: string
): Promise<string> {
  const base = slugify(name).replace(/-/g, "_") || "field";
  let candidate = base;
  let counter = 1;
  while (await CustomField.exists({ listId, key: candidate })) {
    counter++;
    candidate = `${base}_${counter}`;
  }
  return candidate;
}

export async function listCustomFields(listId: string) {
  assertObjectId(listId, "listId");
  await connectDB();
  return CustomField.find({ listId, isArchived: false })
    .sort({ position: 1, createdAt: 1 })
    .lean();
}

export async function createCustomField(input: {
  listId: string;
  name: string;
  type: CustomFieldType;
  options?: Array<{ id?: string; label: string; color?: string }>;
  isRequired?: boolean;
}) {
  assertObjectId(input.listId, "listId");
  await connectDB();

  const list = await List.findById(input.listId).lean();
  if (!list || list.isArchived) {
    throw new NotFoundError("List not found or archived");
  }

  const key = await generateUniqueFieldKey(input.listId, input.name);
  const count = await CustomField.countDocuments({
    listId: input.listId,
    isArchived: false,
  });

  const normalizedOptions: CustomFieldOption[] = (input.options ?? []).map(
    (opt, idx) => ({
      id: opt.id || slugify(opt.label) || `opt_${idx + 1}`,
      label: opt.label,
      color: opt.color || "#64748b",
    })
  );

  return withTransaction(async (session) => {
    const [field] = await CustomField.create(
      [
        {
          listId: input.listId,
          key,
          name: input.name,
          type: input.type,
          options: normalizedOptions,
          position: count,
          isRequired: Boolean(input.isRequired),
          isArchived: false,
        },
      ],
      { session }
    );

    // Append cf:<key> column to existing views of this list so it shows up automatically in default view
    const views = await ListView.find({
      listId: input.listId,
      isArchived: false,
    }).session(session);

    for (const view of views) {
      const colKey = `cf:${key}`;
      if (!view.columns.some((c) => c.fieldKey === colKey)) {
        view.columns.push({
          fieldKey: colKey,
          visible: view.isDefault,
          position: view.columns.length,
          width: 170,
        });
        await view.save({ session });
      }
    }

    return field.toObject();
  });
}

export async function updateCustomField(
  id: string,
  input: {
    name?: string;
    options?: CustomFieldOption[];
    position?: number;
    isRequired?: boolean;
  }
) {
  assertObjectId(id, "customField");
  await connectDB();
  const updated = await CustomField.findByIdAndUpdate(
    id,
    { $set: input },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Custom field not found");
  return updated;
}

export async function setCustomFieldArchived(id: string, archived: boolean) {
  assertObjectId(id, "customField");
  await connectDB();
  const updated = await CustomField.findByIdAndUpdate(
    id,
    { $set: { isArchived: archived } },
    { returnDocument: "after" }
  ).lean();
  if (!updated) throw new NotFoundError("Custom field not found");
  return updated;
}

export async function listListViews(listId: string) {
  assertObjectId(listId, "listId");
  await connectDB();
  return ListView.find({ listId, isArchived: false })
    .sort({ isDefault: -1, createdAt: 1 })
    .lean();
}

export async function createListView(input: {
  listId: string;
  name: string;
  type: "table" | "list" | "daily" | "timeline";
  columns: Array<{
    fieldKey: string;
    visible: boolean;
    position: number;
    width?: number;
  }>;
  isDefault?: boolean;
}) {
  assertObjectId(input.listId, "listId");
  await connectDB();

  const list = await List.findById(input.listId).lean();
  if (!list || list.isArchived) {
    throw new NotFoundError("List not found or archived");
  }

  return withTransaction(async (session) => {
    if (input.isDefault) {
      await ListView.updateMany(
        { listId: input.listId, isDefault: true },
        { $set: { isDefault: false } },
        { session }
      );
    }

    const [view] = await ListView.create(
      [
        {
          listId: input.listId,
          name: input.name,
          type: input.type,
          columns: input.columns.map((c, idx) => ({
            fieldKey: c.fieldKey,
            visible: c.visible,
            position: c.position ?? idx,
            width: c.width ?? 160,
          })),
          isDefault: Boolean(input.isDefault),
          isArchived: false,
        },
      ],
      { session }
    );
    return view.toObject();
  });
}

export async function updateListView(
  id: string,
  input: {
    name?: string;
    type?: "table" | "list" | "daily" | "timeline";
    columns?: Array<{
      fieldKey: string;
      visible: boolean;
      position: number;
      width?: number;
    }>;
    isDefault?: boolean;
  }
) {
  assertObjectId(id, "listView");
  await connectDB();

  return withTransaction(async (session) => {
    const existing = await ListView.findById(id).session(session);
    if (!existing) throw new NotFoundError("List view not found");

    if (input.isDefault === true) {
      await ListView.updateMany(
        { listId: existing.listId, _id: { $ne: existing._id }, isDefault: true },
        { $set: { isDefault: false } },
        { session }
      );
    }

    const updateSet: Record<string, unknown> = {};
    if (input.name !== undefined) updateSet.name = input.name;
    if (input.type !== undefined) updateSet.type = input.type;
    if (input.isDefault !== undefined) updateSet.isDefault = input.isDefault;
    if (input.columns !== undefined) {
      updateSet.columns = input.columns.map((c, idx) => ({
        fieldKey: c.fieldKey,
        visible: c.visible,
        position: c.position ?? idx,
        width: c.width ?? 160,
      }));
    }

    const updated = await ListView.findByIdAndUpdate(
      id,
      { $set: updateSet },
      { returnDocument: "after", session }
    ).lean();
    return updated;
  });
}

export async function archiveListView(id: string) {
  assertObjectId(id, "listView");
  await connectDB();

  const existing = await ListView.findById(id).lean();
  if (!existing) throw new NotFoundError("List view not found");

  const activeCount = await ListView.countDocuments({
    listId: existing.listId,
    isArchived: false,
  });
  if (activeCount <= 1) {
    throw new ConflictError("Không thể xóa View cuối cùng của List");
  }
  if (existing.isDefault) {
    throw new ConflictError(
      "Hãy đặt một View khác làm mặc định trước khi xóa View này"
    );
  }

  return ListView.findByIdAndUpdate(
    id,
    { $set: { isArchived: true } },
    { returnDocument: "after" }
  ).lean();
}
