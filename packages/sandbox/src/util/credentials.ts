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

  const credentials: SandboxCredentials = {
    ...(providers?.includes("npm") && { npm: true }),
    ...(providers?.includes("ai-gateway") && { aiGateway: true }),
  };

  if (!providers?.includes("github")) {
    if (githubOptions.length > 0) {
      fail(
        `${githubOptions[0]} needs github in --credentials.`,
        "Add --credentials=github. The --credentials-github-* options change what it requests.",
      );
    }
    return providers?.length ? { credentials } : {};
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
    credentials: { ...credentials, github: [grant] },
    source: { type: "git", url: `https://github.com/${repository}.git` },
  };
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
