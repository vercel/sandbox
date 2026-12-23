import * as cmd from "cmd-ts";
import createDebugger from "debug";
import chalk from "chalk";
import {
  getVercelOidcToken,
  getVercelToken,
  AccessTokenMissingError,
  RefreshAccessTokenFailedError,
} from "@vercel/oidc";
import {
  getAuth,
  getEnvironmentCredentials,
  isCustomBaseUrl,
  resolveBaseUrl,
} from "@vercel/sandbox/dist/auth/index.js";
import { hasAuthHeadersProvider } from "../auth-headers";

const debug = createDebugger("sandbox:args:auth");

let freshTokenAcquiredAt: number | undefined;

const FRESH_TOKEN_WINDOW_MS = 15_000;

export function isTokenFresh(): boolean {
  return (
    freshTokenAcquiredAt !== undefined &&
    Date.now() - freshTokenAcquiredAt < FRESH_TOKEN_WINDOW_MS
  );
}

function markTokenAsFresh(): void {
  freshTokenAcquiredAt = Date.now();
}

let environmentToken: string | undefined;

export function isEnvironmentToken(token: string): boolean {
  return Boolean(token) && token === environmentToken;
}

export const token = cmd.option({
  long: "token",
  description:
    "An authentication token. For Vercel API origins, falls back to `VERCEL_AUTH_TOKEN`, `VERCEL_OIDC_TOKEN`, the stored CLI login, `VERCEL_TOKEN`, or interactive login. For custom `VERCEL_SANDBOX_API_URL` endpoints, only `--token` or `VERCEL_SANDBOX_API_TOKEN` is used.",
  type: {
    ...cmd.string,
    displayName: "pat_or_oidc",
    defaultValueIsSerializable: false,
    onMissing: async () => {
      if (isCustomBaseUrl(resolveBaseUrl())) {
        // Custom endpoints never read ambient Vercel credentials, stored CLI
        // logins, DPoP auth headers, or trigger interactive login.
        return process.env.VERCEL_SANDBOX_API_TOKEN?.trim() ?? "";
      }

      if (process.env.VERCEL_AUTH_TOKEN) {
        return process.env.VERCEL_AUTH_TOKEN;
      }

      // Requests are authenticated with the provider's headers instead.
      if (hasAuthHeadersProvider()) {
        return "";
      }

      if (process.env.VERCEL_OIDC_TOKEN) {
        try {
          return await getVercelOidcToken();
        } catch (cause) {
          debug(`Failed to get or refresh OIDC token: ${getMessage(cause)}`);
          console.warn(
            chalk.yellow(
              `${chalk.bold("warn:")} failed to get or refresh OIDC token, using personal token authentication.`,
            ),
          );
        }
      }

      // Try to get CLI token, which handles auth.json reading and refresh
      try {
        const previousToken = getAuth()?.token;
        const storedToken = await getVercelToken();
        if (previousToken && storedToken !== previousToken) {
          markTokenAsFresh();
        }
        return storedToken;
      } catch (error) {
        // Handle specific auth errors by triggering login
        if (
          error instanceof AccessTokenMissingError ||
          error instanceof RefreshAccessTokenFailedError
        ) {
          environmentToken = getEnvironmentCredentials().token;
          if (environmentToken) {
            return environmentToken;
          }
          if (["1", "true"].includes(process.env.CI ?? "")) {
            throw new Error(
              [
                `No Vercel authentication token found.`,
                `${chalk.bold("hint:")} Set VERCEL_TOKEN or VERCEL_AUTH_TOKEN, or pass --token.`,
                "╰▶ Docs: https://vercel.com/docs/vercel-sandbox/cli-reference#authentication",
              ].join("\n"),
              { cause: error },
            );
          }
          debug(
            `CLI token unavailable (${error.name}), prompting for login...`,
          );
          console.warn(
            chalk.yellow(
              `${chalk.bold("notice:")} Your session has expired. Please log in again.`,
            ),
          );
          const { login } = await import("../commands/login");
          await login.handler({});

          // Try again after login
          try {
            const refreshed = await getVercelToken();
            markTokenAsFresh();
            return refreshed;
          } catch (retryError) {
            throw new Error(
              [
                `Failed to retrieve authentication token.`,
                `${chalk.bold("hint:")} Try logging in again with \`sandbox login\`.`,
                "╰▶ Docs: https://vercel.com/docs/vercel-sandbox/cli-reference#authentication",
              ].join("\n"),
            );
          }
        }

        // Re-throw unexpected errors
        throw error;
      }
    },
  },
});

function getMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }

  let message = error.message;
  if (error.cause) {
    message += `\nCaused by: ${getMessage(error.cause)}`;
  }

  return message;
}
