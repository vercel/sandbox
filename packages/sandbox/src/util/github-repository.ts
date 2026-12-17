import { lstat, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { isGithubRepository } from "../args/credentials";

/**
 * The GitHub repository that a directory is a clone of, or the reason that
 * none can be named. The reason completes "Cannot find a GitHub repository in
 * the current directory: ...".
 */
export type InferredGithubRepository =
  | { repository: string }
  | { repository?: undefined; reason: string };

/**
 * Reads OWNER/REPOSITORY from a Git remote URL. Only github.com HTTPS and SSH
 * remotes name a repository that managed credentials support.
 */
export function repositoryFromRemote(remote: string): string | undefined {
  const match =
    /^https:\/\/github\.com\/([^/?#]+)\/([^/?#]+?)(?:\.git)?\/?$/i.exec(
      remote,
    ) ??
    /^(?:ssh:\/\/)?git@github\.com[:/]([^/]+)\/(.+?)(?:\.git)?\/?$/i.exec(
      remote,
    );
  if (!match) {
    return undefined;
  }
  const repository = `${match[1]}/${match[2]}`;
  return isGithubRepository(repository) ? repository : undefined;
}

/** No Git config comes near this size, so a larger file is something else. */
const MAX_CONFIG_BYTES = 1024 * 1024;

/**
 * Reads a small regular file. The path can come from a checkout that nobody
 * has reviewed, so it can name a directory, a symbolic link, a device that
 * never ends, or a file too large to hold in memory. None of those is read.
 */
async function readSmallFile(
  path: string,
): Promise<{ text: string } | { text?: undefined; missing: boolean }> {
  try {
    const stats = await lstat(path);
    if (!stats.isFile() || stats.size > MAX_CONFIG_BYTES) {
      return { missing: false };
    }
    return { text: await readFile(path, "utf8") };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return { missing: code === "ENOENT" || code === "ENOTDIR" };
  }
}

/**
 * Whether a path names a network share or a device, such as `\\host\share`
 * on Windows, where either slash separates. Looking at such a path makes
 * Windows sign in to the host. The paths checked here come from a checkout
 * that nobody has reviewed, so one that names a share is never looked at.
 */
function isNetworkPath(path: string): boolean {
  return /^[\\/]{2}/.test(path);
}

/**
 * Whether reaching the path would follow a symbolic link that the checkout
 * supplies. Looking through a link contacts what it points to, which on
 * Windows can be a share on another host, so each part of the path is looked
 * at without being followed. Every part below `root`, the directory that
 * holds `.git`, comes from the checkout. Outside `root` only the last part
 * can, because the rest is the user's own file system.
 */
async function reachedThroughLink(
  path: string,
  root: string,
): Promise<boolean> {
  const below = relative(root, path);
  const outside =
    below === "" ||
    below === ".." ||
    below.startsWith(`..${sep}`) ||
    isAbsolute(below);
  let current = outside ? path : root;
  for (const part of outside ? [""] : below.split(sep)) {
    current = join(current, part);
    try {
      if ((await lstat(current)).isSymbolicLink()) {
        return true;
      }
    } catch {
      // Nothing is there, so there is nothing to follow.
      return false;
    }
  }
  return false;
}

const NOT_A_REPOSITORY = { reason: "it is not inside a Git repository" };
const ON_A_NETWORK_PATH = { reason: "its Git directory is on a network path" };
const THROUGH_A_LINK = {
  reason: "its Git directory is reached through a symbolic link",
};

/**
 * Finds the Git config file of the repository that contains the directory. In
 * a linked worktree or a submodule, `.git` is a file that points at the real
 * Git directory, and a worktree shares the config of its main repository.
 * `root` is the directory that holds `.git`.
 */
async function findGitConfig(
  directory: string,
): Promise<
  { path: string; root: string } | { path?: undefined; reason: string }
> {
  let current = resolve(directory);
  for (;;) {
    const dotGit = join(current, ".git");
    const kind = await lstat(dotGit).then(
      (stats) =>
        stats.isSymbolicLink()
          ? "link"
          : stats.isDirectory()
            ? "directory"
            : "file",
      () => undefined,
    );
    if (kind === "link") {
      return THROUGH_A_LINK;
    }
    if (kind === "directory") {
      return { path: join(dotGit, "config"), root: current };
    }
    if (kind === "file") {
      const pointer = /^gitdir: (.+)$/m.exec(
        (await readSmallFile(dotGit)).text ?? "",
      );
      if (!pointer) {
        return NOT_A_REPOSITORY;
      }
      const target = pointer[1].trim();
      if (isNetworkPath(target)) {
        return ON_A_NETWORK_PATH;
      }
      const gitDirectory = resolve(current, target);
      if (await reachedThroughLink(gitDirectory, current)) {
        return THROUGH_A_LINK;
      }
      const common = (
        await readSmallFile(join(gitDirectory, "commondir"))
      ).text?.trim();
      if (common && isNetworkPath(common)) {
        return ON_A_NETWORK_PATH;
      }
      const configDirectory = common
        ? resolve(gitDirectory, common)
        : gitDirectory;
      if (await reachedThroughLink(configDirectory, current)) {
        return THROUGH_A_LINK;
      }
      return { path: join(configDirectory, "config"), root: current };
    }
    const parent = dirname(current);
    if (parent === current) {
      return NOT_A_REPOSITORY;
    }
    current = parent;
  }
}

/** A section header of a Git config, or one key set in that section. */
interface ConfigLine {
  section: string;
  subsection: string | undefined;
  key?: string;
  value?: string;
}

const ESCAPES = new Map([
  ['"', '"'],
  ["\\", "\\"],
  ["n", "\n"],
  ["t", "\t"],
  ["b", "\b"],
]);

/**
 * Reads the value of a setting as Git does. A `#` or `;` outside quotes
 * starts a comment, even with no space before it. Quotes group text without
 * being part of it, and a backslash escapes the next character. A value that
 * Git rejects, or that continues on the next line, reads as nothing.
 */
function configValue(raw: string): string | undefined {
  let value = "";
  let quoted = false;
  let end = 0;
  for (let index = 0; index < raw.length; index++) {
    const character = raw[index];
    if (character === "\\") {
      const escaped = ESCAPES.get(raw[++index] ?? "");
      if (escaped === undefined) {
        return undefined;
      }
      value += escaped;
      end = value.length;
    } else if (character === '"') {
      quoted = !quoted;
      end = value.length;
    } else if (!quoted && (character === "#" || character === ";")) {
      break;
    } else {
      value += character;
      if (quoted || /\S/.test(character)) {
        end = value.length;
      }
    }
  }
  return quoted ? undefined : value.slice(0, end);
}

/**
 * Lists the section headers and settings of a Git config, in file order. A
 * key can follow its section header on the same line, and a subsection can be
 * quoted (`[remote "origin"]`) or dotted (`[remote.origin]`). A line that
 * opens a section but is not a header, or a value that cannot be read on its
 * own line, means the file is not a config that this can account for, so it
 * lists nothing.
 *
 * This is written here because no library fits. The JavaScript readers
 * (`ini`, `parse-git-config`, `gitconfiglocal`, `isomorphic-git`) differ from
 * Git on some files: the `ini`-based ones keep only the last of a repeated
 * key such as `include.path`, and none reads a value that continues on the
 * next line. `es-git` reads every file as Git does, but it is a native
 * binary, and it opens included files itself, before this can check that
 * they are safe to open.
 */
function parseGitConfig(text: string): ConfigLine[] | undefined {
  const lines: ConfigLine[] = [];
  let section: Pick<ConfigLine, "section" | "subsection"> | undefined;
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (line.startsWith("[")) {
      const header =
        /^\[\s*([A-Za-z0-9-]+)(?:\.([A-Za-z0-9.-]+))?(?:\s+"((?:[^"\\]|\\.)*)")?\s*\]/.exec(
          line,
        );
      if (!header) {
        return undefined;
      }
      section = {
        section: header[1].toLowerCase(),
        subsection:
          header[3]?.replace(/\\(.)/g, "$1") ?? header[2]?.toLowerCase(),
      };
      lines.push(section);
      line = line.slice(header[0].length).trim();
    }
    const setting = /^([A-Za-z][A-Za-z0-9-]*)\s*=\s*(.*)$/.exec(line);
    if (setting && section) {
      const value = configValue(setting[2]);
      if (value === undefined) {
        return undefined;
      }
      lines.push({ ...section, key: setting[1].toLowerCase(), value });
    }
  }
  return lines;
}

