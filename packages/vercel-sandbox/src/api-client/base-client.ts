import { APIError } from "./api-error.js";
import { z, ZodType } from "zod";
import { array } from "../utils/array.js";
import { withRetry, type RequestOptions } from "./with-retry.js";
import { withAuthHeaders, type AuthHeadersProvider } from "./auth-headers.js";
import { Agent, Dispatcher1Wrapper, fetch as undiciFetch } from "undici";

export interface RequestParams extends RequestInit, RequestOptions {
  duplex?: "half";
  headers?: Record<string, string>;
  method?: string;
  query?: Record<string, number | string | null | undefined | string[]>;
}

const DEFAULT_AGENT = new Agent({
  bodyTimeout: 0, // disable body timeout to allow long logs streaming
});
const LEGACY_COMPATIBLE_AGENT = new Dispatcher1Wrapper(DEFAULT_AGENT);

export const DEFAULT_BASE_URL = "https://api.vercel.com";

const VERCEL_API_ORIGINS = new Set([DEFAULT_BASE_URL, "https://vercel.com"]);

export function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}

export function resolveBaseUrl(baseUrl?: string): string {
  const raw =
    baseUrl !== undefined
      ? baseUrl
      : process.env.VERCEL_SANDBOX_API_URL?.trim() || undefined;
  if (raw === undefined) {
    return DEFAULT_BASE_URL;
  }

  const trimmed = raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid baseUrl: "${raw}"`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Invalid baseUrl "${raw}": protocol must be http: or https:`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new Error(
      `Invalid baseUrl "${raw}": embedded credentials are not allowed`,
    );
  }
  if (
    parsed.search ||
    parsed.hash ||
    trimmed.includes("?") ||
    trimmed.includes("#")
  ) {
    throw new Error(
      `Invalid baseUrl "${raw}": query strings and hash fragments are not allowed`,
    );
  }
  return stripTrailingSlashes(trimmed);
}

/**
 * Whether a resolved Sandbox API base URL targets a custom endpoint rather than
 * Vercel's own API origins (`https://api.vercel.com`, `https://vercel.com`).
 */
export function isCustomBaseUrl(resolvedBaseUrl: string): boolean {
  return !VERCEL_API_ORIGINS.has(new URL(resolvedBaseUrl).origin);
}

/**
 * A base API client that provides a convenience wrapper for fetching where
 * we can pass query parameters as an object, support retries, debugging
 * and automatic authorization.
 */
export class BaseClient {
  protected token?: string;
  protected readonly hasAuthHeaders: boolean;
  private fetch: ReturnType<typeof withRetry<RequestInit>>;
  private debug: boolean;
  private baseUrl: string;
  private agent: Agent | Dispatcher1Wrapper;

  constructor(params: {
    debug?: boolean;
    baseUrl: string;
    token?: string;
    fetch?: typeof globalThis.fetch;
    /** Builds each request's auth headers, instead of `Bearer` with `token`. */
    getAuthHeaders?: AuthHeadersProvider;
  }) {
    const fetch = params.fetch ?? (undiciFetch as typeof globalThis.fetch);
    this.hasAuthHeaders = Boolean(params.getAuthHeaders);
    // Below `withRetry`, so each attempt gets new headers.
    this.fetch = withRetry(
      params.getAuthHeaders
        ? withAuthHeaders(fetch, params.getAuthHeaders)
        : fetch,
    );
    this.baseUrl = stripTrailingSlashes(params.baseUrl);
    this.debug = params.debug ?? process.env.DEBUG_FETCH === "true";
    Object.defineProperty(this, "token", {
      value: params.token,
      writable: true,
      enumerable: false,
    });
    this.agent = params.fetch ? LEGACY_COMPATIBLE_AGENT : DEFAULT_AGENT;
  }

