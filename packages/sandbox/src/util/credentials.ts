import type { SandboxCredentials } from "@vercel/sandbox";
import {
  DEFAULT_GITHUB_ACTIONS,
  checkGithubRepository,
  type CredentialsArgs,
} from "../args/credentials";
import { fail } from "./fail";
import {
  inferGithubRepository,
  type InferredGithubRepository,
} from "./github-repository";

export interface CredentialsRequest {
  credentials?: SandboxCredentials;
  /** The repository to clone, when the options name a single repository. */
  source?: { type: "git"; url: string };
  /**
   * The credentials options that state this request in full, present when
   * the repository or the actions were filled in for the caller.
   */
  explicitOptions?: string[];
}

/**
 * Turns the credentials options into the creation request fields they stand
 * for. A request for nothing leaves every field absent.
 *
 * `github` in --credentials asks for the defaults, and the
 * --credentials-github-* options ask for stated values, so giving both is an
 * error rather than a merge.
 */
export async function buildCredentials(
  args: CredentialsArgs,
  inferRepository: () => Promise<InferredGithubRepository> = inferGithubRepository,
): Promise<CredentialsRequest> {
  const {
    credentials: providers,
    credentialsGithubRepository,
    credentialsGithubActions: actions,
    credentialsGithubActAs: actAs,
    credentialsFile,
  } = args;
  const githubOptions = [
    credentialsGithubRepository !== undefined &&
      "--credentials-github-repository",
    actions !== undefined && "--credentials-github-actions",
    actAs !== undefined && "--credentials-github-act-as",
  ].filter((option) => option !== false);

  if (credentialsFile !== undefined) {
    if (providers !== undefined || githubOptions.length > 0) {
      fail(
        "Cannot combine --credentials-file with other credentials options.",
        "Put the whole request in the file. It replaces --credentials, --credentials-github-repository, --credentials-github-actions, and --credentials-github-act-as.",
      );
    }
    return { credentials: credentialsFile };
  }

  const managed: SandboxCredentials = {
    ...(providers?.includes("npm") && { npm: true }),
    ...(providers?.includes("ai-gateway") && { aiGateway: true }),
  };
  const managedProviders = (providers ?? []).filter(
    (provider) => provider !== "github",
  );
  const githubDefaults = providers?.includes("github") ?? false;

  if (githubDefaults && githubOptions.length > 0) {
    fail(
      `Cannot combine --credentials=github with ${githubOptions.join(", ")}.`,
      "github in --credentials requests the default GitHub access. To choose the repository, actions, or account yourself, remove github from --credentials and keep the --credentials-github-* options.",
    );
  }
  if (!githubDefaults && githubOptions.length === 0) {
    return Object.keys(managed).length > 0 ? { credentials: managed } : {};
  }

  if (credentialsGithubRepository !== undefined) {
    checkGithubRepository(credentialsGithubRepository);
  }
  let repository = credentialsGithubRepository;
  if (repository === undefined) {
    const inferred = await inferRepository();
    if (inferred.repository === undefined) {
      fail(
        `Cannot find a GitHub repository in the current directory: ${inferred.reason}.`,
        `${githubDefaults ? "Replace github in --credentials with" : "Add"} --credentials-github-repository OWNER/REPOSITORY.`,
      );
    }
    repository = inferred.repository;
  }
  const grant = {
    repositories: [repository],
    actions: actions ?? [...DEFAULT_GITHUB_ACTIONS],
    ...(actAs !== undefined && { actAs }),
  };

  return {
    credentials: { ...managed, github: [grant] },
    source: { type: "git", url: `https://github.com/${repository}.git` },
    ...((credentialsGithubRepository === undefined ||
      actions === undefined) && {
      explicitOptions: [
        ...(managedProviders.length > 0
          ? [`--credentials=${managedProviders.join(",")}`]
          : []),
        `--credentials-github-repository=${repository}`,
        `--credentials-github-actions=${grant.actions.join(",")}`,
        ...(actAs !== undefined
          ? [`--credentials-github-act-as=${actAs}`]
          : []),
      ],
    }),
  };
}

/**
 * Renders the command that states a credentials request in full, for a person
 * to edit and run. The team and project can come from a checkout's
 * `.vercel/project.json`, and no quoting is safe in every shell, so the
 * command exists only when every argument is plain text that no shell reads
 * as syntax.
 */
export function renderEditCommand(
  scope: { team: string; project: string },
  explicitOptions: readonly string[],
): string | undefined {
  const args = [
    `--scope=${scope.team}`,
    `--project=${scope.project}`,
    ...explicitOptions,
  ];
  return args.every((arg) => /^--[a-z-]+=[A-Za-z0-9_@+:,./-]+$/.test(arg))
    ? ["sandbox", "create", ...args].join(" ")
    : undefined;
}

/**
 * Whether the credentials options ask for GitHub access. Such a request can
 * only be honored by creating a sandbox.
 */
export function requestsGithubAccess(args: CredentialsArgs): boolean {
  return (
    (args.credentials?.includes("github") ?? false) ||
    args.credentialsGithubRepository !== undefined ||
    args.credentialsGithubActions !== undefined ||
    args.credentialsGithubActAs !== undefined ||
    args.credentialsFile?.github !== undefined
  );
}
