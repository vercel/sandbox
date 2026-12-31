import { afterEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import {
  chmod,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readlink,
  rm,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { sandboxClient } from "../client";
import { cp } from "./cp";

vi.mock("../client", () => ({ sandboxClient: { get: vi.fn() } }));

type Sandbox = Awaited<ReturnType<typeof sandboxClient.get>>;
const tempDirectories: string[] = [];

afterEach(async () => {
  vi.mocked(sandboxClient.get).mockReset();
  await Promise.all(
    tempDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("cp recursive symlink uploads", () => {
  it("replaces a directory symlink instead of nesting the new link", async () => {
    const { local, remote } = await makeCopyTree();
    await mkdir(join(local, "releases", "v1"), { recursive: true });
    await mkdir(join(local, "releases", "v2"), { recursive: true });
    await writeFile(join(local, "releases", "v1", "version"), "one");
    await writeFile(join(local, "releases", "v2", "version"), "two");
    await symlink("releases/v1", join(local, "current"));

    await copy(local, remote);
    await unlink(join(local, "current"));
    await symlink("releases/v2", join(local, "current"));
    await copy(local, remote);

    await expect(
      lstat(join(remote, "releases", "v1", "v2")),
    ).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readlink(join(remote, "current"))).toBe("releases/v2");
    await expect(
      readFile(join(remote, "current", "version"), "utf8"),
    ).resolves.toBe("two");
  });

  it("replaces an existing symlink to a file on a repeat copy", async () => {
    const { local, remote } = await makeCopyTree();
    await writeFile(join(local, "first.txt"), "one");
    await writeFile(join(local, "second.txt"), "two");
    await symlink("first.txt", join(local, "current"));

    await copy(local, remote);
    await unlink(join(local, "current"));
    await symlink("second.txt", join(local, "current"));
    await expect(copy(local, remote)).resolves.toBeUndefined();

    expect(await readlink(join(remote, "current"))).toBe("second.txt");
  });

  it("replaces an existing destination for a single source symlink", async () => {
    const { local, remote } = await makeCopyTree();
    await writeFile(join(local, "first.txt"), "one");
    await writeFile(join(local, "second.txt"), "two");
    await symlink("first.txt", join(local, "current"));

    await copy(join(local, "current"), remote);
    await unlink(join(local, "current"));
    await symlink("second.txt", join(local, "current"));
    await expect(copy(join(local, "current"), remote)).resolves.toBeUndefined();

    expect(await readlink(remote)).toBe("second.txt");
  });
});

async function makeCopyTree() {
  const root = await mkdtemp(join(tmpdir(), "sandbox-cp-test-"));
  tempDirectories.push(root);
  const local = join(root, "local");
  const remote = join(root, "remote");
  await mkdir(local);

  const sandbox = {
    fs: {
      mkdir,
      lstat,
      unlink,
      chmod,
      symlink: async (target: string, path: string) => {
        execFileSync("ln", ["-s", target, path], { stdio: "ignore" });
      },
    },
    writeFiles: async (
      files: Array<{ path: string; localPath: string; mode?: number }>,
    ) => {
      for (const file of files) {
        await mkdir(dirname(file.path), { recursive: true });
        await copyFile(file.localPath, file.path);
        if (file.mode !== undefined) await chmod(file.path, file.mode);
      }
    },
  } as unknown as Sandbox;
  vi.mocked(sandboxClient.get).mockResolvedValue(sandbox);

  return { local, remote };
}

async function copy(source: string, destination: string) {
  return cp.handler({
    source: { type: "local", path: source },
    dest: { type: "remote", sandboxName: "test", path: destination },
    recursive: true,
    scope: { token: "token", team: "team", project: "project" },
  });
}
