import {
  AuthenticationError,
  CommandExitError,
  FileNotFoundError,
  Sandbox as E2BSandbox,
  SandboxNotFoundError,
} from "e2b";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { createE2BHandler } from "../src/index.js";
import { serve } from "./serve.js";

vi.mock("@vercel/sandbox", () => import("@vercel/sandbox-mock"));

const API_KEY = "e2b_test_key";
// just-bash doesn't support login shells, which the E2B SDK uses by default.
const shell = ["/bin/bash", "-c"];

let server: Awaited<ReturnType<typeof serve>>;
let opts: {
  apiKey: string;
  apiUrl: string;
  sandboxUrl: string;
  httpVersion: "1.1";
};

beforeAll(async () => {
  server = await serve(
    createE2BHandler({ secret: "x".repeat(32), apiKey: API_KEY }),
  );
  opts = {
    apiKey: API_KEY,
    apiUrl: server.url,
    sandboxUrl: server.url,
    httpVersion: "1.1",
  };
});

afterAll(() => server.close());

describe("E2B SDK against the compatibility handler", () => {
  test("runs commands and streams their output", async () => {
    const sandbox = await E2BSandbox.create({ ...opts });
    try {
      const stdout: string[] = [];
      const result = await sandbox.commands.run("echo hello; echo oops >&2", {
        shell,
        onStdout: (data) => void stdout.push(data),
      });
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toBe("hello\n");
      expect(result.stderr).toBe("oops\n");
      expect(stdout.join("")).toBe("hello\n");

      await expect(
        sandbox.commands.run("echo failed >&2; exit 3", { shell }),
      ).rejects.toSatisfy(
        (error) =>
          error instanceof CommandExitError &&
          error.exitCode === 3 &&
          error.stderr === "failed\n",
      );

      // just-bash doesn't pass env vars on to nested shells.
      const env = await sandbox.commands.run("GREETING", {
        shell: ["printenv"],
        envs: { GREETING: "hi" },
      });
      expect(env.stdout).toBe("hi\n");
    } finally {
      await sandbox.kill();
    }
  });

  test("writes stdin to and signals background commands", async () => {
    const sandbox = await E2BSandbox.create({ ...opts });
    try {
      const reader = await sandbox.commands.run("read line; echo got $line", {
        shell,
        background: true,
        stdin: true,
      });
      expect(reader.pid).toBeGreaterThan(0);
      await sandbox.commands.sendStdin(reader.pid, "abc\n");
      await sandbox.commands.closeStdin(reader.pid);
      const result = await reader.wait();
      expect(result.stdout).toBe("got abc\n");

      // Blocks on stdin: just-bash runs `sleep` to completion before
      // returning from a detached start.
      const waiting = await sandbox.commands.run("read line", {
        shell,
        background: true,
        stdin: true,
      });
      const listed = await sandbox.commands.list();
      expect(listed.map((p) => p.pid)).toContain(waiting.pid);
      expect(listed.map((p) => p.pid)).not.toContain(reader.pid);

      expect(await sandbox.commands.kill(waiting.pid)).toBe(true);
      expect(await sandbox.commands.kill(123456)).toBe(false);
      expect(await sandbox.commands.list()).toEqual([]);
      await expect(waiting.wait()).rejects.toBeInstanceOf(CommandExitError);
    } finally {
      await sandbox.kill();
    }
  });

  test("reads and writes files", async () => {
    const sandbox = await E2BSandbox.create({ ...opts });
    try {
      const info = await sandbox.files.write("/tmp/e2b/hello.txt", "hello");
      expect(info).toMatchObject({
        name: "hello.txt",
        path: "/tmp/e2b/hello.txt",
      });
      expect(await sandbox.files.read("/tmp/e2b/hello.txt")).toBe("hello");

      const bytes = new Uint8Array([0, 1, 2, 255]);
      await sandbox.files.write("/tmp/e2b/bytes.bin", bytes.buffer);
      expect(
        await sandbox.files.read("/tmp/e2b/bytes.bin", { format: "bytes" }),
      ).toEqual(bytes);

      const many = await sandbox.files.write([
        { path: "/tmp/e2b/a.txt", data: "a" },
        { path: "relative.txt", data: "b" },
      ]);
      expect(many.map((f) => f.path)).toEqual([
        "/tmp/e2b/a.txt",
        "/vercel/sandbox/relative.txt",
      ]);
      expect(await sandbox.files.read("/vercel/sandbox/relative.txt")).toBe(
        "b",
      );

      await expect(
        sandbox.files.read("/tmp/missing.txt"),
      ).rejects.toBeInstanceOf(FileNotFoundError);
    } finally {
      await sandbox.kill();
    }
  });

  test("manages the sandbox lifecycle", async () => {
    const sandbox = await E2BSandbox.create({
      ...opts,
      metadata: { suite: "lifecycle" },
      timeoutMs: 60_000,
    });
    const info = await sandbox.getInfo();
    expect(info).toMatchObject({
      sandboxId: sandbox.sandboxId,
      templateId: "base",
      metadata: { suite: "lifecycle" },
      state: "running",
    });

    const listed = await E2BSandbox.list({
      ...opts,
      query: { metadata: { suite: "lifecycle" } },
    }).nextItems();
    expect(listed.map((s) => s.sandboxId)).toEqual([sandbox.sandboxId]);

    await sandbox.setTimeout(120_000);
    expect(await sandbox.isRunning()).toBe(true);

    const connected = await E2BSandbox.connect(sandbox.sandboxId, opts);
    expect((await connected.commands.run("echo again", { shell })).stdout).toBe(
      "again\n",
    );

    expect(await sandbox.kill()).toBe(true);
    await expect(
      E2BSandbox.getInfo(sandbox.sandboxId, opts),
    ).rejects.toBeInstanceOf(SandboxNotFoundError);
    expect(await E2BSandbox.kill(sandbox.sandboxId, opts)).toBe(false);
  });

  test("pauses and resumes a sandbox with its files", async () => {
    const sandbox = await E2BSandbox.create({ ...opts });
    try {
      await sandbox.files.write("/tmp/state.txt", "kept");
      await sandbox.pause();
      expect((await sandbox.getInfo()).state).toBe("paused");

      const resumed = await E2BSandbox.connect(sandbox.sandboxId, opts);
      expect((await resumed.getInfo()).state).toBe("running");
      expect(await resumed.files.read("/tmp/state.txt")).toBe("kept");
    } finally {
      await E2BSandbox.kill(sandbox.sandboxId, opts);
    }
  });

  test("rejects unknown API keys and templates", async () => {
    await expect(
      E2BSandbox.create({ ...opts, apiKey: "wrong" }),
    ).rejects.toBeInstanceOf(AuthenticationError);
    await expect(E2BSandbox.create("python-gpu", { ...opts })).rejects.toThrow(
      /template "python-gpu" is not available/,
    );
  });
});

describe("envd authentication", () => {
  test("rejects requests without a valid access token", async () => {
    const sandbox = await E2BSandbox.create({ ...opts });
    try {
      const response = await fetch(`${server.url}/process.Process/List`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "e2b-sandbox-id": sandbox.sandboxId,
          "x-access-token": "v1.forged",
        },
        body: "{}",
      });
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: "unauthenticated" });

      const files = await fetch(`${server.url}/files?path=/etc/hostname`, {
        headers: { "e2b-sandbox-id": sandbox.sandboxId },
      });
      expect(files.status).toBe(401);
    } finally {
      await sandbox.kill();
    }
  });
});
