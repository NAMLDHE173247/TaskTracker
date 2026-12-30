import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import {
  CustomField,
  Group,
  List,
  ListView,
  Status,
  Task,
  Workspace,
} from "@/lib/db/models";
import {
  MEDIA_ACCESS_LEVELS,
  MEDIA_CATALOG_ITEMS,
  MEDIA_COUNTRIES,
  MEDIA_GENRES,
  MEDIA_GROUPS,
  MEDIA_LIST,
  MEDIA_REGION_GROUPS,
  MEDIA_STATUSES,
  MEDIA_WORKSPACE,
  type AgeRating,
  type MediaStatusSlug,
} from "@/lib/db/media-catalog-data";
import { slugify } from "@/lib/domain/dates";

const AGE_COLORS: Record<AgeRating, string> = {
  "6+": "#34c759",
  "13+": "#007aff",
  "16+": "#ff9500",
  "18+": "#af52de",
};

const GENRE_COLORS = [
  "#007aff",
  "#af52de",
  "#ff9500",
  "#ff3b30",
  "#5856d6",
  "#34c759",
  "#64748b",
  "#06b6d4",
  "#f59e0b",
  "#ec4899",
  "#14b8a6",
  "#8b5cf6",
];

function makeOptions(labels: readonly string[], colors: string[]) {
  return labels.map((label, idx) => ({
    id: slugify(label),
    label,
    color: colors[idx % colors.length],
  }));
}