  protected async request(path: string, opts?: RequestParams) {
    const url = new URL(`${this.baseUrl}${path}`);
    if (opts?.query) {
      for (const [key, value] of Object.entries(opts.query)) {
        array(value).forEach((value) => {
          url.searchParams.append(key, value.toString());
        });
      }
    }

    const start = Date.now();
    const response = await this.fetch(url.toString(), {
      ...opts,
      body: opts?.body,
      method: opts?.method || "GET",
      headers:
        this.token && !this.hasAuthHeaders
          ? { Authorization: `Bearer ${this.token}`, ...opts?.headers }
          : opts?.headers,
      // @ts-expect-error Node.js' and undici's Agent have different types
      dispatcher: this.agent,
      signal: opts?.signal,
    });

    if (this.debug) {
      const duration = Date.now() - start;
      console.log(`[API] ${url} (${response.status}) ${duration}ms`);
      if (response.status === 429) {
        const retry = parseInt(response.headers.get("Retry-After") ?? "", 10);
        const hours = Math.floor(retry / 60 / 60);
        const minutes = Math.floor(retry / 60) % 60;
        const seconds = retry % 60;
        console.warn(
          `[API] ${url} Rate Limited, Retry After ${hours}h ${minutes}m ${seconds}s`,
        );
      }
    }

    return response;
  }
}

export interface Parsed<Data> {
  response: Response;
  text: string;
  json: Data;
}

/**
 * Extract sessionId from a sandbox API URL.
 */
function extractSessionId(url: string): string | undefined {
  const match = url.match(/\/v2\/sandboxes\/sessions\/([^/?]+)/);
  return match?.[1];
}

/**
 * Extract sandbox name from a sandbox API url.
 * Excludes known sub-paths like /sessions/ and /snapshots/.
 */
function extractSandboxName(url: string): string | undefined {
  const match = url.match(
    /\/v2\/sandboxes\/(?!sessions(?:\/|$|\?))(?!snapshots(?:\/|$|\?))([^/?]+)/,
  );
  return match?.[1];
}

/**
 * The error body shape returned by the Sandbox API. Mirrors the shape the
 * CLI's formatApiError parses.
 */
const ErrorResponseBody = z.object({
  error: z.object({
    code: z.string().optional(),
    message: z.string().optional(),
  }),
});

/**
 * Extract the server-provided error code and message from an error response
 * body so they can be surfaced on APIError. Returns undefined for any other
 * body shape.
 */
export function extractServerError(json: unknown) {
  const parsed = ErrorResponseBody.safeParse(json);
  return parsed.success ? parsed.data.error : undefined;
}

/**
 * Allows to read the response text and parse it as JSON casting to the given
 * type. If the response is not ok or cannot be parsed it will return error.
 *
 * @param response Response to parse.
 * @param responseText Previously read response body, if available.
 * @returns Parsed response or error.
 */
export async function parse<Data, ErrorData>(
  validator: ZodType<Data>,
  response: Response,
  responseText?: string,
): Promise<Parsed<Data> | APIError<ErrorData>> {
  const sessionId = extractSessionId(response.url);
  let sandboxName: string | undefined;
  if (!sessionId) {
    sandboxName = extractSandboxName(response.url);
  }

  const text =
    responseText ??
    (await response.text().catch((err) => {
      return new APIError<ErrorData>(response, {
        message: `Can't read response text: ${String(err)}`,
        sessionId,
        sandboxName,
      });
    }));

  if (typeof text !== "string") {
    return text;
  }

  let json: Data | ErrorData;

  try {
    json = JSON.parse(text || "{}");
  } catch (error) {
    return new APIError<ErrorData>(response, {
      message: `Can't parse JSON: ${String(error)}`,
      text,
      sessionId,
      sandboxName,
    });
  }

  if (!response.ok) {
    const serverError = extractServerError(json);
    return new APIError<ErrorData>(response, {
      message: serverError?.message
        ? `Status code ${response.status} is not ok: ${serverError.message}`
        : `Status code ${response.status} is not ok`,
      code: serverError?.code,
      json: json as ErrorData,
      text,
      sessionId,
      sandboxName,
    });
  }

  const validated = validator.safeParse(json);
  if (!validated.success) {
    return new APIError<ErrorData>(response, {
      message: `Response JSON is not valid: ${validated.error}`,
      json: json as ErrorData,
      text,
      sessionId,
      sandboxName,
    });
  }

  return {
    json: validated.data,
    response,
    text,
  };
}

export async function parseOrThrow<Data, ErrorData>(
  validator: ZodType<Data>,
  response: Response,
  responseText?: string,
): Promise<Parsed<Data>> {
  const result = await parse<Data, ErrorData>(
    validator,
    response,
    responseText,
  );
  if (result instanceof APIError) {
    throw result;
  }

  return result;
}
