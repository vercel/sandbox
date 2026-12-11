import { WORKFLOW_DESERIALIZE, WORKFLOW_SERIALIZE } from "@workflow/serde";
import {
  type SessionMetaData,
  type SandboxRouteData,
  type SandboxMetaData,
  type SnapshotMetadata,
  APIClient,
} from "./api-client/index.js";
import type { SandboxFileWrite } from "./api-client/api-client.js";
import type { Readable, Writable } from "stream";
import { pipeline } from "stream/promises";
import { createWriteStream } from "fs";
import { mkdir } from "fs/promises";
import { dirname, resolve } from "path";
import { Command, CommandFinished } from "./command.js";
import { Snapshot } from "./snapshot.js";
import { consumeReadable } from "./utils/consume-readable.js";
import {
  pipeStdin,
  waitWithStdinPipe,
  type StdinPipe,
} from "./utils/pipe-stdin.js";
import type {
  NetworkPolicy,
  NetworkPolicyRule,
  NetworkTransformer,
} from "./network-policy.js";
import {
  toSandboxSnapshot,
  type SandboxSnapshot,
} from "./utils/sandbox-snapshot.js";
import { getCredentials } from "./utils/get-credentials.js";
import type { ExecutionContext } from "./execution-context.js";
import type { SessionStopReason } from "./constants.js";

export type { NetworkPolicy, NetworkPolicyRule, NetworkTransformer };

/**
 * Serialized representation of a Session for @workflow/serde.
 */
export interface SerializedSession {
  session: SandboxSnapshot;
  routes: SandboxRouteData[];
}

interface RunCommandParamsBase {
  /**
   * The command to execute
   */
  cmd: string;
  /**
   * Arguments to pass to the command
   */
  args?: string[];
  /**
   * Working directory to execute the command in
   */
  cwd?: string;
  /**
   * Environment variables to set for this command
   */
  env?: Record<string, string>;
  /**
   * If true, execute this command with root privileges. Defaults to false.
   */
  sudo?: boolean;
  /**
   * If true, the command will return without waiting for `exitCode`
   */
  detached?: boolean;
  /**
   * If true, keep the command's stdin open so it can be written to with
   * {@link Command.writeStdin} and closed with {@link Command.closeStdin}.
   * Requires `detached: true`.
   *
   * A `Readable` stream is written to the command's stdin, and stdin is
   * closed when the stream ends. The stream is never ended or destroyed. If a
   * write fails, reading stops and the command result rejects
   * ({@link Command.wait} when detached). Without `detached`, the command is
   * also killed, since there is no handle to stop it. If the command exits
   * first, reading stops.
   *
   * When unset or false, the command reads from an empty stdin.
   */
  stdin?: boolean | Readable;
  /**
   * A `Writable` stream where `stdout` from the command will be piped
   */
  stdout?: Writable;
  /**
   * A `Writable` stream where `stderr` from the command will be piped
   */
  stderr?: Writable;
  /**
   * An AbortSignal to cancel the command execution
   */
  signal?: AbortSignal;
  /**
   * Maximum time in milliseconds the command may run before it is killed with
   * SIGKILL. The timeout is enforced by the sandbox at exec time, so it applies
   * whether or not the command is awaited (including `detached: true`).
   */
  timeoutMs?: number;
  /**
   * Maximum number of bytes of `stdout` and of `stderr` that the result keeps
   * in memory. If a stream is larger, the result keeps only the last bytes.
   * Streams passed as `stdout` and `stderr` still get the full output. Applies
   * only when the command is awaited (without `detached: true`). Must be a
   * positive integer. When unset, the result keeps the full output.
   */
  maxOutputBytes?: number;
}

/** @inline */
export type RunCommandParams = RunCommandParamsBase &
  (
    | { onStart?: never }
    | {
        detached?: false;
        /**
         * The onStart hook is called as soon as the command is started, before it exits.
         * This hook is awaited before `runCommand` resolves and is useful to be notified
         * as soon as a command is started.
         */
        onStart?: (command: Command) => void | Promise<void>;
      }
  );

