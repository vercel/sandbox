import type { AuthHeadersProvider } from "@vercel/sandbox";
import {
  isCustomBaseUrl,
  resolveBaseUrl,
} from "@vercel/sandbox/dist/auth/index.js";

let provider: AuthHeadersProvider | undefined;

/**
 * Authenticate API requests with `getAuthHeaders` instead of a token, such as
 * the Vercel CLI signing a DPoP proof for each request. A token from `--token`
 * or `VERCEL_AUTH_TOKEN` still takes precedence. Never used for custom
 * `VERCEL_SANDBOX_API_URL` endpoints.
 */
export function setAuthHeadersProvider(
  getAuthHeaders: AuthHeadersProvider | undefined,
): void {
  provider = getAuthHeaders;
}

export function hasAuthHeadersProvider(): boolean {
  return provider !== undefined;
}

/**
 * The provider to authenticate a request with `token`: only when there's no
 * token and the target is a Vercel API origin, so Vercel CLI DPoP credentials
 * are never sent to a custom `VERCEL_SANDBOX_API_URL`.
 */
export function authHeadersFor(
  token: string | undefined,
  baseUrl?: string,
): AuthHeadersProvider | undefined {
  if (isCustomBaseUrl(resolveBaseUrl(baseUrl))) {
    return undefined;
  }
  return token ? undefined : provider;
}
