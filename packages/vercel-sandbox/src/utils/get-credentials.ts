import { getVercelOidcToken } from "@vercel/oidc";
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

async function getVercelToken(opts: {
  teamId?: string;
  projectId?: string;
  baseUrl?: string;
}): Promise<Credentials> {
  const resolvedBaseUrl = resolveBaseUrl(opts.baseUrl);
  const customBaseUrl = isCustomBaseUrl(resolvedBaseUrl);
  try {
    const token = await getVercelOidcToken({
      team: opts.teamId,
      project: opts.projectId,
    });
    return getCredentialsFromOIDCToken(token);
  } catch (error) {
    if (!shouldPromptForCredentials()) {
      const { token, teamId, projectId } = getEnvironmentCredentials();
      if (token && teamId && projectId) {
        return { token, teamId, projectId };
      }
      if (process.env.VERCEL_URL) {
        throw new VercelOidcContextError(error);
      } else {
        throw new LocalOidcContextError(error);
      }
    }
    if (customBaseUrl) {
      throw new Error(
        `Cannot use stored Vercel CLI credentials or interactive login with custom baseUrl "${resolvedBaseUrl}". Provide explicit credentials, or set VERCEL_SANDBOX_API_TOKEN or VERCEL_OIDC_TOKEN.`,
      );
    }
    return await cachedGenerateCredentials(opts);
  }
}

/**
 * Allow to get credentials to access the Vercel API. Credentials can be
 * provided in four different ways:
 *
 * 1. By passing an object with the `teamId`, `token`, and `projectId` properties.
 * 2. When targeting a custom API endpoint (`baseUrl` or `VERCEL_SANDBOX_API_URL`
 *    outside Vercel's API origins), by setting `VERCEL_SANDBOX_API_TOKEN`.
 * 3. By using an environment variable VERCEL_OIDC_TOKEN.
 * 4. Where the SDK can't prompt for a login, such as in CI, by using the
 *    environment variables VERCEL_TOKEN, VERCEL_ORG_ID (or VERCEL_TEAM_ID),
 *    and VERCEL_PROJECT_ID.
 *
 * Earlier methods take precedence over later ones. If none of them provides
 * credentials, an error is thrown.
 */
export async function getCredentials(params?: unknown): Promise<Credentials> {
  const credentials = getCredentialsFromParams(params ?? {});
  if (credentials) {
    return credentials;
  }

  const customEndpointCredentials = getCustomEndpointCredentials(params);
  if (customEndpointCredentials) {
    return customEndpointCredentials;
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
 * Resolve a dedicated bearer token for a custom Sandbox API endpoint (`baseUrl`
 * or `VERCEL_SANDBOX_API_URL` outside Vercel's own API origins).
 *
 * Keeping custom-endpoint auth in `VERCEL_SANDBOX_API_TOKEN` lets local daemons
 * redirect an unmodified `@vercel/sandbox` app without touching process-wide
 * `VERCEL_OIDC_TOKEN` / `VERCEL_TOKEN` credentials or triggering interactive
 * Vercel login prompts, while reverse proxies that only set
 * `VERCEL_SANDBOX_API_URL` continue to use normal Vercel authentication.
 */
function getCustomEndpointCredentials(params: unknown): Credentials | null {
  const envToken = process.env.VERCEL_SANDBOX_API_TOKEN?.trim();
  if (!envToken) {
    return null;
  }

  const baseUrl =
    params &&
    typeof params === "object" &&
    "baseUrl" in params &&
    typeof params.baseUrl === "string"
      ? params.baseUrl
      : undefined;

  const resolvedBaseUrl = resolveBaseUrl(baseUrl);
  if (!isCustomBaseUrl(resolvedBaseUrl)) {
    return null;
  }

  return {
    token: envToken,
    teamId: "",
    projectId: "",
  };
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
