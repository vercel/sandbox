import { describe, expect, test, vi } from "vitest";
import { stripVTControlCharacters } from "node:util";
import type { CredentialsArgs } from "../../src/args/credentials.ts";
import { buildCredentials } from "../../src/util/credentials.ts";

const empty: CredentialsArgs = {
  credentials: undefined,
  credentialsGithubRepository: undefined,
  credentialsGithubActions: undefined,
  credentialsGithubActAs: undefined,
  credentialsFile: undefined,
};

const DEFAULT_ACTIONS = [
  "github:issues:read",
  "github:issues:comment",
  "github:pull-request:create",
  "git:write",
];

/** A checkout of acme/local, standing in for the current directory. */
const inLocalCheckout = async () => ({ repository: "acme/local" });
const outsideCheckout = async () => ({
  reason: "it is not inside a Git repository",
});

function text(error: unknown): string {
  return stripVTControlCharacters(
    error instanceof Error ? error.message : String(error),
  );
}

async function failure(
  args: CredentialsArgs,
  inferRepository = inLocalCheckout,
): Promise<string> {
  try {
    await buildCredentials(args, inferRepository);
  } catch (error) {
    return text(error);
  }
  throw new Error("expected buildCredentials to throw");
}

describe("buildCredentials", () => {
  test("requests nothing when no credentials option is given", async () => {
    const inferRepository = vi.fn(inLocalCheckout);
    await expect(buildCredentials(empty, inferRepository)).resolves.toEqual({});
    expect(inferRepository).not.toHaveBeenCalled();
  });

  test.each([
    ["npm", { npm: true }],
    ["ai-gateway", { aiGateway: true }],
  ] as const)(
    "--credentials=%s requests credentials without looking for a repository",
    async (provider, credentials) => {
      const inferRepository = vi.fn(inLocalCheckout);
      await expect(
        buildCredentials(
          { ...empty, credentials: [provider] },
          inferRepository,
        ),
      ).resolves.toEqual({ credentials });
      expect(inferRepository).not.toHaveBeenCalled();
    },
  );

  test("--credentials=github requests the default actions on the local repository and clones it", async () => {
    await expect(
      buildCredentials({ ...empty, credentials: ["github"] }, inLocalCheckout),
    ).resolves.toEqual({
      credentials: {
        github: [{ repositories: ["acme/local"], actions: DEFAULT_ACTIONS }],
      },
      source: { type: "git", url: "https://github.com/acme/local.git" },
    });
  });

  test("--credentials=npm,ai-gateway,github requests all three", async () => {
    const request = await buildCredentials(
      { ...empty, credentials: ["npm", "ai-gateway", "github"] },
      inLocalCheckout,
    );
    expect(request.credentials).toEqual({
      npm: true,
      aiGateway: true,
      github: [{ repositories: ["acme/local"], actions: DEFAULT_ACTIONS }],
    });
  });

  test("a repository option replaces the local repository, without looking at the directory", async () => {
    const inferRepository = vi.fn(inLocalCheckout);
    await expect(
      buildCredentials(
        {
          ...empty,
          credentials: ["github"],
          credentialsGithubRepository: "acme/web",
        },
        inferRepository,
      ),
    ).resolves.toEqual({
      credentials: {
        github: [{ repositories: ["acme/web"], actions: DEFAULT_ACTIONS }],
      },
      source: { type: "git", url: "https://github.com/acme/web.git" },
    });
    expect(inferRepository).not.toHaveBeenCalled();
  });

  test("actions and an account replace the defaults on the local repository", async () => {
    await expect(
      buildCredentials(
        {
          ...empty,
          credentials: ["npm", "github"],
          credentialsGithubActions: ["git:read"],
          credentialsGithubActAs: "@octocat",
        },
        inLocalCheckout,
      ),
    ).resolves.toEqual({
      credentials: {
        npm: true,
        github: [
          {
            repositories: ["acme/local"],
            actions: ["git:read"],
            actAs: "@octocat",
          },
        ],
      },
      source: { type: "git", url: "https://github.com/acme/local.git" },
    });
  });

  test("the options together replace the repository, the actions and the account", async () => {
    const request = await buildCredentials(
      {
        ...empty,
        credentials: ["github"],
        credentialsGithubRepository: "acme/web",
        credentialsGithubActions: ["github:issues:read"],
        credentialsGithubActAs: "@octocat",
      },
      inLocalCheckout,
    );
    expect(request.credentials).toEqual({
      github: [
        {
          repositories: ["acme/web"],
          actions: ["github:issues:read"],
          actAs: "@octocat",
        },
      ],
    });
  });

  test.each([
    [
      "--credentials-github-repository",
      { credentialsGithubRepository: "acme/web" },
    ],
    [
      "--credentials-github-actions",
      { credentialsGithubActions: ["git:write" as const] },
    ],
    ["--credentials-github-act-as", { credentialsGithubActAs: "@octocat" }],
  ])("%s needs github in --credentials", async (option, args) => {
    const message = [
      `${option} needs github in --credentials.`,
      "hint: Add --credentials=github. The --credentials-github-* options change what it requests.",
    ].join("\n");
    const inferRepository = vi.fn(inLocalCheckout);
    expect(await failure({ ...empty, ...args }, inferRepository)).toBe(message);
    expect(
      await failure(
        { ...empty, credentials: ["npm"], ...args },
        inferRepository,
      ),
    ).toBe(message);
    expect(inferRepository).not.toHaveBeenCalled();
  });

  test("--credentials=github outside a GitHub checkout names the repository option", async () => {
    expect(
      await failure({ ...empty, credentials: ["github"] }, outsideCheckout),
    ).toBe(
      [
        "Cannot find a GitHub repository in the current directory: it is not inside a Git repository.",
        "hint: Add --credentials-github-repository OWNER/REPOSITORY.",
      ].join("\n"),
    );
  });

  test("sends a credentials file unchanged, without a clone source", async () => {
    const file = {
      npm: true as const,
      github: [
        {
          repositories: ["acme/web", "acme/api"],
          actions: ["git:write" as const],
        },
      ],
    };
    const inferRepository = vi.fn(inLocalCheckout);
    await expect(
      buildCredentials({ ...empty, credentialsFile: file }, inferRepository),
    ).resolves.toEqual({ credentials: file });
    expect(inferRepository).not.toHaveBeenCalled();
  });

  test.each([
    ["--credentials", { credentials: ["npm" as const] }],
    [
      "--credentials-github-repository",
      { credentialsGithubRepository: "acme/web" },
    ],
    [
      "--credentials-github-actions",
      { credentialsGithubActions: ["git:write" as const] },
    ],
    ["--credentials-github-act-as", { credentialsGithubActAs: "@octocat" }],
  ])("rejects --credentials-file with %s", async (_option, args) => {
    expect(
      await failure({ ...empty, ...args, credentialsFile: { npm: true } }),
    ).toBe(
      [
        "Cannot combine --credentials-file with other credentials options.",
        "hint: Put the whole request in the file. It replaces --credentials, --credentials-github-repository, --credentials-github-actions, and --credentials-github-act-as.",
      ].join("\n"),
    );
  });
});
