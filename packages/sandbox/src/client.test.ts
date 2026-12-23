import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const configRoot = mkdtempSync(join(tmpdir(), "sandbox-client-test-"));

vi.mock("xdg-app-paths", () => ({
  default: (name: string) => ({
    config: () => join(configRoot, name),
    cache: () => join(configRoot, name, "cache"),
  }),
}));

import { driveClient, sandboxClient, snapshotClient } from "./client";
import { setAuthHeadersProvider } from "./auth-headers";
import { telemetry, writeTelemetryConfig } from "./telemetry";

describe("fetchWithUserAgent", () => {
  const fetchMock = vi.fn(
    async (..._args: Parameters<typeof globalThis.fetch>) =>
      new Response("{}", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );

  // Telemetry also looks up the caller's user id; pick the SDK's own request.
  function sdkRequestInit() {
    return fetchMock.mock.calls.find(
      ([url]) => !String(url).endsWith("/v2/user"),
    )?.[1];
  }

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("AI_AGENT", "test-agent");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    fetchMock.mockClear();
    rmSync(configRoot, { recursive: true, force: true });
  });

  it("sends exactly one agent phrase when the SDK already stamped one", async () => {
    await sandboxClient
      .list({ token: "fake", teamId: "team_fake", projectId: "prj_fake" })
      .catch(() => undefined);

    expect(fetchMock).toHaveBeenCalled();
    const init = sdkRequestInit();
    const userAgent = new Headers(init?.headers).get("user-agent") ?? "";

    expect(userAgent).toMatch(/^vercel\/sandbox-cli\//);
    expect(userAgent).toContain("vercel/sandbox/");
    expect(userAgent.match(/ agent\//g)).toHaveLength(1);
  });

  it("strips the SDK's agent phrase on a config-file opt-out", async () => {
    // `sandbox telemetry disable` writes the config file but sets no env
    // vars, so the SDK (which gates on env only) still stamps its phrase.
    // The wrapper must enforce the opt-out by stripping it from the header.
    writeTelemetryConfig(false);

    await sandboxClient
      .list({ token: "fake", teamId: "team_fake", projectId: "prj_fake" })
      .catch(() => undefined);

    const init = sdkRequestInit();
    const userAgent = new Headers(init?.headers).get("user-agent") ?? "";

    expect(userAgent).toMatch(/^vercel\/sandbox-cli\//);
    expect(userAgent).toContain("vercel/sandbox/");
    expect(userAgent).not.toContain(" agent/");
  });
});

describe("getAuthHeaders from createApp", () => {
  const fetchMock = vi.fn(
    async (..._args: Parameters<typeof globalThis.fetch>) =>
      new Response("{}", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    setAuthHeadersProvider((method, url) => ({
      authorization: "DPoP vca_token",
      dpop: `proof ${method} ${new URL(url).pathname}`,
    }));
  });

  afterEach(() => {
    setAuthHeadersProvider(undefined);
    vi.unstubAllGlobals();
    fetchMock.mockClear();
  });

  it("authenticates requests with it when there's no token", async () => {
    await sandboxClient
      .list({ token: "", teamId: "team_fake", projectId: "prj_fake" })
      .catch(() => undefined);

    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get("authorization")).toBe("DPoP vca_token");
    expect(headers.get("dpop")).toMatch(/^proof GET \/v2\/sandboxes/);
    expect(headers.get("user-agent")).toMatch(/^vercel\/sandbox-cli\//);
  });

  it("authenticates drive requests with it too", async () => {
    await driveClient
      .list({ token: "", teamId: "team_fake", projectId: "prj_fake" })
      .catch(() => undefined);

    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get("authorization")).toBe("DPoP vca_token");
    expect(headers.get("dpop")).toMatch(/^proof GET \//);
    expect(headers.get("user-agent")).toMatch(/^vercel\/sandbox-cli\//);
  });

  it("sends a given token as Bearer instead", async () => {
    await sandboxClient
      .list({ token: "fake", teamId: "team_fake", projectId: "prj_fake" })
      .catch(() => undefined);

    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get("authorization")).toBe("Bearer fake");
    expect(headers.get("dpop")).toBeNull();
  });
});

describe("scope attribution", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 200 })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ["snapshots list", () => snapshotClient.list(scope)],
    ["drives list", () => driveClient.list(scope)],
  ])("records team and project ids for %s", async (_name, run) => {
    const teamId = vi.spyOn(telemetry, "updateTeamId");
    const projectId = vi.spyOn(telemetry, "updateProjectId");

    await run().catch(() => undefined);

    expect(teamId).toHaveBeenCalledWith("team_fake");
    expect(projectId).toHaveBeenCalledWith("prj_fake");
  });
});

