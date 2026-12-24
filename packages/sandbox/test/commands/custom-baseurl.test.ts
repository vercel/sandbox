import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as cmd from "cmd-ts";
import { stripVTControlCharacters } from "node:util";
import { setAuthHeadersProvider } from "../../src/auth-headers.ts";
import { create } from "../../src/commands/create.ts";
import { list } from "../../src/commands/list.ts";

const CUSTOM_ORIGIN = "http://127.0.0.1:4567";
const now = Date.now();

const MOCK_SANDBOX = {
  id: "sbx_meta_1",
  name: "local-box",
  persistent: true,
  region: "local",
  vcpus: 2,
  memory: 2048,
  createdAt: now,
  updatedAt: now,
  currentSessionId: "sess_1",
  status: "running",
  timeout: 300_000,
};

const MOCK_SESSION = {
  id: "sess_1",
  status: "running",
  region: "local",
  memory: 2048,
  vcpus: 2,
  runtime: "node24",
  cwd: "/vercel/sandbox",
  timeout: 300_000,
  requestedAt: now,
  createdAt: now,
  updatedAt: now,
  interactivePort: 8443,
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

function captureWrite(stream: NodeJS.WriteStream) {
  const chunks: string[] = [];
  vi.spyOn(stream, "write").mockImplementation((chunk) => {
    chunks.push(String(chunk));
    return true;
  });
  return () => stripVTControlCharacters(chunks.join(""));
}

describe("commands with custom VERCEL_SANDBOX_API_URL", () => {
  const fetchMock = vi.fn<typeof globalThis.fetch>();

  const requestAt = (index = 0) => {
    const [rawUrl, init] = fetchMock.mock.calls[index]!;
    return {
      url: new URL(String(rawUrl)),
      headers: new Headers(init?.headers),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
  };

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("VERCEL_SANDBOX_API_URL", CUSTOM_ORIGIN);
    vi.stubEnv("VERCEL_SANDBOX_TELEMETRY_DISABLED", "1");
    vi.stubEnv("SANDBOX_SKIP_VERSION_CHECK", "1");
    vi.stubEnv("VERCEL_AUTH_TOKEN", "cloud-auth-token");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "cloud-oidc-token");
    vi.stubEnv("VERCEL_TOKEN", "cloud-pat-token");
    vi.stubEnv("VERCEL_ORG_ID", "team_cloud");
    vi.stubEnv("VERCEL_PROJECT_ID", "prj_cloud");
    delete process.env.VERCEL_SANDBOX_API_TOKEN;
  });

  afterEach(() => {
    setAuthHeadersProvider(undefined);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fetchMock.mockReset();
  });

  test("list runs unauthenticated and unscoped while isolating cloud credentials and DPoP", async () => {
    const dpopProvider = vi.fn(() => ({
      authorization: "DPoP vca_cloud",
      dpop: "cloud-proof",
    }));
    setAuthHeadersProvider(dpopProvider);
    fetchMock.mockResolvedValueOnce(
      json({ sandboxes: [MOCK_SANDBOX], pagination: { count: 1, next: null } }),
    );

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await cmd.run(list, []);

    expect(dpopProvider).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const { url, headers } = requestAt();
    expect(url.origin).toBe(CUSTOM_ORIGIN);
    expect(url.pathname).toBe("/v2/sandboxes");
    expect([...url.searchParams.keys()]).not.toEqual(
      expect.arrayContaining(["teamId", "project", "projectId"]),
    );
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("dpop")).toBeNull();
    expect(logSpy.mock.calls.flat().join("\n")).toContain("local-box");
  });

  test("create sends VERCEL_SANDBOX_API_TOKEN, omits scope, and prints summary without undefined", async () => {
    vi.stubEnv("VERCEL_SANDBOX_API_TOKEN", "custom-endpoint-token");
    fetchMock.mockResolvedValueOnce(
      json({
        sandbox: MOCK_SANDBOX,
        session: MOCK_SESSION,
        routes: [
          { url: "http://127.0.0.1:8443", subdomain: "local", port: 8443 },
        ],
      }),
    );

    const readStdout = captureWrite(process.stdout);
    const readStderr = captureWrite(process.stderr);
    await cmd.run(create, []);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const { url, headers, body } = requestAt();
    expect(url.origin).toBe(CUSTOM_ORIGIN);
    expect(url.pathname).toBe("/v3/sandboxes");
    expect(url.searchParams.has("teamId")).toBe(false);
    expect(headers.get("authorization")).toBe("Bearer custom-endpoint-token");
    expect(body).not.toHaveProperty("projectId");

    const stderr = readStderr();
    expect(stderr).not.toMatch(/undefined|team:|project:/);
    expect(stderr).toContain("region: local");
    expect(readStdout()).toContain("local-box");
  });
});
