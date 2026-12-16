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
  const originalEnv = process.env.VERCEL_SANDBOX_API_URL;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.VERCEL_SANDBOX_API_URL;
    } else {
      process.env.VERCEL_SANDBOX_API_URL = originalEnv;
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
});
