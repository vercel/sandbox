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
});
