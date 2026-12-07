import zlib from "zlib";
import tar, { type Pack } from "tar-stream";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { addAbortSignal, pipeline, type Readable } from "stream";
import { finished, pipeline as pipe } from "stream/promises";

export type FileContents =
  | { content: string | Uint8Array }
  | { content?: undefined; localPath: string };

export type ArchiveFile = { name: string; mode?: number } & FileContents;

interface FileData {
  /**
   * The name (path) of the file to write.
   */
  name: string;
  /**
   * The content of the file.
   */
  content: string | Uint8Array;
  /**
   * The file mode (permissions) to set on the file.
   * For example, 0o755 for executable files.
   */
  mode?: number;
}

interface FileStream {
  /**
   * The name (path) of the file to write.
   */
  name: string;
  /**
   * A Readable stream to consume the content of the file.
   */
  content: Readable;
  /**
   * The expected size of the file. This is required to write
   * the header of the compressed file.
   */
  size: number;
  /**
   * The file mode (permissions) to set on the file.
   * For example, 0o755 for executable files.
   */
  mode?: number;
}

/**
 * Allows to create a Readable stream with methods to write files
 * to it and to finish it. Files written are compressed together
 * and gzipped in the stream.
 */
export class FileWriter {
  public readable: Readable;
  private pack: Pack;

  constructor(private readonly signal?: AbortSignal) {
    const gzip = zlib.createGzip();
    this.pack = tar.pack();
    this.readable = gzip;
    pipeline(this.pack, gzip, () => {});
    if (signal) addAbortSignal(signal, gzip);
  }

  async write(files: ArchiveFile[]) {
    try {
      for (const file of files) {
        this.signal?.throwIfAborted();
        if (file.content === undefined) await this.addLocalFile(file);
        else await this.addFile(file);
      }
      await this.end();
    } catch (error) {
      this.readable.destroy(error instanceof Error ? error : undefined);
      throw error;
    }
  }

  private async addLocalFile({
    name,
    mode,
    localPath,
  }: Extract<ArchiveFile, { localPath: string }>) {
    await using handle = await open(
      localPath,
      constants.O_RDONLY | constants.O_NONBLOCK,
    );
    const info = await handle.stat();
    if (!info.isFile())
      throw new Error(`Expected a regular file: ${localPath}`);

    // Some virtual files report a size greater than their contents.
    const end = info.size - 1;
    this.signal?.throwIfAborted();
    const lastByte =
      end < 0
        ? undefined
        : await handle.read(Buffer.alloc(1), 0, 1, end).catch((error) => {
            if (error.code !== "EINVAL" && error.code !== "ESPIPE") throw error;
          });

    this.signal?.throwIfAborted();
    await this.addFile(
      lastByte?.bytesRead === 1
        ? {
            name,
            mode,
            size: info.size,
            content: handle.createReadStream({
              start: 0,
              end,
              autoClose: false,
              signal: this.signal,
            }),
          }
        : {
            name,
            mode,
            content: await handle.readFile({ signal: this.signal }),
          },
    );
  }

  /**
   * Allows to add a file to the stream. Size is required to write
   * the tarball header so when content is a stream it must be
   * provided.
   *
   * Returns a Promise resolved once the file is written in the
   * stream.
   */
  async addFile(file: FileData | FileStream) {
    const header = {
      name: file.name,
      size: "size" in file ? file.size : Buffer.byteLength(file.content),
      mode: file.mode,
    };
    if ("size" in file) {
      await pipe(file.content, this.pack.entry(header));
      return;
    }
    await new Promise<void>((resolve, reject) => {
      this.pack
        .entry(header, (error) => (error ? reject(error) : resolve()))
        .once("error", reject)
        .end(file.content);
    });
  }

  /**
   * Allows to finish the stream returning a Promise that will
   * resolve once the readable is effectively closed or
   * errored.
   */
  async end() {
    const completion = finished(this.readable, { cleanup: true });
    this.pack.finalize();
    await completion;
  }
}
