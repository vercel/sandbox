import * as cmd from "cmd-ts";
import type { ParsingInto } from "cmd-ts/dist/esm/argparser";
import {
  SANDBOX_GITHUB_CREDENTIAL_ACTIONS,
  type SandboxCredentials,
  type SandboxGitHubCredentialAction,
} from "@vercel/sandbox";
import { fail } from "../util/fail";
import { readJsonInput } from "../util/read-json-input";

export const CREDENTIAL_PROVIDERS = ["npm", "ai-gateway", "github"] as const;
export type CredentialProvider = (typeof CREDENTIAL_PROVIDERS)[number];

function isCredentialProvider(value: string): value is CredentialProvider {
  return (CREDENTIAL_PROVIDERS as readonly string[]).includes(value);
}

function splitList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== ""),
    ),
  ];
}

export const credentialProviderListType = cmd.extendType(cmd.string, {
  displayName: "PROVIDER,...",
  async from(value) {
    const providers = splitList(value);
    if (providers.length === 0) {
      throw new Error("Credentials cannot be empty.");
    }
    const unsupported = providers.filter(
      (provider) => !isCredentialProvider(provider),
    );
    if (unsupported.length > 0) {
      throw new Error(
        `Unsupported credentials: ${unsupported.join(", ")}. Supported: ${CREDENTIAL_PROVIDERS.join(", ")}.`,
      );
    }
    return providers.filter(isCredentialProvider);
  },
});

export const credentials = cmd.option({
  long: "credentials",
  type: cmd.optional(credentialProviderListType),
  description:
    "Comma-separated Vercel managed credentials to inject into the sandbox network policy. npm lets the sandbox install your team's private packages. ai-gateway lets it call Vercel AI Gateway as the sandbox's project. github (experimental) lets it use Git and the GitHub API on the repository of the current directory, which is cloned into the sandbox; the --credentials-github-* options change the repository, the actions, or the account.",
});

/**
 * The actions a GitHub request gets when --credentials-github-actions is
 * absent: enough to read an issue and open a pull request for it.
 */
export const DEFAULT_GITHUB_ACTIONS: readonly SandboxGitHubCredentialAction[] =
  [
    "github:issues:read",
    "github:issues:comment",
    "github:pull-request:create",
    "git:write",
  ];

const GITHUB_OWNER = "[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?";
const GITHUB_REPOSITORY = new RegExp(`^${GITHUB_OWNER}/[A-Za-z0-9._-]{1,100}$`);
const GITHUB_USER_ID = /^[1-9][0-9]{0,15}$/;
const GITHUB_USERNAME = /^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,37}[A-Za-z0-9])?$/;

export function isGithubRepository(value: string): boolean {
  return (
    GITHUB_REPOSITORY.test(value) && ![".", ".."].includes(value.split("/")[1])
  );
}

function isGithubAction(value: string): value is SandboxGitHubCredentialAction {
  return (SANDBOX_GITHUB_CREDENTIAL_ACTIONS as readonly string[]).includes(
    value,
  );
}

/**
 * Reads a GitHub account as the API takes it: a numeric user ID as it is, or
 * a username with `@` in front. Digits alone are a user ID, so a username
 * made only of digits needs its `@`. Anything else is not an account.
 */
function githubActor(value: string): string | undefined {
  if (/^[0-9]+$/.test(value)) {
    return GITHUB_USER_ID.test(value) ? value : undefined;
  }
  const username = value.startsWith("@") ? value.slice(1) : value;
  return GITHUB_USERNAME.test(username) ? `@${username}` : undefined;
}

/**
 * Rejects a --credentials-github-repository value that is not
 * OWNER/REPOSITORY. This runs after parsing and the message leaves the value
 * out, because a clone URL passed by mistake can hold a token, and an error
 * raised during parsing would print the whole command line.
 */
export function checkGithubRepository(value: string): void {
  if (!isGithubRepository(value)) {
    fail(
      "Invalid --credentials-github-repository value.",
      "Use OWNER/REPOSITORY, for example acme/web.",
    );
  }
}

