import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { objectIdSchema } from "@/lib/domain/validation";
import { handleRouteError } from "@/lib/services/errors";
import { commitImport } from "@/lib/services/import-export";

const commitSchema = z.object({
  jobId: objectIdSchema,
  duplicatePolicy: z.enum(["skip", "allow_duplicate"]).default("skip"),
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
    const body = commitSchema.parse(await request.json());
    const job = await commitImport(body);
    return NextResponse.json({ job });
  } catch (err) {
    return handleRouteError(err);
  }
}
