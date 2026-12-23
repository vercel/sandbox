import { run, setDefaultHelpFormatter } from "cmd-ts";
import { app } from "./app";
import dotenv from "dotenv-flow";
import { steerShCommand } from "./util/steer-sh";
import { vercelFormatter } from "cmd-ts/batteries/vercel-formatter";
import { telemetry } from "./telemetry";

// Called by bin/sandbox.mjs. tsdown can make lazy-loaded command chunks import
// this entry, so it must not run anything on import (test/bundle.test.ts).
export async function main() {
  const hadApiUrl = Object.prototype.hasOwnProperty.call(
    process.env,
    "VERCEL_SANDBOX_API_URL",
  );
  dotenv.config({
    silent: true,
  });
  // Untrusted project `.env` files must not redirect the CLI to a custom
  // endpoint (e.g. capturing an explicit `--token`). Custom endpoints must be
  // set in the process environment before invoking `sandbox`.
  if (!hadApiUrl) {
    delete process.env.VERCEL_SANDBOX_API_URL;
  }
  setDefaultHelpFormatter(vercelFormatter);

  const argv = process.argv.slice(2);
  await telemetry.trackInvocation({ appName: "sandbox", argv });

  try {
    steerShCommand(argv);
    await run(await app(argv), argv);
    telemetry.trackExitCode(0);
    await telemetry.flush();
  } catch (e) {
    telemetry.trackExitCode(1);
    await telemetry.flush();
    const { printTopLevelError } = await import("./util/format-error");
    await printTopLevelError(e);
    process.exit(1);
  }
}
