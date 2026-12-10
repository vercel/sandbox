import { test, expect, beforeEach, vi } from "vitest";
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
  vi.restoreAllMocks();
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

test.each(["VERCEL_ORG_ID", "VERCEL_TEAM_ID"])(
  "uses VERCEL_TOKEN, %s and VERCEL_PROJECT_ID in interactive terminals without prompting",
  async (teamVariable) => {
    vi.spyOn(devCredentials, "shouldPromptForCredentials").mockReturnValue(true);
    const generateSpy = vi
      .spyOn(devCredentials, "cachedGenerateCredentials")
      .mockResolvedValue({
        token: "stored-global-token",
        teamId: "team_stored",
        projectId: "prj_stored",
      });

    process.env.VERCEL_TOKEN = "env-token";
    process.env[teamVariable] = "team_env";
    process.env.VERCEL_PROJECT_ID = "prj_env";
    await expect(getCredentials()).resolves.toEqual({
      token: "env-token",
      teamId: "team_env",
      projectId: "prj_env",
    });
    expect(generateSpy).not.toHaveBeenCalled();
  },
);

test("uses VERCEL_TOKEN, VERCEL_ORG_ID and VERCEL_PROJECT_ID with custom baseUrl in interactive terminals", async () => {
  vi.spyOn(devCredentials, "shouldPromptForCredentials").mockReturnValue(true);
  const generateSpy = vi
    .spyOn(devCredentials, "cachedGenerateCredentials")
    .mockResolvedValue({
      token: "stored-global-token",
      teamId: "team_stored",
      projectId: "prj_stored",
    });

  process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:4567";
  process.env.VERCEL_TOKEN = "local-daemon-token";
  process.env.VERCEL_ORG_ID = "team_local";
  process.env.VERCEL_PROJECT_ID = "prj_local";

  await expect(getCredentials()).resolves.toEqual({
    token: "local-daemon-token",
    teamId: "team_local",
    projectId: "prj_local",
  });
  expect(generateSpy).not.toHaveBeenCalled();
});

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
