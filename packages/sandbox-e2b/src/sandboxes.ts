import { Sandbox } from "@vercel/sandbox";
import { SandboxNotFoundError, isNotFound } from "./http.js";
import type { VercelCredentials } from "./types.js";

/**
 * Version of envd the E2B SDKs are told they are talking to. It gates which
 * SDK features are enabled: 0.5.7 enables default users, stdin, closing
 * stdin and octet-stream uploads, and leaves file metadata (0.6.2) off.
 */
export const ENVD_VERSION = "0.5.7";

export type E2BState = "running" | "paused";

type SandboxListItem = Awaited<
  ReturnType<typeof Sandbox.list>
>["sandboxes"][number];

const RUNNING = new Set(["pending", "running"]);
const PAUSED = new Set(["stopping", "snapshotting", "stopped"]);

/**
 * E2B has no stopped state: a sandbox is either running, paused (it can be
 * resumed with its filesystem), or gone. A stopped Vercel sandbox that
 * doesn't persist its filesystem is reported as gone.
 */
export function e2bState(
  status: string | undefined,
  persistent: boolean,
): E2BState | null {
  if (status && RUNNING.has(status)) return "running";
  if (status && PAUSED.has(status) && persistent) return "paused";
  return null;
}

export function sandboxState(sandbox: Sandbox): E2BState | null {
  return e2bState(sessionStatus(sandbox), sandbox.persistent);
}

export function listItemState(item: SandboxListItem): E2BState | null {
  return e2bState(item.status, item.persistent);
}

export function sessionStatus(sandbox: Sandbox): string | undefined {
  try {
    return sandbox.status;
  } catch {
    return undefined;
  }
}

export async function getSandbox(
  sandboxId: string,
  credentials: VercelCredentials | undefined,
  opts: { resume?: boolean } = {},
): Promise<Sandbox> {
  try {
    return await Sandbox.get({
      name: sandboxId,
      resume: opts.resume,
      ...credentials,
    });
  } catch (error) {
    if (isNotFound(error)) {
      throw new SandboxNotFoundError(sandboxId);
    }
    throw error;
  }
}

/**
 * Gets a sandbox that must exist in E2B terms (running or paused).
 */
export async function getLiveSandbox(
  sandboxId: string,
  credentials: VercelCredentials | undefined,
): Promise<{ sandbox: Sandbox; state: E2BState }> {
  const sandbox = await getSandbox(sandboxId, credentials);
  const state = sandboxState(sandbox);
  if (!state) throw new SandboxNotFoundError(sandboxId);
  return { sandbox, state };
}

/**
 * E2B timeouts set the sandbox to expire `seconds` from now. Vercel timeouts
 * can only be extended, so a shorter timeout keeps the current expiry.
 */
export async function ensureTimeout(
  sandbox: Sandbox,
  seconds: number | undefined,
): Promise<void> {
  if (seconds === undefined || seconds <= 0) return;
  const now = Date.now();
  const expiresAt = sandbox.expiresAt?.getTime() ?? now;
  const increment = now + seconds * 1000 - Math.max(expiresAt, now);
  if (increment >= 1000) {
    await sandbox.extendTimeout(Math.ceil(increment / 1000) * 1000);
  }
}
