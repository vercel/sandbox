import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as cmd from "cmd-ts";

const { mockGet, mockSnapshot } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockSnapshot: vi.fn(),
}));

vi.mock("../../src/client", () => ({
  sandboxClient: { get: mockGet },
}));

vi.mock("@vercel/oidc", () => ({
  getVercelOidcToken: vi.fn(),
  getVercelToken: vi.fn(),
}));

const scopeArgs = ["--scope=team", "--project=proj", "--silent"];

describe("snapshot command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VERCEL_AUTH_TOKEN = "tok";
    process.exitCode = undefined;
    mockSnapshot.mockResolvedValue({ snapshotId: "snap_123" });
    mockGet.mockResolvedValue({
      name: "my-sandbox",
      status: "running",
      snapshot: mockSnapshot,
    });
  });

  afterEach(() => {
    process.exitCode = undefined;
  });

  test("snapshots a running sandbox without stopping it by default", async () => {
    const { snapshot } = await import("../../src/commands/snapshot.ts");
    await cmd.run(snapshot, ["my-sandbox", ...scopeArgs]);

    expect(mockGet).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "my-sandbox",
        teamId: "team",
        projectId: "proj",
      }),
    );
    expect(mockSnapshot).toHaveBeenCalledWith({
      expiration: undefined,
      stop: false,
    });
    expect(process.exitCode).toBeUndefined();
  });

  test("stops the sandbox and forwards expiration when --stop and --expiration are passed", async () => {
    const { snapshot } = await import("../../src/commands/snapshot.ts");
    await cmd.run(snapshot, [
      "my-sandbox",
      "--stop",
      "--expiration=14d",
      ...scopeArgs,
    ]);

    expect(mockSnapshot).toHaveBeenCalledWith({
      expiration: 14 * 86_400_000,
      stop: true,
    });
  });

  test("refuses to snapshot a sandbox that is not running", async () => {
    mockGet.mockResolvedValue({
      name: "my-sandbox",
      status: "stopped",
      snapshot: mockSnapshot,
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { snapshot } = await import("../../src/commands/snapshot.ts");
      await cmd.run(snapshot, ["my-sandbox", ...scopeArgs]);

      expect(mockSnapshot).not.toHaveBeenCalled();
      expect(process.exitCode).toBe(1);
    } finally {
      error.mockRestore();
    }
  });
});
