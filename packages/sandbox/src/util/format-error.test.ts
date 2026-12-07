import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
  type MockInstance,
} from "vitest";
import { stripVTControlCharacters } from "node:util";
import { APIError, StreamError } from "@vercel/sandbox";
import {
  isApiTimeoutError,
  formatApiError,
  formatApiTimeoutError,
  formatStreamError,
  printTopLevelError,
} from "./format-error";
import { StyledError } from "../error";

function makeApiError(status: number, json?: unknown): APIError<unknown> {
  return new APIError(
    new Response("", {
      status,
      statusText: status === 400 ? "Bad Request" : "Error",
    }),
    { json },
  );
}

describe("isApiTimeoutError", () => {
  it("detects DOMException-style TimeoutError / AbortError", () => {
    expect(isApiTimeoutError({ name: "TimeoutError" })).toBe(true);
    expect(isApiTimeoutError({ name: "AbortError" })).toBe(true);
  });

  it("detects node ETIMEDOUT", () => {
    expect(isApiTimeoutError({ code: "ETIMEDOUT" })).toBe(true);
  });

  it("detects undici connect/headers timeouts via cause.code", () => {
    expect(
      isApiTimeoutError({ cause: { code: "UND_ERR_CONNECT_TIMEOUT" } }),
    ).toBe(true);
    expect(
      isApiTimeoutError({ cause: { code: "UND_ERR_HEADERS_TIMEOUT" } }),
    ).toBe(true);
  });

  it("detects the `fetch failed` TypeError wrapper", () => {
    const err = new TypeError("fetch failed");
    (err as { cause?: unknown }).cause = { code: "UND_ERR_CONNECT_TIMEOUT" };
    expect(isApiTimeoutError(err)).toBe(true);
  });

  it("returns false for unrelated errors and non-objects", () => {
    expect(isApiTimeoutError(new Error("boom"))).toBe(false);
    expect(
      isApiTimeoutError({ name: "TypeError", message: "fetch failed" }),
    ).toBe(false);
    expect(isApiTimeoutError(undefined)).toBe(false);
    expect(isApiTimeoutError("nope")).toBe(false);
  });
});

