import { Sandbox, type NetworkPolicy } from "@vercel/sandbox";
import { HttpError, errorResponse, readJson } from "./http.js";
import {
  ENVD_VERSION,
  ensureTimeout,
  getLiveSandbox,
  getSandbox,
  listItemState,
  type E2BState,
} from "./sandboxes.js";
import { sealAccessToken } from "./tokens.js";
import type { E2BHandlerOptions, VercelCredentials } from "./types.js";

const DEFAULT_TIMEOUT_SECONDS = 15;
const MEMORY_MB_PER_VCPU = 2048;
const MAX_LIST_LIMIT = 100;

interface Context {
  options: E2BHandlerOptions;
  credentials: VercelCredentials | undefined;
}

interface NewSandboxBody {
  templateID?: string;
  timeout?: number;
  cpuCount?: number;
  memoryMB?: number;
  autoPause?: boolean;
  allow_internet_access?: boolean;
  network?: {
    allowOut?: string[];
    denyOut?: string[];
    [key: string]: unknown;
  };
  metadata?: Record<string, string>;
  envVars?: Record<string, string>;
  mcp?: unknown;
  volumeMounts?: unknown[];
}

type Route = (
  ctx: Context,
  request: Request,
  params: { sandboxId: string },
) => Promise<Response>;

const routes: Array<[method: string, pattern: RegExp, route: Route]> = [
  ["POST", /^\/(?:v2\/)?sandboxes$/, createSandbox],
  ["GET", /^\/sandboxes$/, (ctx, req) => listSandboxes(ctx, req, ["running"])],
  ["GET", /^\/v2\/sandboxes$/, (ctx, req) => listSandboxes(ctx, req)],
  ["GET", /^\/sandboxes\/(?<sandboxId>[^/]+)$/, getSandboxInfo],
  ["DELETE", /^\/sandboxes\/(?<sandboxId>[^/]+)$/, killSandbox],
  ["POST", /^\/sandboxes\/(?<sandboxId>[^/]+)\/timeout$/, setTimeout],
  ["POST", /^\/sandboxes\/(?<sandboxId>[^/]+)\/refreshes$/, refreshSandbox],
  [
    "POST",
    /^\/(?:v2\/)?sandboxes\/(?<sandboxId>[^/]+)\/connect$/,
    connectSandbox,
  ],
  ["POST", /^\/sandboxes\/(?<sandboxId>[^/]+)\/resume$/, resumeSandbox],
  ["POST", /^\/sandboxes\/(?<sandboxId>[^/]+)\/pause$/, pauseSandbox],
  ["POST", /^\/sandboxes\/(?<sandboxId>[^/]+)\/fork$/, forkSandbox],
  ["GET", /^\/sandboxes\/(?<sandboxId>[^/]+)\/metrics$/, sandboxMetrics],
  ["GET", /^\/(?:v2\/)?sandboxes\/(?<sandboxId>[^/]+)\/logs$/, sandboxLogs],
];

export async function handleControlPlane(
  ctx: Context,
  request: Request,
  path: string,
): Promise<Response> {
  for (const [method, pattern, route] of routes) {
    const match = pattern.exec(path);
    if (!match) continue;
    if (request.method !== method) continue;
    const sandboxId = decodeURIComponent(match.groups?.sandboxId ?? "");
    return route(ctx, request, { sandboxId });
  }
  if (routes.some(([, pattern]) => pattern.test(path))) {
    return errorResponse(405, `method ${request.method} not allowed`);
  }
  return errorResponse(
    501,
    `${request.method} ${path} is not supported by the Vercel Sandbox E2B compatibility API`,
  );
}

