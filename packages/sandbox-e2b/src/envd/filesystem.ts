import { posix } from "node:path";
import type { Sandbox } from "@vercel/sandbox";
import { ConnectError, readUnaryRequest, unaryResponse } from "./connect.js";
import type { EnvdContext } from "./context.js";

/**
 * `find -printf` format for one entry: type, type of the symlink target,
 * size, octal and symbolic permissions, owner, group, mtime, symlink target,
 * and the path last, so a tab in the path doesn't shift the other fields.
 */
export const ENTRY_FORMAT =
  "%y\\t%Y\\t%s\\t%m\\t%M\\t%u\\t%g\\t%T@\\t%l\\t%p\\n";

export const SANDBOX_CWD = "/vercel/sandbox";

const EXIT_NOT_FOUND = 44;
const EXIT_NOT_DIRECTORY = 45;
const EXIT_EXISTS = 46;

// Go's os.FileMode bits, which is what envd reports in `mode`.
const MODE_DIR = 0x80000000;
const MODE_SYMLINK = 0x08000000;

export const SCRIPTS = {
  stat: `[ -e "$1" ] || [ -L "$1" ] || exit ${EXIT_NOT_FOUND}
exec find "$1" -maxdepth 0 -printf "$2"`,
  list: `[ -e "$1" ] || exit ${EXIT_NOT_FOUND}
[ -d "$1" ] || exit ${EXIT_NOT_DIRECTORY}
exec find "$1" -mindepth 1 -maxdepth "$3" -printf "$2"`,
  mkdir: `[ -e "$1" ] && exit ${EXIT_EXISTS}
mkdir -p "$1" && exec find "$1" -maxdepth 0 -printf "$2"`,
  move: `[ -e "$1" ] || [ -L "$1" ] || exit ${EXIT_NOT_FOUND}
mkdir -p "$(dirname "$3")" && mv -f "$1" "$3" && exec find "$3" -maxdepth 0 -printf "$2"`,
  remove: `[ -e "$1" ] || [ -L "$1" ] || exit ${EXIT_NOT_FOUND}
rm -rf -- "$1"`,
};

export interface EntryInfo {
  name: string;
  type: "FILE_TYPE_FILE" | "FILE_TYPE_DIRECTORY" | "FILE_TYPE_SYMLINK";
  path: string;
  size: string;
  mode: number;
  permissions: string;
  owner: string;
  group: string;
  modifiedTime: string;
  symlinkTarget?: string;
  isSymlink: boolean;
  metadata: Record<string, string>;
}

export async function handleFilesystem(
  ctx: EnvdContext,
  method: string,
  request: Request,
): Promise<Response> {
  switch (method) {
    case "Stat": {
      const { path } = await readUnaryRequest<{ path?: string }>(request);
      const [entry] = await runEntries(ctx, "stat", requirePath(path));
      return unaryResponse({ entry });
    }
    case "ListDir": {
      const req = await readUnaryRequest<{ path?: string; depth?: number }>(
        request,
      );
      const depth = Math.max(1, Number(req.depth) || 1);
      const entries = await runEntries(
        ctx,
        "list",
        requirePath(req.path),
        String(depth),
      );
      return unaryResponse({ entries });
    }
    case "MakeDir": {
      const { path } = await readUnaryRequest<{ path?: string }>(request);
      const [entry] = await runEntries(ctx, "mkdir", requirePath(path));
      return unaryResponse({ entry });
    }
    case "Move": {
      const req = await readUnaryRequest<{
        source?: string;
        destination?: string;
      }>(request);
      const [entry] = await runEntries(
        ctx,
        "move",
        requirePath(req.source),
        requirePath(req.destination),
      );
      return unaryResponse({ entry });
    }
    case "Remove": {
      const { path } = await readUnaryRequest<{ path?: string }>(request);
      await runEntries(ctx, "remove", requirePath(path));
      return unaryResponse({});
    }
    case "WatchDir":
    case "CreateWatcher":
    case "GetWatcherEvents":
    case "RemoveWatcher":
      throw new ConnectError(
        "unimplemented",
        "watching directories is not supported",
      );
    default:
      throw new ConnectError(
        "unimplemented",
        `filesystem.Filesystem/${method} is not supported`,
      );
  }
}

function requirePath(path: string | undefined): string {
  if (!path) throw new ConnectError("invalid_argument", "path is required");
  return resolvePath(path);
}

/**
 * Relative paths resolve against the sandbox's working directory, where E2B
 * resolves them against the user's home directory.
 */
export function resolvePath(path: string): string {
  return posix.isAbsolute(path)
    ? posix.normalize(path)
    : posix.join(SANDBOX_CWD, path);
}

async function runEntries(
  ctx: EnvdContext,
  op: keyof typeof SCRIPTS,
  path: string,
  extra?: string,
): Promise<EntryInfo[]> {
  const sandbox: Sandbox = await ctx.sandbox();
  const result = await sandbox.runCommand({
    cmd: "sh",
    args: [
      "-c",
      SCRIPTS[op],
      "sh",
      path,
      ENTRY_FORMAT,
      ...(extra ? [extra] : []),
    ],
    sudo: ctx.user === "root",
  });
  if (result.exitCode === EXIT_NOT_FOUND) {
    throw new ConnectError("not_found", `path "${path}" not found`);
  }
  if (result.exitCode === EXIT_NOT_DIRECTORY) {
    throw new ConnectError(
      "invalid_argument",
      `path "${path}" is not a directory`,
    );
  }
  if (result.exitCode === EXIT_EXISTS) {
    throw new ConnectError("already_exists", `path "${path}" already exists`);
  }
  if (result.exitCode !== 0) {
    const stderr = (await result.stderr()).trim();
    throw new ConnectError(
      /permission denied/i.test(stderr) ? "permission_denied" : "internal",
      stderr || `${op} failed with exit code ${result.exitCode}`,
    );
  }
  return parseEntries(await result.stdout());
}

export function parseEntries(output: string): EntryInfo[] {
  return output.split("\n").flatMap((line) => {
    if (!line) return [];
    const fields = line.split("\t");
    if (fields.length < 10) return [];
    const [
      type,
      targetType,
      size,
      octal,
      permissions,
      owner,
      group,
      mtime,
      target,
    ] = fields;
    const path = fields.slice(9).join("\t");
    const isSymlink = type === "l";
    const isDir = (isSymlink ? targetType : type) === "d";
    const broken = isSymlink && (targetType === "N" || targetType === "L");
    let mode = parseInt(octal!, 8) || 0;
    if (isDir) mode |= MODE_DIR;
    if (isSymlink) mode |= MODE_SYMLINK;
    const seconds = Number(mtime);
    return [
      {
        name: posix.basename(path),
        type: broken
          ? "FILE_TYPE_SYMLINK"
          : isDir
            ? "FILE_TYPE_DIRECTORY"
            : "FILE_TYPE_FILE",
        path,
        size: String(Number(size) || 0),
        mode: mode >>> 0,
        permissions: permissions!,
        owner: owner!,
        group: group!,
        modifiedTime: new Date(
          Number.isFinite(seconds) ? seconds * 1000 : 0,
        ).toISOString(),
        ...(isSymlink && target && { symlinkTarget: target }),
        isSymlink,
        metadata: {},
      },
    ];
  });
}
