import { getVercelOidcToken } from "@vercel/oidc";
import { decodeBase64Url } from "./decode-base64-url.js";
import { z } from "zod";
import {
  cachedGenerateCredentials,
  shouldPromptForCredentials,
} from "./dev-credentials.js";
import { getEnvironmentCredentials } from "../auth/environment.js";
import { isCustomBaseUrl, resolveBaseUrl } from "../api-client/base-client.js";
import type { AuthHeadersProvider } from "../api-client/auth-headers.js";

export interface Credentials {
  /**
   * Authentication token for the Vercel API. It could be an OIDC token
   * or a personal access token.
   */
  token: string;
  /**
   * The ID of the project to associate Sandbox operations.
   */
  projectId: string;
  /**
   * The ID of the team to associate Sandbox operations.
   */
  teamId: string;
}

/**
 * Explicit credentials for a custom Sandbox API endpoint (`baseUrl`), where
 * `teamId` and `projectId` are optional.
 */
export type CustomEndpointCredentials =
  | {
      baseUrl: string;
      token: string;
      teamId?: string;
      projectId?: string;
    }
  | {
      baseUrl: string;
      getAuthHeaders: AuthHeadersProvider;
      token?: string;
      teamId?: string;
      projectId?: string;
    };

/**
 * Resolved credentials returned by {@link getCredentials}. `teamId` and
 * `projectId` are always present for Vercel API origins and optional for
 * custom Sandbox API endpoints.
 */
export interface ResolvedCredentials {
  token: string;
  projectId?: string;
  teamId?: string;
}

/**
 * Error thrown when OIDC context is not available in local development,
 * therefore we should guide how to ensure it is set up by linking a project
 */
export class LocalOidcContextError extends Error {
  name = "LocalOidcContextError";
  constructor(cause: unknown) {
    const message = [
      "Could not get credentials from OIDC context.",
      "Please link your Vercel project using `npx vercel link`.",
      "Then, pull an initial OIDC token with `npx vercel env pull`",
      "and retry.",
      "╰▶ Make sure you are loading `.env.local` correctly, or passing $VERCEL_OIDC_TOKEN directly.",
    ].join("\n");
    super(message, { cause });
  }
}

/**
 * Error thrown when OIDC context is not available in Vercel environment,
 * therefore we should guide how to set it up.
 */
export class VercelOidcContextError extends Error {
  name = "VercelOidcContextError";
  constructor(cause: unknown) {
    const message = [
      "Could not get credentials from OIDC context.",
      "Please make sure OIDC is set up for your project",
      "╰▶ Docs: https://vercel.com/docs/oidc",
    ].join("\n");
    super(message, { cause });
  }
}

function getCustomEndpointCredentials(
  resolvedBaseUrl: string,
  opts: { teamId?: string; projectId?: string } = {},
): ResolvedCredentials {
  // Custom endpoints never read ambient Vercel credentials (OIDC tokens from
  // runtime context, process.env.VERCEL_OIDC_TOKEN, .vercel/ project links, or
  // on-disk caches; VERCEL_TOKEN / VERCEL_ORG_ID / VERCEL_PROJECT_ID; stored
  // Vercel CLI logins; or interactive prompts).
  const sandboxApiToken =
    process.env.VERCEL_SANDBOX_API_TOKEN?.trim() || undefined;
  if (sandboxApiToken) {
    return {
      token: sandboxApiToken,
      teamId: opts.teamId,
      projectId: opts.projectId,
    };
  }

  throw new Error(
    `Cannot use ambient Vercel credentials, stored Vercel CLI logins, or interactive login with custom baseUrl "${resolvedBaseUrl}". Provide explicit credentials (\`token\` or \`getAuthHeaders\`) or set VERCEL_SANDBOX_API_TOKEN.`,
  );
}

async function getVercelToken(opts: {
  teamId?: string;
  projectId?: string;
}): Promise<Credentials> {
  try {
    const token = await getVercelOidcToken({
      team: opts.teamId,
      project: opts.projectId,
    });
    return getCredentialsFromOIDCToken(token);
  } catch (error) {
    const { token, teamId, projectId } = getEnvironmentCredentials();
    if (token && teamId && projectId) {
      return { token, teamId, projectId };
    }
    if (!shouldPromptForCredentials()) {
      if (process.env.VERCEL_URL) {
        throw new VercelOidcContextError(error);
      } else {
        throw new LocalOidcContextError(error);
      }
    }
    return await cachedGenerateCredentials(opts);
  }
}