/**
 * Appends a log chunk and keeps at most the last `maxBytes` UTF-8 bytes.
 *
 * @param current The text kept so far.
 * @param chunk The new log chunk to append.
 * @param maxBytes Maximum UTF-8 byte length to keep, or undefined for no limit.
 * @returns The combined text, trimmed to the last `maxBytes` bytes when needed.
 * @example
 * appendTail("hello ", "world", 5); // "world"
 */
function appendTail(
  current: string,
  chunk: string,
  maxBytes: number | undefined,
): string {
  const combined = current + chunk;

  if (maxBytes === undefined) {
    return combined;
  }

  const buffer = Buffer.from(combined, "utf8");

  if (buffer.length <= maxBytes) {
    return combined;
  }

  let start = buffer.length - maxBytes;

  // Skip leading UTF-8 continuation bytes so that the kept text starts with a complete character.
  while (start < buffer.length && (buffer[start] & 0xc0) === 0x80) {
    start += 1;
  }

  return buffer.subarray(start).toString("utf8");
}

/**
 * Pipes stdin for a command the caller is waiting on, killing the command if
 * piping fails, since the caller has no handle to stop it otherwise.
 */
function pipeStdinOrKill(
  command: Command,
  stream: Readable,
  signal?: AbortSignal,
): StdinPipe {
  const pipe = pipeStdin(command, stream, signal);
  const done = pipe.done.catch((error) => {
    command.kill().catch(() => {});
    throw error;
  });
  done.catch(() => {});
  return { done, stop: pipe.stop };
}

/**
 * A Session represents a running VM instance within a {@link Sandbox}.
 *
 * Obtain a session via {@link Sandbox.currentSession}.
 */
export class Session implements ExecutionContext {
  private _client: APIClient | null = null;

  /**
   * Lazily resolve credentials and construct an API client.
   * This is used in step contexts where the Sandbox was deserialized
   * without a client (e.g. when crossing workflow/step boundaries).
   * Uses getCredentials() which resolves from OIDC or env vars.
   * @internal
   */
  private async ensureClient(): Promise<APIClient> {
    "use step";
    if (this._client) return this._client;
    const credentials = await getCredentials();
    this._client = new APIClient({
      teamId: credentials.teamId,
      token: credentials.token,
    });
    return this._client;
  }

  /**
   * Routes from ports to subdomains.
   * @hidden
   */
  public readonly routes: SandboxRouteData[];

  /**
   * Internal metadata about the current session.
   */
  private session: SandboxSnapshot;

  private get client(): APIClient {
    if (!this._client) throw new Error("API client not initialized");
    return this._client;
  }

  /** @internal */
  get _sessionSnapshot(): SandboxSnapshot {
    return this.session;
  }

  /**
   * Unique ID of this session.
   */
  public get sessionId(): string {
    return this.session.id;
  }

  public get interactivePort(): number | undefined {
    return this.session.interactivePort ?? undefined;
  }

  /**
   * The status of this session.
   */
  public get status(): SessionMetaData["status"] {
    return this.session.status;
  }

  /**
   * The creation date of this session.
   */
  public get createdAt(): Date {
    return new Date(this.session.createdAt);
  }

  /**
   * The timeout of this session in milliseconds.
   */
  public get timeout(): number {
    return this.session.timeout;
  }

  /**
   * The network policy of this session.
   */
  public get networkPolicy(): NetworkPolicy | undefined {
    return this.session.networkPolicy;
  }

  /**
   * If the session was created from a snapshot, the ID of that snapshot.
   */
  public get sourceSnapshotId(): string | undefined {
    return this.session.sourceSnapshotId;
  }

  /**
   * Memory allocated to this session in MB.
   */
  public get memory(): number {
    return this.session.memory;
  }

  /**
   * Number of vCPUs allocated to this session.
   */
  public get vcpus(): number {
    return this.session.vcpus;
  }

  /**
   * The region where this session is hosted.
   */
  public get region(): string {
    return this.session.region;
  }

  /**
   * The working directory of this session.
   */
  public get cwd(): string {
    return this.session.cwd;
  }

  /**
   * When this session was requested.
   */
  public get requestedAt(): Date {
    return new Date(this.session.requestedAt);
  }

  /**
   * When this session started running.
   */
  public get startedAt(): Date | undefined {
    return this.session.startedAt != null
      ? new Date(this.session.startedAt)
      : undefined;
  }

