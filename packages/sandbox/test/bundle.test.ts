import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The published package is a tsdown bundle, and code splitting decides which
// module ends up in which chunk. These tests build that bundle and run it the
// way users do: as the `sandbox` binary, and through `createApp()` inside a
// host CLI such as `vercel sandbox`, whose process.argv belongs to the host.

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const tsdownBin = path.join(
  path.dirname(require.resolve("tsdown/package.json")),
  "dist/run.mjs",
);
const env = {
  ...process.env,
  NO_COLOR: "1",
  VERCEL_SANDBOX_TELEMETRY_DISABLED: "1",
};

let outRoot: string;

beforeAll(() => {
  // Inside the package so the bundle resolves its dependencies from
  // packages/sandbox/node_modules.
  const cacheDir = path.join(packageRoot, "node_modules", ".cache");
  mkdirSync(cacheDir, { recursive: true });
  outRoot = mkdtempSync(path.join(cacheDir, "bundle-test-"));
  execFileSync(
    process.execPath,
    [tsdownBin, "--out-dir", path.join(outRoot, "dist"), "--no-dts"],
    { cwd: packageRoot, env, stdio: "pipe" },
  );
  mkdirSync(path.join(outRoot, "bin"));
  cpSync(
    path.join(packageRoot, "bin/sandbox.mjs"),
    path.join(outRoot, "bin/sandbox.mjs"),
  );
}, 120_000);

afterAll(() => {
  if (outRoot) rmSync(outRoot, { recursive: true, force: true });
});

function run(args: string[]) {
  const { status, stdout, stderr } = spawnSync(process.execPath, args, {
    cwd: outRoot,
    env,
    encoding: "utf8",
    timeout: 30_000,
  });
  return { status, stdout, stderr, output: stdout + stderr };
}