export const githubActionListType = cmd.extendType(cmd.string, {
  displayName: "ACTION,...",
  async from(value) {
    const items = splitList(value);
    if (items.length === 0) {
      throw new Error("GitHub actions cannot be empty.");
    }
    // A user can write a GitHub API action with or without github:, so
    // issues:read and github:issues:read are both accepted and both mean
    // github:issues:read. The request always carries the full name. A Git
    // action is always written with git:.
    const named = items.map((item) =>
      item.startsWith("git:") || item.startsWith("github:")
        ? item
        : `github:${item}`,
    );
    const unsupported = items.filter(
      (_, index) => !isGithubAction(named[index]),
    );
    if (unsupported.length > 0) {
      fail(
        `Unsupported GitHub actions: ${unsupported.join(", ")}.`,
        `Supported: ${SANDBOX_GITHUB_CREDENTIAL_ACTIONS.join(", ")}.`,
      );
    }
    return [...new Set(named.filter(isGithubAction))];
  },
});

export const githubActorType = cmd.extendType(cmd.string, {
  displayName: "USER",
  async from(value) {
    const actor = githubActor(value);
    if (actor === undefined) {
      fail(
        "Invalid --credentials-github-act-as value.",
        "Use a GitHub username, for example octocat, or a numeric GitHub user ID.",
      );
    }
    return actor;
  },
});

export const credentialsGithubRepository = cmd.option({
  long: "credentials-github-repository",
  type: cmd.optional({ ...cmd.string, displayName: "REPOSITORY" }),
  description: `With --credentials=github: the GitHub repository, as OWNER/REPOSITORY, to clone into the sandbox and give it Git and GitHub API access to, with Vercel managed credentials and no GitHub token inside the sandbox. Defaults to the repository of the current directory. Without --credentials-github-actions, the sandbox may: ${DEFAULT_GITHUB_ACTIONS.join(", ")}. (experimental)`,
});

export const credentialsGithubActions = cmd.option({
  long: "credentials-github-actions",
  type: cmd.optional(githubActionListType),
  description: `With --credentials=github: comma-separated actions the sandbox may perform on the repository. They replace the default actions, including Git access. A GitHub API action can be written without github:, so issues:read means github:issues:read. Supported: ${SANDBOX_GITHUB_CREDENTIAL_ACTIONS.join(", ")}. (experimental)`,
});

export const credentialsGithubActAs = cmd.option({
  long: "credentials-github-act-as",
  type: cmd.optional(githubActorType),
  description:
    "With --credentials=github: the GitHub username or numeric user ID the sandbox acts as, which also authors its commits. Defaults to the GitHub account connected to your Vercel account. (experimental)",
});

/**
 * The credentials JSON shape, shown in --help and in validation errors. A test
 * reads a file that uses every field listed here.
 */
export const CREDENTIALS_FILE_SCHEMA = `The file holds the SDK's credentials option as JSON. Keys marked ? are optional; unknown keys are rejected.
      credentials = { "npm"?: true, "aiGateway"?: true, "github"?: [grant, ...] }
      grant       = { "repositories"?: ["<OWNER/REPOSITORY>", ...], "actions": ["<action>", ...],
                      "actAs"?: "<GitHub username>" | "<numeric GitHub user ID>" }
    Each grant gives its actions on its repositories. Actions use their full names, as listed for --credentials-github-actions.
    In the SDK, "repositories" defaults to the repository identified in source.url.
    With --credentials-file, list repositories explicitly because the CLI does not set source.url.
    Example: {"github":[{"repositories":["acme/web"],"actions":["git:write","github:pull-request:create"],"actAs":"octocat"}]}`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// A key name is text from the file. Only a plain word is repeated, so that a
// crafted name cannot add lines to the output.
function unknownKeyIssues(
  value: Record<string, unknown>,
  known: readonly string[],
  path: string,
): string[] {
  return Object.keys(value)
    .filter((key) => !known.includes(key))
    .map((key) =>
      /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key)
        ? `${path === "" ? "" : `${path}.`}${key}: unknown key`
        : `${path === "" ? "" : `${path}: `}an unknown key whose name is not shown`,
    );
}

