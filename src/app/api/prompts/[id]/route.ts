import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guard";
import { handleRouteError } from "@/lib/services/errors";
import {
  deletePromptTemplate,
  updatePromptTemplate,
} from "@/lib/services/prompts";

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  domain: z.string().trim().max(60).optional(),
  description: z.string().max(1000).optional(),
  systemPrompt: z.string().max(20000).optional(),
  startSessionPrompt: z.string().max(20000).optional(),
  endSessionPrompt: z.string().max(20000).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = updateSchema.parse(await request.json());
    const prompt = await updatePromptTemplate(id, body);
    return NextResponse.json({ prompt });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const prompt = await deletePromptTemplate(id);
    return NextResponse.json({ prompt });
  } catch (err) {
    return handleRouteError(err);
  }
}
