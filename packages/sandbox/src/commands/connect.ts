import { commandMetadata } from "../command-metadata";
import * as cmd from "cmd-ts";
import { exec, args as execArgs } from "./exec";
import { omit } from "../util/omit";
import { defaultShell } from "../interactive-shell/default-shell";

export const connect = cmd.command({
  ...commandMetadata.connect,
  args: omit(
    execArgs,
    "command",
    "args",
    "quiet",
    "interactive",
    "tty",
    "detached",
    "stdin",
    "timeout",
  ),
  async handler(args) {
    return exec.handler({
      ...defaultShell,
      quiet: false,
      interactive: true,
      detached: false,
      stdin: false,
      tty: true,
      timeout: undefined,
      ...args,
    });
  },
});
