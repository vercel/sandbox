import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as cmd from "cmd-ts";
import type { Sandbox } from "@vercel/sandbox";
import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { listLocalEntries } from "../../src/util/file-transfer";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../../src/client", () => ({
  sandboxClient: {
    get: mockGet,
    create: vi.fn(),
    fork: vi.fn(),
    list: vi.fn(),
  },
  snapshotClient: { get: vi.fn(), list: vi.fn(), tree: vi.fn() },
}));

vi.mock("node:tty", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:tty")>()),
  isatty: () => false,
}));

/** A fake sandbox whose filesystem lives under a local temp directory. */
function fakeSandbox(root: string) {
  const resolve = (p: string) => path.join(root, p);
  return {
    writeFiles: vi.fn(
      async (files: Parameters<Sandbox["writeFiles"]>[0]) => {
        for (const file of files) {
          await fs.mkdir(path.dirname(resolve(file.path)), { recursive: true });
          if ("localPath" in file) {
            await fs.copyFile(file.localPath, resolve(file.path));
          } else {
            await fs.writeFile(resolve(file.path), file.content);
          }
          if (file.mode !== undefined)
            await fs.chmod(resolve(file.path), file.mode);
        }
      },
    ),
    readFile: vi.fn(
      async ({ path: p }: { path: string }): Promise<Readable | null> =>
        (await fs.stat(resolve(p)).catch(() => null))?.isFile()
          ? createReadStream(resolve(p))
          : null,
    ),
    mkDir: async (p: string) => fs.mkdir(resolve(p), { recursive: true }),
    fs: {
      mkdir: async (p: string, opts?: { recursive?: boolean }) =>
        fs.mkdir(resolve(p), { recursive: opts?.recursive }),
      chmod: async (p: string, mode: number) => fs.chmod(resolve(p), mode),
      symlink: async (target: string, p: string) =>
        fs.symlink(target, resolve(p)),
    },
    runCommand: async (command: string, args: string[]) => {
      expect(command).toBe("find");
      const [target, flag, format] = args;
      expect([flag, format]).toEqual(["-printf", "%y\\0%P\\0%m\\0%l\\0"]);
      const root = resolve(target);
      const rootStat = await fs.lstat(root).catch(() => null);
      if (!rootStat) {
        return {
          exitCode: 1,
          stdout: async () => "",
          stderr: async () => `find: ${target}: No such file or directory`,
        };
      }
      const entries = rootStat.isDirectory()
        ? await listLocalEntries(root)
        : [];
      const metadata = [
        {
          type: rootStat.isFile()
            ? "file"
            : rootStat.isDirectory()
              ? "directory"
              : "symlink",
          rel: "",
          mode: rootStat.mode & 0o777,
          target: rootStat.isSymbolicLink() ? await fs.readlink(root) : "",
        },
        ...entries,
      ];
      const stdout = metadata
        .map((entry) => {
          const kind =
            entry.type === "file"
              ? "f"
              : entry.type === "directory"
                ? "d"
                : "l";
          const target = entry.type === "symlink" ? entry.target : "";
          return [kind, entry.rel, entry.mode.toString(8), target, ""].join(
            "\0",
          );
        })
        .join("");
      return {
        exitCode: 0,
        stdout: async () => stdout,
        stderr: async () => "",
      };
    },
  };
}