async function createSandbox(ctx: Context, request: Request) {
  const body = await readJson<NewSandboxBody>(request);
  if (body.mcp !== undefined) {
    throw new HttpError(400, "mcp is not supported");
  }
  if (body.volumeMounts?.length) {
    throw new HttpError(400, "volumeMounts are not supported");
  }

  const templateId = body.templateID ?? "base";
  const image = resolveTemplate(ctx.options, templateId);
  const vcpus =
    body.cpuCount ??
    (body.memoryMB ? Math.ceil(body.memoryMB / MEMORY_MB_PER_VCPU) : undefined);
  const networkPolicy = toNetworkPolicy(body);
  const defaults = ctx.options.sandboxDefaults ?? {};

  const sandbox = await Sandbox.create({
    ...defaults,
    ...(image && { image }),
    timeout: (body.timeout ?? DEFAULT_TIMEOUT_SECONDS) * 1000,
    persistent: body.autoPause === true,
    ...(vcpus && { resources: { vcpus } }),
    ...(networkPolicy && { networkPolicy }),
    ...(body.envVars && { env: body.envVars }),
    ...(body.metadata && { tags: body.metadata }),
    ...ctx.credentials,
  });

  return Response.json(sandboxResponse(ctx, sandbox), { status: 201 });
}

async function listSandboxes(
  ctx: Context,
  request: Request,
  defaultStates: E2BState[] = ["running", "paused"],
) {
  const query = new URL(request.url).searchParams;
  const states = query.getAll("state").flatMap((s) => s.split(","));
  const wanted = new Set(states.length ? states : defaultStates);
  const metadata = parseMetadataQuery(query.get("metadata"));
  const [firstTag] = Object.entries(metadata);
  const limit = Math.min(
    Number(query.get("limit")) || MAX_LIST_LIMIT,
    MAX_LIST_LIMIT,
  );

  const page = await Sandbox.list({
    limit,
    cursor: query.get("nextToken") ?? undefined,
    sortBy: "createdAt",
    sortOrder: query.get("order") === "asc" ? "asc" : "desc",
    ...(firstTag && { tags: singleTag(firstTag[0], firstTag[1]) }),
    ...ctx.credentials,
  });

  const template = query.get("template");
  const sandboxes = page.sandboxes.flatMap((item) => {
    const state = listItemState(item);
    if (!state || !wanted.has(state)) return [];
    const tags = item.tags ?? {};
    if (Object.entries(metadata).some(([k, v]) => tags[k] !== v)) return [];
    const templateId = templateIdFor(ctx.options, item.image);
    if (template && template !== templateId) return [];
    return [
      {
        templateID: templateId,
        sandboxID: item.name,
        clientID: "vercel",
        startedAt: new Date(item.createdAt).toISOString(),
        endAt: new Date(item.expiresAt ?? item.updatedAt).toISOString(),
        cpuCount: item.vcpus ?? 0,
        memoryMB: item.memory ?? 0,
        diskSizeMB: 0,
        metadata: tags,
        state,
        envdVersion: ENVD_VERSION,
        pausedRetentionSeconds: null,
        expiresAt: null,
        volumeMounts: [],
      },
    ];
  });

  const headers = new Headers();
  if (page.pagination.next) headers.set("x-next-token", page.pagination.next);
  return Response.json(sandboxes, { headers });
}

async function getSandboxInfo(
  ctx: Context,
  _request: Request,
  { sandboxId }: { sandboxId: string },
) {
  const { sandbox, state } = await getLiveSandbox(sandboxId, ctx.credentials);
  return Response.json({
    templateID: templateIdFor(ctx.options, sandbox.image),
    sandboxID: sandbox.name,
    clientID: "vercel",
    startedAt: sandbox.createdAt.toISOString(),
    endAt: (sandbox.expiresAt ?? sandbox.updatedAt).toISOString(),
    envdVersion: ENVD_VERSION,
    envdAccessToken: sealAccessToken(
      ctx.options.secret,
      sandbox.name,
      ctx.credentials,
    ),
    allowInternetAccess: sandbox.networkPolicy !== "deny-all",
    domain: null,
    cpuCount: sandbox.vcpus ?? 0,
    memoryMB: sandbox.memory ?? 0,
    diskSizeMB: 0,
    metadata: sandbox.tags ?? {},
    state,
    lifecycle: {
      onTimeout: sandbox.persistent ? "pause" : "kill",
      autoResume: false,
    },
    pausedRetentionSeconds: null,
    expiresAt: null,
    volumeMounts: [],
  });
}

