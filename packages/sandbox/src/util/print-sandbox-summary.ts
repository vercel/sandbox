import chalk from "chalk";
import type { Sandbox } from "@vercel/sandbox";

interface Scope {
  team?: string;
  project?: string;
  teamSlug?: string;
  projectSlug?: string;
}

/**
 * Print the "✅ Sandbox <name> <action>." summary that the create and fork
 * commands emit after a successful creation, including project/team and any
 * published port routes.
 *
 * - The sandbox name is written to stdout, everything else to stderr — so
 *   `sandbox create | xargs -I {} sandbox exec {} -- ...` keeps working.
 * - Pass `action: "created"` for create, or `action: \`forked from ${chalk.cyan(source)}\``
 *   for fork.
 */
export function printSandboxSummary(opts: {
  sandbox: Sandbox;
  scope: Scope;
  action: string;
  /** Append a "connect with" hint so the output never ends at a dead end. */
  connectHint?: boolean;
}) {
  const { sandbox, scope, action, connectHint } = opts;
  const teamDisplay = scope.teamSlug ?? scope.team;
  const projectDisplay = scope.projectSlug ?? scope.project;
  const routes = sandbox.routes.filter(
    (x) => x.port !== sandbox.interactivePort,
  );

  process.stderr.write("✅ Sandbox ");
  process.stdout.write(chalk.cyan(sandbox.name));
  process.stderr.write(" " + action + ".\n");

  const lines: string[] = [];
  if (teamDisplay) {
    lines.push("team: " + chalk.cyan(teamDisplay));
  }
  lines.push("region: " + chalk.cyan(sandbox.region));
  if (sandbox.networkId) {
    lines.push("secure compute network: " + chalk.cyan(sandbox.networkId));
  }
  if (projectDisplay) {
    lines.push("project: " + chalk.cyan(projectDisplay));
  }
  if (routes.length > 0) {
    lines.push("ports:");
    for (const route of routes) {
      lines.push("• " + route.port + " -> " + chalk.cyan(route.url));
    }
  }
  if (connectHint) {
    lines.push("connect with: " + chalk.cyan(`sandbox ssh ${sandbox.name}`));
  }

  for (let i = 0; i < lines.length; i++) {
    const prefix = chalk.dim(i === lines.length - 1 ? "   ╰ " : "   │ ");
    process.stderr.write(prefix + lines[i] + "\n");
  }
}
