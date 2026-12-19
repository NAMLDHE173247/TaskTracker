import { describe, it, expect, afterEach } from "vitest";
import { assertSeedAllowed } from "@/lib/db/seed";
import { Status, ListView } from "@/lib/db/models";

describe("Models and Seed Safety", () => {
  const originalEnv = process.env.NODE_ENV;
  const originalAllow = process.env.ALLOW_DEV_SEED;

  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
    process.env.ALLOW_DEV_SEED = originalAllow;
  });

  it("blocks seeding in production unless ALLOW_DEV_SEED=true", () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.ALLOW_DEV_SEED;
    expect(() => assertSeedAllowed()).toThrow(
      "Seeding is disabled in production"
    );

    process.env.ALLOW_DEV_SEED = "true";
    expect(() => assertSeedAllowed()).not.toThrow();
  });

  it("registers partial unique indexes for Status and ListView defaults", () => {
    const statusIndexes = Status.schema.indexes();
    const hasPartialDefaultStatus = statusIndexes.some(
      ([fields, opts]) =>
        fields.workspaceId === 1 &&
        opts?.unique === true &&
        opts?.partialFilterExpression?.isDefault === true
    );
    expect(hasPartialDefaultStatus).toBe(true);

    const viewIndexes = ListView.schema.indexes();
    const hasPartialDefaultView = viewIndexes.some(
      ([fields, opts]) =>
        fields.listId === 1 &&
        opts?.unique === true &&
        opts?.partialFilterExpression?.isDefault === true
    );
    expect(hasPartialDefaultView).toBe(true);
  });
});
