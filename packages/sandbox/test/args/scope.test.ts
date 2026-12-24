import { scope } from "../../src/args/scope.ts";
import { describe, test, expect, expectTypeOf, beforeEach, vi } from "vitest";
import * as cmd from "cmd-ts";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

vi.mock("@vercel/oidc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@vercel/oidc")>();
  return {
    ...actual,
    getVercelOidcToken: vi.fn(),
    getVercelToken: vi.fn(async () => {
      throw new actual.AccessTokenMissingError();
    }),
  };
});

vi.mock("../../src/commands/login", () => ({
  login: { handler: vi.fn() },
}));

vi.mock("@vercel/sandbox/dist/auth/index.js", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@vercel/sandbox/dist/auth/index.js")
  >()),
  inferScope: vi.fn(async () => ({
    teamId: "team_default",
    projectId: "prj_default",
  })),
}));

describe("scope", () => {
  const command = cmd.command({
    name: "test",
    args: { scope },
    handler(args) {
      return args;
    },
  });

  beforeEach(() => {
    const env = { ...process.env };
    return () => {
      Object.assign(process.env, env);
      for (const key in process.env) {
        if (!(key in env)) {
          delete process.env[key];
        }
      }
    };
  });

  test("parses --scope=team --project=proj --token=123", async () => {
    const result = await cmd.run(command, [
      "--scope=team",
      "--project=proj",
      "--token=123",
    ]);
    expectTypeOf(result.scope).toEqualTypeOf<{
      team?: string;
      project?: string;
      token: string;
      projectSlug?: string;
      teamSlug?: string;
    }>();
    expect(result.scope).toEqual({
      team: "team",
      project: "proj",
      token: "123",
      projectSlug: undefined,
      teamSlug: undefined,
    });
  });

  describe("with VERCEL_TOKEN and no other credential", () => {
    beforeEach(() => {
      delete process.env.VERCEL_AUTH_TOKEN;
      delete process.env.VERCEL_OIDC_TOKEN;
      delete process.env.VERCEL_TEAM_ID;
      delete process.env.VERCEL_ORG_ID;
      delete process.env.VERCEL_PROJECT_ID;
      process.env.VERCEL_TOKEN = "token-from-ci";
    });

    test.each(["VERCEL_ORG_ID", "VERCEL_TEAM_ID"])(
      "takes the team from %s and the project from VERCEL_PROJECT_ID",
      async (teamVariable) => {
        process.env[teamVariable] = "team_from_env";
        process.env.VERCEL_PROJECT_ID = "prj_from_env";

        const result = await cmd.run(command, []);
        expect(result.scope).toMatchObject({
          token: "token-from-ci",
          team: "team_from_env",
          project: "prj_from_env",
        });
      },
    );

    test("pairs --project with VERCEL_ORG_ID", async () => {
      process.env.VERCEL_ORG_ID = "team_from_env";

      const result = await cmd.run(command, ["--project=prj_from_flag"]);
      expect(result.scope).toMatchObject({
        team: "team_from_env",
        project: "prj_from_flag",
      });
    });

    test.each([
      {
        variable: "VERCEL_PROJECT_ID",
        value: "prj_from_env",
        expected: { team: "team_from_link", project: "prj_from_env" },
      },
      {
        variable: "VERCEL_ORG_ID",
        value: "team_from_env",
        expected: { team: "team_from_env", project: "prj_from_link" },
      },
    ])(
      "keeps $variable and takes the rest from the linked directory",
      async ({ variable, value, expected }) => {
        const directory = mkdtempSync(join(tmpdir(), "linked-"));
        mkdirSync(join(directory, ".vercel"));
        writeFileSync(
          join(directory, ".vercel", "project.json"),
          JSON.stringify({
            orgId: "team_from_link",
            projectId: "prj_from_link",
          }),
        );
        const cwd = vi.spyOn(process, "cwd").mockReturnValue(directory);
        process.env[variable] = value;

        const result = await cmd.run(command, []).finally(() => {
          cwd.mockRestore();
        });
        expect(result.scope).toMatchObject(expected);
      },
    );

    test("fails without a project instead of using the default project", async () => {
      process.env.VERCEL_ORG_ID = "team_from_env";

      const result = await cmd.runSafely(command, []);
      expect(result).toMatchObject({
        _tag: "error",
        error: {
          config: { message: expect.stringContaining("VERCEL_PROJECT_ID") },
        },
      });
    });
  });

  test("keeps the default project for a token passed as --token", async () => {
    process.env.VERCEL_TOKEN = "token-from-flag";
    process.env.VERCEL_ORG_ID = "team_from_env";
    process.env.VERCEL_PROJECT_ID = "prj_from_env";

    const result = await cmd.run(command, ["--token=token-from-flag"]);
    expect(result.scope).toMatchObject({
      team: "team_default",
      project: "prj_default",
    });
  });

  test("infers token from env var", async () => {
    process.env.VERCEL_AUTH_TOKEN = "from-env";
    const result = await cmd.run(command, ["--scope=team", "--project=proj"]);
    expectTypeOf(result.scope).toEqualTypeOf<{
      team?: string;
      project?: string;
      token: string;
      projectSlug?: string;
      teamSlug?: string;
    }>();
    expect(result.scope).toEqual({
      team: "team",
      project: "proj",
      token: "from-env",
      projectSlug: undefined,
      teamSlug: undefined,
    });
  });

  test("uses token's own claims for scope inference, not stale VERCEL_OIDC_TOKEN env var", async () => {
    const { getVercelOidcToken } = await import("@vercel/oidc");

    // Create two different OIDC tokens with different project/team claims.
    // Note: We use a fake signature because inferScope only parses the JWT
    // payload for claims extraction - it doesn't validate the signature.
    const createOidcToken = (
      projectId: string,
      ownerId: string,
      project: string,
      owner: string,
    ) => {
      const header = Buffer.from(JSON.stringify({ alg: "RS256" })).toString(
        "base64url",
      );
      const payload = Buffer.from(
        JSON.stringify({
          project_id: projectId,
          owner_id: ownerId,
          project,
          owner,
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
      ).toString("base64url");
      const signature = "fake-signature";
      return `${header}.${payload}.${signature}`;
    };

    const oldToken = createOidcToken(
      "old-project",
      "old-team",
      "old-project-slug",
      "old-team-slug",
    );
    const newToken = createOidcToken(
      "new-project",
      "new-team",
      "new-project-slug",
      "new-team-slug",
    );

    // Env var has OLD token
    process.env.VERCEL_OIDC_TOKEN = oldToken;

    // But getVercelOidcToken returns NEW token (simulating refresh)
    vi.mocked(getVercelOidcToken).mockResolvedValue(newToken);

    const result = await cmd.run(command, []);

    expect(result.scope.token).toBe(newToken);
    expect(result.scope.team).toBe("new-team");
    expect(result.scope.project).toBe("new-project");
  });

  describe("custom VERCEL_SANDBOX_API_URL", () => {
    const getInferScope = async () =>
      vi.mocked(
        (await import("@vercel/sandbox/dist/auth/index.js")).inferScope,
      );

    test("skips cloud inference, .vercel/project.json, and env org/project", async () => {
      const inferScope = await getInferScope();
      inferScope.mockClear();

      const directory = mkdtempSync(join(tmpdir(), "linked-custom-"));
      mkdirSync(join(directory, ".vercel"));
      writeFileSync(
        join(directory, ".vercel", "project.json"),
        JSON.stringify({ orgId: "team_from_link", projectId: "prj_from_link" }),
      );
      const cwd = vi.spyOn(process, "cwd").mockReturnValue(directory);

      process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:4567";
      process.env.VERCEL_AUTH_TOKEN = "cloud-auth-token";
      process.env.VERCEL_TOKEN = "cloud-pat-token";
      process.env.VERCEL_ORG_ID = "team_from_env";
      process.env.VERCEL_PROJECT_ID = "prj_from_env";

      const result = await cmd
        .run(command, [])
        .finally(() => cwd.mockRestore());

      expect(result.scope).toEqual({
        token: "",
        team: undefined,
        project: undefined,
        projectSlug: undefined,
        teamSlug: undefined,
      });
      expect(inferScope).not.toHaveBeenCalled();
    });

    test("uses VERCEL_SANDBOX_API_TOKEN and forwards explicit --scope/--project", async () => {
      const inferScope = await getInferScope();
      inferScope.mockClear();

      process.env.VERCEL_SANDBOX_API_URL = "http://127.0.0.1:4567";
      process.env.VERCEL_SANDBOX_API_TOKEN = "custom-token";

      const result = await cmd.run(command, [
        "--scope=local-team",
        "--project=local-proj",
      ]);

      expect(result.scope).toMatchObject({
        token: "custom-token",
        team: "local-team",
        project: "local-proj",
      });
      expect(inferScope).not.toHaveBeenCalled();
    });

    test("keeps default cloud scope inference for default origin and errors on invalid URL", async () => {
      const inferScope = await getInferScope();
      inferScope.mockClear();

      process.env.VERCEL_SANDBOX_API_URL = "https://api.vercel.com/";
      process.env.VERCEL_AUTH_TOKEN = "cloud-auth-token";
      delete process.env.VERCEL_OIDC_TOKEN;

      const ok = await cmd.run(command, []);
      expect(inferScope).toHaveBeenCalled();
      expect(ok.scope).toMatchObject({
        token: "cloud-auth-token",
        team: "team_default",
        project: "prj_default",
      });

      process.env.VERCEL_SANDBOX_API_URL = "https://user:pass@example.com";
      expect((await cmd.runSafely(command, []))._tag).toBe("error");
    });
  });
});
