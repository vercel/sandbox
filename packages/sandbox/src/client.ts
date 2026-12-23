import {
  Sandbox,
  APIError,
  Snapshot,
  Drive,
  withAuthHeaders,
} from "@vercel/sandbox";
import {
  isCustomBaseUrl,
  resolveBaseUrl,
} from "@vercel/sandbox/dist/auth/index.js";
import { version } from "./pkg";
import { authHeadersFor } from "./auth-headers";
import { withFreshAuthRetry } from "./util/fresh-auth-retry";
import { formatApiError } from "./util/format-error";
import { telemetry } from "./telemetry";
import { detectAgentName } from "./telemetry/agent";

type WithOptionalScope<P> = P extends { token: string }
  ? Omit<P, "teamId" | "projectId"> & { teamId?: string; projectId?: string }
  : P;

type ClientFn<F extends (...args: never[]) => unknown> = (
  params: WithOptionalScope<Parameters<F>[0]>,
) => ReturnType<F>;

/**
 * A {@link Sandbox} wrapper that adds user-agent headers, resolves
 * `VERCEL_SANDBOX_API_URL` with strict credential isolation for custom
 * endpoints, and normalizes errors.
 */
export const sandboxClient: {
  get: ClientFn<typeof Sandbox.get>;
  create: (
    params?: WithOptionalScope<
      NonNullable<Parameters<typeof Sandbox.create>[0]>
    >,
  ) => ReturnType<typeof Sandbox.create>;
  fork: ClientFn<typeof Sandbox.fork>;
  list: typeof Sandbox.list;
} = {
  get: (params) =>
    withErrorHandling(async () => {
      const sandbox = await Sandbox.get(
        prepareRequest({ resume: false, ...params }),
      );
      trackSession(sandbox, "attached");
      return sandbox;
    }),
  create: (params) =>
    withErrorHandling(async () => {
      const sandbox = await Sandbox.create(prepareRequest(params));
      trackSession(sandbox, "created");
      return sandbox;
    }),
  fork: (params) =>
    withErrorHandling(async () => {
      const sandbox = await Sandbox.fork(prepareRequest(params));
      trackSession(sandbox, "created");
      return sandbox;
    }),
  list: (params) =>
    withErrorHandling(() => Sandbox.list(prepareRequest(params))),
};

export const snapshotClient: {
  get: ClientFn<typeof Snapshot.get>;
  list: typeof Snapshot.list;
  tree: typeof Snapshot.tree;
} = {
  list: (params) =>
    withErrorHandling(() => Snapshot.list(prepareRequest(params))),
  get: (params) =>
    withErrorHandling(() => Snapshot.get(prepareRequest(params, false))),
  tree: (params) =>
    withErrorHandling(() => Snapshot.tree(prepareRequest(params))),
};

export const driveClient: {
  get: ClientFn<typeof Drive.get>;
  getOrCreate: ClientFn<typeof Drive.getOrCreate>;
  list: typeof Drive.list;
  fork(drive: Drive, params: Parameters<Drive["fork"]>[0]): Promise<Drive>;
  delete(drive: Drive): Promise<void>;
} = {
  get: (params) =>
    withErrorHandling(() => Drive.get(prepareDriveRequest(params))),
  getOrCreate: (params) =>
    withErrorHandling(() => Drive.getOrCreate(prepareDriveRequest(params))),
  list: (params) =>
    withErrorHandling(() => Drive.list(prepareDriveRequest(params))),
  delete: (drive) => withErrorHandling(() => drive.delete()),
  fork: (drive, params) => withErrorHandling(() => drive.fork(params)),
};

/**
 * Resolves `baseUrl` and auth headers for SDK calls. `args/scope.ts` guarantees
 * `teamId`/`projectId` are present for Vercel API origins and only omits them
 * on custom endpoints, which is why the boundary narrows `WithOptionalScope<T>`
 * back to `T` once `baseUrl` is resolved.
 */
function prepareRequest<T>(
  params: WithOptionalScope<T> | undefined,
  withUserAgent = true,
): T {
  const baseUrl = resolveBaseUrl(scopeField(params, "baseUrl"));
  updateScope(params, baseUrl);
  const getAuthHeaders = authHeadersFor(scopeField(params, "token"), baseUrl);
  return {
    ...(withUserAgent ? { fetch: fetchWithUserAgent } : {}),
    ...(getAuthHeaders ? { getAuthHeaders } : {}),
    ...params,
    baseUrl,
  } as T;
}

/** `Drive` has no `getAuthHeaders` option, so the provider wraps its `fetch`. */
function prepareDriveRequest<T>(params: WithOptionalScope<T> | undefined): T {
  const baseUrl = resolveBaseUrl();
  if (isCustomBaseUrl(baseUrl)) {
    throw new Error(
      "`sandbox drives` does not support custom VERCEL_SANDBOX_API_URL endpoints.",
    );
  }
  updateScope(params, baseUrl);
  const getAuthHeaders = authHeadersFor(scopeField(params, "token"), baseUrl);
  return {
    fetch: getAuthHeaders
      ? withAuthHeaders(fetchWithUserAgent, getAuthHeaders)
      : fetchWithUserAgent,
    ...params,
  } as T;
}

function scopeField(params: unknown, field: string): string | undefined {
  if (params && typeof params === "object" && field in params) {
    const value = (params as Record<string, unknown>)[field];
    if (typeof value === "string") return value;
  }
  return undefined;
}

function updateScope(params: unknown, baseUrl: string): void {
  telemetry.updateTeamId(scopeField(params, "teamId"));
  telemetry.updateProjectId(scopeField(params, "projectId"));
  // Never send custom endpoint tokens to vercel.com/api for identity lookups.
  if (isCustomBaseUrl(baseUrl)) {
    return;
  }
  const token = scopeField(params, "token");
  telemetry.resolveScopeIds(token);
  telemetry.resolveUserId(token);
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
