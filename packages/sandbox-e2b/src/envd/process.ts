import type { Command, Sandbox } from "@vercel/sandbox";
import {
  ConnectError,
  connectTimeout,
  keepaliveInterval,
  readStreamRequest,
  readUnaryRequest,
  streamResponse,
  unaryResponse,
} from "./connect.js";
import type { EnvdContext } from "./context.js";

/**
 * E2B addresses processes by numeric PID, Vercel by command ID. Each started
 * command gets a PID derived from its command ID, and a record in the sandbox
 * maps the PID back, so any instance of a stateless handler can resolve it.
 */
export const PROCESS_DIR = "/tmp/.vercel-e2b/processes";

interface ProcessConfig {
  cmd: string;
  args?: string[];
  envs?: Record<string, string>;
  cwd?: string;
}

interface ProcessRecord {
  pid: number;
  cmdId: string;
  cmd: string;
  args: string[];
  cwd?: string;
  tag?: string;
}

interface ProcessSelector {
  pid?: number;
  tag?: string;
}

interface StartRequest {
  process?: ProcessConfig;
  pty?: unknown;
  tag?: string;
  stdin?: boolean;
}

const KEEPALIVE = { event: { keepalive: {} } };

export function pidFor(cmdId: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < cmdId.length; i++) {
    hash ^= cmdId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return 1000 + (hash % (0x7fffffff - 1000));
}

export async function handleProcess(
  ctx: EnvdContext,
  method: string,
  request: Request,
): Promise<Response> {
  switch (method) {
    case "Start":
      return start(ctx, request);
    case "Connect":
      return connect(ctx, request);
    case "List":
      return list(ctx);
    case "SendInput":
      return sendInput(ctx, request);
    case "CloseStdin":
      return closeStdin(ctx, request);
    case "SendSignal":
      return sendSignal(ctx, request);
    case "Update":
    case "StreamInput":
      throw new ConnectError(
        "unimplemented",
        `process.Process/${method} is not supported; PTYs and input streams are not available`,
      );
    default:
      throw new ConnectError(
        "unimplemented",
        `process.Process/${method} is not supported`,
      );
  }
}

async function start(ctx: EnvdContext, request: Request): Promise<Response> {
  const req = await readStreamRequest<StartRequest>(request);
  if (req.pty) {
    throw new ConnectError("unimplemented", "PTYs are not supported");
  }
  if (!req.process?.cmd) {
    throw new ConnectError("invalid_argument", "process.cmd is required");
  }
  const sandbox = await ctx.sandbox();
  const command = await sandbox.runCommand({
    cmd: req.process.cmd,
    args: req.process.args ?? [],
    cwd: req.process.cwd,
    env: req.process.envs,
    sudo: ctx.user === "root",
    stdin: req.stdin === true,
    detached: true,
    timeoutMs: connectTimeout(request),
  });
  const record: ProcessRecord = {
    pid: pidFor(command.cmdId),
    cmdId: command.cmdId,
    cmd: req.process.cmd,
    args: req.process.args ?? [],
    cwd: req.process.cwd,
    tag: req.tag,
  };
  await sandbox.writeFiles([
    {
      path: `${PROCESS_DIR}/${record.pid}.json`,
      content: JSON.stringify(record),
    },
  ]);
  return streamEvents(request, record.pid, command);
}

async function connect(ctx: EnvdContext, request: Request): Promise<Response> {
  const req = await readStreamRequest<{ process?: ProcessSelector }>(request);
  const sandbox = await ctx.sandbox();
  const { record, command } = await findRunning(sandbox, req.process);
  return streamEvents(request, record.pid, command);
}

function streamEvents(
  request: Request,
  pid: number,
  command: Command,
): Response {
  return streamResponse(
    async (send, signal) => {
      send({ event: { start: { pid } } });
      for await (const log of command.logs({ signal })) {
        const bytes = Buffer.from(log.data, "utf8").toString("base64");
        send({ event: { data: { [log.stream]: bytes } } });
      }
      const finished = await command.wait({ signal });
      send({
        event: {
          end: {
            exitCode: finished.exitCode,
            exited: true,
            status: `exit status ${finished.exitCode}`,
          },
        },
      });
    },
    {
      keepaliveMs: keepaliveInterval(request),
      keepaliveMessage: KEEPALIVE,
      signal: request.signal,
    },
  );
}

