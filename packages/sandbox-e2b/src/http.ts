/**
 * Error in the shape the E2B REST API and envd HTTP endpoints return.
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export class SandboxNotFoundError extends HttpError {
  constructor(sandboxId: string) {
    super(404, `sandbox "${sandboxId}" not found`);
    this.name = "SandboxNotFoundError";
  }
}

export function errorResponse(status: number, message: string): Response {
  return Response.json({ code: status, message }, { status });
}

export function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  const status = (error as { response?: { status?: number } })?.response
    ?.status;
  const message = vercelErrorMessage(error);
  if (status === 410) return new HttpError(404, message);
  if (status && status >= 400 && status < 600) {
    return new HttpError(status, message);
  }
  return new HttpError(500, message);
}

function vercelErrorMessage(error: unknown): string {
  const json = (error as { json?: { error?: { message?: unknown } } })?.json;
  if (typeof json?.error?.message === "string") return json.error.message;
  return error instanceof Error ? error.message : String(error);
}

export function isNotFound(error: unknown): boolean {
  const status = (error as { response?: { status?: number } })?.response
    ?.status;
  return status === 404 || status === 410;
}

export async function readJson<T>(request: Request): Promise<T> {
  const text = await request.text();
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, "request body is not valid JSON");
  }
}
