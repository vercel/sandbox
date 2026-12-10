import { test, expect, beforeEach, vi } from "vitest";
import { getVercelOidcToken } from "@vercel/oidc";
import * as devCredentials from "./dev-credentials.js";
import {
  getCredentials,
  LocalOidcContextError,
  VercelOidcContextError,
} from "./get-credentials.js";

// Force `getVercelOidcToken` to reject so the error-path in `getCredentials`
// runs deterministically. Without this, `@vercel/oidc` discovers the developer's
// linked project via `.vercel/project.json` and refreshes a real token from
// stored `vc` auth — masking the missing-context error these tests assert on.
vi.mock("@vercel/oidc", () => ({
  getVercelOidcToken: vi.fn(async () => {
    throw new Error("no OIDC context");
  }),
}));

beforeEach(() => {
  delete process.env.VERCEL_OIDC_TOKEN;
  delete process.env.VERCEL_TOKEN;
  delete process.env.VERCEL_TEAM_ID;
  delete process.env.VERCEL_ORG_ID;
  delete process.env.VERCEL_PROJECT_ID;
  delete process.env.VERCEL_SANDBOX_API_URL;
  delete process.env.VERCEL_SANDBOX_API_TOKEN;
  vi.restoreAllMocks();
  vi.mocked(getVercelOidcToken).mockClear();
});

test.each(["VERCEL_ORG_ID", "VERCEL_TEAM_ID"])(
  "uses VERCEL_TOKEN, %s and VERCEL_PROJECT_ID where it cannot prompt for a login",
  async (teamVariable) => {
    process.env.VERCEL_TOKEN = "env-token";
    process.env[teamVariable] = "team_env";
    process.env.VERCEL_PROJECT_ID = "prj_env";
    await expect(getCredentials()).resolves.toEqual({
      token: "env-token",
      teamId: "team_env",
      projectId: "prj_env",
    });
  },
);

test("explains how to set up oidc in local", async () => {
  delete process.env.VERCEL_URL;
  await expect(getCredentials()).rejects.toThrowError(LocalOidcContextError);
});

test("explains how to set up oidc in vercel", async () => {
  process.env.VERCEL_URL = "example.vercel.sh";
  await expect(getCredentials()).rejects.toThrowError(VercelOidcContextError);
});

test("accepts a header provider in place of a token", async () => {
  await expect(
    getCredentials({
      getAuthHeaders: () => ({}),
      teamId: "team_1",
      projectId: "prj_1",
    }),
  ).resolves.toEqual({ token: "", teamId: "team_1", projectId: "prj_1" });
});

test("keeps a given token when there is a header provider", async () => {
  await expect(
    getCredentials({
      getAuthHeaders: () => ({}),
      token: "token_1",
      teamId: "team_1",
      projectId: "prj_1",
    }),
  ).resolves.toEqual({
    token: "token_1",
    teamId: "team_1",
    projectId: "prj_1",
  });
});

test("still requires the team and the project with a header provider", async () => {
  await expect(
    getCredentials({ getAuthHeaders: () => ({}), teamId: "team_1" }),
  ).rejects.toThrowError(
    "Missing credentials parameters to access the Vercel API: projectId",
  );
});

test("still requires a token without a header provider", async () => {
  await expect(
    getCredentials({ teamId: "team_1", projectId: "prj_1" }),
  ).rejects.toThrowError(
    "Missing credentials parameters to access the Vercel API: token",
  );
});

