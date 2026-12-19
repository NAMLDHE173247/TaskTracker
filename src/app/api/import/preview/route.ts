import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { objectIdSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { previewImport } from "@/lib/services/import-export";

const previewSchema = z.object({
  listId: objectIdSchema,
  sourceType: z.enum(["paste", "csv", "tsv"]).default("paste"),
  rawText: z.string().min(1),
  fileName: z.string().optional(),
  columnMapping: z
    .array(
      z.object({
        sourceHeader: z.string(),
        targetType: z.enum(["builtin", "custom_field", "ignore"]),
        targetKey: z.string(),
        newFieldType: z.string().optional(),
      })
    )
    .optional(),
});

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = previewSchema.parse(await request.json());
    const preview = await previewImport(body);
    return NextResponse.json(preview);
  } catch (err) {
    return handleRouteError(err);
  }
}
