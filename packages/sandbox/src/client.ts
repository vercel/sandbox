import {
  Sandbox,
  APIError,
  Snapshot,
  Drive,
  withAuthHeaders,
} from "@vercel/sandbox";
import { version } from "./pkg";
import { authHeadersFor } from "./auth-headers";
import { withFreshAuthRetry } from "./util/fresh-auth-retry";
import { formatApiError } from "./util/format-error";
import { telemetry } from "./telemetry";
import { detectAgentName } from "./telemetry/agent";

const VERCEL_API_BASE_URL = "https://api.vercel.com";

/**
 * A {@link Sandbox} wrapper that adds user-agent headers, pins the Vercel API
 * origin so project `.env` files cannot redirect stored CLI credentials, and
 * normalizes errors.
 */
export const sandboxClient: Pick<
  typeof Sandbox,
  "get" | "list" | "create" | "fork"
> = {
  get: (params) =>
    withErrorHandling(async () => {
      updateScope(params);
      const sandbox = await Sandbox.get({
        ...requestOptions(params),
        resume: false,
        ...params,
        baseUrl: VERCEL_API_BASE_URL,
      });
      trackSession(sandbox, "attached");
      return sandbox;
    }),
  create: (params) =>
    withErrorHandling(async () => {
      updateScope(params);
      const sandbox = await Sandbox.create({
        ...requestOptions(params),
        ...params,
        baseUrl: VERCEL_API_BASE_URL,
      });
      trackSession(sandbox, "created");
      return sandbox;
    }),
  fork: (params) =>
    withErrorHandling(async () => {
      updateScope(params);
      const sandbox = await Sandbox.fork({
        ...requestOptions(params),
        ...params,
        baseUrl: VERCEL_API_BASE_URL,
      });
      trackSession(sandbox, "created");
      return sandbox;
    }),
  list: (params) =>
    withErrorHandling(() => {
      updateScope(params);
      return Sandbox.list({
        ...requestOptions(params),
        ...params,
        baseUrl: VERCEL_API_BASE_URL,
      } as typeof params);
    }),
};

export const snapshotClient: Pick<typeof Snapshot, "get" | "list" | "tree"> = {
  list: (params) =>
    withErrorHandling(() => {
      updateScope(params);
      return Snapshot.list({
        ...requestOptions(params),
        ...params,
        baseUrl: VERCEL_API_BASE_URL,
      });
    }),
  get: (params) =>
    withErrorHandling(() => {
      updateScope(params);
      return Snapshot.get({
        ...authOptions(params),
        ...params,
        baseUrl: VERCEL_API_BASE_URL,
      });
    }),
  tree: (params) =>
    withErrorHandling(() => {
      updateScope(params);
      return Snapshot.tree({
        ...requestOptions(params),
        ...params,
        baseUrl: VERCEL_API_BASE_URL,
      });
    }),
};

export const driveClient: Pick<typeof Drive, "get" | "getOrCreate" | "list"> & {
  fork(drive: Drive, params: Parameters<Drive["fork"]>[0]): Promise<Drive>;
  delete(drive: Drive): Promise<void>;
} = {
  get: (params) =>
    withErrorHandling(() => {
      updateScope(params);
      return Drive.get({ ...driveRequestOptions(params), ...params });
    }),
  getOrCreate: (params) =>
    withErrorHandling(() => {
      updateScope(params);
      return Drive.getOrCreate({ ...driveRequestOptions(params), ...params });
    }),
  list: (params) =>
    withErrorHandling(() => {
      updateScope(params);
      return Drive.list({
        ...driveRequestOptions(params),
        ...params,
      } as typeof params);
    }),
  delete: (drive) => withErrorHandling(() => drive.delete()),
  fork: (drive, params) => withErrorHandling(() => drive.fork(params)),
};

function scopeField(params: unknown, field: string): string | undefined {
  if (params && typeof params === "object" && field in params) {
    const value = (params as Record<string, unknown>)[field];
    if (typeof value === "string") return value;
  }
  return undefined;
}

function updateScope(params: unknown): void {
  telemetry.updateTeamId(scopeField(params, "teamId"));
  telemetry.updateProjectId(scopeField(params, "projectId"));
  const token = scopeField(params, "token");
  telemetry.resolveScopeIds(token);
  telemetry.resolveUserId(token);
}

/** Authenticate with `createApp`'s `getAuthHeaders` when there's no token. */
function authOptions(params: unknown) {
  const getAuthHeaders = authHeadersFor(scopeField(params, "token"));
  return getAuthHeaders ? { getAuthHeaders } : {};
}

function requestOptions(params: unknown) {
  return { fetch: fetchWithUserAgent, ...authOptions(params) };
}

/** `Drive` has no `getAuthHeaders` option, so the provider wraps its `fetch`. */
function driveRequestOptions(params: unknown) {
  const getAuthHeaders = authHeadersFor(scopeField(params, "token"));
  return {
    fetch: getAuthHeaders
      ? withAuthHeaders(fetchWithUserAgent, getAuthHeaders)
      : fetchWithUserAgent,
  };
}

function trackSession(sandbox: Sandbox, origin: "created" | "attached"): void {
  try {
    telemetry.trackSandboxSession(sandbox.currentSession().sessionId, origin);
  } catch {
    // No active session on this instance; nothing to record.
  }
}

const fetchWithUserAgent: typeof globalThis.fetch = async (input, init) => {
  const headers = new Headers(
    init?.headers ??
      (input && typeof input === "object" && "headers" in input
        ? input?.headers
        : {}),
  );
  let agent = `vercel/sandbox-cli/${version}`;

  let existingAgent = headers.get("user-agent");

  if (telemetry.enabled) {
    // Attribute API traffic to the AI agent driving this invocation, if any,
    // so the server side can record it once ingestion support lands. The SDK
    // stamps its own phrase, so skip ours when one is already present.
    if (!existingAgent?.includes(" agent/")) {
      const aiAgent = await detectAgentName();
      if (aiAgent) {
        agent += ` agent/${aiAgent}`;
      }
    }
  } else if (existingAgent) {
    // The SDK gates its stamp on env vars only, so a config-file opt-out
    // (`sandbox telemetry disable`) must be enforced here: strip any agent
    // phrase from the header rather than trusting upstream gates.
    existingAgent = existingAgent.replace(/ agent\/\S+/g, "");
  }

  if (existingAgent) {
    agent += ` ${existingAgent}`;
  }

  headers.set("user-agent", agent);

  return fetch(input, { ...init, headers });
};

async function withErrorHandling<T>(factory: () => Promise<T>): Promise<T> {
  try {
    return await withFreshAuthRetry(factory);
  } catch (error) {
    if (error instanceof APIError) {
      throw await formatApiError(error);
    }
    throw error;
  }
}
