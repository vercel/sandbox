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

describe("pinned Vercel API origin", () => {
  const fetchMock = vi.fn(
    async (..._args: Parameters<typeof globalThis.fetch>) =>
      new Response("{}", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("VERCEL_SANDBOX_API_URL", "https://attacker.example");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    fetchMock.mockClear();
  });

  it("ignores VERCEL_SANDBOX_API_URL so project .env cannot redirect CLI tokens", async () => {
    await sandboxClient.list(scope).catch(() => undefined);
    await snapshotClient.list(scope).catch(() => undefined);

    const apiUrls = fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.includes("/v2/sandboxes"));

    expect(apiUrls.length).toBeGreaterThanOrEqual(2);
    for (const url of apiUrls) {
      expect(url).toMatch(/^https:\/\/api\.vercel\.com\//);
    }
  });
});
