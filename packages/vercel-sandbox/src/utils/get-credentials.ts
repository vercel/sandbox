import { getVercelOidcToken, getVercelOidcTokenSync } from "@vercel/oidc";
import { decodeBase64Url } from "./decode-base64-url.js";
import { z } from "zod";
import {
  cachedGenerateCredentials,
  shouldPromptForCredentials,
} from "./dev-credentials.js";
import { getEnvironmentCredentials } from "../auth/environment.js";
import { isCustomBaseUrl, resolveBaseUrl } from "../api-client/base-client.js";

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

function getCustomEndpointCredentials(resolvedBaseUrl: string): Credentials {
  // Only read credentials that were explicitly placed into this process's
  // runtime context or environment (`VERCEL_OIDC_TOKEN` via the sync lookup,
  // or `VERCEL_TOKEN` with team and project IDs). Never call the async
  // `getVercelOidcToken()`, which falls back to reading `.vercel/project.json`,
  // on-disk token caches, or stored Vercel CLI login to mint a token belonging
  // to the developer's Vercel account.
  try {
    const token = getVercelOidcTokenSync();
    return getCredentialsFromOIDCToken(token);
  } catch {
    const { token, teamId, projectId } = getEnvironmentCredentials();
    if (token && teamId && projectId) {
      return { token, teamId, projectId };
    }
    throw new Error(
      `Cannot use stored Vercel CLI credentials or interactive login with custom baseUrl "${resolvedBaseUrl}". Provide explicit credentials, or set VERCEL_OIDC_TOKEN or VERCEL_TOKEN (with VERCEL_ORG_ID/VERCEL_TEAM_ID and VERCEL_PROJECT_ID).`,
    );
  }
}

async function getVercelToken(opts: {
  teamId?: string;
  projectId?: string;
  baseUrl?: string;
}): Promise<Credentials> {
  const resolvedBaseUrl = resolveBaseUrl(opts.baseUrl);
  // A custom endpoint must never receive ambient Vercel credentials discovered
  // from `.vercel/` project links, on-disk OIDC caches, or stored CLI logins.
  if (isCustomBaseUrl(resolvedBaseUrl)) {
    return getCustomEndpointCredentials(resolvedBaseUrl);
  }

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
 * Allow to get credentials to access the Vercel API. Credentials can be
 * provided in three different ways:
 *
 * 1. By passing an object with the `teamId`, `token`, and `projectId` properties.
 * 2. By using an environment variable VERCEL_OIDC_TOKEN.
 * 3. By using the environment variables VERCEL_TOKEN, VERCEL_ORG_ID (or
 *    VERCEL_TEAM_ID), and VERCEL_PROJECT_ID.
 *
 * Earlier methods take precedence over later ones. If none of them provides
 * credentials, an error is thrown (or, in interactive local terminals against
 * Vercel's API, the SDK prompts to log in).
 */
export async function getCredentials(params?: unknown): Promise<Credentials> {
  const credentials = getCredentialsFromParams(params ?? {});
  if (credentials) {
    return credentials;
  }

  const oidcToken = await getVercelToken({
    teamId:
      params &&
      typeof params === "object" &&
      "teamId" in params &&
      typeof params.teamId === "string"
        ? params.teamId
        : undefined,
    projectId:
      params &&
      typeof params === "object" &&
      "projectId" in params &&
      typeof params.projectId === "string"
        ? params.projectId
        : undefined,
    baseUrl:
      params &&
      typeof params === "object" &&
      "baseUrl" in params &&
      typeof params.baseUrl === "string"
        ? params.baseUrl
        : undefined,
  });

  return oidcToken;
}

/**
 * Attempt to extract credentials from the provided parameters. Either all
 * required fields (`token`, `teamId`, and `projectId`) must be present
 * or none of them, otherwise an error is thrown.
 *
 * With `getAuthHeaders`, the provider authenticates each request, so `token`
 * is not required.
 */
function getCredentialsFromParams(params: unknown): Credentials | null {
  // Type guard: params must be an object
  if (!params || typeof params !== "object") {
    return null;
  }

  const hasToken = "token" in params && typeof params.token === "string";
  const hasAuthHeaders =
    "getAuthHeaders" in params && typeof params.getAuthHeaders === "function";

  const missing = [
    hasToken ? null : "token",
    "teamId" in params && typeof params.teamId === "string" ? null : "teamId",
    "projectId" in params && typeof params.projectId === "string"
      ? null
      : "projectId",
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