async function seedMediaCatalog(resetStatus: boolean) {
  await connectDB();

  // 1. Workspace (upsert by slug)
  const wsCount = await Workspace.countDocuments();
  let workspace = await Workspace.findOne({ slug: MEDIA_WORKSPACE.slug });
  if (!workspace) {
    workspace = await Workspace.create({
      name: MEDIA_WORKSPACE.name,
      slug: MEDIA_WORKSPACE.slug,
      description: MEDIA_WORKSPACE.description,
      icon: MEDIA_WORKSPACE.icon,
      color: MEDIA_WORKSPACE.color,
      position: wsCount,
      isArchived: false,
    });
  }

  // 2. Statuses (upsert by workspaceId + slug)
  const statusIdBySlug = new Map<MediaStatusSlug, mongoose.Types.ObjectId>();
  for (const st of MEDIA_STATUSES) {
    const doc = await Status.findOneAndUpdate(
      { workspaceId: workspace._id, slug: st.slug },
      {
        $setOnInsert: {
          workspaceId: workspace._id,
          name: st.name,
          slug: st.slug,
          color: st.color,
          category: st.category,
          isDefault: st.isDefault,
          position: st.position,
          isArchived: false,
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    statusIdBySlug.set(st.slug, doc._id as mongoose.Types.ObjectId);
  }

  // 3. List (upsert by workspaceId + slug)
  let list = await List.findOne({
    workspaceId: workspace._id,
    slug: MEDIA_LIST.slug,
  });
  if (!list) {
    list = await List.create({
      workspaceId: workspace._id,
      name: MEDIA_LIST.name,
      slug: MEDIA_LIST.slug,
      description: MEDIA_LIST.description,
      defaultView: MEDIA_LIST.defaultView,
      position: 0,
      isArchived: false,
    });
  }

  // 4. Groups (upsert by listId + name)
  const groupIdByAge = new Map<AgeRating, mongoose.Types.ObjectId>();
  for (const grp of MEDIA_GROUPS) {
    const doc = await Group.findOneAndUpdate(
      { listId: list._id, name: grp.name },
      {
        $setOnInsert: {
          workspaceId: workspace._id,
          listId: list._id,
          name: grp.name,
          description: grp.description,
          color: grp.color,
          position: grp.position,
          isArchived: false,
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    groupIdByAge.set(grp.ageRating, doc._id as mongoose.Types.ObjectId);
  }

  // 5. CustomFields (9 fields)
  const ageOptions = MEDIA_GROUPS.map((g) => ({
    id: g.ageRating,
    label: g.ageRating,
    color: AGE_COLORS[g.ageRating],
  }));
  const genreOptions = makeOptions(MEDIA_GENRES, GENRE_COLORS);
  const regionOptions = makeOptions(MEDIA_REGION_GROUPS, [
    "#ff9500",
    "#007aff",
    "#8e8e93",
  ]);
  const countryOptions = makeOptions(MEDIA_COUNTRIES, GENRE_COLORS);
  const accessOptions = makeOptions(MEDIA_ACCESS_LEVELS, [
    "#34c759",
    "#007aff",
    "#8b5cf6",
    "#8e8e93",
  ]);

  const fieldDefs = [
    { key: "age_rating", name: "Độ tuổi", type: "select" as const, options: ageOptions, position: 0 },
    { key: "genre", name: "Thể loại", type: "select" as const, options: genreOptions, position: 1 },
    { key: "region_group", name: "Đông / Tây", type: "select" as const, options: regionOptions, position: 2 },
    { key: "country", name: "Quốc gia", type: "select" as const, options: countryOptions, position: 3 },
    { key: "style", name: "Phong cách", type: "text" as const, options: [], position: 4 },
    { key: "access_level", name: "Mức độ tiếp cận", type: "select" as const, options: accessOptions, position: 5 },
    { key: "consumed_format", name: "Đã xem / nghe / đọc", type: "text" as const, options: [], position: 6 },
    { key: "original_format", name: "Dạng gốc", type: "text" as const, options: [], position: 7 },
    { key: "decision_reason", name: "Đánh giá / Lý do", type: "text" as const, options: [], position: 8 },
  ];

  for (const field of fieldDefs) {
    await CustomField.findOneAndUpdate(
      { listId: list._id, key: field.key },
      {
        $setOnInsert: {
          listId: list._id,
          key: field.key,
          name: field.name,
          type: field.type,
          options: field.options,
          position: field.position,
          isRequired: false,
          isArchived: false,
        },
      },
      { upsert: true, returnDocument: "after" }
    );
  }

  // 6. ListViews (Timeline default + Bảng)
  const mediaColumns = [
    { fieldKey: "title", visible: true, position: 0, width: 220 },
    { fieldKey: "status", visible: true, position: 1, width: 150 },
    { fieldKey: "cf:age_rating", visible: true, position: 2, width: 90 },
    { fieldKey: "cf:genre", visible: true, position: 3, width: 180 },
    { fieldKey: "cf:region_group", visible: true, position: 4, width: 90 },
    { fieldKey: "cf:country", visible: true, position: 5, width: 120 },
    { fieldKey: "cf:style", visible: true, position: 6, width: 200 },
    { fieldKey: "cf:access_level", visible: true, position: 7, width: 150 },
    { fieldKey: "cf:consumed_format", visible: true, position: 8, width: 180 },
    { fieldKey: "cf:original_format", visible: true, position: 9, width: 160 },
    { fieldKey: "cf:decision_reason", visible: true, position: 10, width: 220 },
    { fieldKey: "group", visible: false, position: 11, width: 160 },
    { fieldKey: "mastery", visible: false, position: 12, width: 140 },
    { fieldKey: "checklist", visible: false, position: 13, width: 100 },
    { fieldKey: "nextReviewDate", visible: false, position: 14, width: 130 },
    { fieldKey: "knowledge", visible: false, position: 15, width: 160 },
    { fieldKey: "practice", visible: false, position: 16, width: 160 },
    { fieldKey: "notes", visible: false, position: 17, width: 180 },
  ];

  await ListView.findOneAndUpdate(
    { listId: list._id, name: "Timeline" },
    {
      $setOnInsert: {
        listId: list._id,
        name: "Timeline",
        type: "timeline",
        columns: mediaColumns,
        isDefault: true,
        isArchived: false,
      },
    },
    { upsert: true }
  );

  await ListView.findOneAndUpdate(
    { listId: list._id, name: "Bảng" },
    {
      $setOnInsert: {
        listId: list._id,
        name: "Bảng",
        type: "table",
        columns: mediaColumns,
        isDefault: false,
        isArchived: false,
      },
    },
    { upsert: true }
  );

  // 7. Upsert 118 Tasks idempotently (by listId + title + taskType: "main")
  const genreIdMap = new Map(genreOptions.map((o) => [o.label, o.id]));
  const regionIdMap = new Map(regionOptions.map((o) => [o.label, o.id]));
  const countryIdMap = new Map(countryOptions.map((o) => [o.label, o.id]));
  const accessIdMap = new Map(accessOptions.map((o) => [o.label, o.id]));

  const bulkOps = MEDIA_CATALOG_ITEMS.map((item, idx) => {
    const statusId = statusIdBySlug.get(item.statusSlug)!;
    const groupId = groupIdByAge.get(item.ageRating)!;
    const customValues = {
      age_rating: item.ageRating,
      genre: genreIdMap.get(item.genre) ?? slugify(item.genre),
      region_group: regionIdMap.get(item.regionGroup) ?? slugify(item.regionGroup),
      country: countryIdMap.get(item.country) ?? slugify(item.country),
      style: item.style,
      access_level: accessIdMap.get(item.accessLevel) ?? slugify(item.accessLevel),
      consumed_format: item.consumedFormat,
      original_format: item.originalFormat,
      decision_reason: item.decisionReason,
    };

    const insertDoc = {
      workspaceId: workspace._id,
      listId: list._id,
      groupId,
      statusId,
      masteryLevel: 0,
      taskType: "main" as const,
      title: item.title,
      description: "",
      knowledge: "",
      practice: "",
      notes: item.excelNote,
      nextReviewDate: null,
      dueDate: null,
      startTime: null,
      endTime: null,
      position: idx,
      relatedTaskIds: [],
      checklistItems: [],
      customValues,
      isArchived: false,
      archivedAt: null,
    };

    return {
      updateOne: {
        filter: { listId: list._id, title: item.title, taskType: "main" as const },
        update: resetStatus
          ? {
              $setOnInsert: insertDoc,
              $set: {
                statusId,
                groupId,
                "customValues.age_rating": item.ageRating,
                "customValues.decision_reason": item.decisionReason,
              },
            }
          : { $setOnInsert: insertDoc },
        upsert: true,
      },
    };
  });

  const result = await Task.bulkWrite(bulkOps, { ordered: false });
  const totalInList = await Task.countDocuments({ listId: list._id, taskType: "main" });

  const byAge: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  for (const item of MEDIA_CATALOG_ITEMS) {
    byAge[item.ageRating] = (byAge[item.ageRating] ?? 0) + 1;
    byStatus[item.statusSlug] = (byStatus[item.statusSlug] ?? 0) + 1;
  }

  console.log("Media catalog seed complete:", {
    workspaceId: String(workspace._id),
    listId: String(list._id),
    datasetTotal: MEDIA_CATALOG_ITEMS.length,
    inserted: result.upsertedCount,
    matchedExisting: result.matchedCount,
    modified: result.modifiedCount,
    totalInList,
    byAge,
    byStatus,
    resetStatus,
  });
}

const resetStatus = process.argv.includes("--reset-status");
seedMediaCatalog(resetStatus)
  .catch((err) => {
    console.error("Failed to seed media catalog:", err);
    process.exit(1);
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
