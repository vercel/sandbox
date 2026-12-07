import { commandMetadata } from "../command-metadata";
import { sandboxClient } from "../client";
import * as cmd from "cmd-ts";
import { sandboxName } from "../args/sandbox-name";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs, { type FileHandle } from "node:fs/promises";
import {
  constants as fsConstants,
  createWriteStream,
  fstatSync,
  lstatSync,
  rmdirSync,
  rmSync,
  unlinkSync,
  write,
  writev,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import path from "node:path";
import { scope } from "../args/scope";
import ora from "ora";
import chalk from "chalk";
import { onExit } from "signal-exit";
import {
  batchBySize,
  listLocalEntries,
  mapWithConcurrency,
  parseFindEntries,
} from "../util/file-transfer";

/** Upload batches of at most this many bytes per request. */
const UPLOAD_BATCH_BYTES = 32 * 1024 * 1024;
/** Download at most this many files at once. */
const DOWNLOAD_CONCURRENCY = 8;
const DESCRIPTOR_PATH = /^\/dev\/(?:fd\/|std(?:in|out|err)$)/;

export const args = {} as const;

export const parseLocalOrRemotePath = async (input: string) => {
  const parts = input.split(":");
  if (parts.length === 2) {
    const [id, path] = parts;
    if (!id || !path) {
      throw new Error(
        [
          `Invalid copy path format: "${input}".`,
          `${chalk.bold("hint:")} Expected format: SANDBOX_NAME:PATH (e.g., my-sandbox:/home/user/file.txt).`,
          "╰▶ Local paths should not contain colons.",
        ].join("\n"),
      );
    }
    return {
      type: "remote",
      sandboxName: await sandboxName.from(id),
      path,
    } as const;
  }

  return { type: "local", path: input } as const;
};

type CopyPath = Awaited<ReturnType<typeof parseLocalOrRemotePath>>;
type RemotePath = Extract<CopyPath, { type: "remote" }>;

const localOrRemote = cmd.extendType(cmd.string, {
  from: parseLocalOrRemotePath,
});

export const cp = cmd.command({
  ...commandMetadata.copy,
  args: {
    source: cmd.positional({
      displayName: `src`,
      description: `The source file to copy from local file system, or a sandbox_name:path from a remote sandbox`,
      type: localOrRemote,
    }),
    dest: cmd.positional({
      displayName: `dst`,
      description: `The destination file to copy to local file system, or a sandbox_name:path to a remote sandbox`,
      type: localOrRemote,
    }),
    recursive: cmd.flag({
      long: "recursive",
      short: "r",
      description:
        "Copy a directory and everything in it. The contents of src end up inside dst.",
    }),
    scope,
  },
  async handler({ scope, source, dest, recursive }) {
    if (source.type === "remote" && dest.type === "remote") {
      throw new Error(
        [
          `Copying between two sandbox paths is not supported.`,
          `${chalk.bold("hint:")} Copy to your machine first, then copy into the other sandbox.`,
        ].join("\n"),
      );
    }

    const getSandbox = (name: string) =>
      sandboxClient.get({
        name,
        teamId: scope.team,
        token: scope.token,
        projectId: scope.project,
      });

    const localSourceStat =
      source.type === "local"
        ? await fs.lstat(source.path).catch(() => null)
        : null;
    if (source.type === "local") {
      const stat = localSourceStat;
      if (stat?.isDirectory()) {
        if (!recursive) {
          process.exitCode = 1;
          ora().fail(
            [
              `${source.path} is a directory.`,
              `${chalk.bold("hint:")} Pass --recursive (-r) to copy a directory.`,
            ].join("\n"),
          );
          return;
        }
        if (dest.type !== "remote") {
          throw new Error("Copying between two local paths is not supported.");
        }
        await uploadDirectory(
          source.path,
          dest,
          await getSandbox(dest.sandboxName),
        );
        return;
      } else if (recursive && stat?.isSymbolicLink()) {
        if (dest.type !== "remote") {
          throw new Error("Copying between two local paths is not supported.");
        }
        await uploadSymlink(
          source.path,
          dest,
          await getSandbox(dest.sandboxName),
        );
        return;
      }
    } else if (recursive && dest.type === "local") {
      const sandbox = await getSandbox(source.sandboxName);
      await downloadRecursive(source, dest.path, sandbox);
      return;
    }

    const spinner = ora({
      text: `Reading source file (${source.path})...`,
    }).start();
    if (source.type === "local" && dest.type === "remote") {
      try {
        await fs.access(source.path, fsConstants.R_OK);
        const sourceStat = localSourceStat?.isFile()
          ? localSourceStat
          : await fs.stat(source.path);
        const canStream =
          sourceStat.isFile() &&
          !DESCRIPTOR_PATH.test(path.resolve(source.path)) &&
          !(localSourceStat?.isSymbolicLink() &&
            DESCRIPTOR_PATH.test(await fs.realpath(source.path)));
        const input = canStream
          ? { localPath: source.path }
          : { content: await fs.readFile(source.path) };
        spinner.text = `Writing to destination file (${dest.path})...`;
        const sandbox = await getSandbox(dest.sandboxName);
        await sandbox.writeFiles([
          {
            path: dest.path,
            ...input,
            mode: recursive && localSourceStat?.isFile()
              ? localSourceStat.mode & 0o777
              : undefined,
          },
        ]);
      } catch (error) {
        const fileError = error as NodeJS.ErrnoException;
        if (fileError.code !== "ENOENT" || fileError.path !== source.path) {
          throw error;
        }
        process.exitCode = 1;
        spinner.fail(`Source file (${source.path}) not found.`);
        return;
      }
      spinner.succeed(`Copied ${source.path} to ${dest.path} successfully!`);
      return;
    }
    let sourceFile: Buffer<ArrayBufferLike> | null = null;

    if (source.type === "local") {
      sourceFile = await fs.readFile(source.path).catch((err) => {
        if (err.code === "ENOENT") {
          return null;
        }
        throw err;
      });
    } else {
      const sandbox = await getSandbox(source.sandboxName);
      if (await downloadLocalFile(sandbox, source.path, dest.path)) {
        spinner.succeed(`Copied ${source.path} to ${dest.path} successfully!`);
        return;
      }
    }

    if (!sourceFile) {
      process.exitCode = 1;
      if (source.type === "remote") {
        const dir = path.dirname(source.path);
        spinner.fail(
          [
            `File not found: ${source.path} in sandbox ${source.sandboxName}.`,
            `${chalk.bold("hint:")} Verify the file path exists using \`sandbox exec ${source.sandboxName} ls ${dir}\`.`,
            `╰▶ To copy a directory, pass --recursive (-r).`,
          ].join("\n"),
        );
      } else {
        spinner.fail(`Source file (${source.path}) not found.`);
      }
      return;
    }

    spinner.text = `Writing to destination file (${dest.path})...`;
    await fs.writeFile(dest.path, sourceFile);
    spinner.succeed(`Copied ${source.path} to ${dest.path} successfully!`);
  },
});

type SandboxHandle = Awaited<ReturnType<typeof sandboxClient.get>>;

async function uploadDirectory(
  localDir: string,
  dest: RemotePath,
  sandbox: SandboxHandle,
) {
  const spinner = ora({ text: `Scanning ${localDir}...` }).start();
  const root = await fs.lstat(localDir);
  const entries = await listLocalEntries(localDir);
  const directories = entries.filter((entry) => entry.type === "directory");
  const symlinks = entries.filter((entry) => entry.type === "symlink");
  const files = entries.filter((entry) => entry.type === "file");

  await sandbox.fs.mkdir(dest.path, { recursive: true });
  for (const directory of directories) {
    await sandbox.fs.mkdir(path.posix.join(dest.path, directory.rel), {
      recursive: true,
    });
  }

  let done = 0;
  for (const batch of batchBySize(files, UPLOAD_BATCH_BYTES)) {
    spinner.text = `Uploading ${done}/${entries.length} entries to ${dest.sandboxName}:${dest.path}...`;
    await sandbox.writeFiles(
      batch.map((file) => ({
        path: path.posix.join(dest.path, file.rel),
        localPath: file.abs,
        mode: file.mode,
      })),
    );
    done += batch.length;
  }

  for (const symlink of symlinks) {
    await sandbox.fs.symlink(
      symlink.target,
      path.posix.join(dest.path, symlink.rel),
    );
    done += 1;
  }

  // Apply directory modes after writing children so restrictive source modes
  // do not prevent the transfer itself.
  for (const directory of [...directories].sort(
    (a, b) => b.rel.split("/").length - a.rel.split("/").length,
  )) {
    await sandbox.fs.chmod(
      path.posix.join(dest.path, directory.rel),
      directory.mode,
    );
  }
  await sandbox.fs.chmod(dest.path, root.mode & 0o777);

  spinner.succeed(
    `Copied ${entries.length} entries from ${localDir} to ${dest.sandboxName}:${dest.path}`,
  );
}

async function uploadSymlink(
  localPath: string,
  dest: RemotePath,
  sandbox: SandboxHandle,
) {
  const target = await fs.readlink(localPath);
  await sandbox.fs.mkdir(path.posix.dirname(dest.path), { recursive: true });
  await sandbox.fs.symlink(target, dest.path);
  ora().succeed(`Copied ${localPath} to ${dest.sandboxName}:${dest.path}`);
}

/** Download a remote file tree without dereferencing symbolic links. */
async function downloadRecursive(
  source: RemotePath,
  localDir: string,
  sandbox: SandboxHandle,
): Promise<void> {
  const spinner = ora({
    text: `Scanning ${source.sandboxName}:${source.path}...`,
  }).start();
  const result = await sandbox.runCommand("find", [
    source.path,
    "-printf",
    "%y\\0%P\\0%m\\0%l\\0",
  ]);
  if (result.exitCode !== 0) {
    process.exitCode = 1;
    spinner.fail(
      [
        `Could not list ${source.path} in sandbox ${source.sandboxName}.`,
        (await result.stderr()).trim(),
      ]
        .filter(Boolean)
        .join("\n"),
    );
    return;
  }

  const entries = parseFindEntries(await result.stdout());
  const root = entries.find((entry) => entry.rel === "");
  if (!root) {
    process.exitCode = 1;
    spinner.fail(
      `Could not inspect ${source.path} in sandbox ${source.sandboxName}.`,
    );
    return;
  }

  if (root.type === "file") {
    const copied = await downloadLocalFile(sandbox, source.path, localDir, {
      mode: root.mode,
      prepareParent: () => fs.mkdir(path.dirname(localDir), { recursive: true }),
    });
    if (!copied)
      throw new Error(`File disappeared while copying: ${source.path}`);
    spinner.succeed(`Copied ${source.path} to ${localDir}`);
    return;
  }
  if (root.type === "symlink") {
    await fs.mkdir(path.dirname(localDir), { recursive: true });
    await fs.symlink(root.target, localDir);
    spinner.succeed(`Copied ${source.path} to ${localDir}`);
    return;
  }

  const children = entries.filter((entry) => entry.rel !== "");
  const directories = children.filter((entry) => entry.type === "directory");
  const symlinks = children.filter((entry) => entry.type === "symlink");
  const files = children.filter((entry) => entry.type === "file");
  await ensureLocalDirectory(localDir, "");
  for (const directory of [...directories].sort(
    (a, b) => a.rel.split("/").length - b.rel.split("/").length,
  )) {
    await ensureLocalDirectory(localDir, directory.rel);
  }
  for (const symlink of symlinks) {
    const target = localTarget(localDir, symlink.rel);
    await ensureLocalDirectory(localDir, parentRel(symlink.rel));
    await fs.symlink(symlink.target, target);
  }

  let done = 0;
  await mapWithConcurrency(files, DOWNLOAD_CONCURRENCY, async (file) => {
    const remotePath = path.posix.join(source.path, file.rel);
    const target = localTarget(localDir, file.rel);
    const copied = await downloadLocalFile(sandbox, remotePath, target, {
      mode: file.mode,
      prepareParent: () => ensureLocalDirectory(localDir, parentRel(file.rel)),
    });
    if (!copied)
      throw new Error(
        `File disappeared while copying: ${source.path}/${file.rel}`,
      );
    done += 1;
    spinner.text = `Downloading ${done}/${files.length} files...`;
  });

  for (const directory of [...directories].sort(
    (a, b) => b.rel.split("/").length - a.rel.split("/").length,
  )) {
    await chmodLocalDirectory(localDir, directory.rel, directory.mode);
  }
  await chmodLocalDirectory(localDir, "", root.mode);

  spinner.succeed(
    `Copied ${children.length} entries from ${source.sandboxName}:${source.path} to ${localDir}`,
  );
}

function localTarget(root: string, rel: string): string {
  const resolvedRoot = path.resolve(root);
  const target = path.resolve(root, ...rel.split("/"));
  if (
    target !== resolvedRoot &&
    !target.startsWith(`${resolvedRoot}${path.sep}`)
  ) {
    throw new Error(`Invalid relative path returned by sandbox: ${rel}`);
  }
  return target;
}

function parentRel(rel: string): string {
  const parts = rel.split("/");
  parts.pop();
  return parts.join("/");
}

/** Create a destination directory while rejecting symlinks below the copy root. */
async function ensureLocalDirectory(
  root: string,
  rel: string,
): Promise<string> {
  const resolvedRoot = path.resolve(root);
  const target = localTarget(root, rel);
  await fs.mkdir(path.dirname(resolvedRoot), { recursive: true });
  const relative = path.relative(resolvedRoot, target);
  const parts = relative === "" ? [] : relative.split(path.sep);
  let current = resolvedRoot;
  for (let index = -1; index < parts.length; index += 1) {
    if (index >= 0) current = path.join(current, parts[index]!);
    const stat = await fs.lstat(current).catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (stat?.isSymbolicLink()) {
      throw new Error(`Refusing to copy through symbolic link: ${current}`);
    }
    if (stat && !stat.isDirectory()) {
      throw new Error(`Copy destination is not a directory: ${current}`);
    }
    if (!stat) {
      await fs.mkdir(current).catch(async (error) => {
        if (error.code !== "EEXIST") throw error;
        const racedStat = await fs.lstat(current);
        if (racedStat.isSymbolicLink()) {
          throw new Error(`Refusing to copy through symbolic link: ${current}`);
        }
        if (!racedStat.isDirectory()) throw error;
      });
    }
  }
  return target;
}

async function downloadLocalFile(
  sandbox: SandboxHandle,
  source: string,
  target: string,
  recursive?: { mode: number; prepareParent: () => Promise<unknown> },
): Promise<boolean> {
  const mode = recursive?.mode ?? 0o666;
  const targetDirectory = path.dirname(target);
  const temporaryVolume =
    process.platform === "win32"
      ? path.join(
          process.env.LOCALAPPDATA ?? path.join(homedir(), "AppData", "Local"),
          "Temp",
        )
      : tmpdir();
  const attemptedDirectories = new Set<string>();
  let alternateDirectory = targetDirectory;
  let mayRetryStaging = false;
  let newTarget: boolean | undefined;

  async function download(retryDirectory?: string) {
    const controller = new AbortController();
    const remote = await sandbox.readFile(
      { path: source },
      { signal: controller.signal },
    );
    if (!remote) return false;
    const content = remote;

    let sourceError: unknown;
    const recordError = (error: unknown) => {
      sourceError ??= error;
    };
    content.on("error", recordError);
    content.once("close", () => content.removeListener("error", recordError));
    let transferred = false;
    using downloadCleanup = {
      [Symbol.dispose]() {
        if (!transferred) {
          if (content instanceof Readable) content.destroy();
          controller.abort();
        }
      },
    };

    try {
      await recursive?.prepareParent();
      newTarget ??= !(await fs.lstat(target).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      }));
      const publish =
        !retryDirectory &&
        newTarget &&
        (process.platform === "linux" || process.platform === "darwin");
      const directory =
        retryDirectory ?? (publish ? targetDirectory : temporaryVolume);
      if (publish) alternateDirectory = temporaryVolume;
      attemptedDirectories.add(path.resolve(directory));
      mayRetryStaging = true;
      const stagingParent = await fs.realpath(directory);
      const parent = publish
        ? await fs.stat(stagingParent, { bigint: true })
        : undefined;
      let scratch = publish
        ? await fs.mkdtemp(path.join(stagingParent, ".cp-"))
        : undefined;
      const scratchIdentity = scratch
        ? lstatSync(scratch, { bigint: true })
        : undefined;
      let temporaryPath = scratch
        ? path.join(scratch, "f")
        : path.join(
            stagingParent,
            ".cp-" + randomBytes(6).toString("base64url"),
          );
      const discardDirectory = () => {
        if (
          scratch &&
          scratchIdentity &&
          isSameFile(scratch, scratchIdentity)
        ) {
          try {
            rmdirSync(scratch);
          } catch (error) {
            if (
              !["ENOENT", "ENOTEMPTY"].includes(
                (error as NodeJS.ErrnoException).code ?? "",
              )
            )
              throw error;
          }
        }
      };
      if (
        scratch &&
        scratchIdentity &&
        (scratchIdentity.mode & 0o700n) !== 0o700n
      ) {
        try {
          if (scratchIdentity.mode & 0o2000n) throw privateStageError();
          await fs.chmod(scratch, 0o700);
        } catch (error) {
          discardDirectory();
          throw error;
        }
      }
      await using stage = await fs
        .open(temporaryPath, "wx+", publish ? mode : 0o600)
        .catch((error) => {
          discardDirectory();
          throw error;
        });
      const identity = fstatSync(stage.fd, { bigint: true });
      const discard = () => {
        if (isSameFile(temporaryPath, identity)) rmSync(temporaryPath);
        discardDirectory();
      };
      return await withDownloadCleanup(stage, discard, async () => {
        if (process.platform === "darwin") {
          const inspected = scratch
            ? [stagingParent, scratch]
            : [temporaryPath];
          const { stdout } = await runFile("/bin/ls", ["-ldeb", ...inspected]);
          if (/^[ \t]*\d+: /m.test(stdout)) throw privateStageError();
        } else if (process.platform === "win32") {
          await checkWindowsStage(temporaryPath);
        }
        if (scratch && scratchIdentity) {
          if (
            (scratchIdentity.mode & 0o077n) !== 0n ||
            !isSameFile(scratch, scratchIdentity)
          ) {
            throw privateStageError();
          }
        } else if (
          process.platform !== "win32" &&
          (identity.mode & 0o077n) !== 0n
        ) {
          throw privateStageError();
        }
        if (!isSameFile(temporaryPath, identity)) throw privateStageError();
        if (!publish) unlinkSync(temporaryPath);
        if (sourceError) throw sourceError;
        await pipeline(
          content,
          createWriteStream(temporaryPath, {
            fd: stage.fd,
            autoClose: false,
            // The stage owns the descriptor, including on pipeline errors.
            fs: { write, writev, close: (_, callback) => callback(null) },
          }),
        );
        transferred = true;
        mayRetryStaging = false;

        await recursive?.prepareParent();
        if (parent) {
          const current = await fs
            .stat(targetDirectory, { bigint: true })
            .catch((error) => {
              if (error.code !== "ENOENT") throw error;
            });
          if (
            current?.dev === parent.dev &&
            current.ino === parent.ino &&
            isSameFile(temporaryPath, identity)
          ) {
            if (recursive) await stage.chmod(recursive.mode);
            try {
              await fs.link(temporaryPath, target);
              return;
            } catch (error) {
              if (
                !["EACCES", "ENOENT", "ENOTSUP", "EPERM", "EXDEV"].includes(
                  (error as NodeJS.ErrnoException).code ?? "",
                )
              )
                throw error;
            }
          }
          if (process.platform === "linux") {
            const currentPath = await fs
              .readlink(`/proc/self/fd/${stage.fd}`)
              .catch(() => temporaryPath);
            const currentDirectory = path.dirname(currentPath);
            if (
              scratchIdentity &&
              isSameFile(currentDirectory, scratchIdentity)
            ) {
              scratch = currentDirectory;
              temporaryPath = currentPath;
            }
          }
        }

        const flags =
          fsConstants.O_WRONLY |
          fsConstants.O_CREAT |
          (newTarget ? fsConstants.O_EXCL : 0) |
          (recursive ? fsConstants.O_NOFOLLOW : 0);
        await using handle = await fs.open(target, flags, mode);
        const writeTarget = async () => {
          const { size } = await stage.stat();
          await fs.writeFile(handle, stage.createReadStream({ start: 0 }));
          if ((await handle.stat()).isFile()) await handle.truncate(size);
          if (recursive) await handle.chmod(recursive.mode);
        };
        if (newTarget) {
          const identity = fstatSync(handle.fd, { bigint: true });
          await withDownloadCleanup(
            handle,
            () => {
              if (isSameFile(target, identity)) rmSync(target);
            },
            writeTarget,
            true,
          );
        } else {
          await writeTarget();
        }
      });
    } catch (error) {
      throw sourceError ?? error;
    }
  }

  const retryable = (error: unknown) =>
    mayRetryStaging &&
    [
      "EACCES",
      "EBUSY",
      "ENAMETOOLONG",
      "ENOENT",
      "ENOSPC",
      "ENOTDIR",
      "EPERM",
      "EROFS",
    ].includes((error as NodeJS.ErrnoException).code ?? "");
  try {
    return await download();
  } catch (error) {
    if (!retryable(error)) throw error;
    const candidates =
      process.platform === "win32"
        ? [tmpdir()]
        : [alternateDirectory, targetDirectory];
    if (process.platform === "darwin") {
      const { stdout } = await runFile("/usr/bin/getconf", [
        "DARWIN_USER_TEMP_DIR",
      ]).catch(() => ({ stdout: "" }));
      if (stdout.trim()) candidates.unshift(stdout.trim());
    }
    for (const directory of candidates) {
      if (attemptedDirectories.has(path.resolve(directory))) continue;
      try {
        return await download(directory);
      } catch (failure) {
        if (!retryable(failure)) throw failure;
        error = failure;
      }
    }
    throw error;
  }
}

