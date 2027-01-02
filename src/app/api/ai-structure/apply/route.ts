import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { objectIdSchema } from "@/lib/domain/validation";
import {
  applyAiStructureUpdate,
  structurePayloadSchema,
} from "@/lib/services/ai-structure-update";
import { handleRouteError } from "@/lib/services/errors";

const reqSchema = z
  .object({
    listId: objectIdSchema,
    payload: structurePayloadSchema,
  })
  .strict();

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const body = reqSchema.parse(await request.json());
    const result = await applyAiStructureUpdate(body.listId, body.payload);
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
