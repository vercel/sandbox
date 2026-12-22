import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getCredentials } from "./get-credentials.js";

function makeJwt(claims: Record<string, unknown>): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "none" })}.${encode(claims)}.sig`;
}

// Unmocked regression test: verify against the real `@vercel/oidc` package
// that a linked `.vercel/project.json` + on-disk OIDC token cache can never
// leak ambient Vercel credentials to a custom `baseUrl`.
describe("custom baseUrl isolation (unmocked @vercel/oidc)", () => {
  let tmpDir: string;
  let origCwd: string;
  let origEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    origCwd = process.cwd();
    origEnv = { ...process.env };
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vercel-sandbox-oidc-"));

    const projectId = "prj_cached_leak_test";
    const teamId = "team_cached_leak_test";
    fs.mkdirSync(path.join(tmpDir, ".vercel"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, ".vercel", "project.json"),
      JSON.stringify({ projectId, orgId: teamId }),
    );

    const cachedJwt = makeJwt({
      owner_id: teamId,
      project_id: projectId,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const xdgData = path.join(tmpDir, "xdg-data");
    const cacheDirs = [
      path.join(xdgData, "com.vercel.token"),
      path.join(tmpDir, "Library", "Application Support", "com.vercel.token"),
    ];
    for (const dir of cacheDirs) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        path.join(dir, `${projectId}.json`),
        JSON.stringify({ token: cachedJwt }),
      );
    }

    delete process.env.VERCEL_OIDC_TOKEN;
    delete process.env.VERCEL_TOKEN;
    delete process.env.VERCEL_ORG_ID;
    delete process.env.VERCEL_TEAM_ID;
    delete process.env.VERCEL_PROJECT_ID;
    delete process.env.VERCEL_SANDBOX_API_URL;
    delete process.env.VERCEL_SANDBOX_API_TOKEN;
    process.env.HOME = tmpDir;
    process.env.XDG_DATA_HOME = xdgData;
    process.chdir(tmpDir);
  });

  afterEach(() => {
    process.chdir(origCwd);
    for (const key of Object.keys(process.env)) {
      if (!(key in origEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, origEnv);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("never reads on-disk cached OIDC tokens for a custom baseUrl", async () => {
    await expect(
      getCredentials({ baseUrl: "http://127.0.0.1:4567" }),
    ).rejects.toThrowError(
      /Cannot use ambient Vercel credentials, stored Vercel CLI logins, or interactive login with custom baseUrl/,
    );
    expect(process.env.VERCEL_OIDC_TOKEN).toBeUndefined();
  });

  it("never leaks process.env.VERCEL_OIDC_TOKEN or VERCEL_TOKEN to a custom baseUrl", async () => {
    process.env.VERCEL_OIDC_TOKEN = makeJwt({
      owner_id: "team_env_oidc",
      project_id: "prj_env_oidc",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    process.env.VERCEL_TOKEN = "cloud-pat";
    process.env.VERCEL_ORG_ID = "team_cloud";
    process.env.VERCEL_PROJECT_ID = "prj_cloud";

    await expect(
      getCredentials({ baseUrl: "http://127.0.0.1:4567" }),
    ).rejects.toThrowError(
      /Cannot use ambient Vercel credentials, stored Vercel CLI logins, or interactive login with custom baseUrl/,
    );
  });

  it("uses VERCEL_SANDBOX_API_TOKEN without leaking ambient OIDC or Vercel project metadata", async () => {
    process.env.VERCEL_OIDC_TOKEN = makeJwt({
      owner_id: "team_env_oidc",
      project_id: "prj_env_oidc",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    process.env.VERCEL_TOKEN = "cloud-pat";
    process.env.VERCEL_ORG_ID = "team_cloud";
    process.env.VERCEL_PROJECT_ID = "prj_cloud";
    process.env.VERCEL_SANDBOX_API_TOKEN = "local-daemon-bearer";

    await expect(
      getCredentials({ baseUrl: "http://127.0.0.1:4567" }),
    ).resolves.toEqual({
      token: "local-daemon-bearer",
      teamId: undefined,
      projectId: undefined,
    });
  });
});
