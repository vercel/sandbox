import { posix } from "node:path";
import { Readable } from "node:stream";
import { gunzipSync } from "node:zlib";
import { HttpError } from "../http.js";
import type { EnvdContext } from "./context.js";
import { resolvePath } from "./filesystem.js";

export async function handleEnvdHttp(
  ctx: EnvdContext,
  request: Request,
  path: string,
): Promise<Response> {
  const route = `${request.method} ${path}`;
  switch (route) {
    case "GET /health":
      await ctx.sandbox();
      return new Response(null, { status: 204 });
    case "POST /init":
      await ctx.sandbox();
      return new Response(null, { status: 204 });
    case "GET /envs":
      await ctx.sandbox();
      return Response.json({});
    case "GET /metrics":
      await ctx.sandbox();
      return Response.json({ ts: Math.floor(Date.now() / 1000) });
    case "GET /files":
      return readFile(ctx, request);
    case "POST /files":
      return writeFiles(ctx, request);
    default:
      throw new HttpError(404, `${route} is not supported`);
  }
}

async function readFile(ctx: EnvdContext, request: Request): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const path = query.get("path");
  if (!path) throw new HttpError(400, "path is required");
  const absolute = resolvePath(path);
  const sandbox = await ctx.sandbox();
  const stream = await sandbox.readFile({ path: absolute });
  if (!stream) throw new HttpError(404, `file "${absolute}" not found`);
  const body = Readable.toWeb(
    stream instanceof Readable ? stream : Readable.from(stream),
  ) as ReadableStream<Uint8Array>;
  return new Response(body, {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(posix.basename(absolute))}`,
    },
  });
}

async function writeFiles(
  ctx: EnvdContext,
  request: Request,
): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const queryPath = query.get("path");
  const contentType = request.headers.get("content-type") ?? "";
  const files: { path: string; content: Uint8Array }[] = [];

  if (contentType.startsWith("multipart/form-data")) {
    const form = await request.formData();
    const parts = form
      .getAll("file")
      .filter((part): part is File => typeof part !== "string");
    for (const part of parts) {
      const path = (parts.length === 1 && queryPath) || part.name || queryPath;
      if (!path) throw new HttpError(400, "path is required");
      files.push({
        path: resolvePath(path),
        content: new Uint8Array(await part.arrayBuffer()),
      });
    }
  } else {
    if (!queryPath) throw new HttpError(400, "path is required");
    let content = new Uint8Array(await request.arrayBuffer());
    if (request.headers.get("content-encoding") === "gzip") {
      content = new Uint8Array(gunzipSync(content));
    }
    files.push({ path: resolvePath(queryPath), content });
  }
  if (files.length === 0) throw new HttpError(400, "no file was uploaded");

  const sandbox = await ctx.sandbox();
  await sandbox.writeFiles(files);
  return Response.json(
    files.map((file) => ({
      name: posix.basename(file.path),
      type: "file",
      path: file.path,
    })),
  );
}
