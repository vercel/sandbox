import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  ENTRY_FORMAT,
  SCRIPTS,
  parseEntries,
  resolvePath,
} from "./filesystem.js";

function run(op: keyof typeof SCRIPTS, ...args: string[]) {
  const [path, ...extra] = args;
  const result = spawnSync(
    "sh",
    ["-c", SCRIPTS[op], "sh", path!, ENTRY_FORMAT, ...extra],
    { encoding: "utf8" },
  );
  return { exitCode: result.status, entries: parseEntries(result.stdout) };
}

describe("filesystem scripts with GNU find", () => {
  const root = mkdtempSync(join(tmpdir(), "e2b-fs-"));
  mkdirSync(join(root, "dir/nested"), { recursive: true });
  writeFileSync(join(root, "dir/file.txt"), "hello");
  writeFileSync(join(root, "dir/nested/deep.txt"), "deep");
  symlinkSync(join(root, "dir/nested"), join(root, "dir/link"));
  symlinkSync(join(root, "missing"), join(root, "dir/broken"));

  test("stat describes files, directories and symlinks", () => {
    const [file] = run("stat", join(root, "dir/file.txt")).entries;
    expect(file).toMatchObject({
      name: "file.txt",
      type: "FILE_TYPE_FILE",
      path: join(root, "dir/file.txt"),
      size: "5",
      isSymlink: false,
    });
    expect(file!.permissions).toMatch(/^-[rwx-]{9}$/);
    expect(file!.owner).not.toBe("");
    expect(Date.parse(file!.modifiedTime)).toBeGreaterThan(0);

    const [dir] = run("stat", join(root, "dir")).entries;
    expect(dir!.type).toBe("FILE_TYPE_DIRECTORY");
    expect(dir!.mode & 0x80000000).not.toBe(0);

    const [link] = run("stat", join(root, "dir/link")).entries;
    expect(link).toMatchObject({
      type: "FILE_TYPE_DIRECTORY",
      isSymlink: true,
      symlinkTarget: join(root, "dir/nested"),
    });

    const [broken] = run("stat", join(root, "dir/broken")).entries;
    expect(broken).toMatchObject({
      type: "FILE_TYPE_SYMLINK",
      isSymlink: true,
    });

    expect(run("stat", join(root, "nope")).exitCode).toBe(44);
  });

  test("list honors depth and rejects files", () => {
    const shallow = run("list", join(root, "dir"), "1").entries;
    expect(shallow.map((e) => e.name).sort()).toEqual([
      "broken",
      "file.txt",
      "link",
      "nested",
    ]);
    const deep = run("list", join(root, "dir"), "2").entries;
    expect(deep.map((e) => e.name)).toContain("deep.txt");
    expect(run("list", join(root, "dir/file.txt"), "1").exitCode).toBe(45);
    expect(run("list", join(root, "nope"), "1").exitCode).toBe(44);
  });

  test("mkdir, move and remove", () => {
    const created = run("mkdir", join(root, "made/a/b"));
    expect(created.entries[0]!.type).toBe("FILE_TYPE_DIRECTORY");
    expect(run("mkdir", join(root, "made/a/b")).exitCode).toBe(46);

    const moved = run(
      "move",
      join(root, "dir/file.txt"),
      join(root, "elsewhere/renamed.txt"),
    );
    expect(moved.entries[0]).toMatchObject({
      name: "renamed.txt",
      path: join(root, "elsewhere/renamed.txt"),
    });
    expect(run("move", join(root, "nope"), join(root, "x")).exitCode).toBe(44);

    expect(run("remove", join(root, "made")).exitCode).toBe(0);
    expect(run("stat", join(root, "made")).exitCode).toBe(44);
    expect(run("remove", join(root, "made")).exitCode).toBe(44);
  });

  test("paths with spaces and tabs", () => {
    const path = join(root, "odd name\twith tab.txt");
    writeFileSync(path, "x");
    const [entry] = run("stat", path).entries;
    expect(entry).toMatchObject({ path, name: "odd name\twith tab.txt" });
  });
});

describe("resolvePath", () => {
  test("resolves relative paths against the sandbox working directory", () => {
    expect(resolvePath("a/b.txt")).toBe("/vercel/sandbox/a/b.txt");
    expect(resolvePath("/tmp/../etc/x")).toBe("/etc/x");
  });
});