function listIssues(
  value: unknown,
  path: string,
  isValid: (item: string) => boolean,
  message: string,
): string[] {
  if (!Array.isArray(value)) {
    return [`${path}: must be a list`];
  }
  if (value.length === 0) {
    return [`${path}: must not be empty`];
  }
  return value.flatMap((item, index) =>
    typeof item === "string" && isValid(item)
      ? []
      : [`${path}[${index}]: ${message}`],
  );
}

function githubGrantIssues(grant: unknown, path: string): string[] {
  if (!isRecord(grant)) {
    return [`${path}: must be an object`];
  }
  return [
    ...unknownKeyIssues(grant, ["repositories", "actions", "actAs"], path),
    ...("repositories" in grant
      ? listIssues(
          grant.repositories,
          `${path}.repositories`,
          isGithubRepository,
          "must be OWNER/REPOSITORY",
        )
      : []),
    ...listIssues(
      grant.actions,
      `${path}.actions`,
      isGithubAction,
      "unsupported action",
    ),
    ...("actAs" in grant &&
    !(typeof grant.actAs === "string" && githubActor(grant.actAs) !== undefined)
      ? [`${path}.actAs: must be a GitHub username or a numeric user ID`]
      : []),
  ];
}

/**
 * Lists what stops a JSON value from being a credentials request. Issues name
 * the path of a problem, never its value.
 */
function credentialsIssues(json: unknown): string[] {
  if (!isRecord(json)) {
    return ["must be an object"];
  }
  if (Object.keys(json).length === 0) {
    return ["must request at least one of npm, aiGateway, or github"];
  }
  return [
    ...unknownKeyIssues(json, ["npm", "aiGateway", "github"], ""),
    ...("npm" in json && json.npm !== true ? ["npm: must be true"] : []),
    ...("aiGateway" in json && json.aiGateway !== true
      ? ["aiGateway: must be true"]
      : []),
    ...(!("github" in json)
      ? []
      : !Array.isArray(json.github)
        ? ["github: must be a list"]
        : json.github.flatMap((grant, index) =>
            githubGrantIssues(grant, `github[${index}]`),
          )),
  ];
}

/**
 * Reads a credentials request from a JSON file, or from stdin when `path` is
 * `-`. Errors name the file and the JSON path of a problem, never the content.
 */
export async function readCredentialsFile(
  path: string,
  read?: (path: string) => Promise<string>,
): Promise<SandboxCredentials> {
  const { json, source } = await readJsonInput(
    path,
    {
      option: "--credentials-file",
      subject: "credentials",
      verb: "are",
      shapeHint: CREDENTIALS_FILE_SCHEMA,
    },
    read,
  );

  const issues = credentialsIssues(json);
  if (issues.length > 0) {
    fail(
      [
        `The credentials in ${source} are invalid:`,
        ...issues.map((issue) => `  ${issue}`),
      ].join("\n"),
      CREDENTIALS_FILE_SCHEMA,
    );
  }
  const credentials = json as SandboxCredentials;
  return {
    ...credentials,
    ...(credentials.github && {
      github: credentials.github.map((grant) => ({
        ...grant,
        ...(grant.actAs !== undefined && { actAs: githubActor(grant.actAs) }),
      })),
    }),
  };
}

const credentialsFileType = cmd.extendType(cmd.string, {
  displayName: "FILE",
  async from(path) {
    return readCredentialsFile(path);
  },
});

export const credentialsFile = cmd.option({
  long: "credentials-file",
  type: cmd.optional(credentialsFileType),
  description: `Read the whole credentials request from a JSON file (use - for stdin). Use it for requests the other options cannot express, such as several repositories. Nothing is cloned into the sandbox. Cannot be combined with the other credentials options. (experimental)
    ${CREDENTIALS_FILE_SCHEMA}`,
});

export const credentialsArgs = {
  credentials,
  credentialsGithubRepository,
  credentialsGithubActions,
  credentialsGithubActAs,
  credentialsFile,
} as const;

export type CredentialsArgs = {
  [K in keyof typeof credentialsArgs]: ParsingInto<(typeof credentialsArgs)[K]>;
};
