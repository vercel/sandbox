import { afterEach, describe, expect, it, vi } from "vitest";
import { APIClient } from "./api-client.js";
import { Sandbox } from "../sandbox.js";
import { Snapshot } from "../snapshot.js";

const CREDENTIALS = {
  teamId: "team_test",
  projectId: "prj_test",
  token: "tok_test",
};

const MOCK_SANDBOX = {
  name: "local-test",
  status: "running",
  persistent: false,
  currentSessionId: "sess_123",
  region: "local",
  vcpus: 2,
  memory: 4096,
  image: "vercel/sandbox/universal:latest",
  timeout: 300000,
  createdAt: 1700000000000,
  updatedAt: 1700000002000,
};

const MOCK_SESSION = {
  id: "sess_123",
  memory: 4096,
  vcpus: 2,
  region: "local",
  timeout: 300000,
  status: "running",
  requestedAt: 1700000000000,
  startedAt: 1700000001000,
  createdAt: 1700000000000,
  cwd: "/vercel/sandbox",
  updatedAt: 1700000002000,
};

const MOCK_SNAPSHOT = {
  id: "snap_123",
  sourceSessionId: "sess_123",
  region: "local",
  status: "created",
  sizeBytes: 1024,
  expiresAt: 1775737021391,
  createdAt: 1775650621392,
  updatedAt: 1775650621392,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("baseUrl resolution and plumbing", () => {
  const originalApiUrl = process.env.VERCEL_SANDBOX_API_URL;
  const originalSandboxApiToken = process.env.VERCEL_SANDBOX_API_TOKEN;
  const originalOidcToken = process.env.VERCEL_OIDC_TOKEN;

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.VERCEL_SANDBOX_API_URL;
    } else {
      process.env.VERCEL_SANDBOX_API_URL = originalApiUrl;
    }
    if (originalSandboxApiToken === undefined) {
      delete process.env.VERCEL_SANDBOX_API_TOKEN;
    } else {
      process.env.VERCEL_SANDBOX_API_TOKEN = originalSandboxApiToken;
    }
    if (originalOidcToken === undefined) {
      delete process.env.VERCEL_OIDC_TOKEN;
    } else {
      process.env.VERCEL_OIDC_TOKEN = originalOidcToken;
    }
    vi.restoreAllMocks();
  });

  it("defaults to https://api.vercel.com when unset", async () => {
    delete process.env.VERCEL_SANDBOX_API_URL;
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        sandboxes: [],
        pagination: { count: 0, next: null, prev: null },
      }),
    );

    const client = new APIClient({
      teamId: CREDENTIALS.teamId,
      token: CREDENTIALS.token,
      fetch: mockFetch,
    });
    await client.listSandboxes({ projectId: CREDENTIALS.projectId });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toMatch(
      /^https:\/\/api\.vercel\.com\/v2\/sandboxes\?/,
    );
  });

  it("normalizes trailing slashes and preserves base path prefixes", async () => {
    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        jsonResponse({
          sandboxes: [],
          pagination: { count: 0, next: null, prev: null },
        }),
      ),
    );

    const localClient = new APIClient({
      baseUrl: "http://127.0.0.1:4567///",
      teamId: CREDENTIALS.teamId,
      token: CREDENTIALS.token,
      fetch: mockFetch,
    });
    await localClient.listSandboxes({ projectId: CREDENTIALS.projectId });
    expect(mockFetch.mock.calls[0][0]).toMatch(
      /^http:\/\/127\.0\.0\.1:4567\/v2\/sandboxes\?/,
    );

    const proxyClient = new APIClient({
      baseUrl: "https://proxy.example.com/api/",
      teamId: CREDENTIALS.teamId,
      token: CREDENTIALS.token,
      fetch: mockFetch,
    });
    await proxyClient.listSandboxes({ projectId: CREDENTIALS.projectId });
    expect(mockFetch.mock.calls[1][0]).toMatch(
      /^https:\/\/proxy\.example\.com\/api\/v2\/sandboxes\?/,
    );
  });

  it("falls back to VERCEL_SANDBOX_API_URL and lets explicit baseUrl override it", async () => {
    process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:9001/";
    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        jsonResponse({
          sandboxes: [],
          pagination: { count: 0, next: null, prev: null },
        }),
      ),
    );

    await Sandbox.list({ ...CREDENTIALS, fetch: mockFetch });
    expect(mockFetch.mock.calls[0][0]).toMatch(
      /^http:\/\/127\.0\.0\.1:9001\/v2\/sandboxes\?/,
    );

    await Sandbox.list({
      ...CREDENTIALS,
      baseUrl: "http://127.0.0.1:9002",
      fetch: mockFetch,
    });
    expect(mockFetch.mock.calls[1][0]).toMatch(
      /^http:\/\/127\.0\.0\.1:9002\/v2\/sandboxes\?/,
    );
  });

  it("rejects empty or invalid explicit baseUrl values", () => {
    for (const invalid of [
      "",
      "   ",
      "not-a-url",
      "ftp://127.0.0.1:4567",
      "http://user:pass@127.0.0.1:4567",
      "http://127.0.0.1:4567?foo=bar",
      "http://127.0.0.1:4567#section",
    ]) {
      expect(
        () =>
          new APIClient({
            baseUrl: invalid,
            teamId: CREDENTIALS.teamId,
            token: CREDENTIALS.token,
          }),
        `expected baseUrl ${JSON.stringify(invalid)} to be rejected`,
      ).toThrow(/Invalid baseUrl/);
    }
  });

  it("routes Sandbox.create, get, fork, and getOrCreate requests through baseUrl", async () => {
    const baseUrl = "http://127.0.0.1:41234";
    const mockFetch = vi
      .fn()
      .mockImplementation((url: string, init?: RequestInit) => {
        if (url.includes("/v2/sandboxes/stale-box") && init?.method === "GET") {
          return Promise.resolve(
            jsonResponse(
              {
                error: {
                  code: "snapshot_not_found",
                  message: "snapshot expired",
                },
              },
              410,
            ),
          );
        }
        if (
          url.includes("/v2/sandboxes/stale-box") &&
          init?.method === "DELETE"
        ) {
          return Promise.resolve(jsonResponse({ sandbox: MOCK_SANDBOX }));
        }
        return Promise.resolve(
          jsonResponse({
            sandbox: MOCK_SANDBOX,
            session: MOCK_SESSION,
            routes: [],
          }),
        );
      });

    await Sandbox.create({ ...CREDENTIALS, baseUrl, fetch: mockFetch });
    await Sandbox.get({
      ...CREDENTIALS,
      name: "local-test",
      baseUrl,
      fetch: mockFetch,
    });
    await Sandbox.fork({
      ...CREDENTIALS,
      sourceSandbox: "local-test",
      baseUrl,
      fetch: mockFetch,
    });
    await Sandbox.getOrCreate({
      ...CREDENTIALS,
      name: "stale-box",
      baseUrl,
      fetch: mockFetch,
    });

    // create + get + fork + getOrCreate(get -> delete -> create)
    expect(mockFetch.mock.calls.length).toBe(6);
    for (const [url] of mockFetch.mock.calls) {
      expect(url).toMatch(/^http:\/\/127\.0\.0\.1:41234\/v[23]\/sandboxes/);
    }
  });

  it("routes Snapshot.list, tree, and get requests through baseUrl", async () => {
    const baseUrl = "http://127.0.0.1:41235";
    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/v2/sandboxes/snapshots/tree")) {
        return Promise.resolve(
          jsonResponse({
            snapshots: [],
            pagination: { count: 0, next: null, prev: null },
          }),
        );
      }
      if (url.includes("/v2/sandboxes/snapshots/snap_123")) {
        return Promise.resolve(jsonResponse({ snapshot: MOCK_SNAPSHOT }));
      }
      return Promise.resolve(
        jsonResponse({
          snapshots: [MOCK_SNAPSHOT],
          pagination: { count: 1, next: null, prev: null },
        }),
      );
    });

    await Snapshot.list({ ...CREDENTIALS, baseUrl, fetch: mockFetch });
    await Snapshot.tree({
      ...CREDENTIALS,
      snapshotId: "snap_123",
      baseUrl,
      fetch: mockFetch,
    });
    await Snapshot.get({
      ...CREDENTIALS,
      snapshotId: "snap_123",
      baseUrl,
      fetch: mockFetch,
    });

    expect(mockFetch.mock.calls.length).toBe(3);
    for (const [url] of mockFetch.mock.calls) {
      expect(url).toMatch(
        /^http:\/\/127\.0\.0\.1:41235\/v2\/sandboxes\/snapshots/,
      );
    }
  });

  it("omits teamId and projectId on custom baseUrl calls when only token is provided", async () => {
    const baseUrl = "http://127.0.0.1:41236";
    const mockFetch = vi
      .fn()
      .mockImplementation((url: string, init?: RequestInit) => {
        if (url.includes("/v2/sandboxes/snapshots/tree")) {
          return Promise.resolve(
            jsonResponse({
              snapshots: [],
              pagination: { count: 0, next: null, prev: null },
            }),
          );
        }
        if (url.includes("/v2/sandboxes/snapshots/snap_123")) {
          return Promise.resolve(jsonResponse({ snapshot: MOCK_SNAPSHOT }));
        }
        if (url.includes("/v2/sandboxes/snapshots")) {
          return Promise.resolve(
            jsonResponse({
              snapshots: [MOCK_SNAPSHOT],
              pagination: { count: 1, next: null, prev: null },
            }),
          );
        }
        if (url.includes("/v2/sandboxes/sessions")) {
          return Promise.resolve(
            jsonResponse({
              sessions: [MOCK_SESSION],
              pagination: { count: 1, next: null, prev: null },
            }),
          );
        }
        if (
          url.endsWith("/v2/sandboxes") &&
          (!init?.method || init.method === "GET")
        ) {
          return Promise.resolve(
            jsonResponse({
              sandboxes: [MOCK_SANDBOX],
              pagination: { count: 1, next: null, prev: null },
            }),
          );
        }
        if (init?.method === "PATCH" || init?.method === "DELETE") {
          return Promise.resolve(jsonResponse({ sandbox: MOCK_SANDBOX }));
        }
        return Promise.resolve(
          jsonResponse({
            sandbox: MOCK_SANDBOX,
            session: MOCK_SESSION,
            routes: [],
          }),
        );
      });

    const sandbox = await Sandbox.create({
      baseUrl,
      token: "local-secret",
      fetch: mockFetch,
    });
    await sandbox.update({ timeout: 60000 });
    await sandbox.listSessions();
    await sandbox.listSnapshots();
    await sandbox.delete();

    await Sandbox.get({
      name: "local-test",
      baseUrl,
      token: "local-secret",
      fetch: mockFetch,
    });
    await Sandbox.fork({
      sourceSandbox: "local-test",
      baseUrl,
      token: "local-secret",
      fetch: mockFetch,
    });
    await Sandbox.list({
      baseUrl,
      token: "local-secret",
      fetch: mockFetch,
    });
    await Snapshot.list({
      baseUrl,
      token: "local-secret",
      fetch: mockFetch,
    });
    await Snapshot.tree({
      snapshotId: "snap_123",
      baseUrl,
      token: "local-secret",
      fetch: mockFetch,
    });
    await Snapshot.get({
      snapshotId: "snap_123",
      baseUrl,
      token: "local-secret",
      fetch: mockFetch,
    });

    expect(mockFetch.mock.calls.length).toBe(11);
    for (const [rawUrl, init] of mockFetch.mock.calls) {
      const url = new URL(String(rawUrl));
      expect(url.origin).toBe(baseUrl);
      expect(url.searchParams.has("teamId")).toBe(false);
      expect(url.searchParams.has("projectId")).toBe(false);
      expect(url.searchParams.has("project")).toBe(false);
      expect(new Headers(init?.headers).get("authorization")).toBe(
        "Bearer local-secret",
      );
    }

    const createBody = JSON.parse(String(mockFetch.mock.calls[0][1]?.body));
    expect("projectId" in createBody).toBe(false);
  });

  it("uses VERCEL_SANDBOX_API_URL + VERCEL_SANDBOX_API_TOKEN end-to-end without leaking VERCEL_OIDC_TOKEN", async () => {
    process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:41237";
    process.env.VERCEL_SANDBOX_API_TOKEN = "env-local-token";
    process.env.VERCEL_OIDC_TOKEN = [
      Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url"),
      Buffer.from(
        JSON.stringify({ owner_id: "team_oidc", project_id: "prj_oidc" }),
      ).toString("base64url"),
      "sig",
    ].join(".");

    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        sandbox: MOCK_SANDBOX,
        session: MOCK_SESSION,
        routes: [],
      }),
    );

    await Sandbox.create({ fetch: mockFetch });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [rawUrl, init] = mockFetch.mock.calls[0];
    const url = new URL(String(rawUrl));
    expect(url.toString()).toBe("http://127.0.0.1:41237/v3/sandboxes");
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer env-local-token",
    );
    expect("projectId" in JSON.parse(String(init?.body))).toBe(false);
  });

  it("supports getAuthHeaders without token, teamId, or projectId on custom baseUrl", async () => {
    const baseUrl = "http://127.0.0.1:41238";
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        sandbox: MOCK_SANDBOX,
        session: MOCK_SESSION,
        routes: [],
      }),
    );

    await Sandbox.create({
      baseUrl,
      getAuthHeaders: () => ({ authorization: "Bearer dpop-custom" }),
      fetch: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [rawUrl, init] = mockFetch.mock.calls[0];
    expect(String(rawUrl)).toBe(`${baseUrl}/v3/sandboxes`);
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer dpop-custom",
    );
  });
});
