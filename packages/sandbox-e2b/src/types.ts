import type { Sandbox } from "@vercel/sandbox";

/**
 * Credentials for the Vercel API, as accepted by `@vercel/sandbox`.
 */
export interface VercelCredentials {
  token: string;
  teamId: string;
  projectId: string;
}

/**
 * Result of authenticating an E2B API key. Return `credentials` to act on a
 * specific Vercel team and project, or an empty object to use the ambient
 * credentials `@vercel/sandbox` resolves itself (OIDC on Vercel, or
 * `VERCEL_TOKEN` / `VERCEL_TEAM_ID` / `VERCEL_PROJECT_ID`). Return `null` to
 * reject the key.
 */
export type AuthenticateResult = { credentials?: VercelCredentials } | null;

export type Authenticate = (
  apiKey: string,
  request: Request,
) => AuthenticateResult | Promise<AuthenticateResult>;

type CreateParams = NonNullable<Parameters<typeof Sandbox.create>[0]>;

/**
 * Defaults applied to every sandbox created through the E2B API.
 */
export type SandboxCreateDefaults = Pick<
  CreateParams,
  "region" | "failoverRegions" | "resources" | "networkPolicy" | "ports"
>;

export interface E2BHandlerOptions {
  /**
   * Secret used to encrypt the `envdAccessToken` handed to E2B clients.
   * Use at least 32 random bytes, and keep it stable across deployments:
   * rotating it invalidates the tokens of running sandboxes.
   */
  secret: string;
  /**
   * API key, or keys, that E2B clients must send (`E2B_API_KEY`). Accepted
   * keys act with the ambient Vercel credentials of the handler. Ignored when
   * `authenticate` is set.
   */
  apiKey?: string | string[];
  /**
   * Custom API key authentication, for example to map each E2B API key to
   * its own Vercel team and project.
   */
  authenticate?: Authenticate;
  /**
   * Maps E2B template IDs to Vercel Sandbox images. `null` selects the default
   * image. Templates that are not listed are rejected.
   *
   * @default { base: null }
   */
  templates?: Record<string, string | null>;
  /**
   * Defaults for every sandbox created through the E2B API.
   */
  sandboxDefaults?: SandboxCreateDefaults;
  /**
   * Path prefix the handler is mounted under, such as `/e2b`.
   */
  basePath?: string;
}
