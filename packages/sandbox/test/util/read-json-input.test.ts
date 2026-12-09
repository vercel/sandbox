import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import {
  readJsonInput,
  type JsonInputDescription,
} from "../../src/util/read-json-input";

const SECRET = "ghp_secret";

const policy: JsonInputDescription = {
  option: "--network-policy-file",
  subject: "network policy",
  verb: "is",
  shapeHint: "Use the policy shape.",
};

const directory = mkdtempSync(join(tmpdir(), "read-json-input-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));
afterEach(() => vi.restoreAllMocks());

const reader = (text: string) => async () => text;

async function failure(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (error) {
    // The hint label is bold in a terminal.
    return (error as Error).message.replace(/\u001b\[[0-9;]*m/g, "");
  }
  throw new Error("expected a failure");
}

describe("readJsonInput", () => {
  test("reads JSON from the file and names the file as the source", async () => {
    const path = join(directory, "policy.json");
    writeFileSync(path, '{"allow":["example.com"]}');

    await expect(readJsonInput(path, policy)).resolves.toEqual({
      json: { allow: ["example.com"] },
      source: path,
    });
  });

  test("reads stdin for - and names stdin as the source", async () => {
    const read = vi.fn(reader("[1, 2]"));

    await expect(readJsonInput("-", policy, read)).resolves.toEqual({
      json: [1, 2],
      source: "stdin",
    });
    expect(read).toHaveBeenCalledWith("-");
  });

  test("does not wait for stdin when it is a terminal", async () => {
    // The property is absent unless stdin is a terminal, so it cannot be
    // spied on.
    const isTTY = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
    Object.defineProperty(process.stdin, "isTTY", {
      value: true,
      configurable: true,
    });
    try {
      expect(await failure(readJsonInput("-", policy))).toBe(
        [
          "--network-policy-file - reads stdin, but stdin is a terminal.",
          "hint: Pipe the network policy in, for example with a heredoc: --network-policy-file - <<EOF.",
        ].join("\n"),
      );
    } finally {
      if (isTTY) {
        Object.defineProperty(process.stdin, "isTTY", isTTY);
      } else {
        delete (process.stdin as { isTTY?: boolean }).isTTY;
      }
    }
  });

  test("reports a file it cannot read by error code", async () => {
    expect(
      await failure(readJsonInput(join(directory, "missing.json"), policy)),
    ).toBe(
      [
        `Cannot read the network policy file ${join(directory, "missing.json")} (ENOENT).`,
        "hint: Pass a readable JSON file, or - to read stdin.",
      ].join("\n"),
    );
  });

  test("passes on a failure that is not a file system error", async () => {
    const bug = new TypeError("not a file system error");

    await expect(
      readJsonInput("policy.json", policy, async () => {
        throw bug;
      }),
    ).rejects.toBe(bug);
  });

  test("reports where JSON is invalid, without the content", async () => {
    const message = await failure(
      readJsonInput(
        "policy.json",
        policy,
        reader(`{\n  "token": "${SECRET}",\n}`),
      ),
    );

    expect(message).toMatch(
      /^The network policy in policy\.json is not valid JSON \((line \d+ column \d+|position \d+)\)\.\nhint: Use the policy shape\.$/,
    );
    expect(message).not.toContain(SECRET);
  });

  test("leaves the position out when the parser gives none", async () => {
    vi.spyOn(JSON, "parse").mockImplementation(() => {
      throw new SyntaxError(`Unexpected token in ${SECRET}`);
    });

    expect(
      await failure(readJsonInput("policy.json", policy, reader("{"))),
    ).toBe(
      [
        "The network policy in policy.json is not valid JSON.",
        "hint: Use the policy shape.",
      ].join("\n"),
    );
  });

  test("uses the verb that agrees with the subject", async () => {
    expect(
      await failure(
        readJsonInput(
          "-",
          { ...policy, subject: "credentials", verb: "are" },
          reader("not json"),
        ),
      ),
    ).toMatch(/^The credentials in stdin are not valid JSON/);
  });
});