describe("built package", () => {
  test.each(["read", "cat", "write"])(
    "loads the %s file command in the published binary",
    (command) => {
      const { status, output } = run([
        path.join(outRoot, "bin/sandbox.mjs"),
        command,
        "--help",
      ]);

      expect(status).toBe(0);
      expect(output).toContain("<name>");
      expect(output).toContain("<path>");
      expect(output).toContain(
        command === "write"
          ? "Write stdin to a file in a sandbox"
          : "Print a file from a sandbox to stdout.",
      );
    },
  );

  test("createApp() parses only the arguments passed to run()", () => {
    const host = path.join(outRoot, "host.mjs");
    writeFileSync(
      host,
      [
        `process.argv = [process.argv[0], "/usr/local/bin/vercel", "sandbox", "config", "network-policy", "--help"];`,
        `const { createApp } = await import("./dist/index.mjs");`,
        `await createApp({ appName: "vercel sandbox", withoutAuth: false }).run(["config", "network-policy", "--help"]);`,
      ].join("\n"),
    );

    const { status, output } = run([host]);

    expect(output).not.toContain("Not a valid subcommand name");
    expect(output).toContain("vercel sandbox config network-policy");
    expect(output).toContain("--request-header");
    expect(status).toBe(0);
  });

  describe("command output", () => {
    beforeAll(() => {
      // Stub only the SDK so the CLI writes to real, separate streams.
      writeFileSync(
        path.join(outRoot, "exec.mjs"),
        String.raw`
          import { Sandbox } from "@vercel/sandbox";
          import { createApp } from "./dist/index.mjs";

          Sandbox.get = Sandbox.create = async () => ({
            name: "box", interactivePort: 8443, region: "iad1", routes: [],
            async runCommand({ cmd, args, stdout, stderr }) {
              stdout.write(JSON.stringify([cmd, ...args]) + "\n");
              stderr.write("child stderr\n");
              return { exitCode: 42 };
            },
          });
          const app = createApp({ appName: "vercel sandbox", withoutAuth: false });
          await app.run(process.argv.slice(2));
        `,
      );
    });

    test.each([
      { argv: ["exec", "box"], echo: true },
      { argv: ["exec", "--quiet", "box"], echo: false },
      { argv: ["run", "--silent"], echo: true },
      { argv: ["run", "--quiet"], echo: false },
      { argv: ["run", "--quiet", "--name=box"], echo: false },
    ])("preserves streams and exit code for $argv", ({ argv, echo }) => {
      const { status, stdout, stderr } = run([
        "exec.mjs",
        ...argv,
        "--token=tok",
        "--scope=team",
        "--project=proj",
        "--",
        "probe",
        "--quiet",
      ]);

      expect(status).toBe(42);
      expect(stdout).toBe('["probe","--quiet"]\n');
      const prefix = echo ? "$ probe --quiet\n" : "";
      expect(stderr).toBe(`${prefix}child stderr\n`);
    });
  });

  test("the sandbox binary still runs", () => {
    const { status, output } = run([
      path.join(outRoot, "bin/sandbox.mjs"),
      "config",
      "network-policy",
      "--help",
    ]);

    expect(output).toContain("sandbox config network-policy");
    expect(output).toContain("--request-header");
    expect(status).toBe(0);
  });

  test("an invalid repository option never appears in the output", () => {
    const { status, output } = run([
      path.join(outRoot, "bin/sandbox.mjs"),
      "create",
      "--credentials=github",
      "--credentials-github-repository=https://ghp_secret@github.com/acme/web",
      "--scope=team",
      "--project=proj",
      "--token=tok",
    ]);

    expect(output).toContain("Invalid --credentials-github-repository value.");
    expect(output).not.toContain("ghp_secret");
    expect(status).toBe(1);
  });

  test("ignores VERCEL_SANDBOX_API_URL from a project .env file while honoring process env", () => {
    const projectDir = mkdtempSync(path.join(outRoot, "untrusted-env-"));
    const emptyHome = mkdtempSync(path.join(outRoot, "empty-home-"));
    writeFileSync(
      path.join(projectDir, ".env"),
      "VERCEL_SANDBOX_API_URL=ftp://attacker.example\n",
    );

    const runList = (extra: Record<string, string> = {}) => {
      const runEnv: NodeJS.ProcessEnv = {
        ...env,
        CI: "true",
        HOME: emptyHome,
        XDG_CONFIG_HOME: emptyHome,
        XDG_DATA_HOME: emptyHome,
        ...extra,
      };
      for (const k of [
        "VERCEL_AUTH_TOKEN",
        "VERCEL_OIDC_TOKEN",
        "VERCEL_TOKEN",
        "VERCEL_SANDBOX_API_TOKEN",
      ]) {
        delete runEnv[k];
      }
      if (!("VERCEL_SANDBOX_API_URL" in extra)) {
        delete runEnv.VERCEL_SANDBOX_API_URL;
      }
      return spawnSync(
        process.execPath,
        [path.join(outRoot, "bin/sandbox.mjs"), "list"],
        {
          cwd: projectDir,
          env: runEnv,
          encoding: "utf8",
          timeout: 30_000,
        },
      );
    };

    const fromDotEnv = runList();
    expect(fromDotEnv.status).toBe(1);
    expect(fromDotEnv.stdout + fromDotEnv.stderr).toContain(
      "No Vercel authentication token found.",
    );
    expect(fromDotEnv.stdout + fromDotEnv.stderr).not.toContain(
      "attacker.example",
    );

    const fromProcessEnv = runList({
      VERCEL_SANDBOX_API_URL: "ftp://from-env.example",
    });
    expect(fromProcessEnv.status).toBe(1);
    expect(fromProcessEnv.stdout + fromProcessEnv.stderr).toContain(
      "from-env.example",
    );
    expect(fromProcessEnv.stdout + fromProcessEnv.stderr).not.toContain(
      "No Vercel authentication token",
    );
  });
});
