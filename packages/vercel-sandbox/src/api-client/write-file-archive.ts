import { Readable } from "node:stream";
import { consumeReadable } from "../utils/consume-readable.js";
import { isDpopNonceChallenge } from "./auth-headers.js";
import { parseOrThrow, type RequestParams } from "./base-client.js";
import { FileWriter, type ArchiveFile } from "./file-writer.js";
import { EmptyResponse } from "./validators.js";
import { withRetry } from "./with-retry.js";

export async function writeFileArchive(
  {
    files,
    path,
    extractDir,
    signal,
    hasAuthHeaders,
  }: {
    files: ArchiveFile[];
    path: string;
    extractDir: string;
    signal?: AbortSignal;
    hasAuthHeaders: boolean;
  },
  request: (path: string, opts: RequestParams) => Promise<Response>,
) {
  const post = (opts: RequestParams) =>
    request(path, {
      ...opts,
      method: "POST",
      headers: { "content-type": "application/gzip", "x-cwd": extractDir },
    });

  if (files.every((file) => file.content !== undefined)) {
    const writer = new FileWriter(signal);
    const [body] = await Promise.all([
      consumeReadable(writer.readable),
      writer.write(files),
    ]).catch((error) => {
      signal?.throwIfAborted();
      throw error;
    });
    const response = await post({
      body,
      signal,
      closeRetryResponse(response) {
        void response.body?.cancel().catch(() => {});
      },
    });
    await parseOrThrow(EmptyResponse, response);
    return;
  }

  const rejectedAttempts = new WeakMap<Response, () => Promise<void>>();
  const closeAttempt = async (response: Response) => {
    const cancel = rejectedAttempts.get(response);
    rejectedAttempts.delete(response);
    await cancel?.();
  };

  async function postStream() {
    const controller = new AbortController();
    const attemptSignal = signal
      ? AbortSignal.any([signal, controller.signal])
      : controller.signal;
    const writer = new FileWriter(attemptSignal);
    const body = Readable.toWeb(writer.readable, {
      strategy: { highWaterMark: 1 },
    });
    const writing = writer.write(files);
    const cancel = async () => {
      controller.abort();
      await writing.catch(() => {});
    };

    try {
      const posted = post({
        body,
        duplex: "half",
        signal: attemptSignal,
        retry: { retries: 0 },
      });
      // A local read error can arrive before the server responds.
      const response = await Promise.race([posted, writing.then(() => posted)]);
      if (response.ok) await writing;
      else rejectedAttempts.set(response, cancel);
      return response;
    } catch (error) {
      await cancel();
      signal?.throwIfAborted();
      throw error;
    }
  }

  const response = await withRetry(async () => {
    const response = await postStream();
    if (!hasAuthHeaders || !isDpopNonceChallenge(response)) return response;
    await closeAttempt(response);
    return postStream();
  })(path, { signal, closeRetryResponse: closeAttempt });

  try {
    await parseOrThrow(EmptyResponse, response);
  } finally {
    await closeAttempt(response);
  }
}