  /**
   * When this session was requested to stop.
   */
  public get requestedStopAt(): Date | undefined {
    return this.session.requestedStopAt != null
      ? new Date(this.session.requestedStopAt)
      : undefined;
  }

  /**
   * When this session was stopped.
   */
  public get stoppedAt(): Date | undefined {
    return this.session.stoppedAt != null
      ? new Date(this.session.stoppedAt)
      : undefined;
  }

  /**
   * Why this session stopped, once it has.
   */
  public get stopReason(): SessionStopReason | undefined {
    return this.session.stopReason;
  }

  /**
   * When this session was aborted.
   */
  public get abortedAt(): Date | undefined {
    return this.session.abortedAt != null
      ? new Date(this.session.abortedAt)
      : undefined;
  }

  /**
   * The wall-clock duration of this session in milliseconds.
   */
  public get duration(): number | undefined {
    return this.session.duration;
  }

  /**
   * When a snapshot was requested for this session.
   */
  public get snapshottedAt(): Date | undefined {
    return this.session.snapshottedAt != null
      ? new Date(this.session.snapshottedAt)
      : undefined;
  }

  /**
   * When this session was last updated.
   */
  public get updatedAt(): Date {
    return new Date(this.session.updatedAt);
  }

  /**
   * The amount of active CPU used by the session. Only reported once the VM is
   * stopped.
   */
  public get activeCpuUsageMs(): number | undefined {
    return this.session.activeCpuDurationMs;
  }

  /**
   * The amount of network data used by the session. Only reported once the VM
   * is stopped.
   */
  public get networkTransfer():
    | { ingress: number; egress: number }
    | undefined {
    return this.session.networkTransfer;
  }

  /**
   * Serialize a Session instance to plain data for @workflow/serde.
   *
   * Although Sandbox handles top-level serialization, Session needs these
   * methods so the Workflow SWC compiler can resolve the class by name.
   * The `new Session(...)` self-reference in WORKFLOW_DESERIALIZE forces
   * rolldown to preserve the class name in the compiled output.
   */
  static [WORKFLOW_SERIALIZE](instance: Session): SerializedSession {
    return {
      session: instance.session,
      routes: instance.routes,
    };
  }

  static [WORKFLOW_DESERIALIZE](data: SerializedSession): Session {
    return new Session({ routes: data.routes, snapshot: data.session });
  }

  constructor(
    params:
      | {
          client: APIClient;
          routes: SandboxRouteData[];
          session: SessionMetaData;
        }
      | {
          /** @internal – used during deserialization with an already-converted snapshot */
          routes: SandboxRouteData[];
          snapshot: SandboxSnapshot;
        },
  ) {
    this.routes = params.routes;
    if ("snapshot" in params) {
      this.session = params.snapshot;
    } else {
      this._client = params.client;
      this.session = toSandboxSnapshot(params.session);
    }
  }

  /** @internal */
  updateRoutes(routes: SandboxRouteData[]): void {
    (this as { routes: SandboxRouteData[] }).routes = routes;
  }

  /**
   * Get a previously run command by its ID.
   *
   * @param cmdId - ID of the command to retrieve
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the operation.
   * @returns A {@link Command} instance representing the command
   */
  async getCommand(
    cmdId: string,
    opts?: { signal?: AbortSignal },
  ): Promise<Command> {
    "use step";
    const client = await this.ensureClient();
    const command = await client.getCommand({
      sessionId: this.session.id,
      cmdId,
      signal: opts?.signal,
    });

    return new Command({
      client,
      sessionId: this.session.id,
      cmd: command.json.command,
    });
  }

