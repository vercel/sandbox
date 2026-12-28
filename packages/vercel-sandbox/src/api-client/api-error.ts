import * as Drives from "@vercel/drives";

interface Options<ErrorData> {
  message?: string;
  code?: string;
  json?: ErrorData;
  text?: string;
  sandboxName?: string;
  sessionId?: string;
}

export class APIError<ErrorData = unknown> extends Error {
  public response: Response;
  public message: string;
  /** The HTTP status code of the response. */
  public status: number;
  /** The API's error code, such as `not_found`, when the response has one. */
  public code?: string;
  public json?: ErrorData;
  public text?: string;
  public sandboxName?: string;
  public sessionId?: string;

  // Keep existing Sandbox error checks working for drive requests.
  static [Symbol.hasInstance](value: unknown): boolean {
    return (
      super[Symbol.hasInstance](value) ||
      (this === APIError && value instanceof Drives.APIError)
    );
  }

  constructor(response: Response, options?: Options<ErrorData>) {
    super(response.statusText);
    this.name = "APIError";
    this.response = response;
    this.message = options?.message ?? "";
    this.status = response.status;
    this.code = options?.code;
    this.json = options?.json;
    this.text = options?.text;
    this.sandboxName = options?.sandboxName;
    this.sessionId = options?.sessionId;
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, APIError);
    }
  }
}

/**
 * Error thrown when a stream error is received while streaming.
 * This typically occurs when the sandbox is stopped while streaming.
 */
export class StreamError extends Error {
  public code: string;
  public sessionId: string;

  constructor(code: string, message: string, sessionId: string) {
    super(message);
    this.name = "StreamError";
    this.code = code;
    this.sessionId = sessionId;
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, StreamError);
    }
  }
}
