import { describe, test, expect, vi, beforeEach } from "vitest";
import * as cmd from "cmd-ts";
import {
  AccessTokenMissingError,
  RefreshAccessTokenFailedError,
} from "@vercel/oidc";

const {
  mockGetAuth,
  mockGetVercelCliToken,
  mockGetVercelOidcToken,
  mockLogin,
} = vi.hoisted(() => ({
  mockGetAuth: vi.fn(),
  mockGetVercelCliToken: vi.fn(),
  mockGetVercelOidcToken: vi.fn(),
  mockLogin: vi.fn(),
}));

vi.mock("@vercel/oidc", async () => {
  const actual =
    await vi.importActual<typeof import("@vercel/oidc")>("@vercel/oidc");
  return {
    ...actual,
    getVercelToken: mockGetVercelCliToken,
    getVercelOidcToken: mockGetVercelOidcToken,
  };
});

vi.mock("../../src/commands/login", () => ({
  login: { handler: mockLogin },
}));

vi.mock("@vercel/sandbox/dist/auth/index.js", async () => {
  const actual = await vi.importActual<
    typeof import("@vercel/sandbox/dist/auth/index.js")
  >("@vercel/sandbox/dist/auth/index.js");
  return { ...actual, getAuth: mockGetAuth };
});

describe("token", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mockGetAuth.mockReturnValue(null);

    // Clear relevant env vars
    delete process.env.VERCEL_AUTH_TOKEN;
    delete process.env.VERCEL_OIDC_TOKEN;
    delete process.env.VERCEL_TOKEN;
    delete process.env.VERCEL_SANDBOX_API_URL;
    delete process.env.VERCEL_SANDBOX_API_TOKEN;
    delete process.env.CI;
  });

  describe("with getAuthHeaders from createApp", () => {
    async function runWithProvider() {
      const { setAuthHeadersProvider } = await import(
        "../../src/auth-headers.ts"
      );
      setAuthHeadersProvider(() => ({ authorization: "DPoP vca_token" }));
      const { token } = await import("../../src/args/auth.ts");
      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });
      return cmd.run(command, []);
    }

    test("resolves to no token, without looking one up", async () => {
      process.env.VERCEL_OIDC_TOKEN = "existing-oidc-token";

      const result = await runWithProvider();

      expect(result.token).toBe("");
      expect(mockGetVercelOidcToken).not.toHaveBeenCalled();
      expect(mockGetVercelCliToken).not.toHaveBeenCalled();
      expect(mockLogin).not.toHaveBeenCalled();
    });

    test("still uses VERCEL_AUTH_TOKEN when set", async () => {
      process.env.VERCEL_AUTH_TOKEN = "env-auth-token";

      const result = await runWithProvider();

      expect(result.token).toBe("env-auth-token");
    });
  });

  describe("environment variable fallbacks", () => {
    test("uses VERCEL_AUTH_TOKEN when set", async () => {
      process.env.VERCEL_AUTH_TOKEN = "env-auth-token";

      const { token } = await import("../../src/args/auth.ts");

      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });

      const result = await cmd.run(command, []);
      expect(result.token).toBe("env-auth-token");
      expect(mockGetVercelCliToken).not.toHaveBeenCalled();
    });

    test("uses VERCEL_OIDC_TOKEN and calls getVercelOidcToken when set", async () => {
      process.env.VERCEL_OIDC_TOKEN = "existing-oidc-token";
      mockGetVercelOidcToken.mockResolvedValue("refreshed-oidc-token");

      const { token } = await import("../../src/args/auth.ts");

      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });

      const result = await cmd.run(command, []);
      expect(result.token).toBe("refreshed-oidc-token");
      expect(mockGetVercelOidcToken).toHaveBeenCalled();
      expect(mockGetVercelCliToken).not.toHaveBeenCalled();
    });

    test("prefers the stored login over VERCEL_TOKEN", async () => {
      process.env.VERCEL_TOKEN = "env-vercel-token";
      mockGetVercelCliToken.mockResolvedValue("cli-token");

      const { token } = await import("../../src/args/auth.ts");
      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });

      const result = await cmd.run(command, []);
      expect(result.token).toBe("cli-token");
    });

    test("falls back to getVercelToken when no env vars set", async () => {
      mockGetVercelCliToken.mockResolvedValue("cli-token");

      const { token } = await import("../../src/args/auth.ts");

      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });

      const result = await cmd.run(command, []);
      expect(result.token).toBe("cli-token");
      expect(mockGetVercelCliToken).toHaveBeenCalled();
    });

    test("marks a replaced stored token as fresh", async () => {
      mockGetAuth.mockReturnValue({ token: "expired-token" });
      mockGetVercelCliToken.mockResolvedValue("refreshed-token");

      const { isTokenFresh, token } = await import("../../src/args/auth.ts");
      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });

      const result = await cmd.run(command, []);
      expect(mockGetAuth).toHaveBeenCalled();
      expect(isTokenFresh()).toBe(true);
      expect(result.token).toBe("refreshed-token");
      expect(mockLogin).not.toHaveBeenCalled();
    });
  });

  describe("error handling", () => {
    test("triggers login when getVercelToken throws AccessTokenMissingError", async () => {
      mockGetVercelCliToken
        .mockRejectedValueOnce(new AccessTokenMissingError())
        .mockResolvedValueOnce("token-after-login");
      mockLogin.mockResolvedValue(undefined);

      const { token } = await import("../../src/args/auth.ts");

      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });

      const result = await cmd.run(command, []);

      expect(mockLogin).toHaveBeenCalled();
      expect(mockGetVercelCliToken).toHaveBeenCalledTimes(2);
      expect(result.token).toBe("token-after-login");
    });

    test("uses VERCEL_TOKEN when there is no stored login", async () => {
      process.env.VERCEL_TOKEN = "env-vercel-token";
      mockGetVercelCliToken.mockRejectedValue(new AccessTokenMissingError());

      const { token } = await import("../../src/args/auth.ts");
      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });

      const result = await cmd.run(command, []);
      expect(result.token).toBe("env-vercel-token");
      expect(mockLogin).not.toHaveBeenCalled();
    });

    test("fails without starting a login in CI when there is no token", async () => {
      process.env.CI = "true";
      mockGetVercelCliToken.mockRejectedValue(new AccessTokenMissingError());

      const { token } = await import("../../src/args/auth.ts");
      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });

      const result = await cmd.runSafely(command, []);
      expect(result._tag).toBe("error");
      expect(mockLogin).not.toHaveBeenCalled();
    });

    test("triggers login when getVercelToken throws RefreshAccessTokenFailedError", async () => {
      mockGetVercelCliToken
        .mockRejectedValueOnce(new RefreshAccessTokenFailedError())
        .mockResolvedValueOnce("token-after-login");
      mockLogin.mockResolvedValue(undefined);

      const { token } = await import("../../src/args/auth.ts");

      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (args) => args,
      });

      const result = await cmd.run(command, []);

      expect(mockLogin).toHaveBeenCalled();
      expect(mockGetVercelCliToken).toHaveBeenCalledTimes(2);
      expect(result.token).toBe("token-after-login");
    });
  });

  describe("custom VERCEL_SANDBOX_API_URL", () => {
    async function parseToken(args: string[] = []) {
      const { token } = await import("../../src/args/auth.ts");
      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (a) => a,
      });
      return cmd.run(command, args);
    }

    test("isolates all Vercel cloud credentials, suppresses DPoP, and allows empty token without login", async () => {
      process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:4567";
      process.env.VERCEL_AUTH_TOKEN = "cloud-auth-token";
      process.env.VERCEL_OIDC_TOKEN = "cloud-oidc-token";
      process.env.VERCEL_TOKEN = "cloud-pat-token";
      process.env.CI = "true";
      mockGetVercelCliToken.mockResolvedValue("stored-cli-token");

      const dpopProvider = vi.fn(() => ({ authorization: "DPoP vca_token" }));
      const { setAuthHeadersProvider, authHeadersFor } = await import(
        "../../src/auth-headers.ts"
      );
      setAuthHeadersProvider(dpopProvider);

      const result = await parseToken();
      expect(result.token).toBe("");
      expect(authHeadersFor(result.token)).toBeUndefined();
      expect(dpopProvider).not.toHaveBeenCalled();
      expect(mockGetVercelOidcToken).not.toHaveBeenCalled();
      expect(mockGetVercelCliToken).not.toHaveBeenCalled();
      expect(mockGetAuth).not.toHaveBeenCalled();
      expect(mockLogin).not.toHaveBeenCalled();
    });

    test("uses VERCEL_SANDBOX_API_TOKEN and lets --token take precedence", async () => {
      process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:4567";
      process.env.VERCEL_SANDBOX_API_TOKEN = "  custom-api-token  ";
      process.env.VERCEL_AUTH_TOKEN = "cloud-auth-token";

      expect((await parseToken()).token).toBe("custom-api-token");
      expect((await parseToken(["--token=explicit-flag-token"])).token).toBe(
        "explicit-flag-token",
      );
      expect(mockGetVercelCliToken).not.toHaveBeenCalled();
      expect(mockLogin).not.toHaveBeenCalled();
    });

    test.each([
      "https://api.vercel.com",
      "https://api.vercel.com/",
      "https://API.VERCEL.COM:443/",
      "https://vercel.com/api",
    ])("keeps default Vercel cloud auth for %s", async (apiUrl) => {
      process.env.VERCEL_SANDBOX_API_URL = apiUrl;
      process.env.VERCEL_SANDBOX_API_TOKEN = "should-be-ignored";
      process.env.VERCEL_AUTH_TOKEN = "cloud-auth-token";

      expect((await parseToken()).token).toBe("cloud-auth-token");
    });

    test("rejects an invalid VERCEL_SANDBOX_API_URL without falling back to cloud auth", async () => {
      process.env.VERCEL_SANDBOX_API_URL = "ftp://example.com";
      process.env.VERCEL_AUTH_TOKEN = "cloud-auth-token";

      const { token } = await import("../../src/args/auth.ts");
      const command = cmd.command({
        name: "test",
        args: { token },
        handler: (a) => a,
      });
      expect((await cmd.runSafely(command, []))._tag).toBe("error");
      expect(mockGetVercelCliToken).not.toHaveBeenCalled();
      expect(mockLogin).not.toHaveBeenCalled();
    });
  });
});
