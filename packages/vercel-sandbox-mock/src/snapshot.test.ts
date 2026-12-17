import { randomUUID } from "node:crypto";
import { describe, expect, test } from "vitest";
import { Sandbox } from "./sandbox";
import { Snapshot } from "./snapshot";
import { expectForkToPreserveSnapshotFileSystem } from "./test-scenarios";

describe("Snapshot (real SDK over mock fetch)", () => {
  test("snapshot is visible via instance and static lookups, then deletable", async () => {
    const name = `snap-${randomUUID().slice(0, 8)}`;
    const sandbox = await Sandbox.create({ name });
    await sandbox.fs.writeFile("/tmp/state.txt", "captured");
    const snapshot = await sandbox.snapshot();

    expect((await sandbox.listSnapshots()).snapshots.map((s) => s.id)).toContain(
      snapshot.snapshotId,
    );
    expect((await Snapshot.list({ name })).snapshots.map((s) => s.id)).toContain(
      snapshot.snapshotId,
    );

    const got = await Snapshot.get({ snapshotId: snapshot.snapshotId });
    expect(got.sourceSessionId).toBe(snapshot.sourceSessionId);

    await got.delete();
    expect((await sandbox.listSnapshots()).snapshots).toContainEqual(
      expect.objectContaining({ id: snapshot.snapshotId, status: "deleted" }),
    );
    await sandbox.delete();
  });

  test("snapshots expose the regions of the sandbox they were taken from", async () => {
    const sandbox = await Sandbox.create({
      name: `snap-region-${randomUUID().slice(0, 8)}`,
      region: "sfo1",
    });
    const snapshot = await sandbox.snapshot();

    const got = await Snapshot.get({ snapshotId: snapshot.snapshotId });
    expect(got.regions).toEqual(["sfo1"]);
    await sandbox.delete();
  });

  test("a sandbox created from a snapshot restores its filesystem", async () => {
    const sandbox = await Sandbox.create({ name: `snap-src-${randomUUID().slice(0, 8)}` });
    await sandbox.fs.writeFile("/tmp/seed.txt", "from-snapshot");
    const snapshot = await sandbox.snapshot();

    const restored = await Sandbox.create({
      name: `snap-dst-${randomUUID().slice(0, 8)}`,
      source: { type: "snapshot", snapshotId: snapshot.snapshotId },
    });
    expect(await restored.fs.readFile("/tmp/seed.txt", "utf8")).toBe("from-snapshot");
    await sandbox.delete();
    await restored.delete();
  });

  test("snapshot with stop: false leaves the session running and captures only prior writes", async () => {
    const sandbox = await Sandbox.create({
      name: `snap-live-${randomUUID().slice(0, 8)}`,
    });
    const sessionId = sandbox.currentSession().sessionId;
    await sandbox.fs.writeFile("/tmp/before.txt", "before");

    const snapshot = await sandbox.snapshot({ stop: false });

    expect(sandbox.status).toBe("running");
    expect(sandbox.currentSession().sessionId).toBe(sessionId);

    await sandbox.fs.writeFile("/tmp/after.txt", "after");
    expect(sandbox.currentSession().sessionId).toBe(sessionId);

    const restored = await Sandbox.create({
      name: `snap-live-dst-${randomUUID().slice(0, 8)}`,
      source: { type: "snapshot", snapshotId: snapshot.snapshotId },
    });
    expect(await restored.fs.readFile("/tmp/before.txt", "utf8")).toBe(
      "before",
    );
    expect(await restored.fs.exists("/tmp/after.txt")).toBe(false);

    await sandbox.delete();
    await restored.delete();
  });

  test("snapshot stops the session by default", async () => {
    const sandbox = await Sandbox.create({
      name: `snap-stop-${randomUUID().slice(0, 8)}`,
    });
    await sandbox.snapshot();

    expect(sandbox.status).toBe("stopped");
    await sandbox.delete();
  });

  test("fork preserves snapshot bytes, modes, symlinks, and isolation", async () => {
    await expectForkToPreserveSnapshotFileSystem(Sandbox);
  });
});