const runFile = promisify(execFile);

async function checkWindowsStage(filename: string) {
  const check = [
    "$ErrorActionPreference = 'Stop'",
    "$acl = Get-Acl -LiteralPath $env:SANDBOX_CP_STAGE",
    "$owner = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value",
    "$trusted = @($owner, 'S-1-5-18', 'S-1-5-32-544')",
    "if ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -notin $trusted) { exit 1 }",
    "$rules = $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])",
    "if ($rules.Count -eq 0) { exit 1 }",
    "foreach ($rule in $rules) {",
    "  if ($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -notin $trusted) { exit 1 }",
    "}",
  ].join("\n");
  try {
    await runFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", check],
      { env: { ...process.env, SANDBOX_CP_STAGE: filename } },
    );
  } catch {
    throw privateStageError();
  }
}

function isSameFile(
  filename: string,
  identity: { dev: bigint; ino: bigint },
): boolean {
  try {
    const current = lstatSync(filename, {
      bigint: true,
      throwIfNoEntry: false,
    });
    return current?.dev === identity.dev && current.ino === identity.ino;
  } catch {
    return false;
  }
}

function privateStageError(): NodeJS.ErrnoException {
  return Object.assign(new Error("Cannot create a private download stage"), {
    code: "EACCES",
  });
}

async function withDownloadCleanup(
  handle: FileHandle,
  discard: () => void,
  run: () => Promise<void>,
  keepOnSuccess = false,
): Promise<boolean> {
  const removeExitHook = onExit(() => {
    try {
      discard();
    } catch {}
  });
  let complete = false;
  try {
    await run();
    complete = true;
    return true;
  } finally {
    try {
      await handle.close();
    } finally {
      try {
        if (!complete || !keepOnSuccess) discard();
      } finally {
        removeExitHook();
      }
    }
  }
}

async function chmodLocalDirectory(
  root: string,
  rel: string,
  mode: number,
): Promise<void> {
  const target = await ensureLocalDirectory(root, rel);
  const handle = await fs.open(
    target,
    fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
  );
  try {
    await handle.chmod(mode);
  } finally {
    await handle.close();
  }
}