const scope = { token: "fake", teamId: "team_fake", projectId: "prj_fake" };

describe("custom VERCEL_SANDBOX_API_URL", () => {
  const fetchMock = vi.fn(
    async (..._args: Parameters<typeof globalThis.fetch>) =>
      new Response("{}", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("VERCEL_SANDBOX_API_URL", "http://127.0.0.1:4567/");
  });

  afterEach(() => {
    setAuthHeadersProvider(undefined);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    fetchMock.mockClear();
  });

  it("routes sandboxClient and snapshotClient requests to VERCEL_SANDBOX_API_URL without auth or scope", async () => {
    const dpopProvider = vi.fn(() => ({
      authorization: "DPoP vca_token",
      dpop: "proof",
    }));
    setAuthHeadersProvider(dpopProvider);

    await sandboxClient
      .list({ token: "", teamId: undefined, projectId: undefined })
      .catch(() => undefined);
    await snapshotClient
      .list({ token: "", teamId: undefined, projectId: undefined })
      .catch(() => undefined);

    expect(dpopProvider).not.toHaveBeenCalled();

    const apiCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("/v2/sandboxes"),
    );
    expect(apiCalls.length).toBeGreaterThanOrEqual(2);

    for (const [rawUrl, init] of apiCalls) {
      const parsed = new URL(String(rawUrl));
      expect(parsed.origin).toBe("http://127.0.0.1:4567");
      expect(parsed.searchParams.has("teamId")).toBe(false);
      expect(parsed.searchParams.has("project")).toBe(false);
      expect(parsed.searchParams.has("projectId")).toBe(false);
      const headers = new Headers(init?.headers);
      expect(headers.get("authorization")).toBeNull();
      expect(headers.get("dpop")).toBeNull();
    }
  });

  it("forwards explicit custom token without sending it to vercel.com telemetry lookups", async () => {
    await sandboxClient
      .list({
        token: "custom-secret-token",
        teamId: "my-team-slug",
        projectId: "my-project-slug",
      })
      .catch(() => undefined);

    const vercelCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("vercel.com"),
    );
    expect(vercelCalls).toHaveLength(0);

    const customCall = fetchMock.mock.calls.find(([url]) =>
      String(url).startsWith("http://127.0.0.1:4567/"),
    );
    expect(customCall).toBeDefined();
    const headers = new Headers(customCall?.[1]?.headers);
    expect(headers.get("authorization")).toBe("Bearer custom-secret-token");
  });

  it("rejects driveClient on custom VERCEL_SANDBOX_API_URL without calling api.vercel.com", async () => {
    await expect(
      driveClient.list({
        token: "custom-secret-token",
        teamId: undefined,
        projectId: undefined,
      }),
    ).rejects.toThrow("does not support custom VERCEL_SANDBOX_API_URL");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps default Vercel API origin and DPoP auth when VERCEL_SANDBOX_API_URL normalizes to api.vercel.com", async () => {
    vi.stubEnv("VERCEL_SANDBOX_API_URL", "https://api.vercel.com/");
    setAuthHeadersProvider((method, url) => ({
      authorization: "DPoP vca_token",
      dpop: `proof ${method} ${new URL(url).pathname}`,
    }));

    await sandboxClient
      .list({ token: "", teamId: "team_fake", projectId: "prj_fake" })
      .catch(() => undefined);

    const apiCall = fetchMock.mock.calls.find(([url]) =>
      String(url).startsWith("https://api.vercel.com/v2/sandboxes"),
    );
    expect(apiCall).toBeDefined();
    const headers = new Headers(apiCall?.[1]?.headers);
    expect(headers.get("authorization")).toBe("DPoP vca_token");
    expect(headers.get("dpop")).toMatch(/^proof GET \/v2\/sandboxes/);
  });
});
