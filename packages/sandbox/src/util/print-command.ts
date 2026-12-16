import { chalkStderr } from "chalk";

export function printCommand(command: string, args: string[]) {
  const line = [command, ...args].join(" ");
  if (process.env.NO_COLOR) return `$ ${line}`;
  return chalkStderr.gray(chalkStderr.dim("$ ") + line);
}
