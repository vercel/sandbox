import { afterAll, describe, expect, test, vi } from "vitest";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  inferGithubRepository,
  repositoryFromRemote,
} from "../../src/util/github-repository.ts";

const directories: string[] = [];

/** Creates a real Git repository with the given remotes, in order. */
function repository(remotes: Array<[name: string, url: string]>): string {
  const directory = mkdtempSync(join(tmpdir(), "github-repository-"));
  directories.push(directory);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: directory, stdio: "pipe" });
  git("init", "--quiet");
  for (const [name, url] of remotes) {
    git("remote", "add", name, url);
  }
  return directory;
}

afterAll(() => {
  for (const directory of directories) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("repositoryFromRemote", () => {
  test.each([
    ["https://github.com/acme/web.git", "acme/web"],
    ["https://github.com/acme/web", "acme/web"],
    ["https://github.com/acme/web/", "acme/web"],
    ["git@github.com:acme/web.git", "acme/web"],
    ["ssh://git@github.com/acme/web.git", "acme/web"],
    ["HTTPS://GitHub.com/Acme/Web.git", "Acme/Web"],
  ])("reads %s as %s", (remote, expected) => {
    expect(repositoryFromRemote(remote)).toBe(expected);
  });

  test.each([
    "https://gitlab.com/acme/web.git",
    "https://github.example.com/acme/web.git",
    "https://token@github.com/acme/web.git",
    "https://github.com/acme",
    "https://github.com/acme/web/tree/main",
    "git@github.com:acme/..",
    "/srv/git/web.git",
  ])("does not read %s as a GitHub repository", (remote) => {
    expect(repositoryFromRemote(remote)).toBeUndefined();
  });
});

describe("inferGithubRepository", () => {
  test("prefers the origin remote", async () => {
    const directory = repository([
      ["upstream", "https://github.com/vercel/web.git"],
      ["origin", "git@github.com:acme/web.git"],
    ]);
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      repository: "acme/web",
    });
  });

  test("without origin, uses the one repository the GitHub remotes name", async () => {
    const directory = repository([
      ["mirror", "https://gitlab.com/acme/web.git"],
      ["upstream", "https://github.com/vercel/web.git"],
      ["ssh", "git@github.com:vercel/web.git"],
    ]);
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      repository: "vercel/web",
    });
  });

  test("without origin, does not choose between different GitHub repositories", async () => {
    const directory = repository([
      ["upstream", "https://github.com/vercel/web.git"],
      ["fork", "https://github.com/acme/web.git"],
    ]);
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      reason:
        "its GitHub remotes name different repositories, and origin is not one of them",
    });
  });

  test("finds nothing when origin is not on GitHub and no other remote is", async () => {
    const directory = repository([
      ["origin", "https://gitlab.com/acme/web.git"],
    ]);
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      reason: "none of its remotes is on github.com",
    });
  });

  test("finds the repository from a subdirectory", async () => {
    const directory = repository([["origin", "git@github.com:acme/web.git"]]);
    const nested = join(directory, "packages", "app");
    mkdirSync(nested, { recursive: true });
    await expect(inferGithubRepository(nested)).resolves.toEqual({
      repository: "acme/web",
    });
  });

  test("finds the repository from a linked worktree", async () => {
    const directory = repository([["origin", "git@github.com:acme/web.git"]]);
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: directory, stdio: "pipe" });
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      // The host's Git config can turn on commit signing, which needs a
      // signing program that the test does not control.
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--allow-empty",
      "--quiet",
      "-m",
      "initial",
    );
    const worktree = join(
      realpathSync(mkdtempSync(join(tmpdir(), "github-worktree-"))),
      "linked",
    );
    directories.push(worktree);
    git("worktree", "add", "--quiet", "--detach", worktree);

    await expect(inferGithubRepository(worktree)).resolves.toEqual({
      repository: "acme/web",
    });
  });

  test("never runs a program from the checkout", async () => {
    // A checkout can hold a file named git. With a relative entry on PATH, or
    // on Windows always, running git by name from the checkout executes it.
    const directory = repository([["origin", "git@github.com:acme/web.git"]]);
    const planted = join(directory, "git");
    writeFileSync(planted, '#!/bin/sh\ntouch "$(dirname "$0")/executed"\n');
    chmodSync(planted, 0o755);
    vi.stubEnv("PATH", `.:${process.env.PATH}`);

    try {
      await expect(inferGithubRepository(directory)).resolves.toEqual({
        repository: "acme/web",
      });
    } finally {
      vi.unstubAllEnvs();
    }
    expect(existsSync(join(directory, "executed"))).toBe(false);
  });

  test("reads quoted URLs and ignores comments", async () => {
    const directory = repository([]);
    writeFileSync(
      join(directory, ".git", "config"),
      [
        "[core]",
        "\trepositoryformatversion = 0",
        '[remote "upstream"] # the canonical repository',
        '\turl = "https://github.com/vercel/web.git" ; canonical',
        "\tfetch = +refs/heads/*:refs/remotes/upstream/*",
        '[branch "main"]',
        "\turl = https://github.com/other/ignored.git",
        "",
      ].join("\n"),
    );
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      repository: "vercel/web",
    });
  });

  test("reads an origin written in the dotted form", async () => {
    // Taking only the quoted form for a remote would skip this origin and
    // name the upstream repository instead.
    const directory = repository([]);
    writeFileSync(
      join(directory, ".git", "config"),
      [
        '[remote "upstream"]',
        "\turl = https://github.com/vercel/web.git",
        "[remote.origin]",
        "\turl = git@github.com:acme/web.git",
        "",
      ].join("\n"),
    );
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      repository: "acme/web",
    });
  });

  test("ends a URL at a comment that follows it without a space, as Git does", async () => {
    // Reading the comment as part of the URL would take origin for a
    // repository that is not on GitHub and name the upstream one instead.
    const directory = repository([]);
    writeFileSync(
      join(directory, ".git", "config"),
      [
        '[remote "upstream"]',
        "\turl = https://github.com/vercel/web.git",
        '[remote "origin"]',
        "\turl = git@github.com:acme/web.git#my fork",
        "",
      ].join("\n"),
    );
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      repository: "acme/web",
    });
  });

  test("reads a URL written in quoted parts", async () => {
    const directory = repository([]);
    writeFileSync(
      join(directory, ".git", "config"),
      ['[remote "origin"]', '\turl = "git@github.com:"acme/"web.git"', ""].join(
        "\n",
      ),
    );
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      repository: "acme/web",
    });
  });

  test.each([
    [
      "a value that continues on the next line",
      "\turl = git@github.com:acme/\\",
    ],
    ["a quote that never closes", '\turl = "git@github.com:acme/web.git'],
    ["an escape that Git rejects", "\turl = git@github.com:acme/web\\x2egit"],
  ])("finds nothing in a config with %s", async (_, line) => {
    // What follows such a line is not what it looks like, so the remotes
    // cannot be read from it line by line.
    const directory = repository([]);
    writeFileSync(
      join(directory, ".git", "config"),
      ['[remote "origin"]', line, "web.git", ""].join("\n"),
    );
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      reason: "its Git config is not valid",
    });
  });

  test("finds nothing in a config with a section header it cannot read", async () => {
    const directory = repository([]);
    writeFileSync(
      join(directory, ".git", "config"),
      [
        '[remote "origin"]',
        "\turl = git@github.com:acme/web.git",
        '[remote "upstream',
        "\turl = git@github.com:other/repo.git",
        "",
      ].join("\n"),
    );
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      reason: "its Git config is not valid",
    });
  });

  describe("when the config includes another file", () => {
    const MAY_CHANGE_REMOTES = {
      reason: "its Git config includes a file that may change its remotes",
    };

    /** A repository whose config includes `path` after defining origin. */
    function including(path: string, section = "[include]"): string {
      const directory = repository([]);
      writeFileSync(
        join(directory, ".git", "config"),
        [
          '[remote "origin"]',
          "\turl = git@github.com:acme/web.git",
          section,
          `\tpath = ${path}`,
          "",
        ].join("\n"),
      );
      return directory;
    }

    test.each(["[include]", '[includeIf "gitdir:~/work/"]'])(
      "uses the remotes when a file included with %s sets none",
      async (section) => {
        // vercel/api includes a checked-in file like this in every clone.
        const directory = including("../.gitconfig", section);
        writeFileSync(
          join(directory, ".gitconfig"),
          "# Speeds up git status\n[feature]\n\tmanyFiles = true\n",
        );
        await expect(inferGithubRepository(directory)).resolves.toEqual({
          repository: "acme/web",
        });
      },
    );

    test("ignores an included file that does not exist, as Git does", async () => {
      const directory = including("../missing.inc");
      await expect(inferGithubRepository(directory)).resolves.toEqual({
        repository: "acme/web",
      });
    });

    test("finds a file included from the home directory", async () => {
      const home = mkdtempSync(join(tmpdir(), "home-"));
      directories.push(home);
      writeFileSync(
        join(home, "remotes.inc"),
        '[remote "origin"]\n\turl = git@github.com:other/repo.git\n',
      );
      const directory = including("~/remotes.inc");
      vi.stubEnv("HOME", home);
      vi.stubEnv("USERPROFILE", home);

      try {
        await expect(inferGithubRepository(directory)).resolves.toEqual(
          MAY_CHANGE_REMOTES,
        );
      } finally {
        vi.unstubAllEnvs();
      }
    });

    test.each([
      [
        "defines a remote",
        '[remote "origin"]\n\turl = git@github.com:other/repo.git\n',
      ],
      [
        "defines a remote on the line of its section",
        '[remote "origin"] url = git@github.com:other/repo.git\n',
      ],
      [
        "defines a remote in the dotted form",
        "[remote.origin]\n\turl = git@github.com:other/repo.git\n",
      ],
      [
        "rewrites URLs",
        '[url "git@github.com:other/"]\n\tinsteadOf = git@github.com:acme/\n',
      ],
      ["includes another file", "[include]\n\tpath = more.inc\n"],
      [
        "conditionally includes another file",
        '[includeIf "onbranch:main"]\n\tpath = more.inc\n',
      ],
    ])("finds nothing when the included file %s", async (_, included) => {
      // Git would use what the included file says, so the remotes in the
      // main config are not the whole picture.
      const directory = including("../remotes.inc");
      writeFileSync(join(directory, "remotes.inc"), included);
      await expect(inferGithubRepository(directory)).resolves.toEqual(
        MAY_CHANGE_REMOTES,
      );
    });

    test.each(["#", ";"])(
      "ends an include path at a %s comment that follows it without a space",
      async (comment) => {
        const directory = including(`../remotes.inc${comment}shared remotes`);
        writeFileSync(
          join(directory, "remotes.inc"),
          '[remote "origin"]\n\turl = git@github.com:other/repo.git\n',
        );
        await expect(inferGithubRepository(directory)).resolves.toEqual(
          MAY_CHANGE_REMOTES,
        );
      },
    );

    test("reads an include path on the line of its section", async () => {
      const directory = repository([]);
      writeFileSync(
        join(directory, ".git", "config"),
        [
          '[remote "origin"]',
          "\turl = git@github.com:acme/web.git",
          "[include] path = ../remotes.inc",
          "",
        ].join("\n"),
      );
      writeFileSync(
        join(directory, "remotes.inc"),
        '[remote "origin"]\n\turl = git@github.com:other/repo.git\n',
      );
      await expect(inferGithubRepository(directory)).resolves.toEqual(
        MAY_CHANGE_REMOTES,
      );
    });

    test.each([
      ["a directory", "../packages"],
      ["a device that never ends", "/dev/zero"],
      ["another user's home directory", "~someone/remotes.inc"],
      ["a path with an escape", '"..\\\\remotes.inc"'],
    ])("finds nothing when the included path is %s", async (_, path) => {
      const directory = including(path);
      mkdirSync(join(directory, "packages"));
      await expect(inferGithubRepository(directory)).resolves.toEqual(
        MAY_CHANGE_REMOTES,
      );
    });

    test("finds nothing when the included file is too large to be a config", async () => {
      const directory = including("../large.inc");
      writeFileSync(
        join(directory, "large.inc"),
        "# padding\n".repeat(200_000),
      );
      await expect(inferGithubRepository(directory)).resolves.toEqual(
        MAY_CHANGE_REMOTES,
      );
    });
  });

  describe("symbolic links that a checkout supplies", () => {
    // Looking through a link contacts whatever it points to. On Windows that
    // can be a share on another host, so a link in the checkout is never
    // followed. These links point at ordinary local files, which shows that
    // the link itself is what stops the lookup.
    const LINKED = {
      reason: "its Git directory is reached through a symbolic link",
    };

    test("does not follow a .git that is a link", async () => {
      const real = repository([["origin", "git@github.com:acme/web.git"]]);
      const directory = mkdtempSync(join(tmpdir(), "linked-git-"));
      directories.push(directory);
      symlinkSync(join(real, ".git"), join(directory, ".git"));
      await expect(inferGithubRepository(directory)).resolves.toEqual(LINKED);
    });

    test("does not read a config that is a link", async () => {
      const directory = repository([["origin", "git@github.com:acme/web.git"]]);
      const config = join(directory, ".git", "config");
      renameSync(config, join(directory, ".git", "config.real"));
      symlinkSync(join(directory, ".git", "config.real"), config);
      await expect(inferGithubRepository(directory)).resolves.toEqual(LINKED);
    });

    test("does not follow a .git file that points through a link", async () => {
      const real = repository([["origin", "git@github.com:acme/web.git"]]);
      const directory = mkdtempSync(join(tmpdir(), "linked-gitdir-"));
      directories.push(directory);
      symlinkSync(real, join(directory, "elsewhere"));
      writeFileSync(join(directory, ".git"), "gitdir: elsewhere/.git\n");
      await expect(inferGithubRepository(directory)).resolves.toEqual(LINKED);
    });

    test.each([
      [
        "is a link",
        "../.gitconfig",
        (directory: string) => {
          writeFileSync(
            join(directory, "harmless"),
            "[feature]\n\tmanyFiles = true\n",
          );
          symlinkSync(
            join(directory, "harmless"),
            join(directory, ".gitconfig"),
          );
        },
      ],
      [
        "is reached through a linked directory",
        "../linked/harmless",
        (directory: string) => {
          mkdirSync(join(directory, "real"));
          writeFileSync(
            join(directory, "real", "harmless"),
            "[feature]\n\tmanyFiles = true\n",
          );
          symlinkSync(join(directory, "real"), join(directory, "linked"));
        },
      ],
    ])("does not read an included file that %s", async (_, path, setUp) => {
      const directory = repository([]);
      writeFileSync(
        join(directory, ".git", "config"),
        [
          '[remote "origin"]',
          "\turl = git@github.com:acme/web.git",
          "[include]",
          `\tpath = ${path}`,
          "",
        ].join("\n"),
      );
      setUp(directory);
      await expect(inferGithubRepository(directory)).resolves.toEqual({
        reason: "its Git config includes a file that may change its remotes",
      });
    });
  });

  describe("paths that name a network share", () => {
    // On Windows, looking at \\host\share signs in to the host. A checkout
    // can name such a path, so it must never be looked at.
    const shares = [
      "\\\\attacker\\share\\repo.git",
      "//attacker/share/repo.git",
      "\\\\?\\UNC\\attacker\\share\\repo.git",
    ];

    test.each(shares)(
      "does not follow a .git file that points to %s",
      async (share) => {
        const directory = mkdtempSync(join(tmpdir(), "network-gitdir-"));
        directories.push(directory);
        writeFileSync(join(directory, ".git"), `gitdir: ${share}\n`);
        await expect(inferGithubRepository(directory)).resolves.toEqual({
          reason: "its Git directory is on a network path",
        });
      },
    );

    test.each(shares)(
      "does not follow a commondir that points to %s",
      async (share) => {
        const directory = mkdtempSync(join(tmpdir(), "network-commondir-"));
        directories.push(directory);
        const gitDirectory = join(directory, "real.git");
        mkdirSync(gitDirectory);
        writeFileSync(join(gitDirectory, "commondir"), `${share}\n`);
        writeFileSync(join(directory, ".git"), "gitdir: real.git\n");
        await expect(inferGithubRepository(directory)).resolves.toEqual({
          reason: "its Git directory is on a network path",
        });
      },
    );

    test("does not read an included file at //attacker/share/remotes.inc", async () => {
      const directory = repository([]);
      writeFileSync(
        join(directory, ".git", "config"),
        [
          '[remote "origin"]',
          "\turl = git@github.com:acme/web.git",
          "[include]",
          "\tpath = //attacker/share/remotes.inc",
          "",
        ].join("\n"),
      );
      await expect(inferGithubRepository(directory)).resolves.toEqual({
        reason: "its Git config includes a file that may change its remotes",
      });
    });
  });

  test("finds nothing outside a Git repository", async () => {
    const directory = mkdtempSync(join(tmpdir(), "not-a-repository-"));
    directories.push(directory);
    await expect(inferGithubRepository(directory)).resolves.toEqual({
      reason: "it is not inside a Git repository",
    });
  });
});
