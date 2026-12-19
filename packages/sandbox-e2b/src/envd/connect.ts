/**
 * Server side of the Connect protocol (JSON codec only), which is what the
 * E2B SDKs speak to `envd`: unary calls are plain JSON POSTs and server
 * streams are length-prefixed JSON envelopes.
 *
 * @see https://connectrpc.com/docs/protocol
 */

export type ConnectCode =
  | "canceled"
  | "unknown"
  | "invalid_argument"
  | "deadline_exceeded"
  | "not_found"
  | "already_exists"
  | "permission_denied"
  | "resource_exhausted"
  | "failed_precondition"
  | "aborted"
  | "out_of_range"
  | "unimplemented"
  | "internal"
  | "unavailable"
  | "data_loss"
  | "unauthenticated";

const HTTP_STATUS: Record<ConnectCode, number> = {
  canceled: 499,
  unknown: 500,
  invalid_argument: 400,
  deadline_exceeded: 504,
  not_found: 404,
  already_exists: 409,
  permission_denied: 403,
  resource_exhausted: 429,
  failed_precondition: 400,
  aborted: 409,
  out_of_range: 400,
  unimplemented: 501,
  internal: 500,
  unavailable: 503,
  data_loss: 500,
  unauthenticated: 401,
};

export class ConnectError extends Error {
  constructor(
    readonly code: ConnectCode,
    message: string,
  ) {
    super(message);
    this.name = "ConnectError";
  }
}

const FLAG_END_STREAM = 0b10;
const FLAG_COMPRESSED = 0b01;

export const STREAM_CONTENT_TYPE = "application/connect+json";

export function isStreamingRequest(request: Request): boolean {
  return (request.headers.get("content-type") ?? "").startsWith(
    STREAM_CONTENT_TYPE,
  );
}

export function encodeEnvelope(flags: number, message: unknown): Uint8Array {
  const payload = new TextEncoder().encode(JSON.stringify(message));
  const envelope = new Uint8Array(5 + payload.length);
  envelope[0] = flags;
  new DataView(envelope.buffer).setUint32(1, payload.length);
  envelope.set(payload, 5);
  return envelope;
}

/**
 * Decodes the request messages of a streaming call. Server-streaming calls
 * send exactly one.
 */
export function decodeEnvelopes(body: Uint8Array): unknown[] {
  const messages: unknown[] = [];
  let offset = 0;
  while (offset < body.length) {
    if (body.length - offset < 5) {
      throw new ConnectError("invalid_argument", "truncated envelope");
    }
    const flags = body[offset]!;
    const length = new DataView(
      body.buffer,
      body.byteOffset + offset + 1,
      4,
    ).getUint32(0);
    const start = offset + 5;
    const end = start + length;
    if (end > body.length) {
      throw new ConnectError("invalid_argument", "truncated envelope");
    }
    if (flags & FLAG_COMPRESSED) {
      throw new ConnectError(
        "unimplemented",
        "compressed request messages are not supported",
      );
    }
    if (!(flags & FLAG_END_STREAM)) {
      messages.push(parseJson(body.subarray(start, end)));
    }
    offset = end;
  }
  return messages;
}

export async function readUnaryRequest<T>(request: Request): Promise<T> {
  const body = new Uint8Array(await request.arrayBuffer());
  return (body.length === 0 ? {} : parseJson(body)) as T;
}

export async function readStreamRequest<T>(request: Request): Promise<T> {
  const [message] = decodeEnvelopes(
    new Uint8Array(await request.arrayBuffer()),
  );
  return (message ?? {}) as T;
}

function parseJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ConnectError("invalid_argument", "request is not valid JSON");
  }
}

export function unaryResponse(message: unknown): Response {
  return Response.json(message ?? {});
}

export function unaryErrorResponse(error: ConnectError): Response {
  return Response.json(
    { code: error.code, message: error.message },
    { status: HTTP_STATUS[error.code] },
  );
}

/**
 * Serves a server stream. `produce` sends messages until it returns; a thrown
 * error is reported in the end-of-stream message, as the protocol requires.
 * Keepalive messages are sent while the stream is idle.
 */
export function streamResponse(
  produce: (
    send: (message: unknown) => void,
    signal: AbortSignal,
  ) => Promise<void>,
  options: {
    keepaliveMs?: number;
    keepaliveMessage?: unknown;
    signal?: AbortSignal;
  } = {},
): Response {
  const abort = new AbortController();
  options.signal?.addEventListener("abort", () => abort.abort(), {
    once: true,
  });
  let keepalive: ReturnType<typeof setInterval> | undefined;
  let closed = false;

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (message: unknown) => {
        if (!closed) controller.enqueue(encodeEnvelope(0, message));
      };
      if (options.keepaliveMs && options.keepaliveMessage !== undefined) {
        const message = options.keepaliveMessage;
        keepalive = setInterval(() => send(message), options.keepaliveMs);
      }
      produce(send, abort.signal)
        .then(
          () => ({}),
          (error: unknown) => ({ error: toConnectErrorJson(error) }),
        )
        .then((end) => {
          clearInterval(keepalive);
          if (closed) return;
          closed = true;
          controller.enqueue(encodeEnvelope(FLAG_END_STREAM, end));
          controller.close();
        });
    },
    cancel() {
      closed = true;
      clearInterval(keepalive);
      abort.abort();
    },
  });

  return new Response(body, {
    headers: { "content-type": STREAM_CONTENT_TYPE },
  });
}

export function streamErrorResponse(error: unknown): Response {
  return new Response(
    encodeEnvelope(FLAG_END_STREAM, { error: toConnectErrorJson(error) }),
    { headers: { "content-type": STREAM_CONTENT_TYPE } },
  );
}

function toConnectErrorJson(error: unknown): {
  code: ConnectCode;
  message: string;
} {
  const connectError = asConnectError(error);
  return { code: connectError.code, message: connectError.message };
}

export function asConnectError(error: unknown): ConnectError {
  if (error instanceof ConnectError) return error;
  const status = (error as { response?: { status?: number } })?.response
    ?.status;
  const message = error instanceof Error ? error.message : String(error);
  switch (status) {
    case 400:
      return new ConnectError("invalid_argument", message);
    case 401:
      return new ConnectError("unauthenticated", message);
    case 403:
      return new ConnectError("permission_denied", message);
    case 404:
    case 410:
      return new ConnectError("not_found", message);
    case 429:
      return new ConnectError("resource_exhausted", message);
    default:
      return new ConnectError("unknown", message);
  }
}

/**
 * Parses the `Keepalive-Ping-Interval` request header (seconds), bounded so a
 * client can't make the server flood or starve the stream.
 */
export function keepaliveInterval(request: Request): number {
  const seconds = Number(request.headers.get("keepalive-ping-interval"));
  if (!Number.isFinite(seconds) || seconds <= 0) return 50_000;
  return Math.min(Math.max(seconds, 5), 300) * 1000;
}

/**
 * Parses the `Connect-Timeout-Ms` request header. Returns undefined when the
 * client set no deadline.
 */
export function connectTimeout(request: Request): number | undefined {
  const value = request.headers.get("connect-timeout-ms");
  if (!value) return undefined;
  const ms = Number(value);
  return Number.isFinite(ms) && ms > 0 ? ms : undefined;
}
