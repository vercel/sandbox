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
 * `github` in --credentials asks for GitHub access to the repository of the
 * current directory, and each --credentials-github-* option replaces one part
 * of that request. Without `github`, those options have nothing to change.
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

  const npm = providers?.includes("npm") ? { npm: true as const } : undefined;

  if (!providers?.includes("github")) {
    if (githubOptions.length > 0) {
      fail(
        `${githubOptions[0]} needs github in --credentials.`,
        "Add --credentials=github. The --credentials-github-* options change what it requests.",
      );
    }
    return npm ? { credentials: npm } : {};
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
        "Add --credentials-github-repository OWNER/REPOSITORY.",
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
    credentials: { ...npm, github: [grant] },
    source: { type: "git", url: `https://github.com/${repository}.git` },
    ...((credentialsGithubRepository === undefined ||
      actions === undefined) && {
      explicitOptions: [
        `--credentials=${providers.join(",")}`,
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