describe("file commands against a fake sandbox", () => {
  let tmp: string;
  let remoteRoot: string;
  let sandbox: ReturnType<typeof fakeSandbox>;

  beforeEach(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), "sandbox-files-"));
    remoteRoot = path.join(tmp, "remote");
    await fs.mkdir(remoteRoot);
    sandbox = fakeSandbox(remoteRoot);
    mockGet.mockResolvedValue(sandbox);
    process.env.VERCEL_AUTH_TOKEN = "tok";
    process.exitCode = undefined;
  });

  afterEach(async () => {
    process.exitCode = undefined;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await fs.rm(tmp, { recursive: true, force: true });
  });

  const scopeArgs = ["--scope=team", "--project=proj"];

  test("copy -r preserves empty directories, symlinks, and modes", async () => {
    const { cp } = await import("../../src/commands/cp");
    const local = path.join(tmp, "app");
    await fs.mkdir(path.join(local, "src", "lib"), { recursive: true });
    await fs.mkdir(path.join(local, "empty"));
    await fs.mkdir(path.join(local, "private"), { mode: 0o750 });
    await fs.writeFile(path.join(local, "package.json"), "{}");
    await fs.writeFile(path.join(local, "src", "lib", "a.ts"), "export {}");
    await fs.writeFile(path.join(local, "run.sh"), "#!/bin/sh", {
      mode: 0o755,
    });
    await fs.symlink(
      "../package.json",
      path.join(local, "src", "package-link"),
    );

    await cmd.run(cp, ["-r", local, "sbx:/vercel/sandbox/app", ...scopeArgs]);
    expect(process.exitCode).toBeUndefined();
    expect(sandbox.writeFiles).toHaveBeenCalledExactlyOnceWith(
      ["package.json", "run.sh", "src/lib/a.ts"].map((relativePath) =>
        expect.objectContaining({ localPath: path.join(local, relativePath) }),
      ),
    );
    expect(
      await fs.readFile(
        path.join(remoteRoot, "vercel/sandbox/app/src/lib/a.ts"),
        "utf8",
      ),
    ).toBe("export {}");
    expect(
      (await fs.stat(path.join(remoteRoot, "vercel/sandbox/app/run.sh"))).mode &
        0o777,
    ).toBe(0o755);
    expect(
      (await fs.stat(path.join(remoteRoot, "vercel/sandbox/app/private")))
        .mode & 0o777,
    ).toBe(0o750);
    expect(
      (
        await fs.stat(path.join(remoteRoot, "vercel/sandbox/app/empty"))
      ).isDirectory(),
    ).toBe(true);
    expect(
      await fs.readlink(
        path.join(remoteRoot, "vercel/sandbox/app/src/package-link"),
      ),
    ).toBe("../package.json");

    const back = path.join(tmp, "back");
    await cmd.run(cp, ["-r", "sbx:/vercel/sandbox/app", back, ...scopeArgs]);
    expect(process.exitCode).toBeUndefined();
    expect(
      await fs.readFile(path.join(back, "src", "lib", "a.ts"), "utf8"),
    ).toBe("export {}");
    expect(await fs.readFile(path.join(back, "package.json"), "utf8")).toBe(
      "{}",
    );
    expect((await fs.stat(path.join(back, "run.sh"))).mode & 0o777).toBe(0o755);
    expect((await fs.stat(path.join(back, "private"))).mode & 0o777).toBe(
      0o750,
    );
    expect((await fs.stat(path.join(back, "empty"))).isDirectory()).toBe(true);
    expect(await fs.readlink(path.join(back, "src", "package-link"))).toBe(
      "../package.json",
    );
  });

  test("copy without -r on a local directory fails with a hint", async () => {
    const { cp } = await import("../../src/commands/cp");
    const local = path.join(tmp, "dir");
    await fs.mkdir(local);
    await cmd.run(cp, [local, "sbx:/app", ...scopeArgs]);
    expect(process.exitCode).toBe(1);
    expect(sandbox.writeFiles).not.toHaveBeenCalled();
  });

  test("copy -r of a single remote file falls back to a file copy", async () => {
    const { cp } = await import("../../src/commands/cp");
    await fs.mkdir(path.join(remoteRoot, "app"));
    await fs.writeFile(path.join(remoteRoot, "app", "out.txt"), "result");
    const dest = path.join(tmp, "out.txt");
    await cmd.run(cp, ["-r", "sbx:/app/out.txt", dest, ...scopeArgs]);
    expect(await fs.readFile(dest, "utf8")).toBe("result");
  });

  test.each([false, true])(
    "cleans up an interrupted download (existing %s)",
    async (existing) => {
      const { cp } = await import("../../src/commands/cp");
      const dest = path.join(tmp, "out.txt");
      if (existing) await fs.writeFile(dest, "original");
      sandbox.readFile.mockResolvedValueOnce(
        Readable.from(
          (async function* () {
            yield Buffer.from("partial");
            if (existing)
              expect(await fs.readFile(dest, "utf8")).toBe("original");
            else expect((await fs.stat(dest)).isFile()).toBe(true);
            throw new Error("Connection closed");
          })(),
        ),
      );
      await expect(
        cmd.run(cp, ["sbx:/out.txt", dest, ...scopeArgs]),
      ).rejects.toThrow("Connection closed");
      if (existing) expect(await fs.readFile(dest, "utf8")).toBe("original");
      else
        await expect(fs.stat(dest)).rejects.toMatchObject({ code: "ENOENT" });
    },
  );

  test.skipIf(process.platform === "win32")(
    "a new download leaves a replacement destination in place",
    async () => {
      const { cp } = await import("../../src/commands/cp");
      const dest = path.join(tmp, "out.txt");
      sandbox.readFile.mockResolvedValueOnce(
        Readable.from(
          (async function* () {
            yield Buffer.from("download");
            await fs.rename(dest, path.join(tmp, "moved.txt"));
            await fs.writeFile(dest, "replacement");
          })(),
        ),
      );

      await expect(
        cmd.run(cp, ["sbx:/out.txt", dest, ...scopeArgs]),
      ).rejects.toThrow("Copy destination changed during download");
      expect(await fs.readFile(dest, "utf8")).toBe("replacement");
    },
  );

  test("reports a response error during stage setup", async () => {
    const { cp } = await import("../../src/commands/cp");
    const dest = path.join(tmp, "out.txt");
    await fs.writeFile(dest, "original");
    sandbox.readFile.mockImplementationOnce(async () => {
      const stream = new Readable({ read() {} });
      setImmediate(() => stream.destroy(new Error("Interrupted response")));
      return stream;
    });
    vi.spyOn(fs, "realpath").mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => setImmediate(resolve));
      return tmp;
    });
    await expect(
      cmd.run(cp, ["sbx:/out.txt", dest, ...scopeArgs]),
    ).rejects.toThrow("Interrupted response");
    expect(await fs.readFile(dest, "utf8")).toBe("original");
  });

  test.each([false, true])(
    "downloads with a missing temp directory (recursive %s)",
    async (recursive) => {
      const { cp } = await import("../../src/commands/cp");
      for (const variable of ["TMPDIR", "TEMP", "TMP"]) {
        vi.stubEnv(variable, path.join(tmp, "missing"));
      }
      await fs.writeFile(path.join(remoteRoot, "out.txt"), "result");
      const parent = recursive ? path.join(tmp, "missing-parent") : tmp;
      const dest = path.join(parent, "out.txt");
      const paths = ["sbx:/out.txt", dest, ...scopeArgs];
      const resolveStagingDirectory = vi.spyOn(fs, "realpath");
      await cmd.run(cp, recursive ? ["-r", ...paths] : paths);
      expect(await fs.readFile(dest, "utf8")).toBe("result");
      expect(resolveStagingDirectory).not.toHaveBeenCalled();
    },
  );

  test.skipIf(process.platform === "win32")(
    "retries on the other volume when staging runs out of space",
    async () => {
      const { cp } = await import("../../src/commands/cp");
      const fallback = path.join(tmp, "fallback");
      await fs.mkdir(fallback);
      for (const variable of ["TMPDIR", "TEMP", "TMP"]) {
        vi.stubEnv(variable, fallback);
      }
      await fs.writeFile(path.join(remoteRoot, "out.txt"), "result");
      sandbox.readFile.mockResolvedValueOnce(
        Readable.from(
          (async function* () {
            yield Buffer.from("partial");
            throw Object.assign(new Error("Out of space"), { code: "ENOSPC" });
          })(),
        ),
      );
      const dest = path.join(tmp, "out.txt");
      await fs.writeFile(dest, "original");
      await cmd.run(cp, ["sbx:/out.txt", dest, ...scopeArgs]);
      expect(await fs.readFile(dest, "utf8")).toBe("result");
      expect(await fs.readdir(fallback)).toEqual([]);
    },
  );

  test.skipIf(process.platform === "win32")(
    "cancels the first download when the staging path is too long",
    async () => {
      const { cp } = await import("../../src/commands/cp");
      const stream = Readable.from([Buffer.from("first download")]);
      sandbox.readFile.mockResolvedValueOnce(stream);
      await fs.writeFile(path.join(remoteRoot, "out.txt"), "result");
      vi.spyOn(fs, "realpath").mockRejectedValueOnce(
        Object.assign(new Error("Path too long"), { code: "ENAMETOOLONG" }),
      );
      const dest = path.join(tmp, "out.txt");
      await fs.writeFile(dest, "original");
      await cmd.run(cp, ["sbx:/out.txt", dest, ...scopeArgs]);
      expect(stream.destroyed).toBe(true);
      expect(await fs.readFile(dest, "utf8")).toBe("result");
    },
  );

  test("a vanished recursive source leaves its destination parent uncreated", async () => {
    const { cp } = await import("../../src/commands/cp");
    await fs.writeFile(path.join(remoteRoot, "out.txt"), "result");
    sandbox.readFile.mockResolvedValueOnce(null);
    const parent = path.join(tmp, "missing-parent");
    await expect(
      cmd.run(cp, [
        "-r",
        "sbx:/out.txt",
        path.join(parent, "out.txt"),
        ...scopeArgs,
      ]),
    ).rejects.toThrow("File disappeared while copying");
    await expect(fs.stat(parent)).rejects.toMatchObject({ code: "ENOENT" });
  });

  test("overwriting a shorter file preserves its hard links", async () => {
    const { cp } = await import("../../src/commands/cp");
    const destination = path.join(tmp, "out.txt");
    const hardLink = path.join(tmp, "link.txt");
    await fs.writeFile(destination, "original contents", { mode: 0o600 });
    await fs.link(destination, hardLink);
    await fs.writeFile(path.join(remoteRoot, "out.txt"), "new");

    await cmd.run(cp, ["sbx:/out.txt", destination, ...scopeArgs]);
    expect(await fs.readFile(hardLink, "utf8")).toBe("new");
    if (process.platform !== "win32") {
      expect((await fs.stat(destination)).mode & 0o777).toBe(0o600);
    }
  });

  test("copy -r preserves the mode of a single local file", async () => {
    const { cp } = await import("../../src/commands/cp");
    const local = path.join(tmp, "run.sh");
    await fs.writeFile(local, "#!/bin/sh\necho hi\n", { mode: 0o755 });

    await cmd.run(cp, ["-r", local, "sbx:/bin/run.sh", ...scopeArgs]);

    expect(
      (await fs.stat(path.join(remoteRoot, "bin/run.sh"))).mode & 0o777,
    ).toBe(0o755);
  });

  test.skipIf(process.platform === "win32")("copy accepts a special file through a symlink", async () => {
    const { cp } = await import("../../src/commands/cp");
    const source = path.join(tmp, "empty");
    await fs.symlink("/dev/null", source);

    await cmd.run(cp, [source, "sbx:/empty", ...scopeArgs]);

    expect(sandbox.writeFiles).toHaveBeenCalledWith([
      { path: "/empty", content: Buffer.alloc(0) },
    ]);
  });

  test("copy -r rejects symlinked local destination directories", async () => {
    const { cp } = await import("../../src/commands/cp");
    await fs.mkdir(path.join(remoteRoot, "app", "sub"), { recursive: true });
    await fs.writeFile(
      path.join(remoteRoot, "app", "sub", "payload.txt"),
      "remote payload",
    );
    const dest = path.join(tmp, "back");
    const outside = path.join(tmp, "outside");
    await fs.mkdir(dest);
    await fs.mkdir(outside);
    await fs.symlink(outside, path.join(dest, "sub"));

    await expect(
      cmd.run(cp, ["-r", "sbx:/app", dest, ...scopeArgs]),
    ).rejects.toThrow(/symbolic link/);
    await expect(
      fs.readFile(path.join(outside, "payload.txt")),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  test("read prints the raw file to stdout", async () => {
    const { read } = await import("../../src/commands/read");
    await fs.writeFile(path.join(remoteRoot, "hello.txt"), "hello\nworld\n");
    const chunks: Buffer[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation(
      (chunk: any, ...rest: any[]) => {
        chunks.push(Buffer.from(chunk));
        const cb = rest.find((r) => typeof r === "function");
        cb?.();
        return true;
      },
    );
    await cmd.run(read, ["sbx", "/hello.txt", ...scopeArgs]);
    expect(Buffer.concat(chunks).toString()).toBe("hello\nworld\n");
  });

  test("read of a missing file exits non-zero", async () => {
    const { read } = await import("../../src/commands/read");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await cmd.run(read, ["sbx", "/nope.txt", ...scopeArgs]);
    expect(process.exitCode).toBe(1);
  });

  test("write stores stdin with the requested mode", async () => {
    const { write } = await import("../../src/commands/write");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const stdin = Readable.from([Buffer.from("#!/bin/sh\necho hi\n")]);
    vi.spyOn(process, "stdin", "get").mockReturnValue(stdin as any);
    await cmd.run(write, [
      "sbx",
      "/bin/hi.sh",
      "--mode",
      "755",
      ...scopeArgs,
    ]);
    expect(
      await fs.readFile(path.join(remoteRoot, "bin", "hi.sh"), "utf8"),
    ).toBe("#!/bin/sh\necho hi\n");
    expect(
      (await fs.stat(path.join(remoteRoot, "bin", "hi.sh"))).mode & 0o777,
    ).toBe(0o755);
  });
});
