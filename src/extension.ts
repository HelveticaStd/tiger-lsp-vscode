import * as vscode from "vscode";
import { LanguageClient } from "vscode-languageclient/node";
import { findExecutable, serverArgs } from "./server";

/** Changes to these settings need a new server process. */
const SERVER_SETTINGS = ["serverPath", "tigerPath", "gamePath", "extraArgs", "checkOnSaveOnly"];

let client: LanguageClient | undefined;
let output: vscode.LogOutputChannel;
/** The latest start or stop. They run one at a time, so that there is never more than one server. */
let pending: Promise<void> = Promise.resolve();

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  output = vscode.window.createOutputChannel("Tiger", { log: true });
  context.subscriptions.push(
    output,
    vscode.commands.registerCommand("tiger.restart", restart),
    vscode.commands.registerCommand("tiger.showOutput", () => output.show()),
    vscode.workspace.onDidGrantWorkspaceTrust(restart),
    // The server only reads the workspace folders when it starts.
    vscode.workspace.onDidChangeWorkspaceFolders(restart),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (SERVER_SETTINGS.some((name) => event.affectsConfiguration(`tiger.${name}`))) {
        return restart();
      }
    }),
  );
  await restart();
}

export function deactivate(): Promise<void> {
  return enqueue(stop);
}

function restart(): Promise<void> {
  return enqueue(async () => {
    await stop();
    await start();
  });
}

function enqueue(action: () => Promise<void>): Promise<void> {
  pending = pending.then(action).catch((error) => output.error(error));
  return pending;
}

async function stop(): Promise<void> {
  const old = client;
  client = undefined;
  // This fails if the server has crashed or never started.
  await old?.dispose().catch((error) => output.warn(error));
}

async function start(): Promise<void> {
  if (!vscode.workspace.isTrusted) {
    output.info("The language server starts when the workspace is trusted.");
    return;
  }

  const config = vscode.workspace.getConfiguration("tiger");
  const path = expand(config.get("serverPath", "")) || "tiger-lsp";
  const command = findExecutable(path);
  if (!command) {
    // Not awaited, because the message stays open until the user reacts.
    void reportMissing(path);
    return;
  }

  const args = serverArgs({
    tigerPath: expand(config.get("tigerPath", "")),
    gamePath: expand(config.get("gamePath", "")),
    extraArgs: config.get<string[]>("extraArgs", []).map(expand),
    checkOnSaveOnly: config.get("checkOnSaveOnly", false),
  });
  output.info(`Starting ${[command, ...args].join(" ")}`);

  client = new LanguageClient(
    "tiger",
    "Tiger",
    // There is no `transport`, because the client would then add `--stdio` after the `--` in `args`.
    { command, args },
    {
      // Selected by path instead of language, because other extensions can claim the same files.
      // The server ignores files that are not part of a mod.
      documentSelector: [{ scheme: "file", pattern: "**/*.{txt,gui,yml}" }],
      outputChannel: output,
    },
  );
  // The client shows an error message itself if this fails.
  await client.start();
}

async function reportMissing(path: string): Promise<void> {
  const message = `Can't find the language server "${path}". Install tiger-lsp, or set its path.`;
  output.error(message);
  const settings = "Open Settings";
  const instructions = "Installation";
  const choice = await vscode.window.showErrorMessage(message, settings, instructions);
  if (choice === settings) {
    await vscode.commands.executeCommand("workbench.action.openSettings", "tiger.serverPath");
  } else if (choice === instructions) {
    const url = "https://github.com/HelveticaStd/tiger#editor-integration";
    await vscode.env.openExternal(vscode.Uri.parse(url));
  }
}

function expand(value: string): string {
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? "";
  return value
    .trim()
    .replace(/^~(?=$|[\\/])/, () => process.env.HOME ?? process.env.USERPROFILE ?? "~")
    .replaceAll("${workspaceFolder}", () => folder);
}
