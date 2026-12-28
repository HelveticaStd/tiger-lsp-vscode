import { accessSync, constants, statSync } from "node:fs";
import { delimiter, join } from "node:path";

export interface ServerOptions {
  tigerPath: string;
  gamePath: string;
  extraArgs: string[];
  checkOnSaveOnly: boolean;
}

/** Return the command line of `tiger-lsp`. The options after `--` are for `vic3-tiger`. */
export function serverArgs(options: ServerOptions): string[] {
  const args: string[] = [];
  if (options.tigerPath) {
    args.push("--tiger", options.tigerPath);
  }
  if (options.checkOnSaveOnly) {
    args.push("--save-only");
  }
  const tigerArgs = options.gamePath ? ["--game", options.gamePath] : [];
  tigerArgs.push(...options.extraArgs);
  return tigerArgs.length > 0 ? [...args, "--", ...tigerArgs] : args;
}

/** Find a program by its path, or in `PATH` if it's only a name. */
export function findExecutable(program: string): string | undefined {
  const isPath = /[\\/]/.test(program);
  const directories = (process.env.PATH ?? "").split(delimiter).filter(Boolean);
  const candidates = isPath ? [program] : directories.map((directory) => join(directory, program));
  const suffixes = process.platform === "win32" ? ["", ".exe"] : [""];
  return candidates
    .flatMap((candidate) => suffixes.map((suffix) => candidate + suffix))
    .find(isExecutable);
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}
