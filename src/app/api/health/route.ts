import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db/mongoose";

export async function GET() {
  try {
    const conn = await connectDB();
    await conn.connection.db?.admin().ping();
    return NextResponse.json({
      ok: true,
      db: conn.connection.name || "tasktracker",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Database connection failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
