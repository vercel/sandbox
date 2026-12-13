import { chalkStderr } from "chalk";
import { describe, test, expect, vi } from "vitest";
import { formatBytes } from "../../src/util/output.ts";
import { printCommand } from "../../src/util/print-command.ts";

test("the command echo follows stderr color support and NO_COLOR", () => {
  const previousLevel = chalkStderr.level;
  try {
    vi.stubEnv("NO_COLOR", "");
    chalkStderr.level = 0;
    expect(printCommand("node", ["-v"])).toBe("$ node -v");
    chalkStderr.level = 1;
    expect(printCommand("node", ["-v"])).toContain("\u001b[");
    vi.stubEnv("NO_COLOR", "1");
    expect(printCommand("node", ["-v"])).toBe("$ node -v");
  } finally {
    chalkStderr.level = previousLevel;
    vi.unstubAllEnvs();
  }
});

describe("formatBytes", () => {
  test("labels 1024-based values with binary units", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(1024)).toBe("1 KiB");
    expect(formatBytes(1024 ** 2)).toBe("1 MiB");
    expect(formatBytes(1024 ** 3)).toBe("1 GiB");
    expect(formatBytes(1024 ** 4)).toBe("1 TiB");
  });

  test("matches the documented drive sizes", () => {
    // default drive size and the default quota ceiling from the Drives docs
    expect(formatBytes(1024 ** 4)).toBe("1 TiB");
    expect(formatBytes(16 * 1024 ** 4)).toBe("16 TiB");
    // 100 GiB, the example value in the CLI reference (107374182400 bytes)
    expect(formatBytes(107374182400)).toBe("100 GiB");
  });
});