/**
 * Resolve credentials for Sandbox API requests.
 *
 * Against Vercel's API (`https://api.vercel.com`, `https://vercel.com`):
 * 1. Explicit `token` (or `getAuthHeaders`), `teamId`, and `projectId` parameters.
 * 2. Vercel OIDC (`VERCEL_OIDC_TOKEN` / runtime context / linked `.vercel/` project).
 * 3. `VERCEL_TOKEN` with `VERCEL_ORG_ID` (or `VERCEL_TEAM_ID`) and `VERCEL_PROJECT_ID`.
 * 4. Interactive local login (in interactive terminals).
 *
 * Against a custom `baseUrl` / `VERCEL_SANDBOX_API_URL` (`teamId` and `projectId`
 * are optional; ambient Vercel OIDC tokens, `VERCEL_TOKEN`, and CLI logins are
 * never used):
 * 1. Explicit `token` or `getAuthHeaders` parameters (with optional `teamId` / `projectId`).
 * 2. `VERCEL_SANDBOX_API_TOKEN`.
 */
export async function getCredentials(
  params?: unknown,
): Promise<ResolvedCredentials> {
  const baseUrl =
    params &&
    typeof params === "object" &&
    "baseUrl" in params &&
    typeof params.baseUrl === "string"
      ? params.baseUrl
      : undefined;
  const resolvedBaseUrl = resolveBaseUrl(baseUrl);
  const customBaseUrl = isCustomBaseUrl(resolvedBaseUrl);

  const credentials = getCredentialsFromParams(params ?? {}, customBaseUrl);
  if (credentials) {
    return credentials;
  }

  const teamId =
    params &&
    typeof params === "object" &&
    "teamId" in params &&
    typeof params.teamId === "string"
      ? params.teamId
      : undefined;
  const projectId =
    params &&
    typeof params === "object" &&
    "projectId" in params &&
    typeof params.projectId === "string"
      ? params.projectId
      : undefined;

  if (customBaseUrl) {
    return getCustomEndpointCredentials(resolvedBaseUrl, { teamId, projectId });
  }

  return await getVercelToken({ teamId, projectId });
}

/**
 * Attempt to extract credentials from the provided parameters.
 *
 * For Vercel API origins, either all required fields (`token`, `teamId`, and
 * `projectId`) must be present or none of them, otherwise an error is thrown.
 * With `getAuthHeaders`, `token` is not required.
 *
 * For custom `baseUrl` endpoints, `teamId` and `projectId` are optional; any
 * explicit `token` or `getAuthHeaders` suffices.
 */
function getCredentialsFromParams(
  params: unknown,
  customBaseUrl: boolean,
): ResolvedCredentials | null {
  // Type guard: params must be an object
  if (!params || typeof params !== "object") {
    return null;
  }

  const hasToken = "token" in params && typeof params.token === "string";
  const hasAuthHeaders =
    "getAuthHeaders" in params && typeof params.getAuthHeaders === "function";
  const hasTeamId = "teamId" in params && typeof params.teamId === "string";
  const hasProjectId =
    "projectId" in params && typeof params.projectId === "string";

  if (customBaseUrl) {
    if (!hasToken && !hasAuthHeaders) {
      return null;
    }
    return {
      token: hasToken ? (params as any).token : "",
      teamId: hasTeamId ? (params as any).teamId : undefined,
      projectId: hasProjectId ? (params as any).projectId : undefined,
    };
  }

  const missing = [
    hasToken ? null : "token",
    hasTeamId ? null : "teamId",
    hasProjectId ? null : "projectId",
  ].filter((value) => value !== null);

  if (missing.length === 3) {
    return null;
  }

  const required = hasAuthHeaders
    ? missing.filter((value) => value !== "token")
    : missing;

  if (required.length === 0) {
    return {
      token: hasToken ? (params as any).token : "",
      projectId: (params as any).projectId,
      teamId: (params as any).teamId,
    };
  }

  throw new Error(
    `Missing credentials parameters to access the Vercel API: ${required.join(", ")}`,
  );
}

/**
 * Schema to validate the payload of the Vercel OIDC token where we expect
 * to find the `teamId` and `projectId`.
 */
export const schema = z.object({
  exp: z.number().optional().describe("Expiry timestamp (seconds since epoch)"),
  iat: z.number().optional().describe("Issued at timestamp"),
  owner_id: z.string(),
  project_id: z.string(),
});

/**
 * Extracts credentials from a Vercel OIDC token. The token is expected to be
 * a JWT with a payload that contains `project_id` and `owner_id`.
 *
 * @param token - The Vercel OIDC token.
 * @returns An object containing the token, projectId, and teamId.
 * @throws If the token is invalid or does not contain the required fields.
 */
function getCredentialsFromOIDCToken(token: string): Credentials {
  try {
    const payload = schema.parse(decodeBase64Url(token.split(".")[1]));
    return {
      token,
      projectId: payload.project_id,
      teamId: payload.owner_id,
    };
  } catch (error) {
    throw new Error(
      `Invalid Vercel OIDC token: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