async function list(ctx: EnvdContext): Promise<Response> {
  const sandbox = await ctx.sandbox();
  const records = await readRecords(sandbox);
  const running = await Promise.all(
    records.map(async (record) =>
      (await getRunningCommand(sandbox, record)) ? record : null,
    ),
  );
  return unaryResponse({
    processes: running.flatMap((record) =>
      record
        ? [
            {
              pid: record.pid,
              config: {
                cmd: record.cmd,
                args: record.args,
                envs: {},
                ...(record.cwd && { cwd: record.cwd }),
              },
              ...(record.tag && { tag: record.tag }),
            },
          ]
        : [],
    ),
  });
}

async function sendInput(
  ctx: EnvdContext,
  request: Request,
): Promise<Response> {
  const req = await readUnaryRequest<{
    process?: ProcessSelector;
    input?: { stdin?: string; pty?: string };
  }>(request);
  if (req.input?.pty !== undefined) {
    throw new ConnectError("unimplemented", "PTYs are not supported");
  }
  const sandbox = await ctx.sandbox();
  const { command } = await findRunning(sandbox, req.process);
  await command.writeStdin(Buffer.from(req.input?.stdin ?? "", "base64"));
  return unaryResponse({});
}

async function closeStdin(
  ctx: EnvdContext,
  request: Request,
): Promise<Response> {
  const req = await readUnaryRequest<{ process?: ProcessSelector }>(request);
  const sandbox = await ctx.sandbox();
  const { command } = await findRunning(sandbox, req.process);
  await command.closeStdin();
  return unaryResponse({});
}

async function sendSignal(
  ctx: EnvdContext,
  request: Request,
): Promise<Response> {
  const req = await readUnaryRequest<{
    process?: ProcessSelector;
    signal?: string | number;
  }>(request);
  const signal =
    req.signal === "SIGNAL_SIGTERM" || req.signal === 15
      ? "SIGTERM"
      : "SIGKILL";
  const sandbox = await ctx.sandbox();
  const { command } = await findRunning(sandbox, req.process);
  await command.kill(signal);
  return unaryResponse({});
}

async function findRunning(
  sandbox: Sandbox,
  selector: ProcessSelector | undefined,
): Promise<{ record: ProcessRecord; command: Command }> {
  const record = await findRecord(sandbox, selector);
  const command = record && (await getRunningCommand(sandbox, record));
  if (!record || !command) {
    const target =
      selector?.pid !== undefined
        ? `pid ${selector.pid}`
        : `tag ${selector?.tag}`;
    throw new ConnectError("not_found", `process with ${target} not found`);
  }
  return { record, command };
}

async function findRecord(
  sandbox: Sandbox,
  selector: ProcessSelector | undefined,
): Promise<ProcessRecord | undefined> {
  if (selector?.pid !== undefined) {
    if (!Number.isInteger(selector.pid) || selector.pid <= 0) return undefined;
    const content = await sandbox.readFileToBuffer({
      path: `${PROCESS_DIR}/${selector.pid}.json`,
    });
    return content ? parseRecord(content.toString("utf8")) : undefined;
  }
  if (selector?.tag !== undefined) {
    const records = await readRecords(sandbox);
    return records.find((record) => record.tag === selector.tag);
  }
  throw new ConnectError("invalid_argument", "process selector is required");
}

async function getRunningCommand(
  sandbox: Sandbox,
  record: ProcessRecord,
): Promise<Command | undefined> {
  try {
    const command = await sandbox.getCommand(record.cmdId);
    return command.exitCode === null ? command : undefined;
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response
      ?.status;
    if (status === 404) return undefined;
    throw error;
  }
}

async function readRecords(sandbox: Sandbox): Promise<ProcessRecord[]> {
  const result = await sandbox.runCommand("sh", [
    "-c",
    'for f in "$0"/*.json; do [ -f "$f" ] && cat "$f" && echo; done; true',
    PROCESS_DIR,
  ]);
  const output = await result.stdout();
  return output.split("\n").flatMap((line) => {
    const record = line.trim() ? parseRecord(line) : undefined;
    return record ? [record] : [];
  });
}

function parseRecord(content: string): ProcessRecord | undefined {
  try {
    const record = JSON.parse(content) as ProcessRecord;
    return typeof record.pid === "number" && typeof record.cmdId === "string"
      ? record
      : undefined;
  } catch {
    return undefined;
  }
}
