import { randomUUID } from "node:crypto";
import type { DriveSnapshotMetadata } from "@vercel/sandbox";
import { Executor, type RunArgs } from "./executor.js";
import { handlersToCustomCommands } from "../handlers.js";
import type { CommandHandler } from "../handlers.js";
import { apiError, empty, json } from "./http.js";
import { ndjson } from "./ndjson.js";
import { extractTarGz } from "./tar.js";
import { captureFileSystem, restoreFileSystem } from "./snapshot-fs.js";
import {
  commandPayload,
  drivePayload,
  routesPayload,
  sandboxPayload,
  sessionPayload,
  snapshotPayload,
} from "./payloads.js";
import {
  createUserState,
  type CommandRecord,
  type DriveRecord,
  type SandboxRecord,
  type SessionRecord,
  type SnapshotFileEntry,
  type SnapshotRecord,
} from "./registry.js";

const DEFAULT_CWD = "/vercel/sandbox";
const REGION = "iad1";

function newId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "")}`;
}

/**
 * Mirrors the server validation: failover regions cannot include the region
 * the sandbox runs in.
 *
 * `region` is the region the collision is checked against, and is only defined
 * when it is one the caller can act on: a value it sent, or (on fork) one it
 * can read off the source. An overlap with a default region is filtered on
 * read instead, see {@link sanitizeFailoverRegions}.
 */
function validateFailoverRegions(
  region: string | undefined,
  failoverRegions?: string[],
): Response | undefined {
  if (region !== undefined && failoverRegions?.includes(region)) {
    return apiError(
      400,
      "bad_request",
      `failoverRegions must not include the sandbox region: ${region}`,
    );
  }
  return undefined;
}

/** An empty mounts object clears the mounts, matching the API. */
function normalizeMounts(
  mounts: SandboxRecord["mounts"],
): SandboxRecord["mounts"] {
  return mounts && Object.keys(mounts).length > 0 ? mounts : undefined;
}

interface CreateBody {
  name?: string;
  ports?: number[];
  timeout?: number;
  resources?: { vcpus?: number };
  runtime?: string;
  image?: string;
  persistent?: boolean | "processes";
  networkPolicy?: unknown;
  networkId?: string;
  env?: Record<string, string>;
  tags?: Record<string, string>;
  mounts?: SandboxRecord["mounts"];
  snapshotExpiration?: number;
  keepLastSnapshots?: {
    count: number;
    expiration?: number;
    deleteEvicted?: boolean;
  };
  region?: string;
  failoverRegions?: string[];
  source?: { type: "git" | "tarball" | "snapshot"; snapshotId?: string };
}

/**
 * A command started with `attachStdin`. just-bash takes stdin up front, so
 * writes are buffered and the command runs once stdin is closed.
 */
interface PendingCommand {
  run: RunArgs;
  executor: Executor;
  stdin: Buffer[];
  bytesWritten: number;
  closed: boolean;
  done: Promise<void>;
  settle: () => void;
}

interface CreateDriveBody {
  projectId: string;
  region?: string;
  maxSizeBytes?: number;
}

/**
 * A stateful in-memory implementation of the Vercel Sandbox HTTP API,
 * backed by just-bash. Inject {@link MockServer.fetch} into the real
 * `@vercel/sandbox` SDK and every operation runs locally — no network, no
 * credentials, no provisioning.
 */
export class MockServer {
  readonly credentials = {
    // A non-JWT token so the SDK never attempts an OIDC refresh.
    token: "mock-sandbox-token",
    teamId: "mock-team",
    projectId: "mock-project",
  };

  #sandboxes = new Map<string, SandboxRecord>();
  #sessions = new Map<string, SessionRecord>();
  #snapshots = new Map<string, SnapshotRecord>();
  #drives = new Map<string, DriveRecord>();
  #driveSnapshots = new Map<string, DriveSnapshotMetadata>();
  #commands = new Map<string, CommandRecord>();
  #pending = new Map<string, PendingCommand>();
  /** FS persisted across stop→resume, keyed by sandbox name. */
  #disks = new Map<string, SnapshotFileEntry[]>();

  #defaultHandlers: CommandHandler[] = [];
  #runtimeHandlers: CommandHandler[] = [];

  /** A `fetch` drop-in that serves the Sandbox API from memory. */
  readonly fetch: typeof globalThis.fetch = (input, init) =>
    this.#handle(input, init);

  /** Handlers applied to every sandbox created afterwards (see `setupSandbox`). */
  setDefaultHandlers(handlers: CommandHandler[]): void {
    this.#defaultHandlers = handlers;
  }

  /** Prepend one-off handlers (see the `use` method of `setupSandbox`). */
  use(handlers: CommandHandler[]): void {
    this.#runtimeHandlers.unshift(...handlers);
  }

  /** Reset all in-memory state — sandboxes, snapshots, and one-off handlers. */
  reset(): void {
    this.#sandboxes.clear();
    this.#sessions.clear();
    this.#snapshots.clear();
    this.#drives.clear();
    this.#driveSnapshots.clear();
    for (const id of this.#pending.keys()) this.#killPending(id, 9);
    this.#commands.clear();
    this.#disks.clear();
    this.#runtimeHandlers = [];
  }

  async #handle(
    input: Parameters<typeof globalThis.fetch>[0],
    init?: Parameters<typeof globalThis.fetch>[1],
  ): Promise<Response> {
    const url = new URL(typeof input === "string" ? input : input.toString());
    const method = (init?.method ?? "GET").toUpperCase();
    const segments = url.pathname
      .replace(/^\/api/, "")
      .split("/")
      .filter(Boolean);
    if (segments[0] === "v1" && segments[1] === "drives")
      return this.#driveRoutes(method, segments.slice(2), url, init);

    // Expect ["v2", "sandboxes", ...rest]
    const rest = segments.slice(2);

    if (rest[0] === "sessions")
      return this.#sessionRoutes(method, rest.slice(1), url, init);
    if (rest[0] === "snapshots")
      return this.#snapshotRoutes(method, rest.slice(1), url);
    if (rest.length === 0) {
      if (method === "POST") return this.#createSandbox(init);
      if (method === "GET") return this.#listSandboxes(url);
    }
    // /v2/sandboxes/:name
    const name = decodeURIComponent(rest[0]);
    if (rest[1] === "fork" && method === "POST")
      return this.#forkSandbox(name, init);
    if (method === "GET") return this.#getSandbox(name, url);
    if (method === "PATCH") return this.#updateSandbox(name, init);
    if (method === "DELETE") return this.#deleteSandbox(name, url);

    return apiError(404, "not_found", `No route for ${method} ${url.pathname}`);
  }

  // ---- drives --------------------------------------------------------------

  #driveRoutes(
    method: string,
    parts: string[],
    url: URL,
    init?: RequestInit,
  ): Response {
    if (parts.length === 0 && method === "GET") {
      const namePrefix = url.searchParams.get("namePrefix");
      const drives = [...this.#drives.values()]
        .filter((drive) => !namePrefix || drive.name.startsWith(namePrefix))
        .map(drivePayload);
      return json({
        drives,
        pagination: { count: drives.length, next: null },
      });
    }

    const identifier = decodeURIComponent(parts[0] ?? "");
    if (!identifier) {
      return apiError(
        404,
        "not_found",
        `No route for ${method} ${url.pathname}`,
      );
    }

    if (parts[1] === "snapshots") {
      return this.#driveSnapshotRoutes(
        method,
        identifier,
        parts.slice(2),
        url,
        init,
      );
    }

    const projectId = url.searchParams.get("projectId");
    if (method === "GET" && parts.length === 1) {
      const drive = this.#drives.get(identifier);
      if (!drive || drive.projectId !== projectId) {
        return apiError(404, "not_found", "Drive not found.");
      }
      return json({ drive: drivePayload(drive) });
    }

    if (method === "POST" && parts.length === 2 && parts[1] === "fork") {
      const parentDrive = this.#drives.get(identifier);
      if (!parentDrive || parentDrive.projectId !== projectId) {
        return apiError(404, "not_found", "Drive not found.");
      }

      return this.#forkDrive(parentDrive, init);
    }

    if (method === "POST" && parts.length === 1) {
      const existingDrive = this.#drives.get(identifier);
      if (existingDrive) return json({ drive: drivePayload(existingDrive) });

      const body = readJson<CreateDriveBody>(init);
      const now = Date.now();
      const drive: DriveRecord = {
        id: newId("drive"),
        name: identifier,
        projectId: body.projectId,
        region: body.region ?? REGION,
        maxSizeBytes: body.maxSizeBytes ?? 100 * 1024 ** 3,
        createdAt: now,
        updatedAt: now,
      };
      this.#drives.set(drive.name, drive);
      return json({ drive: drivePayload(drive) });
    }

    if (method === "DELETE" && parts.length === 1) {
      const drive = [...this.#drives.values()].find(
        (drive) => drive.id === identifier && drive.projectId === projectId,
      );
      if (!drive) return apiError(404, "not_found", "Drive not found.");

      this.#drives.delete(drive.name);
      return json({ drive: drivePayload(drive) });
    }

    return apiError(404, "not_found", `No route for ${method} ${url.pathname}`);
  }

  #forkDrive(parentDrive: DriveRecord, init?: RequestInit): Response {
    const { name } = readJson<{ name: string }>(init);
    if (this.#drives.has(name)) {
      return apiError(409, "conflict", `Drive "${name}" already exists.`);
    }

    const now = Date.now();
    const drive: DriveRecord = {
      id: newId("drive"),
      name,
      projectId: parentDrive.projectId,
      region: parentDrive.region,
      maxSizeBytes: parentDrive.maxSizeBytes,
      parentDriveId: parentDrive.id,
      rootDriveId: parentDrive.rootDriveId ?? parentDrive.id,
      createdAt: now,
      updatedAt: now,
    };
    this.#drives.set(drive.name, drive);
    return json({ drive: drivePayload(drive) });
  }

  #driveSnapshotRoutes(
    method: string,
    driveIdentifier: string,
    parts: string[],
    url: URL,
    init?: RequestInit,
  ): Response {
    const body =
      method === "POST" && parts.length === 0
        ? readJson<{ projectId?: string; name?: string }>(init)
        : undefined;
    const projectId = body?.projectId ?? url.searchParams.get("projectId");
    const snapshotIdentifier = decodeURIComponent(parts[0] ?? "");

    if (method === "DELETE" && parts.length === 1) {
      const snapshot = this.#driveSnapshots.get(snapshotIdentifier);
      if (
        !snapshot ||
        snapshot.driveId !== driveIdentifier ||
        snapshot.projectId !== projectId
      ) {
        return apiError(404, "not_found", "Drive snapshot not found.");
      }
      this.#driveSnapshots.delete(snapshot.id);
      return json({ snapshot });
    }

    const drive = this.#drives.get(driveIdentifier);
    if (!drive || drive.projectId !== projectId) {
      return apiError(404, "not_found", "Drive not found.");
    }

    const snapshots = [...this.#driveSnapshots.values()].filter(
      (snapshot) => snapshot.driveId === drive.id,
    );
    if (body) {
      const { name } = body;
      if (typeof name !== "string" || !name.trim()) {
        return apiError(400, "bad_request", "Drive snapshot name is required.");
      }
      if (snapshots.some((snapshot) => snapshot.name === name)) {
        return apiError(
          409,
          "conflict",
          `Drive snapshot "${name}" already exists.`,
        );
      }
      const snapshot: DriveSnapshotMetadata = {
        id: newId("drive_snap"),
        name,
        driveId: drive.id,
        driveName: drive.name,
        projectId: drive.projectId,
        region: drive.region,
        maxSizeBytes: drive.maxSizeBytes,
        sizeBytes: 0,
        createdAt: Date.now(),
      };
      this.#driveSnapshots.set(snapshot.id, snapshot);
      return json({ snapshot }, 201);
    }

    if (method === "GET" && parts.length === 0) {
      return json({
        snapshots,
        pagination: { count: snapshots.length, next: null },
      });
    }

    const snapshot = snapshots.find(({ name }) => name === snapshotIdentifier);
    if (!snapshot) {
      return apiError(404, "not_found", "Drive snapshot not found.");
    }
    if (method === "GET" && parts.length === 1) return json({ snapshot });
    if (method === "POST" && parts.length === 2 && parts[1] === "fork") {
      return this.#forkDrive(drive, init);
    }
    return apiError(404, "not_found", `No route for ${method} ${url.pathname}`);
  }

  // ---- sandbox lifecycle ---------------------------------------------------

  async #createSandbox(init?: RequestInit): Promise<Response> {
    const body = readJson<CreateBody>(init);
    const name = body.name ?? `sandbox-${randomUUID()}`;
    const ports = body.ports ?? [];

    // Only the requested region is checked: an overlap with the default region
    // is not something the caller can act on, so it is filtered on read.
    const region = body.region ?? REGION;
    const failoverError = validateFailoverRegions(
      body.region,
      body.failoverRegions,
    );
    if (failoverError) return failoverError;

    const record: SandboxRecord = {
      name,
      persistent:
        body.persistent === undefined ? false : body.persistent !== false,
      region,
      failoverRegions: body.failoverRegions,
      vcpus: body.resources?.vcpus ?? 2,
      memory: 2048,
      runtime: body.runtime,
      timeout: body.timeout ?? 300_000,
      tags: body.tags,
      mounts: normalizeMounts(body.mounts),
      networkPolicy: body.networkPolicy,
      networkId: body.networkId,
      cwd: DEFAULT_CWD,
      env: body.env,
      ports,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      snapshotExpiration: body.snapshotExpiration,
      keepLastSnapshots: body.keepLastSnapshots,
      sessionId: "",
      users: createUserState(),
    };

    let restore: SnapshotFileEntry[] | undefined;
    if (body.source?.type === "snapshot" && body.source.snapshotId) {
      const snapshot = this.#snapshots.get(body.source.snapshotId);
      if (!snapshot || snapshot.status === "deleted") {
        return apiError(
          410,
          "snapshot_not_found",
          `Snapshot not found: ${body.source.snapshotId}`,
        );
      }
      restore = snapshot.files;
      record.sourceSnapshotId = snapshot.id;
      record.runtime = snapshot.runtime;
    }

    const session = await this.#startSession(record, {
      sourceSnapshotId: record.sourceSnapshotId,
      restore,
    });
    this.#sandboxes.set(name, record);

    return json({
      sandbox: sandboxPayload(record, session),
      session: sessionPayload(session),
      routes: routesPayload(name, ports),
      resumed: false,
    });
  }

  async #forkSandbox(
    sourceName: string,
    init?: RequestInit,
  ): Promise<Response> {
    const source = this.#sandboxes.get(sourceName);
    if (!source)
      return apiError(404, "not_found", `Sandbox not found: ${sourceName}`);

    const body = readJson<CreateBody>(init);
    const name = body.name ?? `sandbox-${randomUUID()}`;

    // Each side is copied independently, so the fork can end up with a region
    // and a failover set that collide. Both values are ones the caller either
    // sent or can read off the source, so the combination is rejected.
    const region = body.region ?? source.region;
    const failoverRegions = body.failoverRegions ?? source.failoverRegions;
    const failoverError = validateFailoverRegions(region, failoverRegions);
    if (failoverError) return failoverError;

    // Copy the source's config; any body field overrides the copied value.
    const record: SandboxRecord = {
      name,
      persistent:
        body.persistent === undefined
          ? source.persistent
          : body.persistent !== false,
      region,
      failoverRegions,
      vcpus: body.resources?.vcpus ?? source.vcpus,
      memory: source.memory,
      runtime: body.image === undefined ? source.runtime : undefined,
      timeout: body.timeout ?? source.timeout,
      tags: body.tags ?? source.tags,
      networkPolicy: body.networkPolicy ?? source.networkPolicy,
      networkId: body.networkId ?? source.networkId,
      cwd: source.cwd,
      env: body.env ?? source.env,
      ports: body.ports ?? source.ports,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      snapshotExpiration: body.snapshotExpiration ?? source.snapshotExpiration,
      keepLastSnapshots: body.keepLastSnapshots ?? source.keepLastSnapshots,
      sessionId: "",
      users: createUserState(),
    };

    // Restore from the source's current snapshot when it has one.
    let restore: SnapshotFileEntry[] | undefined;
    if (source.currentSnapshotId) {
      const snapshot = this.#snapshots.get(source.currentSnapshotId);
      if (snapshot && snapshot.status !== "deleted") {
        restore = snapshot.files;
        record.sourceSnapshotId = snapshot.id;
      }
    }

    const session = await this.#startSession(record, {
      sourceSnapshotId: record.sourceSnapshotId,
      restore,
    });
    this.#sandboxes.set(name, record);

    return json({
      sandbox: sandboxPayload(record, session),
      session: sessionPayload(session),
      routes: routesPayload(name, record.ports),
      resumed: false,
    });
  }

  async #getSandbox(name: string, url: URL): Promise<Response> {
    const record = this.#sandboxes.get(name);
    if (!record)
      return apiError(404, "not_found", `Sandbox not found: ${name}`);

    let session = this.#sessions.get(record.sessionId)!;
    let resumed = false;
    if (
      url.searchParams.get("resume") === "true" &&
      session.status !== "running"
    ) {
      session = await this.#startSession(record, {
        restore: this.#disks.get(name),
      });
      resumed = true;
    }

    return json({
      sandbox: sandboxPayload(record, session),
      session: sessionPayload(session),
      routes: routesPayload(name, record.ports),
      resumed,
    });
  }

  #listSandboxes(url: URL): Response {
    const namePrefix = url.searchParams.get("namePrefix") ?? undefined;
    const tags = url.searchParams.getAll("tags");
    const limit = Number(url.searchParams.get("limit") ?? "0") || undefined;

    let records = [...this.#sandboxes.values()];
    if (namePrefix)
      records = records.filter((r) => r.name.startsWith(namePrefix));
    if (tags.length > 0) {
      records = records.filter((r) =>
        tags.every((tag) => {
          const [key, value] = tag.split(":");
          return r.tags?.[key] === value;
        }),
      );
    }
    const sortOrder = url.searchParams.get("sortOrder") === "asc" ? 1 : -1;
    records.sort((a, b) => sortOrder * (a.createdAt - b.createdAt));
    const page = limit ? records.slice(0, limit) : records;

    return json({
      sandboxes: page.map((r) =>
        sandboxPayload(r, this.#sessions.get(r.sessionId)!),
      ),
      pagination: { count: page.length, next: null },
    });
  }

  async #updateSandbox(name: string, init?: RequestInit): Promise<Response> {
    const record = this.#sandboxes.get(name);
    if (!record)
      return apiError(404, "not_found", `Sandbox not found: ${name}`);
    const body = readJson<
      Omit<CreateBody, "networkId"> & {
        currentSnapshotId?: string;
        networkId?: string | null;
      }
    >(init);
    const session = this.#sessions.get(record.sessionId)!;

    // Each side can be updated on its own, so the resulting combination is
    // validated whenever either changes. Both values are ones the caller either
    // sent or can read off the sandbox, so the combination is rejected.
    if (body.region !== undefined || body.failoverRegions !== undefined) {
      const failoverError = validateFailoverRegions(
        body.region ?? record.region,
        body.failoverRegions ?? record.failoverRegions,
      );
      if (failoverError) return failoverError;
    }
    if (body.region !== undefined) record.region = body.region;
    if (body.failoverRegions !== undefined)
      record.failoverRegions = body.failoverRegions;

    if (body.persistent !== undefined) {
      record.persistent = body.persistent !== false;
    }
    if (body.resources?.vcpus !== undefined) {
      record.vcpus = body.resources.vcpus;
      session.vcpus = body.resources.vcpus;
    }
    if (body.timeout !== undefined) {
      record.timeout = body.timeout;
      if (session.status === "running" && body.timeout > session.timeout) {
        session.timeout = body.timeout;
      }
    }
    if (body.networkPolicy !== undefined) {
      record.networkPolicy = body.networkPolicy;
      session.networkPolicy = body.networkPolicy;
    }
    if (body.networkId !== undefined) {
      record.networkId = body.networkId ?? undefined;
    }
    if (body.tags !== undefined) record.tags = body.tags;
    if (body.mounts !== undefined) record.mounts = normalizeMounts(body.mounts);
    if (body.snapshotExpiration !== undefined)
      record.snapshotExpiration = body.snapshotExpiration;
    if (body.keepLastSnapshots !== undefined) {
      record.keepLastSnapshots = body.keepLastSnapshots ?? undefined;
    }
    if (body.currentSnapshotId !== undefined)
      record.currentSnapshotId = body.currentSnapshotId;

    let routes: ReturnType<typeof routesPayload> | undefined;
    if (body.ports !== undefined) {
      record.ports = body.ports;
      routes = routesPayload(name, body.ports);
    }
    record.updatedAt = Date.now();
    session.updatedAt = Date.now();

    return json({ sandbox: sandboxPayload(record, session), routes });
  }

  async #deleteSandbox(name: string, url: URL): Promise<Response> {
    const record = this.#sandboxes.get(name);
    if (!record)
      return apiError(404, "not_found", `Sandbox not found: ${name}`);
    const session = this.#sessions.get(record.sessionId)!;
    if (session.status === "running") {
      session.status = "stopped";
      session.stoppedAt = Date.now();
      this.#killSessionCommands(session.id);
      await session.executor.stop();
    }
    this.#sandboxes.delete(name);
    this.#disks.delete(name);
    if (url.searchParams.get("deleteOrphanSnapshots") === "true") {
      this.#deleteOrphanSnapshots(name);
    }
    return json({ sandbox: sandboxPayload(record, session) });
  }

  /**
   * Deletes the snapshots of a removed sandbox that no other sandbox still
   * references, either as its current snapshot or as the snapshot it was
   * created from — a fork keeps the snapshot it restored.
   */
  #deleteOrphanSnapshots(name: string): void {
    const referenced = new Set(
      [...this.#sandboxes.values()]
        .flatMap((sandbox) => [
          sandbox.currentSnapshotId,
          sandbox.sourceSnapshotId,
        ])
        .filter((id): id is string => id !== undefined),
    );
    for (const snapshot of this.#snapshots.values()) {
      if (snapshot.sandboxName !== name) continue;
      if (snapshot.status === "deleted") continue;
      if (referenced.has(snapshot.id)) continue;
      snapshot.status = "deleted";
      snapshot.updatedAt = Date.now();
    }
  }

  // ---- sessions ------------------------------------------------------------

  async #sessionRoutes(
    method: string,
    parts: string[],
    url: URL,
    init?: RequestInit,
  ): Promise<Response> {
    // /v2/sandboxes/sessions (list)
    if (parts.length === 0) return this.#listSessions(url);

    const sessionId = parts[0];
    const sub = parts.slice(1);
    const session = this.#sessions.get(sessionId);
    if (!session)
      return apiError(404, "not_found", `Session not found: ${sessionId}`);

    if (sub.length === 0 && method === "GET") {
      return json({
        session: sessionPayload(session),
        routes: routesPayload(
          session.sandboxName,
          this.#sandboxes.get(session.sandboxName)!.ports,
        ),
      });
    }

    switch (sub[0]) {
      case "stop":
        return this.#stopSession(session);
      case "network-policy":
        return this.#updateNetworkPolicy(session, init);
      case "extend-timeout":
        return this.#extendTimeout(session, init);
      case "interactive":
        return json({
          url: `wss://${sessionId}.mock.vercel.run/interactive`,
          token: newId("tok"),
        });
      case "snapshot":
        return this.#createSnapshot(session, init);
      case "cmd":
        return this.#cmdRoutes(method, session, sub.slice(1), url, init);
      case "fs":
        return this.#fsRoutes(session, sub[1], init);
    }
    return apiError(404, "not_found", `No route for ${method} ${url.pathname}`);
  }

  #listSessions(url: URL): Response {
    const name = url.searchParams.get("name") ?? undefined;
    const sessions = [...this.#sandboxes.values()]
      .filter((r) => !name || r.name === name)
      .map((r) => sessionPayload(this.#sessions.get(r.sessionId)!));
    return json({
      sessions,
      pagination: { count: sessions.length, next: null },
    });
  }

  async #stopSession(session: SessionRecord): Promise<Response> {
    if (session.status === "running") {
      // Persist the disk so a later resume restores it.
      this.#disks.set(
        session.sandboxName,
        await captureFileSystem(session.executor.fs),
      );
      session.status = "stopped";
      session.stoppedAt = Date.now();
      session.requestedStopAt = session.stoppedAt;
      session.duration = session.stoppedAt - session.createdAt;
      session.activeCpuDurationMs = 0;
      session.networkTransfer = { ingress: 0, egress: 0 };
      session.updatedAt = Date.now();
      this.#killSessionCommands(session.id);
      await session.executor.stop();
    }
    const record = this.#sandboxes.get(session.sandboxName);
    return json({
      session: sessionPayload(session),
      sandbox: record ? sandboxPayload(record, session) : undefined,
    });
  }

  #updateNetworkPolicy(session: SessionRecord, init?: RequestInit): Response {
    session.networkPolicy = readJson(init);
    const record = this.#sandboxes.get(session.sandboxName);
    if (record) record.networkPolicy = session.networkPolicy;
    session.updatedAt = Date.now();
    return json({ session: sessionPayload(session) });
  }

  #extendTimeout(session: SessionRecord, init?: RequestInit): Response {
    const { duration } = readJson<{ duration: number }>(init);
    session.timeout += duration;
    session.updatedAt = Date.now();
    return json({ session: sessionPayload(session) });
  }

  async #createSnapshot(
    session: SessionRecord,
    init?: RequestInit,
  ): Promise<Response> {
    const body = readJson<{ expiration?: number }>(init);
    const files = await captureFileSystem(session.executor.fs);
    const record = this.#sandboxes.get(session.sandboxName)!;
    const snapshot: SnapshotRecord = {
      id: newId("snap"),
      sandboxName: session.sandboxName,
      sourceSessionId: session.id,
      region: session.region,
      regions: [session.region],
      runtime: record.runtime,
      status: "created",
      sizeBytes: files.reduce(
        (n, f) => n + (f.type === "file" ? f.content.length : 0),
        0,
      ),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      expiresAt: body.expiration ? Date.now() + body.expiration : undefined,
      parentId: record.currentSnapshotId,
      files,
    };
    this.#snapshots.set(snapshot.id, snapshot);
    session.snapshottedAt = Date.now();
    record.currentSnapshotId = snapshot.id;
    record.updatedAt = Date.now();
    return json({
      snapshot: snapshotPayload(snapshot),
      session: sessionPayload(session),
    });
  }

  // ---- commands ------------------------------------------------------------

  async #cmdRoutes(
    method: string,
    session: SessionRecord,
    sub: string[],
    url: URL,
    init?: RequestInit,
  ): Promise<Response> {
    if (sub.length === 0 && method === "POST")
      return this.#runCommand(session, init);

    const cmdId = sub[0];
    if (sub[1] === "stdin" && method === "POST") {
      return this.#writeStdin(cmdId, init);
    }
    if (sub[1] === "kill" && method === "POST") {
      const command = this.#commands.get(cmdId);
      if (!command)
        return apiError(404, "not_found", `Command not found: ${cmdId}`);
      const { signal } = readJson<{ signal?: number }>(init);
      this.#killPending(cmdId, signal ?? 15);
      return json({ command: commandPayload(command) });
    }
    if (sub[1] === "logs" && method === "GET") {
      const command = this.#commands.get(cmdId);
      if (!command)
        return apiError(404, "not_found", `Command not found: ${cmdId}`);
      await this.#untilFinished(cmdId, init?.signal);
      return ndjson(logLines(command));
    }
    if (sub.length === 1 && method === "GET") {
      const command = this.#commands.get(cmdId);
      if (!command)
        return apiError(404, "not_found", `Command not found: ${cmdId}`);
      const finished = url.searchParams.get("wait") === "true";
      if (finished) await this.#untilFinished(cmdId, init?.signal);
      return json({ command: commandPayload(command, { finished }) });
    }
    return apiError(404, "not_found", `No route for ${method} ${url.pathname}`);
  }

  async #runCommand(
    session: SessionRecord,
    init?: RequestInit,
  ): Promise<Response> {
    if (session.status !== "running") {
      return apiError(410, "sandbox_stopped", "Sandbox is stopped");
    }
    const body = readJson<{
      command: string;
      args?: string[];
      cwd?: string;
      env?: Record<string, string>;
      sudo?: boolean;
      wait?: boolean;
      logs?: boolean;
      attachStdin?: boolean;
    }>(init);

    const run: RunArgs = {
      command: body.command,
      args: body.args ?? [],
      cwd: body.cwd,
      env: body.env,
      sudo: body.sudo,
    };
    const command: CommandRecord = {
      id: newId("cmd"),
      sessionId: session.id,
      name: body.command,
      args: body.args ?? [],
      cwd: body.cwd ?? session.cwd,
      startedAt: Date.now(),
      exitCode: null,
      stdout: "",
      stderr: "",
    };

    if (body.attachStdin) {
      let settle!: () => void;
      const done = new Promise<void>((resolve) => (settle = resolve));
      this.#pending.set(command.id, {
        run,
        executor: session.executor,
        stdin: [],
        bytesWritten: 0,
        closed: false,
        done,
        settle,
      });
    } else {
      const result = await session.executor.run(run);
      command.startedAt = result.startedAt;
      command.exitCode = result.exitCode;
      command.durationMs = result.durationMs;
      command.stdout = result.stdout;
      command.stderr = result.stderr;
    }
    this.#commands.set(command.id, command);

    if (!body.wait) {
      return json({ command: commandPayload(command) });
    }

    // wait: stream command chunk → optional logs → finished chunk as NDJSON.
    const started = { command: { ...commandPayload(command), exitCode: null } };
    const rest = async () => {
      await this.#pending.get(command.id)?.done;
      const lines: unknown[] = body.logs ? logLines(command) : [];
      lines.push({ command: commandPayload(command, { finished: true }) });
      return lines;
    };
    return ndjson([started], rest());
  }

  /**
   * Mirrors the real API: `offset` is where `data` starts in the stdin
   * stream, bytes before `bytesWritten` are skipped, and an offset past it is
   * rejected. Commands without stdin have always exited by now.
   */
  #writeStdin(cmdId: string, init?: RequestInit): Response {
    const command = this.#commands.get(cmdId);
    if (!command)
      return apiError(404, "not_found", `Command not found: ${cmdId}`);
    const pending = this.#pending.get(cmdId);
    if (!pending) {
      return apiError(
        404,
        "command_not_found_or_exited",
        "The command has already exited.",
      );
    }

    const body = readJson<{ data?: string; offset?: number; close?: boolean }>(
      init,
    );
    const offset = body.offset;
    if (
      offset !== undefined &&
      !(Number.isSafeInteger(offset) && offset >= 0)
    ) {
      return apiError(
        400,
        "bad_request",
        "offset must be a non-negative integer.",
      );
    }
    const data = Buffer.from(body.data ?? "", "base64");
    if (data.toString("base64") !== (body.data ?? "")) {
      return apiError(400, "bad_request", "data must be valid base64.");
    }

    const mismatch = () =>
      apiError(
        409,
        "command_stdin_offset_mismatch",
        `offset ${offset} does not match the ${pending.bytesWritten} bytes written.`,
      );
    const closed = () =>
      apiError(
        400,
        "command_stdin_unavailable",
        "The command's stdin is already closed.",
      );

    if (offset !== undefined && offset > pending.bytesWritten)
      return mismatch();
    const skip =
      offset === undefined
        ? 0
        : Math.min(pending.bytesWritten - offset, data.length);
    const unwritten = data.subarray(skip);
    if (unwritten.length > 0) {
      if (pending.closed) return closed();
      pending.stdin.push(unwritten);
      pending.bytesWritten += unwritten.length;
    }

    if (body.close) {
      if (
        offset !== undefined &&
        offset + data.length !== pending.bytesWritten
      ) {
        return mismatch();
      }
      if (!pending.closed) {
        pending.closed = true;
        void this.#runPending(command, pending);
      } else if (offset === undefined) {
        return closed();
      }
    }

    return json({
      command: commandPayload(command),
      bytesWritten: pending.bytesWritten,
    });
  }

  async #runPending(
    command: CommandRecord,
    pending: PendingCommand,
  ): Promise<void> {
    let result: Pick<CommandRecord, "stdout" | "stderr" | "exitCode">;
    try {
      result = await pending.executor.run({
        ...pending.run,
        stdin: Buffer.concat(pending.stdin),
      });
    } catch (error) {
      result = { stdout: "", stderr: `${String(error)}\n`, exitCode: 1 };
    }
    if (this.#pending.get(command.id) !== pending) return;
    command.stdout = result.stdout;
    command.stderr = result.stderr;
    command.exitCode = result.exitCode;
    command.durationMs = Date.now() - command.startedAt;
    this.#pending.delete(command.id);
    pending.settle();
  }

  /** Waits for a command waiting on stdin to finish, rejecting like `fetch` on abort. */
  #untilFinished(cmdId: string, signal?: AbortSignal | null): Promise<void> {
    const done = this.#pending.get(cmdId)?.done;
    if (!done || !signal) return done ?? Promise.resolve();
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const onAbort = () => reject(signal.reason);
      signal.addEventListener("abort", onAbort, { once: true });
      void done.then(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      });
    });
  }

  /**
   * Ends a stdin command as if it got `signal`. A handler that is already
   * running can't be interrupted, so its result is discarded instead.
   */
  #killPending(cmdId: string, signal: number): void {
    const pending = this.#pending.get(cmdId);
    const command = this.#commands.get(cmdId);
    if (!pending || !command) return;
    command.exitCode = 128 + signal;
    command.durationMs = Date.now() - command.startedAt;
    this.#pending.delete(cmdId);
    pending.settle();
  }

  #killSessionCommands(sessionId: string): void {
    for (const [id, command] of this.#commands) {
      if (command.sessionId === sessionId) this.#killPending(id, 9);
    }
  }

  // ---- filesystem ----------------------------------------------------------

  async #fsRoutes(
    session: SessionRecord,
    op: string,
    init?: RequestInit,
  ): Promise<Response> {
    if (session.status !== "running") {
      return apiError(410, "sandbox_stopped", "Sandbox is stopped");
    }
    const fs = session.executor.fs;

    if (op === "mkdir") {
      const { path, cwd } = readJson<{ path: string; cwd?: string }>(init);
      // Not recursive, matching the real API (the SDK's `fs.mkdir` with
      // `recursive: true` shells out to `mkdir -p` instead of this route).
      try {
        await fs.mkdir(fs.resolvePath(cwd ?? session.cwd, path));
      } catch (error) {
        return apiError(400, "bad_request", `mkdir failed: ${String(error)}`);
      }
      return empty();
    }

    if (op === "write") {
      const extractDir = getHeader(init, "x-cwd") ?? "/";
      const entries = await extractTarGz(toBuffer(init?.body));
      for (const entry of entries) {
        const abs = fs.resolvePath(extractDir, entry.name);
        const dir = abs.slice(0, abs.lastIndexOf("/")) || "/";
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(abs, entry.content);
        if (entry.mode !== undefined) await fs.chmod(abs, entry.mode);
      }
      return empty();
    }

    if (op === "read") {
      const { path, cwd } = readJson<{ path: string; cwd?: string }>(init);
      const abs = fs.resolvePath(cwd ?? session.cwd, path);
      if (!(await fs.exists(abs))) return new Response(null, { status: 404 });
      const bytes = Buffer.from(await fs.readFileBuffer(abs));
      return new Response(bytes, {
        status: 200,
        headers: { "content-type": "application/octet-stream" },
      });
    }

    return apiError(404, "not_found", `No filesystem op: ${op}`);
  }

  // ---- snapshots -----------------------------------------------------------

  #snapshotRoutes(method: string, parts: string[], url: URL): Response {
    if (parts.length === 0 && method === "GET") return this.#listSnapshots(url);
    if (parts[0] === "tree" && method === "GET") return this.#snapshotTree(url);

    const snapshotId = parts[0];
    const snapshot = this.#snapshots.get(snapshotId);
    if (!snapshot)
      return apiError(404, "not_found", `Snapshot not found: ${snapshotId}`);
    if (method === "GET") return json({ snapshot: snapshotPayload(snapshot) });
    if (method === "DELETE") {
      snapshot.status = "deleted";
      snapshot.updatedAt = Date.now();
      return json({ snapshot: snapshotPayload(snapshot) });
    }
    return apiError(404, "not_found", `No route for ${method} ${url.pathname}`);
  }

  #listSnapshots(url: URL): Response {
    const name = url.searchParams.get("name") ?? undefined;
    const snapshots = [...this.#snapshots.values()]
      .filter((s) => !name || s.sandboxName === name)
      .map(snapshotPayload);
    return json({
      snapshots,
      pagination: { count: snapshots.length, next: null },
    });
  }

  #snapshotTree(url: URL): Response {
    const snapshotId = url.searchParams.get("snapshotId") ?? "";
    const snapshot = this.#snapshots.get(snapshotId);
    if (!snapshot)
      return apiError(404, "not_found", `Snapshot not found: ${snapshotId}`);
    const node = {
      snapshot: snapshotPayload(snapshot),
      siblings: [],
      count: "1",
    };
    return json({
      snapshots: [node],
      anchor: node,
      pagination: { count: 1, next: null },
    });
  }

  // ---- helpers -------------------------------------------------------------

  async #startSession(
    record: SandboxRecord,
    opts?: { sourceSnapshotId?: string; restore?: SnapshotFileEntry[] },
  ): Promise<SessionRecord> {
    const executor = await Executor.create({
      cwd: record.cwd,
      env: record.env,
      users: record.users,
      customCommands: handlersToCustomCommands([
        ...this.#runtimeHandlers,
        ...this.#defaultHandlers,
      ]),
    });
    if (opts?.restore) await restoreFileSystem(opts.restore, executor.fs);

    const now = Date.now();
    const session: SessionRecord = {
      id: newId("se"),
      sandboxName: record.name,
      status: "running",
      timeout: record.timeout,
      networkPolicy: record.networkPolicy,
      memory: record.memory,
      vcpus: record.vcpus,
      region: record.region,
      runtime: record.runtime,
      cwd: record.cwd,
      sourceSnapshotId: opts?.sourceSnapshotId,
      createdAt: now,
      requestedAt: now,
      startedAt: now,
      updatedAt: now,
      executor,
    };
    this.#sessions.set(session.id, session);
    record.sessionId = session.id;
    record.statusUpdatedAt = now;
    return session;
  }
}

/** Render a finished command's buffered output as NDJSON log lines. */
function logLines(command: CommandRecord): unknown[] {
  const lines: unknown[] = [];
  if (command.stdout) lines.push({ stream: "stdout", data: command.stdout });
  if (command.stderr) lines.push({ stream: "stderr", data: command.stderr });
  return lines;
}

function readJson<T = Record<string, unknown>>(init?: RequestInit): T {
  const body = init?.body;
  if (body == null || body === "") return {} as T;
  return JSON.parse(typeof body === "string" ? body : String(body)) as T;
}

function toBuffer(body: unknown): Buffer {
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (typeof body === "string") return Buffer.from(body);
  return Buffer.from([]);
}

function getHeader(
  init: RequestInit | undefined,
  name: string,
): string | undefined {
  const headers = init?.headers;
  if (!headers) return undefined;
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  if (Array.isArray(headers)) {
    const found = headers.find(([k]) => k.toLowerCase() === name.toLowerCase());
    return found?.[1];
  }
  const record = headers as Record<string, string>;
  return record[name] ?? record[name.toLowerCase()];
}