async function killSandbox(
  ctx: Context,
  _request: Request,
  { sandboxId }: { sandboxId: string },
) {
  const sandbox = await getSandbox(sandboxId, ctx.credentials);
  await sandbox.delete({ deleteOrphanSnapshots: true });
  return new Response(null, { status: 204 });
}

async function setTimeout(
  ctx: Context,
  request: Request,
  { sandboxId }: { sandboxId: string },
) {
  const { timeout } = await readJson<{ timeout?: number }>(request);
  const { sandbox, state } = await getLiveSandbox(sandboxId, ctx.credentials);
  if (state !== "running") {
    throw new HttpError(404, `sandbox "${sandboxId}" is not running`);
  }
  await ensureTimeout(sandbox, timeout);
  return new Response(null, { status: 204 });
}

async function refreshSandbox(
  ctx: Context,
  request: Request,
  { sandboxId }: { sandboxId: string },
) {
  const { duration } = await readJson<{ duration?: number }>(request);
  const { sandbox, state } = await getLiveSandbox(sandboxId, ctx.credentials);
  if (state !== "running") {
    throw new HttpError(404, `sandbox "${sandboxId}" is not running`);
  }
  await ensureTimeout(sandbox, duration);
  return new Response(null, { status: 204 });
}

async function connectSandbox(
  ctx: Context,
  request: Request,
  { sandboxId }: { sandboxId: string },
) {
  const { timeout } = await readJson<{ timeout?: number }>(request);
  const { sandbox, state } = await getLiveSandbox(sandboxId, ctx.credentials);
  const running =
    state === "running"
      ? sandbox
      : await getSandbox(sandboxId, ctx.credentials, { resume: true });
  await ensureTimeout(running, timeout);
  return Response.json(sandboxResponse(ctx, running), {
    status: state === "running" ? 200 : 201,
  });
}

async function resumeSandbox(
  ctx: Context,
  request: Request,
  { sandboxId }: { sandboxId: string },
) {
  const { timeout } = await readJson<{ timeout?: number }>(request);
  const { state } = await getLiveSandbox(sandboxId, ctx.credentials);
  if (state !== "paused") {
    throw new HttpError(409, `sandbox "${sandboxId}" is already running`);
  }
  const sandbox = await getSandbox(sandboxId, ctx.credentials, {
    resume: true,
  });
  await ensureTimeout(sandbox, timeout);
  return Response.json(sandboxResponse(ctx, sandbox), { status: 201 });
}

async function pauseSandbox(
  ctx: Context,
  _request: Request,
  { sandboxId }: { sandboxId: string },
) {
  const { sandbox, state } = await getLiveSandbox(sandboxId, ctx.credentials);
  if (state === "paused") {
    throw new HttpError(409, `sandbox "${sandboxId}" is already paused`);
  }
  if (!sandbox.persistent) {
    await sandbox.update({ persistent: true });
  }
  await sandbox.stop();
  return new Response(null, { status: 204 });
}

async function forkSandbox(
  ctx: Context,
  request: Request,
  { sandboxId }: { sandboxId: string },
) {
  const { timeout, count = 1 } = await readJson<{
    timeout?: number;
    count?: number;
  }>(request);
  if (!Number.isInteger(count) || count < 1 || count > 10) {
    throw new HttpError(400, "count must be an integer between 1 and 10");
  }
  await getLiveSandbox(sandboxId, ctx.credentials);
  const results = await Promise.all(
    Array.from({ length: count }, async () => {
      try {
        const fork = await Sandbox.fork({
          sourceSandbox: sandboxId,
          ...(timeout !== undefined && { timeout: timeout * 1000 }),
          ...ctx.credentials,
        });
        return { sandbox: sandboxResponse(ctx, fork) };
      } catch (error) {
        const status =
          (error as { response?: { status?: number } })?.response?.status ??
          500;
        const message = error instanceof Error ? error.message : String(error);
        return { error: { code: status, message } };
      }
    }),
  );
  return Response.json(results);
}