/** Lists the URL of each remote in a Git config, in file order. */
function remoteUrls(config: ConfigLine[]): Map<string, string> {
  const urls = new Map<string, string>();
  for (const { section, subsection, key, value } of config) {
    if (
      section === "remote" &&
      subsection !== undefined &&
      key === "url" &&
      value !== undefined &&
      !urls.has(subsection)
    ) {
      urls.set(subsection, value);
    }
  }
  return urls;
}

/** Sections through which a config file changes which repository a remote names. */
const REMOTE_SECTIONS = new Set(["remote", "url", "include", "includeif"]);

/**
 * Resolves the path of an included config file as Git does: relative to the
 * directory of the file that includes it, or under the home directory for
 * `~/`. Forms that need more of Git's rules resolve to nothing.
 */
function includedFile(
  path: string,
  configDirectory: string,
): string | undefined {
  if (
    path === "" ||
    /[\\"]/.test(path) ||
    path.startsWith("%(") ||
    isNetworkPath(path)
  ) {
    return undefined;
  }
  if (path.startsWith("~/")) {
    return join(homedir(), path.slice(2));
  }
  return path.startsWith("~") ? undefined : resolve(configDirectory, path);
}

/**
 * Whether a file that the config includes may change its remotes. Git reads
 * an included file as part of the config, so a remote or a URL rewrite there
 * decides which repository Git uses. This does not merge such a file; it only
 * tells whether the config's own remotes are the whole picture. A file that
 * sets neither leaves them as they are, and so does one that does not exist,
 * which Git ignores. A conditional include is checked whether or not its
 * condition holds.
 */
async function includesMayChangeRemotes(
  config: ConfigLine[],
  configDirectory: string,
  root: string,
): Promise<boolean> {
  for (const { section, key, value } of config) {
    if (
      (section !== "include" && section !== "includeif") ||
      key !== "path" ||
      value === undefined
    ) {
      continue;
    }
    const file = includedFile(value, configDirectory);
    if (file === undefined || (await reachedThroughLink(file, root))) {
      return true;
    }
    const included = await readSmallFile(file);
    if (included.text === undefined) {
      if (included.missing) {
        continue;
      }
      return true;
    }
    const lines = parseGitConfig(included.text);
    if (!lines || lines.some((line) => REMOTE_SECTIONS.has(line.section))) {
      return true;
    }
  }
  return false;
}

/**
 * Finds the GitHub repository that the directory is a clone of: the origin
 * remote when it is on GitHub, otherwise the one repository that every other
 * GitHub remote names. Remotes that name different repositories are not a
 * basis for a choice, so they find nothing, as does a directory outside a Git
 * repository.
 *
 * This reads Git config files and never runs Git, because the CLI cannot
 * depend on Git being installed on the host machine. With Git required,
 * `git -C <directory> remote get-url --push origin` could do this work. It
 * would have to start from a working directory outside the checkout: the
 * directory can be a checkout that nobody has reviewed, and starting `git` by
 * name from inside it can run a file named `git` that the checkout supplies.
 *
 * It does not apply URL rewrites or merge included files, and finds nothing
 * rather than work from part of the remotes.
 */
export async function inferGithubRepository(
  cwd = process.cwd(),
): Promise<InferredGithubRepository> {
  const found = await findGitConfig(cwd);
  if (found.path === undefined) {
    return found;
  }
  const configPath = found.path;
  if (await reachedThroughLink(configPath, found.root)) {
    return THROUGH_A_LINK;
  }
  const text = (await readSmallFile(configPath)).text;
  if (text === undefined) {
    return NOT_A_REPOSITORY;
  }
  const config = parseGitConfig(text);
  if (!config) {
    return { reason: "its Git config is not valid" };
  }
  if (await includesMayChangeRemotes(config, dirname(configPath), found.root)) {
    return {
      reason: "its Git config includes a file that may change its remotes",
    };
  }

  const repositories = new Map<string, string>();
  for (const [remote, url] of remoteUrls(config)) {
    const repository = repositoryFromRemote(url);
    if (repository) {
      repositories.set(remote, repository);
    }
  }
  const origin = repositories.get("origin");
  if (origin !== undefined) {
    return { repository: origin };
  }
  const distinct = [...new Set(repositories.values())];
  if (distinct.length === 1) {
    return { repository: distinct[0] };
  }
  return {
    reason:
      distinct.length === 0
        ? "none of its remotes is on github.com"
        : "its GitHub remotes name different repositories, and origin is not one of them",
  };
}
