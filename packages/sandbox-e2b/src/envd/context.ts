import type { Sandbox } from "@vercel/sandbox";
import { getSandbox, sessionStatus } from "../sandboxes.js";
import type { VercelCredentials } from "../types.js";

export class SandboxNotRunningError extends Error {
  constructor(sandboxId: string) {
    super(`sandbox "${sandboxId}" is not running`);
    this.name = "SandboxNotRunningError";
  }
}

export interface EnvdContext {
  sandboxId: string;
  /** User from the `Authorization: Basic` header, if any. */
  user: string | undefined;
  /** The sandbox, which must be running. Envd calls never resume it. */
  sandbox(): Promise<Sandbox>;
}

export function createEnvdContext(
  request: Request,
  sandboxId: string,
  credentials: VercelCredentials | undefined,
): EnvdContext {
  let sandbox: Promise<Sandbox> | undefined;
  return {
    sandboxId,
    user: basicAuthUser(request.headers.get("authorization")),
    sandbox() {
      sandbox ??= getSandbox(sandboxId, credentials).then((s) => {
        if (sessionStatus(s) !== "running") {
          throw new SandboxNotRunningError(sandboxId);
        }
        return s;
      });
      return sandbox;
    },
  };
}

export function basicAuthUser(header: string | null): string | undefined {
  if (!header?.toLowerCase().startsWith("basic ")) return undefined;
  const decoded = Buffer.from(header.slice(6).trim(), "base64").toString(
    "utf8",
  );
  const user = decoded.split(":")[0];
  return user || undefined;
}
