import { describe, expect, test } from "vitest";
import {
  parseMetadataQuery,
  templateIdFor,
  toNetworkPolicy,
} from "./control-plane.js";
import {
  ConnectError,
  decodeEnvelopes,
  encodeEnvelope,
  streamResponse,
  unaryErrorResponse,
} from "./envd/connect.js";
import { basicAuthUser } from "./envd/context.js";
import { pidFor } from "./envd/process.js";
import { e2bState } from "./sandboxes.js";
import { openAccessToken, sealAccessToken } from "./tokens.js";
import { createE2BHandler, vercelCredentialsFromApiKey } from "./handler.js";

const SECRET = "s".repeat(32);

describe("access tokens", () => {
  const credentials = { token: "t", teamId: "team_1", projectId: "prj_1" };

  test("round-trip the credentials for the sandbox they were issued for", () => {
    const token = sealAccessToken(SECRET, "sbx-1", credentials);
    expect(openAccessToken(SECRET, "sbx-1", token)).toEqual({ credentials });
    expect(token).not.toContain("team_1");
  });

  test("are rejected for other sandboxes, secrets, or when tampered", () => {
    const token = sealAccessToken(SECRET, "sbx-1", undefined);
    expect(openAccessToken(SECRET, "sbx-2", token)).toBeNull();
    expect(openAccessToken("o".repeat(32), "sbx-1", token)).toBeNull();
    const tampered = token.slice(0, -2) + (token.endsWith("A") ? "BB" : "AA");
    expect(openAccessToken(SECRET, "sbx-1", tampered)).toBeNull();
    expect(openAccessToken(SECRET, "sbx-1", "garbage")).toBeNull();
  });
});

describe("connect protocol", () => {
  test("envelopes round-trip and skip the end-of-stream message", () => {
    const body = new Uint8Array([
      ...encodeEnvelope(0, { a: 1 }),
      ...encodeEnvelope(2, {}),
    ]);
    expect(decodeEnvelopes(body)).toEqual([{ a: 1 }]);
    expect(() => decodeEnvelopes(body.subarray(0, 7))).toThrow(ConnectError);
  });

  test("unary errors map codes to HTTP statuses", async () => {
    const response = unaryErrorResponse(new ConnectError("not_found", "nope"));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      code: "not_found",
      message: "nope",
    });
  });

  test("streams end with the error a producer throws", async () => {
    const response = streamResponse(async (send) => {
      send({ event: { start: { pid: 1 } } });
      throw new ConnectError("internal", "boom");
    });
    const messages = await readEnvelopes(response);
    expect(messages).toEqual([
      { flags: 0, message: { event: { start: { pid: 1 } } } },
      { flags: 2, message: { error: { code: "internal", message: "boom" } } },
    ]);
  });
});

async function readEnvelopes(response: Response) {
  const body = new Uint8Array(await response.arrayBuffer());
  const out: { flags: number; message: unknown }[] = [];
  for (let offset = 0; offset < body.length; ) {
    const length = new DataView(body.buffer, offset + 1, 4).getUint32(0);
    out.push({
      flags: body[offset]!,
      message: JSON.parse(
        new TextDecoder().decode(
          body.subarray(offset + 5, offset + 5 + length),
        ),
      ),
    });
    offset += 5 + length;
  }
  return out;
}