async function sandboxMetrics(
  ctx: Context,
  _request: Request,
  { sandboxId }: { sandboxId: string },
) {
  await getLiveSandbox(sandboxId, ctx.credentials);
  return Response.json([]);
}

async function sandboxLogs(
  ctx: Context,
  _request: Request,
  { sandboxId }: { sandboxId: string },
) {
  await getLiveSandbox(sandboxId, ctx.credentials);
  return Response.json({ logs: [], logEntries: [] });
}

function sandboxResponse(ctx: Context, sandbox: Sandbox) {
  return {
    templateID: templateIdFor(ctx.options, sandbox.image),
    sandboxID: sandbox.name,
    clientID: "vercel",
    envdVersion: ENVD_VERSION,
    envdAccessToken: sealAccessToken(
      ctx.options.secret,
      sandbox.name,
      ctx.credentials,
    ),
    trafficAccessToken: null,
    domain: null,
    cpuCount: sandbox.vcpus,
    memoryMB: sandbox.memory,
  };
}

function singleTag(key: string, value: string): { tag: string } {
  return { [key]: value } as { tag: string };
}

function templates(options: E2BHandlerOptions): Record<string, string | null> {
  return options.templates ?? { base: null };
}

function resolveTemplate(
  options: E2BHandlerOptions,
  templateId: string,
): string | undefined {
  const map = templates(options);
  if (!Object.hasOwn(map, templateId)) {
    throw new HttpError(
      400,
      `template "${templateId}" is not available; available templates: ${Object.keys(map).join(", ")}`,
    );
  }
  return map[templateId] ?? undefined;
}

/**
 * Reports the template a sandbox was created from. Vercel reports images
 * digest-pinned (`repo@sha256:...`), so templates are matched by repository.
 */
export function templateIdFor(
  options: E2BHandlerOptions,
  image: string | undefined,
): string {
  const entries = Object.entries(templates(options));
  const repository = (ref: string) =>
    ref.split("@")[0]!.replace(/:[^/:]+$/, "");
  if (image) {
    const match = entries.find(
      ([, ref]) => ref && repository(ref) === repository(image),
    );
    if (match) return match[0];
  }
  const fallback = entries.find(([, ref]) => ref === null);
  return fallback?.[0] ?? image ?? "base";
}

/**
 * The SDKs send metadata filters as a query string whose keys and values are
 * URI-encoded once more.
 */
export function parseMetadataQuery(
  value: string | null,
): Record<string, string> {
  if (!value) return {};
  const result: Record<string, string> = {};
  for (const [key, val] of new URLSearchParams(value)) {
    result[decodeURIComponent(key)] = decodeURIComponent(val);
  }
  return result;
}

const CIDR = /^[0-9a-f.:]+\/\d+$/i;

/**
 * Maps E2B egress settings to a Vercel network policy. E2B allows everything
 * by default and blocks CIDRs listed in `denyOut`, with `allowOut` punching
 * holes. Vercel policies are allow lists, so the supported shapes are "allow
 * everything" and "deny everything except `allowOut`".
 */
export function toNetworkPolicy(
  body: Pick<NewSandboxBody, "allow_internet_access" | "network">,
): NetworkPolicy | undefined {
  const allowOut = body.network?.allowOut ?? [];
  const denyOut = body.network?.denyOut ?? [];
  const denyAll =
    body.allow_internet_access === false ||
    denyOut.some((cidr) => cidr === "0.0.0.0/0" || cidr === "::/0");

  if (!denyAll) {
    if (denyOut.length > 0) {
      throw new HttpError(
        400,
        "network.denyOut is only supported with 0.0.0.0/0; list allowed destinations in network.allowOut instead",
      );
    }
    return undefined;
  }
  if (allowOut.length === 0) return "deny-all";
  const domains = allowOut.filter((entry) => !CIDR.test(entry));
  const cidrs = allowOut.filter((entry) => CIDR.test(entry));
  return {
    ...(domains.length && { allow: domains }),
    ...(cidrs.length && { subnets: { allow: cidrs } }),
  };
}