describe("formatApiError", () => {
  it("uses the server-provided message when present", async () => {
    const styled = await formatApiError(
      makeApiError(400, { error: { message: "name already in use" } }),
    );
    expect(styled).toBeInstanceOf(StyledError);
    expect(styled.message).toContain("name already in use");
    expect(styled.message).toContain("status code: 400");
    expect(styled.message).toContain("hint:");
  });

  it("falls back to a 400 message and keeps the APIError as cause", async () => {
    const apiError = makeApiError(400);
    const styled = await formatApiError(apiError);
    expect(styled.message).toContain("the request was invalid (400)");
    expect(styled.cause).toBe(apiError);
  });

  it("suggests `sandbox ls` when a sandbox lookup 404s", async () => {
    const apiError = makeApiError(404);
    Object.defineProperty(apiError.response, "url", {
      value: "https://vercel.com/api/v2/sandboxes/doesnotexist?teamId=t",
    });
    const styled = await formatApiError(apiError);
    expect(styled.message).toContain("sandbox ls --all");
  });

  it("keeps lookup 404s quiet: no request url or buffer path by default", async () => {
    const apiError = makeApiError(404);
    Object.defineProperty(apiError.response, "url", {
      value: "https://vercel.com/api/v2/sandboxes/doesnotexist?teamId=t",
    });
    const styled = await formatApiError(apiError);
    expect(styled.message).not.toContain("requested url");
    expect(styled.message).not.toContain("response buffer");
    expect(styled.message).toContain("status code: 404");
    // The hint is the closing line of the quiet form.
    expect(styled.message.trimEnd().split("\n").at(-1)).toContain("sandbox ls");
  });

  it("restores request detail on lookup 404s when DEBUG=sandbox:errors", async () => {
    const createDebugger = (await import("debug")).default;
    const previous = createDebugger.disable();
    createDebugger.enable("sandbox:errors");
    try {
      const apiError = makeApiError(404);
      Object.defineProperty(apiError.response, "url", {
        value: "https://vercel.com/api/v2/sandboxes/doesnotexist?teamId=t",
      });
      const styled = await formatApiError(apiError);
      expect(styled.message).toContain("requested url");
      expect(styled.message).toContain("response buffer");
      expect(styled.message).toContain("sandbox ls --all");
    } finally {
      createDebugger.enable(previous);
    }
  });

  it.each([
    [
      "git_credential_grant_failed",
      502,
      "Could not register Git credentials.",
      "check that the repository name is right and that the Vercel GitHub App is installed on it. If both are, try again later.",
    ],
    [
      "git_credential_grant_forbidden",
      403,
      "The project does not allow the requested Git credentials.",
      "check that the project's Bounds cover this repository and these actions, and that --credentials-github-act-as names a GitHub account you may act as.",
    ],
  ])(
    "says what to check when GitHub credentials are refused with %s",
    async (code, status, message, hint) => {
      const styled = await formatApiError(
        makeApiError(status, { error: { code, message } }),
      );
      const lines = stripVTControlCharacters(styled.message).split("\n");
      expect(lines[0]).toBe(message);
      expect(lines).toContain(`├▶ hint: ${hint}`);
      expect(lines.at(-1)).toMatch(/^╰▶ hint: the full response buffer/);
    },
  );

  it.each([
    "Managed Git credentials are not enabled for this project.",
    "Managed GitHub API credentials are not enabled for this project.",
  ])(
    "says to contact Vercel Support when the API answers: %s",
    async (message) => {
      const styled = await formatApiError(
        makeApiError(400, { error: { code: "bad_request", message } }),
      );
      const lines = stripVTControlCharacters(styled.message).split("\n");
      expect(lines[0]).toBe(message);
      expect(lines).toContain(
        "├▶ hint: contact Vercel Support at https://vercel.com/help to have this project opted in.",
      );
      expect(lines.at(-1)).toMatch(/^╰▶ hint: the full response buffer/);
    },
  );

  it.each([
    ["an error code without a hint", { code: "bad_request", message: "nope" }],
    [
      "an error code that names an object member",
      { code: "constructor", message: "nope" },
    ],
    ["no error code", { message: "nope" }],
  ])("adds no extra hint for %s", async (_, error) => {
    const styled = await formatApiError(makeApiError(400, { error }));
    const hints = stripVTControlCharacters(styled.message)
      .split("\n")
      .filter((line) => line.includes("hint:"));
    expect(hints).toHaveLength(1);
  });

  it("does not suggest `sandbox ls` for non-sandbox 404s", async () => {
    const apiError = makeApiError(404);
    Object.defineProperty(apiError.response, "url", {
      value: "https://vercel.com/api/v2/snapshots/nope",
    });
    const styled = await formatApiError(apiError);
    expect(styled.message).not.toContain("sandbox ls");
  });
});

describe("formatApiTimeoutError / formatStreamError", () => {
  it("formats a timeout", () => {
    const styled = formatApiTimeoutError({ name: "TimeoutError" });
    expect(styled).toBeInstanceOf(StyledError);
    expect(styled.message).toContain("timed out");
  });

  it("formats a stream error with code and session", () => {
    const styled = formatStreamError(
      new StreamError("sandbox_stopped", "stream ended", "sess_123"),
    );
    expect(styled.message).toContain("sandbox_stopped");
    expect(styled.message).toContain("sess_123");
  });
});

describe("printTopLevelError", () => {
  let errorSpy: MockInstance;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  function output(): string {
    return errorSpy.mock.calls.map((c) => String(c[0] ?? "")).join("\n");
  }

  it("prints a StyledError message verbatim", async () => {
    await printTopLevelError(new StyledError("already pretty"));
    expect(output()).toContain("already pretty");
  });

  it("routes an APIError through the pretty formatter", async () => {
    await printTopLevelError(makeApiError(400));
    expect(output()).toContain("the request was invalid (400)");
  });

  it("routes a timeout through the timeout formatter", async () => {
    await printTopLevelError({ name: "TimeoutError" });
    expect(output()).toContain("timed out");
  });

  it("prints a single line for unknown errors without the raw object", async () => {
    await printTopLevelError(new Error("boom"));
    const printed = output();
    expect(printed).toContain("boom");
    // The raw Error object is not printed unless DEBUG=sandbox:errors.
    expect(errorSpy.mock.calls.some((c) => c[0] instanceof Error)).toBe(false);
  });
});