describe("control plane mapping", () => {
  test("sandbox states", () => {
    expect(e2bState("running", false)).toBe("running");
    expect(e2bState("pending", false)).toBe("running");
    expect(e2bState("stopped", true)).toBe("paused");
    expect(e2bState("stopped", false)).toBeNull();
    expect(e2bState("failed", true)).toBeNull();
  });

  test("network policies", () => {
    expect(toNetworkPolicy({})).toBeUndefined();
    expect(toNetworkPolicy({ allow_internet_access: false })).toBe("deny-all");
    expect(
      toNetworkPolicy({
        network: {
          denyOut: ["0.0.0.0/0"],
          allowOut: ["api.example.com", "10.0.0.0/8"],
        },
      }),
    ).toEqual({
      allow: ["api.example.com"],
      subnets: { allow: ["10.0.0.0/8"] },
    });
    expect(() =>
      toNetworkPolicy({ network: { denyOut: ["10.0.0.0/8"] } }),
    ).toThrow(/denyOut/);
  });

  test("metadata filters are decoded twice", () => {
    const query = new URLSearchParams({
      [encodeURIComponent("a key")]: encodeURIComponent("v&1"),
      b: "2",
    }).toString();
    expect(parseMetadataQuery(query)).toEqual({ "a key": "v&1", b: "2" });
    expect(parseMetadataQuery(null)).toEqual({});
  });

  test("templates are matched by image repository", () => {
    const options = {
      secret: SECRET,
      templates: { base: null, python: "my-python:3.13" },
    };
    expect(templateIdFor(options, "my-python@sha256:abc")).toBe("python");
    expect(templateIdFor(options, "vercel/sandbox/universal@sha256:abc")).toBe(
      "base",
    );
    expect(templateIdFor(options, undefined)).toBe("base");
  });
});

describe("helpers", () => {
  test("pids are stable positive int32s", () => {
    const pid = pidFor("cmd_3429901c10b54bf9bb8b6654df3ba6df");
    expect(pid).toBe(pidFor("cmd_3429901c10b54bf9bb8b6654df3ba6df"));
    expect(pid).toBeGreaterThanOrEqual(1000);
    expect(pid).toBeLessThan(2 ** 31);
  });

  test("basic auth user", () => {
    const header = `Basic ${Buffer.from("root:").toString("base64")}`;
    expect(basicAuthUser(header)).toBe("root");
    expect(basicAuthUser(null)).toBeUndefined();
  });

  test("vercel credentials from API keys", () => {
    expect(
      vercelCredentialsFromApiKey(
        "team_1:prj_1:tok:en",
        new Request("http://x"),
      ),
    ).toEqual({
      credentials: { teamId: "team_1", projectId: "prj_1", token: "tok:en" },
    });
    expect(
      vercelCredentialsFromApiKey("nope", new Request("http://x")),
    ).toBeNull();
  });
});

describe("createE2BHandler", () => {
  test("requires a strong secret and an authentication method", () => {
    expect(() => createE2BHandler({ secret: "short", apiKey: "k" })).toThrow(
      /secret/,
    );
    expect(() => createE2BHandler({ secret: SECRET })).toThrow(/apiKey/);
  });

  test("rejects control plane requests without a valid API key", async () => {
    const handler = createE2BHandler({ secret: SECRET, apiKey: "key" });
    const missing = await handler(new Request("http://x/sandboxes"));
    expect(missing.status).toBe(401);
    const wrong = await handler(
      new Request("http://x/sandboxes", { headers: { "x-api-key": "kez" } }),
    );
    expect(wrong.status).toBe(401);
  });

  test("routes under a base path and reports unsupported endpoints", async () => {
    const handler = createE2BHandler({
      secret: SECRET,
      apiKey: "key",
      basePath: "/e2b",
    });
    const outside = await handler(new Request("http://x/templates"));
    expect(outside.status).toBe(404);
    const unsupported = await handler(
      new Request("http://x/e2b/templates", {
        headers: { "x-api-key": "key" },
      }),
    );
    expect(unsupported.status).toBe(501);
    expect(await unsupported.json()).toMatchObject({ code: 501 });
  });
});

describe("stream cancellation", () => {
  test("stops the producer and sends nothing after the client goes away", async () => {
    let aborted = false;
    const response = streamResponse(async (send, signal) => {
      send({ n: 1 });
      await new Promise<void>((resolve) =>
        signal.addEventListener("abort", () => resolve(), { once: true }),
      );
      aborted = true;
      send({ n: 2 });
      throw new Error("aborted");
    });
    const reader = response.body!.getReader();
    await reader.read();
    await reader.cancel();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(aborted).toBe(true);
  });
});
