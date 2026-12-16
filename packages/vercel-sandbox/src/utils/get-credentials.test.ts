import { test, expect, beforeEach, vi } from "vitest";
import * as devCredentials from "./dev-credentials.js";
import {
  getCredentials,
  LocalOidcContextError,
  VercelOidcContextError,
} from "./get-credentials.js";

const { getVercelOidcTokenMock, getVercelOidcTokenSyncMock } = vi.hoisted(
  () => ({
    getVercelOidcTokenMock: vi.fn(async (): Promise<string> => {
      throw new Error("no OIDC context");
    }),
    getVercelOidcTokenSyncMock: vi.fn((): string => {
      if (process.env.VERCEL_OIDC_TOKEN) {
        return process.env.VERCEL_OIDC_TOKEN;
      }
      throw new Error("no OIDC context");
    }),
  }),
);

// Force `getVercelOidcToken` to reject by default so the error-path in
// `getCredentials` runs deterministically. Without this, `@vercel/oidc`
// discovers the developer's linked project via `.vercel/project.json` and
// refreshes a real token from stored `vc` auth.
vi.mock("@vercel/oidc", () => ({
  getVercelOidcToken: getVercelOidcTokenMock,
  getVercelOidcTokenSync: getVercelOidcTokenSyncMock,
}));

function makeOidcJwt(claims: Record<string, unknown>): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "none" })}.${encode(claims)}.sig`;
}

beforeEach(() => {
  delete process.env.VERCEL_OIDC_TOKEN;
  delete process.env.VERCEL_TOKEN;
  delete process.env.VERCEL_TEAM_ID;
  delete process.env.VERCEL_ORG_ID;
  delete process.env.VERCEL_PROJECT_ID;
  delete process.env.VERCEL_SANDBOX_API_URL;
  vi.restoreAllMocks();
  getVercelOidcTokenMock.mockReset();
  getVercelOidcTokenMock.mockRejectedValue(new Error("no OIDC context"));
  getVercelOidcTokenSyncMock.mockReset();
  getVercelOidcTokenSyncMock.mockImplementation(() => {
    if (process.env.VERCEL_OIDC_TOKEN) {
      return process.env.VERCEL_OIDC_TOKEN;
    }
    throw new Error("no OIDC context");
  });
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
    vi.spyOn(devCredentials, "shouldPromptForCredentials").mockReturnValue(
      true,
    );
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

test("never invokes async getVercelOidcToken for custom baseUrl in TTY or non-TTY mode", async () => {
  const ambientToken = makeOidcJwt({
    owner_id: "team_ambient",
    project_id: "prj_ambient",
  });
  getVercelOidcTokenMock.mockResolvedValue(ambientToken);

  for (const interactive of [true, false]) {
    vi.spyOn(devCredentials, "shouldPromptForCredentials").mockReturnValue(
      interactive,
    );
    getVercelOidcTokenMock.mockClear();

    await expect(
      getCredentials({ baseUrl: "http://127.0.0.1:4567" }),
    ).rejects.toThrowError(
      /Cannot use stored Vercel CLI credentials or interactive login with custom baseUrl/,
    );
    expect(getVercelOidcTokenMock).not.toHaveBeenCalled();
  }
});

test("uses explicit VERCEL_OIDC_TOKEN for custom baseUrl and falls back to VERCEL_TOKEN if malformed", async () => {
  const oidcToken = makeOidcJwt({
    owner_id: "team_oidc",
    project_id: "prj_oidc",
  });
  process.env.VERCEL_OIDC_TOKEN = oidcToken;
  process.env.VERCEL_TOKEN = "env-token";
  process.env.VERCEL_ORG_ID = "team_env";
  process.env.VERCEL_PROJECT_ID = "prj_env";

  await expect(
    getCredentials({ baseUrl: "http://127.0.0.1:4567" }),
  ).resolves.toEqual({
    token: oidcToken,
    teamId: "team_oidc",
    projectId: "prj_oidc",
  });
  expect(getVercelOidcTokenMock).not.toHaveBeenCalled();

  process.env.VERCEL_OIDC_TOKEN = "not-a-jwt";
  await expect(
    getCredentials({ baseUrl: "http://127.0.0.1:4567" }),
  ).resolves.toEqual({
    token: "env-token",
    teamId: "team_env",
    projectId: "prj_env",
  });
  expect(getVercelOidcTokenMock).not.toHaveBeenCalled();
});

test("refuses ambient lookup when getAuthHeaders is given for custom baseUrl without IDs", async () => {
  const ambientToken = makeOidcJwt({
    owner_id: "team_ambient",
    project_id: "prj_ambient",
  });
  getVercelOidcTokenMock.mockResolvedValue(ambientToken);

  await expect(
    getCredentials({
      baseUrl: "http://127.0.0.1:4567",
      getAuthHeaders: () => ({ authorization: "Bearer custom" }),
    }),
  ).rejects.toThrowError(
    /Cannot use stored Vercel CLI credentials or interactive login with custom baseUrl/,
  );
  expect(getVercelOidcTokenMock).not.toHaveBeenCalled();
});

test("still uses async getVercelOidcToken for Vercel API origins", async () => {
  const oidcToken = makeOidcJwt({
    owner_id: "team_vercel",
    project_id: "prj_vercel",
  });
  getVercelOidcTokenMock.mockResolvedValue(oidcToken);

  await expect(
    getCredentials({ baseUrl: "https://api.vercel.com" }),
  ).resolves.toEqual({
    token: oidcToken,
    teamId: "team_vercel",
    projectId: "prj_vercel",
  });
  expect(getVercelOidcTokenMock).toHaveBeenCalledTimes(1);
});