  /**
   * Start executing a command in this session.
   *
   * @param command - The command to execute.
   * @param args - Arguments to pass to the command.
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the command execution.
   * @param opts.timeoutMs - Maximum time in milliseconds to wait for the
   * command to complete. On expiry the process is killed with SIGKILL.
   * @returns A {@link CommandFinished} result once execution is done.
   */
  async runCommand(
    command: string,
    args?: string[],
    opts?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<CommandFinished>;

  /**
   * Start executing a command in detached mode.
   *
   * @param params - The command parameters.
   * @returns A {@link Command} instance for the running command.
   */
  async runCommand(
    params: RunCommandParams & { detached: true },
  ): Promise<Command>;

  /**
   * Start executing a command in this session.
   *
   * @param params - The command parameters.
   * @returns A {@link CommandFinished} result once execution is done.
   */
  async runCommand(params: RunCommandParams): Promise<CommandFinished>;

  async runCommand(
    commandOrParams: string | RunCommandParams,
    args?: string[],
    opts?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<Command | CommandFinished> {
    "use step";
    const client = await this.ensureClient();
    const params: RunCommandParams =
      typeof commandOrParams === "string"
        ? {
            cmd: commandOrParams,
            args,
            signal: opts?.signal,
            timeoutMs: opts?.timeoutMs,
          }
        : commandOrParams;
    const wait = params.detached ? false : true;
    const shouldPipeLogs = Boolean(params.stdout || params.stderr);

    const stdinStream =
      typeof params.stdin === "object" && params.stdin !== null
        ? params.stdin
        : null;
    const attachStdin = Boolean(params.stdin) || undefined;

    if (params.stdin === true && wait) {
      throw new TypeError(
        "`stdin: true` requires `detached: true`, otherwise the command would wait for input that can never be written",
      );
    }

    // If `maxOutputBytes` is set to a value that is not a positive integer,
    // throw early, because byte slicing requires a positive integer limit.
    const hasInvalidMaxOutputBytes =
      params.maxOutputBytes !== undefined &&
      (!Number.isInteger(params.maxOutputBytes) || params.maxOutputBytes <= 0);

    if (hasInvalidMaxOutputBytes) {
      throw new TypeError("`maxOutputBytes` must be a positive integer");
    }

    if (wait) {
      let stdout = "",
        stderr = "";
      const commandStream = await client.runCommand({
        sessionId: this.session.id,
        command: params.cmd,
        args: params.args ?? [],
        cwd: params.cwd,
        env: params.env ?? {},
        sudo: params.sudo ?? false,
        wait: true,
        attachStdin,
        logs: true,
        onLog: (log) => {
          if (log.stream === "stdout") {
            stdout = appendTail(stdout, log.data, params.maxOutputBytes);
            params.stdout?.write(log.data);
          } else {
            stderr = appendTail(stderr, log.data, params.maxOutputBytes);
            params.stderr?.write(log.data);
          }
        },
        timeout: params.timeoutMs,
        signal: params.signal,
      });

      const command = new Command({
        client,
        sessionId: this.session.id,
        cmd: commandStream.command,
      });
      const commandFinished = waitWithStdinPipe(
        commandStream.finished,
        stdinStream && pipeStdinOrKill(command, stdinStream, params.signal),
      );
      if (params.onStart) {
        // The command can fail while the callback is pending or after it throws.
        commandFinished.catch(() => {});
        await params.onStart(command);
      }
      const finished = await commandFinished;

      return new CommandFinished({
        client,
        sessionId: this.session.id,
        cmd: finished,
        exitCode: finished.exitCode ?? 0,
        durationMs: finished.durationMs,
        output: { stdout, stderr },
      });
    }

    const commandResponse = await client.runCommand({
      sessionId: this.session.id,
      command: params.cmd,
      args: params.args ?? [],
      cwd: params.cwd,
      env: params.env ?? {},
      sudo: params.sudo ?? false,
      attachStdin,
      timeout: params.timeoutMs,
      signal: params.signal,
    });

    const command = new Command({
      client,
      sessionId: this.session.id,
      cmd: commandResponse.json.command,
    });

    if (stdinStream) {
      command.stdinPipe = pipeStdin(command, stdinStream, params.signal);
    }

    if (shouldPipeLogs) {
      (async () => {
        try {
          for await (const log of command.logs({ signal: params.signal })) {
            if (log.stream === "stdout") {
              params.stdout?.write(log.data);
            } else if (log.stream === "stderr") {
              params.stderr?.write(log.data);
            }
          }
        } catch (err) {
          if (params.signal?.aborted) {
            return;
          }
          (params.stderr ?? params.stdout)?.emit("error", err);
        }
      })();
    }

    return command;
  }

  /**
   * Create a directory in the filesystem of this session.
   *
   * @param path - Path of the directory to create
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the operation.
   */
  async mkDir(path: string, opts?: { signal?: AbortSignal }): Promise<void> {
    "use step";
    const client = await this.ensureClient();
    await client.mkDir({
      sessionId: this.session.id,
      path: path,
      signal: opts?.signal,
    });
  }

  /**
   * Open an interactive shell session. Returns the WebSocket URL and token the
   * client uses to connect to the controller-hosted PTY.
   *
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the operation.
   */
  async openInteractive(opts?: {
    signal?: AbortSignal;
  }): Promise<{ url: string; token: string }> {
    "use step";
    const client = await this.ensureClient();
    const { json } = await client.openInteractive({
      sessionId: this.session.id,
      signal: opts?.signal,
    });
    return { url: json.url, token: json.token };
  }

  /**
   * Read a file from the filesystem of this session as a stream.
   *
   * @param file - File to read, with path and optional cwd
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the operation.
   * @returns A promise that resolves to a ReadableStream containing the file contents, or null if file not found
   */
  async readFile(
    file: { path: string; cwd?: string },
    opts?: { signal?: AbortSignal },
  ): Promise<NodeJS.ReadableStream | null> {
    "use step";
    const client = await this.ensureClient();
    return client.readFile({
      sessionId: this.session.id,
      path: file.path,
      cwd: file.cwd,
      signal: opts?.signal,
    });
  }

  /**
   * Read a file from the filesystem of this session as a Buffer.
   *
   * @param file - File to read, with path and optional cwd
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the operation.
   * @returns A promise that resolves to the file contents as a Buffer, or null if file not found
   */
  async readFileToBuffer(
    file: { path: string; cwd?: string },
    opts?: { signal?: AbortSignal },
  ): Promise<Buffer | null> {
    "use step";
    const client = await this.ensureClient();
    const stream = await client.readFile({
      sessionId: this.session.id,
      path: file.path,
      cwd: file.cwd,
      signal: opts?.signal,
    });

    if (stream === null) {
      return null;
    }

    return consumeReadable(stream);
  }

  /**
   * Download a file from the session to the local filesystem.
   *
   * @param src - Source file on the session, with path and optional cwd
   * @param dst - Destination file on the local machine, with path and optional cwd
   * @param opts - Optional parameters.
   * @param opts.mkdirRecursive - If true, create parent directories for the destination if they don't exist.
   * @param opts.signal - An AbortSignal to cancel the operation.
   * @returns The absolute path to the written file, or null if the source file was not found
   */
  async downloadFile(
    src: { path: string; cwd?: string },
    dst: { path: string; cwd?: string },
    opts?: { mkdirRecursive?: boolean; signal?: AbortSignal },
  ): Promise<string | null> {
    "use step";
    const client = await this.ensureClient();
    if (!src?.path) {
      throw new Error("downloadFile: source path is required");
    }

    if (!dst?.path) {
      throw new Error("downloadFile: destination path is required");
    }

    const stream = await client.readFile({
      sessionId: this.session.id,
      path: src.path,
      cwd: src.cwd,
      signal: opts?.signal,
    });

    if (stream === null) {
      return null;
    }

    try {
      const dstPath = resolve(dst.cwd ?? "", dst.path);
      if (opts?.mkdirRecursive) {
        await mkdir(dirname(dstPath), { recursive: true });
      }
      await pipeline(stream, createWriteStream(dstPath), {
        signal: opts?.signal,
      });
      return dstPath;
    } finally {
      stream.destroy();
    }
  }

  /**
   * Write files to the filesystem of this session.
   * Defaults to writing to /vercel/sandbox unless an absolute path is specified.
   * Writes files using the sandbox's default user.
   *
   * @param files - Files with a sandbox path, content or a local regular file path, and optional permissions.
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the operation.
   * @returns A promise that resolves when the files are written
   */
  async writeFiles(
    files: SandboxFileWrite[],
    opts?: { signal?: AbortSignal },
  ) {
    "use step";
    const client = await this.ensureClient();
    return client.writeFiles({
      sessionId: this.session.id,
      cwd: this.session.cwd,
      extractDir: "/",
      files: files,
      signal: opts?.signal,
    });
  }

  /**
   * Get the public domain of a port of this session.
   *
   * @param p - Port number to resolve
   * @returns A full domain (e.g. `https://subdomain.vercel.run`)
   * @throws If the port has no associated route
   */
  domain(p: number): string {
    const route = this.routes.find(({ port }) => port == p);
    if (route) {
      return `https://${route.subdomain}.vercel.run`;
    } else {
      throw new Error(`No route for port ${p}`);
    }
  }

  /**
   * Stop this session.
   *
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the operation.
   * @returns The final session state and optional sandbox metadata.
   */
  async stop(opts?: { signal?: AbortSignal }): Promise<{
    session: SandboxSnapshot;
    sandbox?: SandboxMetaData;
    snapshot?: SnapshotMetadata;
  }> {
    "use step";
    const client = await this.ensureClient();
    const response = await client.stopSession({
      sessionId: this.session.id,
      signal: opts?.signal,
    });
    this.session = toSandboxSnapshot(response.json.session);
    return {
      session: this.session,
      sandbox: response.json.sandbox,
      snapshot: response.json.snapshot,
    };
  }

  /**
   * Update the current session's settings.
   *
   * @param params - Fields to update.
   * @param params.networkPolicy - The new network policy to apply.
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the operation.
   *
   * @example
   * // Restrict to specific domains
   * await session.update({
   *   networkPolicy: {
   *     allow: ["*.npmjs.org", "github.com"],
   *   }
   * });
   *
   * @example
   * // Inject credentials with per-domain transformers
   * await session.update({
   *   networkPolicy: {
   *     allow: {
   *       "ai-gateway.vercel.sh": [{
   *         transform: [{
   *           headers: { authorization: "Bearer ..." }
   *         }]
   *       }],
   *       "*": []
   *     }
   *   }
   * });
   *
   * @example
   * // Deny all network access
   * await session.update({ networkPolicy: "deny-all" });
   */
  async update(
    params: {
      networkPolicy?: NetworkPolicy;
    },
    opts?: { signal?: AbortSignal },
  ): Promise<void> {
    "use step";
    if (params.networkPolicy !== undefined) {
      const client = await this.ensureClient();
      const response = await client.updateNetworkPolicy({
        sessionId: this.session.id,
        networkPolicy: params.networkPolicy,
        signal: opts?.signal,
      });

      // Update the internal session with the new network policy
      this.session = toSandboxSnapshot(response.json.session);
    }
  }

  /**
   * Extend the timeout of the session by the specified duration.
   *
   * This allows you to extend the lifetime of a session up until the maximum
   * execution timeout for your plan.
   *
   * @param duration - The duration in milliseconds to extend the timeout by
   * @param opts - Optional parameters.
   * @param opts.signal - An AbortSignal to cancel the operation.
   * @returns A promise that resolves when the timeout is extended
   *
   * @example
   * const sandbox = await Sandbox.create({ timeout: ms('10m') });
   * const session = sandbox.currentSession();
   * // Extends timeout by 5 minutes, to a total of 15 minutes.
   * await session.extendTimeout(ms('5m'));
   */
  async extendTimeout(
    duration: number,
    opts?: { signal?: AbortSignal },
  ): Promise<void> {
    "use step";
    const client = await this.ensureClient();
    const response = await client.extendTimeout({
      sessionId: this.session.id,
      duration,
      signal: opts?.signal,
    });

    // Update the internal sandbox metadata with the new timeout value
    this.session = toSandboxSnapshot(response.json.session);
  }

  /**
   * Create a snapshot from this currently running session. New sandboxes can
   * then be created from this snapshot using {@link Sandbox.create}.
   *
   * Note: this session will be stopped as part of the snapshot creation process.
   *
   * @param opts - Optional parameters.
   * @param opts.expiration - Optional expiration time in milliseconds. Use 0 for no expiration at all.
   * @param opts.signal - An AbortSignal to cancel the operation.
   * @returns A promise that resolves to the Snapshot instance
   */
  async snapshot(opts?: {
    expiration?: number;
    signal?: AbortSignal;
  }): Promise<Snapshot> {
    "use step";
    const client = await this.ensureClient();
    const response = await client.createSnapshot({
      sessionId: this.session.id,
      expiration: opts?.expiration,
      signal: opts?.signal,
    });

    this.session = toSandboxSnapshot(response.json.session);

    return new Snapshot({
      client,
      snapshot: response.json.snapshot,
    });
  }
}
