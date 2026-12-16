import { Readable } from "node:stream";
import { consumeReadable } from "../utils/consume-readable.js";
import { isDpopNonceChallenge } from "./auth-headers.js";
import { parseOrThrow, type RequestParams } from "./base-client.js";
import { FileWriter, type ArchiveFile } from "./file-writer.js";
import { EmptyResponse } from "./validators.js";
import { withRetry } from "./with-retry.js";

interface ArchiveUpload {
  files: ArchiveFile[];
  path: string;
  extractDir: string;
  signal?: AbortSignal;
  hasAuthHeaders: boolean;
}

type ArchiveRequest = (path: string, options: RequestParams) => Promise<Response>;

export async function writeFileArchive(
  upload: ArchiveUpload,
  request: ArchiveRequest,
) {
  const { files, path, extractDir, signal } = upload;
  if (files.some((file) => file.content === undefined)) {
    return writeStreamedArchive(upload, request);
  }

  const writer = new FileWriter(signal);
  const [body] = await Promise.all([
    consumeReadable(writer.readable),
    writer.write(files),
  ]).catch((error) => {
    signal?.throwIfAborted();
    throw error;
  });
  const response = await request(path, {
    method: "POST",
    headers: { "content-type": "application/gzip", "x-cwd": extractDir },
    body,
    signal,
    closeRetryResponse(response) {
      void response.body?.cancel().catch(() => {});
    },
  });
  await parseOrThrow(EmptyResponse, response);
}

async function writeStreamedArchive(
  { files, path, extractDir, signal, hasAuthHeaders }: ArchiveUpload,
  request: ArchiveRequest,
) {
  // Retries run serially, so only one attempt needs cleanup.
  let activeAttempt:
    | { controller: AbortController; writing: Promise<void> }
    | undefined;

  async function cancelAttempt() {
    if (!activeAttempt) return;
    const { controller, writing } = activeAttempt;
    activeAttempt = undefined;
    controller.abort();
    await writing.catch(() => {});
  }

  async function sendAttempt() {
    const controller = new AbortController();
    const attemptSignal = signal
      ? AbortSignal.any([signal, controller.signal])
      : controller.signal;
    const writer = new FileWriter(attemptSignal);
    const body = Readable.toWeb(writer.readable, {
      strategy: { highWaterMark: 1 },
    });
    const writing = writer.write(files);
    activeAttempt = { controller, writing };

    try {
      const responsePromise = request(path, {
        method: "POST",
        headers: { "content-type": "application/gzip", "x-cwd": extractDir },
        body,
        duplex: "half",
        signal: attemptSignal,
        retry: { retries: 0 },
      });
      // Surface local file errors while waiting for the server.
      const response = await Promise.race([
        responsePromise,
        writing.then(() => responsePromise),
      ]);
      if (response.ok) {
        await writing;
        activeAttempt = undefined;
      }
      return response;
    } catch (error) {
      await cancelAttempt();
      signal?.throwIfAborted();
      throw error;
    }
  }

  const sendWithRetry = withRetry(async () => {
    const response = await sendAttempt();
    if (hasAuthHeaders && isDpopNonceChallenge(response)) {
      await cancelAttempt();
      return sendAttempt();
    }
    return response;
  });

  try {
    const response = await sendWithRetry(path, {
      signal,
      closeRetryResponse: cancelAttempt,
    });
    await parseOrThrow(EmptyResponse, response);
  } finally {
    await cancelAttempt();
  }
}
