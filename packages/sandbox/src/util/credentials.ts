import type { SandboxCredentials } from "@vercel/sandbox";
import {
  DEFAULT_GITHUB_ACTIONS,
  checkGithubRepository,
  type CredentialsArgs,
} from "../args/credentials";
import { fail } from "./fail";

export interface CredentialsRequest {
  credentials?: SandboxCredentials;
  /** The repository to clone, when one option names a single repository. */
  source?: { type: "git"; url: string };
}

/**
 * Turns the credentials options into the creation request fields they stand
 * for. A request for nothing leaves both fields absent.
 */
export function buildCredentials(args: CredentialsArgs): CredentialsRequest {
  const {
    credentials: providers,
    credentialsGithubRepository: repository,
    credentialsGithubActions: actions,
    credentialsGithubActAs: actAs,
    credentialsFile,
  } = args;

  if (credentialsFile !== undefined) {
    if (
      providers !== undefined ||
      repository !== undefined ||
      actions !== undefined ||
      actAs !== undefined
    ) {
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

  if (repository === undefined) {
    const orphan =
      actions !== undefined
        ? "--credentials-github-actions"
        : actAs !== undefined
          ? "--credentials-github-act-as"
          : undefined;
    if (orphan !== undefined) {
      fail(
        `${orphan} needs a repository.`,
        "Add --credentials-github-repository OWNER/REPOSITORY.",
      );
    }
    return Object.keys(managed).length > 0 ? { credentials: managed } : {};
  }
  checkGithubRepository(repository);

  return {
    credentials: {
      ...managed,
      github: [
        {
          repositories: [repository],
          actions: actions ?? [...DEFAULT_GITHUB_ACTIONS],
          ...(actAs !== undefined && { actAs }),
        },
      ],
    },
    source: { type: "git", url: `https://github.com/${repository}.git` },
  };
}

/**
 * Whether the credentials options ask for GitHub access. Such a request can
 * only be honored by creating a sandbox.
 */
export function requestsGithubAccess(args: CredentialsArgs): boolean {
  return (
    args.credentialsGithubRepository !== undefined ||
    args.credentialsGithubActions !== undefined ||
    args.credentialsGithubActAs !== undefined ||
    args.credentialsFile?.github !== undefined
  );
}
