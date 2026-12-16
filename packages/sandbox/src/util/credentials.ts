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

  const credentials: SandboxCredentials = {
    ...(providers?.includes("npm") && { npm: true }),
    ...(providers?.includes("ai-gateway") && { aiGateway: true }),
  };

  if (!providers?.includes("github")) {
    const orphan =
      repository !== undefined
        ? "--credentials-github-repository"
        : actions !== undefined
          ? "--credentials-github-actions"
          : actAs !== undefined
            ? "--credentials-github-act-as"
            : undefined;
    if (orphan !== undefined) {
      fail(
        `${orphan} needs github in --credentials.`,
        "Add --credentials=github. The --credentials-github-* options change what it requests.",
      );
    }
    return providers?.length ? { credentials } : {};
  }
  if (repository === undefined) {
    fail(
      "--credentials=github needs a repository.",
      "Add --credentials-github-repository OWNER/REPOSITORY.",
    );
  }
  checkGithubRepository(repository);

  return {
    credentials: {
      ...credentials,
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
    (args.credentials?.includes("github") ?? false) ||
    args.credentialsGithubRepository !== undefined ||
    args.credentialsGithubActions !== undefined ||
    args.credentialsGithubActAs !== undefined ||
    args.credentialsFile?.github !== undefined
  );
}
