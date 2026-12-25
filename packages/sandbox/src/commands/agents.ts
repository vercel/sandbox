import type { Sandbox } from "@vercel/sandbox";

export const agentNames = ["opencode", "claude", "pi", "codex", "fx"] as const;

type Agent = {
  displayName: string;
  command: string;
  args: string[];
  env: Record<string, string>;
  reconnectArgs: string[];
  reconnectEnv: "defaults" | "explicit";
};

export const agents: Record<(typeof agentNames)[number], Agent> = {
  opencode: {
    displayName: "OpenCode",
    command: "opencode",
    args: [],
    env: { OPENCODE_DISABLE_AUTOUPDATE: "true" },
    reconnectArgs: ["--continue"],
    reconnectEnv: "defaults",
  },
  claude: {
    displayName: "Claude Code",
    command: "claude",
    args: [],
    env: {},
    reconnectArgs: ["--continue"],
    reconnectEnv: "explicit",
  },
  pi: {
    displayName: "Pi",
    command: "pi",
    args: [],
    env: {},
    reconnectArgs: ["--continue"],
    reconnectEnv: "explicit",
  },
  codex: {
    displayName: "Codex",
    command: "codex",
    args: ["--no-daemon"],
    env: {},
    reconnectArgs: ["resume", "--last", "--no-daemon"],
    reconnectEnv: "explicit",
  },
  fx: {
    displayName: "fx",
    command: "fx",
    args: [],
    env: {},
    reconnectArgs: ["-c"],
    reconnectEnv: "explicit",
  },
};

export const fxChannels = ["latest", "stable", "dev"] as const;

export async function updateFx(
  sandbox: Sandbox,
  channel: (typeof fxChannels)[number] | undefined,
  env: Record<string, string>,
  silent: boolean,
) {
  const autoUpgrade = env.FX_AUTO_UPGRADE?.trim().toLowerCase();
  if (!channel && (autoUpgrade === "0" || autoUpgrade === "false")) return;

  const target = channel === "dev" ? "dev" : "stable";
  try {
    const result = await sandbox.runCommand({
      cmd: "fx",
      args: ["upgrade", "--channel", target],
      env,
      timeoutMs: 30_000,
    });
    if (result.exitCode !== 0) {
      throw new Error(`fx upgrade exited with code ${result.exitCode}.`);
    }
  } catch (cause) {
    if (channel) {
      throw new Error(
        `Unable to update fx on the ${target} channel in the sandbox.`,
        { cause },
      );
    }
    if (!silent) {
      process.stderr.write(
        "Unable to update fx; using the installed version.\n",
      );
    }
  }
}
