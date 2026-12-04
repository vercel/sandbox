import { timingSafeEqual } from "node:crypto";
import { handleControlPlane } from "./control-plane.js";
import {
  ConnectError,
  asConnectError,
  isStreamingRequest,
  streamErrorResponse,
  unaryErrorResponse,
} from "./envd/connect.js";
import { SandboxNotRunningError, createEnvdContext } from "./envd/context.js";
import { handleEnvdHttp } from "./envd/files.js";
import { handleFilesystem } from "./envd/filesystem.js";
import { handleProcess } from "./envd/process.js";
import { SandboxNotFoundError, errorResponse, toHttpError } from "./http.js";
import { openAccessToken } from "./tokens.js";
import type {
  Authenticate,
  E2BHandlerOptions,
  VercelCredentials,
} from "./types.js";

const ENVD_PORT = 49983;
const RPC_PATH = /^\/(process\.Process|filesystem\.Filesystem)\/([A-Za-z]+)$/;

/**
 * Creates a fetch handler that serves the E2B API on top of Vercel Sandbox:
 * both the control plane (`E2B_API_URL`) and the in-sandbox envd API that
 * the E2B SDKs reach through `E2B_SANDBOX_URL`.
 *
 * @example
 * // app/[[...path]]/route.ts
 * import { createE2BHandler } from "@vercel/sandbox-e2b";
 *
 * const handler = createE2BHandler({
 *   secret: process.env.E2B_COMPAT_SECRET!,
 *   apiKey: process.env.E2B_COMPAT_API_KEY!,
 * });
 * export { handler as GET, handler as POST, handler as PUT, handler as DELETE };
 */
export function createE2BHandler(
  options: E2BHandlerOptions,
): (request: Request) => Promise<Response> {
  if (!options.secret || options.secret.length < 32) {
    throw new Error(
      "createE2BHandler: `secret` must be at least 32 characters",
    );
  }
  const authenticate =
    options.authenticate ?? apiKeyAuthenticator(options.apiKey);
  const basePath = (options.basePath ?? "").replace(/\/+$/, "");

  return async (request) => {
    const url = new URL(request.url);
    if (basePath && !url.pathname.startsWith(basePath)) {
      return errorResponse(404, "not found");
    }
    const path = url.pathname.slice(basePath.length) || "/";
    const sandboxId = sandboxIdFor(request, url);

    if (sandboxId) {
      return handleEnvd(options, request, sandboxId, path);
    }

    try {
      const apiKey = apiKeyFor(request);
      const auth = apiKey ? await authenticate(apiKey, request) : null;
      if (!auth) return errorResponse(401, "invalid API key");
      return await handleControlPlane(
        { options, credentials: auth.credentials },
        request,
        path,
      );
    } catch (error) {
      const httpError = toHttpError(error);
      return errorResponse(httpError.status, httpError.message);
    }
  };
}

async function handleEnvd(
  options: E2BHandlerOptions,
  request: Request,
  sandboxId: string,
  path: string,
): Promise<Response> {
  const rpc = RPC_PATH.exec(path);
  const streaming = rpc !== null && isStreamingRequest(request);

  const token = request.headers.get("x-access-token");
  const access = token && openAccessToken(options.secret, sandboxId, token);
  if (!access) {
    const error = new ConnectError("unauthenticated", "invalid access token");
    if (!rpc) return errorResponse(401, error.message);
    return streaming ? streamErrorResponse(error) : unaryErrorResponse(error);
  }

  const ctx = createEnvdContext(request, sandboxId, access.credentials);
  try {
    if (rpc) {
      const [, service, method] = rpc;
      return service === "process.Process"
        ? await handleProcess(ctx, method!, request)
        : await handleFilesystem(ctx, method!, request);
    }
    return await handleEnvdHttp(ctx, request, path);
  } catch (error) {
    if (
      error instanceof SandboxNotRunningError ||
      error instanceof SandboxNotFoundError
    ) {
      return Response.json(
        { sandboxId, message: (error as Error).message, code: 502 },
        { status: 502 },
      );
    }
    if (!rpc) {
      const httpError = toHttpError(error);
      return errorResponse(httpError.status, httpError.message);
    }
    const connectError = asConnectError(error);
    return streaming
      ? streamErrorResponse(connectError)
      : unaryErrorResponse(connectError);
  }
}

/**
 * The SDKs identify the sandbox with the `E2b-Sandbox-Id` header when they
 * use `E2B_SANDBOX_URL`, and with the host (`<port>-<sandboxId>.<domain>`)
 * when they derive sandbox URLs from `E2B_DOMAIN`.
 */
function sandboxIdFor(request: Request, url: URL): string | undefined {
  const header = request.headers.get("e2b-sandbox-id");
  if (header) return header;
  const host = request.headers.get("host") ?? url.host;
  const match = /^(\d+)-([a-z0-9_-]+)\./i.exec(host);
  if (match && Number(match[1]) === ENVD_PORT) return match[2];
  return undefined;
}

function apiKeyFor(request: Request): string | undefined {
  const apiKey = request.headers.get("x-api-key");
  if (apiKey) return apiKey;
  const authorization = request.headers.get("authorization");
  if (authorization?.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim() || undefined;
  }
  return undefined;
}

function apiKeyAuthenticator(
  apiKey: string | string[] | undefined,
): Authenticate {
  const keys = (Array.isArray(apiKey) ? apiKey : apiKey ? [apiKey] : []).map(
    (key) => Buffer.from(key),
  );
  if (keys.length === 0) {
    throw new Error("createE2BHandler: set `apiKey` or `authenticate`");
  }
  return (candidate) => {
    const value = Buffer.from(candidate);
    const valid = keys.some(
      (key) => key.length === value.length && timingSafeEqual(key, value),
    );
    return valid ? {} : null;
  };
}

/**
 * Authenticator for multi-tenant deployments where each E2B API key carries
 * the caller's own Vercel credentials, as `<teamId>:<projectId>:<token>`.
 */
export const vercelCredentialsFromApiKey: Authenticate = (apiKey) => {
  const [teamId, projectId, ...rest] = apiKey.split(":");
  const token = rest.join(":");
  if (!teamId || !projectId || !token) return null;
  const credentials: VercelCredentials = { teamId, projectId, token };
  return { credentials };
};
