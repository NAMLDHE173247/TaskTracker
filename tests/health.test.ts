import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("connectDB", () => {
  const originalUri = process.env.MONGODB_URI;

  beforeEach(() => {
    vi.resetModules();
    globalThis.__mongooseCache = undefined;
  });

  afterEach(() => {
    process.env.MONGODB_URI = originalUri;
  });

  it("throws a clear error when MONGODB_URI is missing", async () => {
    delete process.env.MONGODB_URI;
    const { connectDB } = await import("@/lib/db/mongoose");
    await expect(connectDB()).rejects.toThrow(
      "MONGODB_URI environment variable is not defined"
    );
  });
});