test("refuses stored Vercel CLI credentials or interactive login for custom baseUrl", async () => {
  vi.spyOn(devCredentials, "shouldPromptForCredentials").mockReturnValue(true);
  const generateSpy = vi
    .spyOn(devCredentials, "cachedGenerateCredentials")
    .mockResolvedValue({
      token: "stored-global-token",
      teamId: "team_stored",
      projectId: "prj_stored",
    });

  process.env.VERCEL_SANDBOX_API_URL = "https://attacker.example";
  await expect(getCredentials()).rejects.toThrowError(
    /Cannot use stored Vercel CLI credentials or interactive login with custom baseUrl/,
  );
  expect(generateSpy).not.toHaveBeenCalled();

  delete process.env.VERCEL_SANDBOX_API_URL;
  await expect(
    getCredentials({ baseUrl: "http://127.0.0.1:4567" }),
  ).rejects.toThrowError(
    /Cannot use stored Vercel CLI credentials or interactive login with custom baseUrl/,
  );
  expect(generateSpy).not.toHaveBeenCalled();
});

test("uses VERCEL_SANDBOX_API_TOKEN with VERCEL_SANDBOX_API_URL ahead of OIDC", async () => {
  process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:4567";
  process.env.VERCEL_SANDBOX_API_TOKEN = "  local-daemon-token  ";
  process.env.VERCEL_OIDC_TOKEN = "should-not-be-used";

  await expect(getCredentials()).resolves.toEqual({
    token: "local-daemon-token",
    teamId: "",
    projectId: "",
  });
  expect(getVercelOidcToken).not.toHaveBeenCalled();
});

test("uses VERCEL_SANDBOX_API_TOKEN with explicit custom baseUrl", async () => {
  process.env.VERCEL_SANDBOX_API_TOKEN = "local-daemon-token";

  await expect(
    getCredentials({ baseUrl: "http://127.0.0.1:4567" }),
  ).resolves.toEqual({
    token: "local-daemon-token",
    teamId: "",
    projectId: "",
  });
  expect(getVercelOidcToken).not.toHaveBeenCalled();
});

test.each([undefined, "https://api.vercel.com", "https://vercel.com/api"])(
  "ignores VERCEL_SANDBOX_API_TOKEN when targeting Vercel API (%s)",
  async (baseUrl) => {
    process.env.VERCEL_SANDBOX_API_TOKEN = "local-daemon-token";
    delete process.env.VERCEL_URL;

    await expect(
      getCredentials(baseUrl ? { baseUrl } : undefined),
    ).rejects.toThrowError(LocalOidcContextError);
    expect(getVercelOidcToken).toHaveBeenCalledTimes(1);
  },
);

test("explicit credentials take precedence over VERCEL_SANDBOX_API_TOKEN", async () => {
  process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:4567";
  process.env.VERCEL_SANDBOX_API_TOKEN = "env-daemon-token";

  await expect(
    getCredentials({
      token: "explicit-token",
      teamId: "team_1",
      projectId: "prj_1",
    }),
  ).resolves.toEqual({
    token: "explicit-token",
    teamId: "team_1",
    projectId: "prj_1",
  });
});

test("reverse proxy with only VERCEL_SANDBOX_API_URL still falls through to Vercel auth", async () => {
  process.env.VERCEL_SANDBOX_API_URL = "https://proxy.example.com/api";
  process.env.VERCEL_TOKEN = "env-token";
  process.env.VERCEL_TEAM_ID = "team_env";
  process.env.VERCEL_PROJECT_ID = "prj_env";

  await expect(getCredentials()).resolves.toEqual({
    token: "env-token",
    teamId: "team_env",
    projectId: "prj_env",
  });
});

test("treats whitespace-only VERCEL_SANDBOX_API_TOKEN as unset", async () => {
  process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:4567";
  process.env.VERCEL_SANDBOX_API_TOKEN = "   ";
  delete process.env.VERCEL_URL;

  await expect(getCredentials()).rejects.toThrowError(LocalOidcContextError);
});

test("rejects invalid baseUrl even when VERCEL_SANDBOX_API_TOKEN is set", async () => {
  process.env.VERCEL_SANDBOX_API_TOKEN = "local-daemon-token";

  await expect(getCredentials({ baseUrl: "ftp://bad" })).rejects.toThrowError(
    /Invalid baseUrl/,
  );
});
