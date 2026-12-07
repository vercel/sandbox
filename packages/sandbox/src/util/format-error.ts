import { APIError, StreamError } from "@vercel/sandbox";
import chalk from "chalk";
import createDebugger from "debug";
import { tmpdir } from "node:os";
import Path from "node:path";
import { writeFile } from "node:fs/promises";
import { z } from "zod";
import { StyledError } from "../error";

const debug = createDebugger("sandbox:errors");

const ApiErrorResponse = z.object({
  error: z.object({
    code: z.string().optional(),
    message: z.string(),
  }),
});

/**
 * What to check when the API refuses a request for GitHub credentials, by the
 * error code it answers with. Its own messages say that the request failed
 * and not which part of it to look at.
 */
const CREDENTIALS_HINTS = new Map([
  [
    "git_credential_grant_failed",
    "check that the repository name is right and that the Vercel GitHub App is installed on it. If both are, try again later.",
  ],
  [
    "git_credential_grant_forbidden",
    "check that the project's Bounds cover this repository and these actions, and that --credentials-github-act-as names a GitHub account you may act as.",
  ],
]);

/**
 * The API's messages for a project that is not opted in to managed GitHub
 * credentials. It answers them with the general `bad_request` code, so the
 * message is all that tells them apart from other invalid requests.
 */
const CREDENTIALS_NOT_ENABLED_MESSAGES = new Set([
  "Managed Git credentials are not enabled for this project.",
  "Managed GitHub API credentials are not enabled for this project.",
]);
const CREDENTIALS_NOT_ENABLED_HINT =
  "contact Vercel Support at https://vercel.com/help to have this project opted in.";

/**
 * Formats an {@link APIError} into a {@link StyledError} with the pretty
 * multi-line layout used across the CLI.
 */
export async function formatApiError(
  error: APIError<unknown>,
): Promise<StyledError> {
  const status = error.response.status;
  const parsedError = ApiErrorResponse.safeParse(error.json);
  const message = parsedError.data?.error.message ?? getErrorMessage(status);

  // A 404 on a sandbox lookup is almost always a mistyped or removed name: a
  // user mistake with a clear next step, not a system failure. Keep that
  // output quiet and actionable; DEBUG=sandbox:errors restores the request
  // detail and the response buffer.
  const isLookupMiss =
    status === 404 && /\/sandboxes\//.test(error.response.url);
  if (isLookupMiss && !debug.enabled) {
    debug(`requested url: ${error.response.url}`);
    return new StyledError(
      [
        message,
        `├▶ status code: ${status} ${error.response.statusText}`,
        `╰▶ ${chalk.bold("hint:")} run ${chalk.cyan("sandbox ls --all")} to see the sandboxes in this project.`,
      ].join("\n"),
      error,
    );
  }

  const tmpPath = await writeResponseToTemp(error);
  const lines = [
    message,
    `├▶ requested url: ${error.response.url}`,
    `├▶ status code: ${status} ${error.response.statusText}`,
  ];
  if (isLookupMiss) {
    lines.push(
      `├▶ ${chalk.bold("hint:")} run ${chalk.cyan("sandbox ls --all")} to see the sandboxes in this project.`,
    );
  }
  const credentialsHint =
    CREDENTIALS_HINTS.get(parsedError.data?.error.code ?? "") ??
    (CREDENTIALS_NOT_ENABLED_MESSAGES.has(message)
      ? CREDENTIALS_NOT_ENABLED_HINT
      : undefined);
  if (credentialsHint) {
    lines.push(`├▶ ${chalk.bold("hint:")} ${credentialsHint}`);
  }
  lines.push(
    `╰▶ ${chalk.bold("hint:")} the full response buffer is stored in ${chalk.italic(tmpPath)}`,
  );
  return new StyledError(lines.join("\n"), error);
}

function getErrorMessage(status: number): string {
  if (status === 400) {
    return "Sandbox API request failed: the request was invalid (400). Check the command arguments and try again.";
  }
  if (status === 401 || status === 403) {
    return "Sandbox API request failed due to authentication. Check your token or run `sandbox login`.";
  }
  if (status === 404) {
    return "Sandbox API request failed: resource not found.";
  }
  if (status === 429) {
    return "Sandbox API rate limit exceeded (429). Please wait and try again.";
  }
  if (status >= 500) {
    return "Sandbox API responded with a server error. Please try again.";
  }
  return "Sandbox API request failed.";
}

async function writeResponseToTemp({
  response,
  text,
}: APIError<unknown>): Promise<string> {
  const unique = [process.pid, process.hrtime.bigint()]
    .map((x) => x.toString(36))
    .join("");
  const tmpPath = Path.join(tmpdir(), `sandbox-cli-response-${unique}.http`);

  const buffers = [] as Buffer[];
  buffers.push(Buffer.from(`${response.url}\r\n`));
  buffers.push(Buffer.from(`${response.status} ${response.statusText}\r\n`));
  for (const [key, value] of response.headers) {
    buffers.push(Buffer.from(`${key}: ${value}\r\n`));
  }
  buffers.push(Buffer.from(`\r\n`));
  if (text) {
    buffers.push(Buffer.from(text));
  }

  await writeFile(tmpPath, Buffer.concat(buffers));
  return tmpPath;
}

/**
 * Detects network-level timeouts when talking to the Sandbox API.
 */
export function isApiTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const e = error as {
    name?: string;
    code?: string;
    message?: string;
    cause?: unknown;
  };
  if (e.name === "TimeoutError" || e.name === "AbortError") {
    return true;
  }
  if (e.code === "ETIMEDOUT") {
    return true;
  }

  const causeCode = (e.cause as { code?: string } | undefined)?.code;
  if (
    causeCode === "UND_ERR_CONNECT_TIMEOUT" ||
    causeCode === "UND_ERR_HEADERS_TIMEOUT"
  ) {
    return true;
  }

  // undici wraps the underlying error: `TypeError: fetch failed` -> cause.
  if (e.name === "TypeError" && e.message === "fetch failed") {
    return isApiTimeoutError(e.cause);
  }
  return false;
}

export function formatApiTimeoutError(error: unknown): StyledError {
  return new StyledError(
    [
      "The request to the Sandbox API timed out.",
      `╰▶ ${chalk.bold("hint:")} check your network connection and try again.`,
    ].join("\n"),
    error,
  );
}

export function formatStreamError(error: StreamError): StyledError {
  return new StyledError(
    [
      "The sandbox stream was interrupted.",
      `├▶ code: ${error.code}`,
      `├▶ session: ${error.sessionId}`,
      `╰▶ ${chalk.bold("hint:")} the sandbox may have stopped. Resume or recreate it and try again.`,
    ].join("\n"),
    error,
  );
}

/**
 * Single funnel for every error that reaches the CLI's top-level catch.
 */
export async function printTopLevelError(e: unknown): Promise<void> {
  const styled = await toStyledError(e);

  console.error();
  if (styled) {
    console.error(styled.message);
  } else {
    console.error(chalk.red(e instanceof Error ? e.message : String(e)));
    // Surface the raw error (object + stack) only when explicitly debugging.
    if (debug.enabled) {
      console.error(e);
    }
  }
}

async function toStyledError(e: unknown): Promise<StyledError | null> {
  if (e instanceof StyledError) {
    return e;
  }
  if (e instanceof APIError) {
    return formatApiError(e);
  }
  if (e instanceof StreamError) {
    return formatStreamError(e);
  }
  if (isApiTimeoutError(e)) {
    return formatApiTimeoutError(e);
  }
  return null;
}
