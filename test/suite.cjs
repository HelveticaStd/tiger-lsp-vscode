const assert = require("node:assert/strict");
const { appendFileSync } = require("node:fs");
const vscode = require("vscode");

const run = (command, ...args) => vscode.commands.executeCommand(command, ...args);

const report = (line) => appendFileSync(process.env.TIGER_TEST_REPORT, `${line}\n`);

/** Wait until `get` returns something truthy. */
async function eventually(what, get) {
  const end = Date.now() + 60_000;
  while (Date.now() < end) {
    const value = await get();
    if (value) {
      report(`ok: ${what}`);
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.fail(`timed out: ${what}`);
}

exports.run = async function () {
  const [folder] = vscode.workspace.workspaceFolders;
  const file = (path) => vscode.Uri.joinPath(folder.uri, path);
  const document = await vscode.workspace.openTextDocument(file("events/tiger_test.txt"));
  const { uri } = document;
  await vscode.window.showTextDocument(document);
  assert.equal(document.languageId, "pdxscript");
  const at = (text) => document.positionAt(document.getText().indexOf(text) + 1);

  const hasUnknownEffect = () =>
    vscode.languages.getDiagnostics(uri).some((d) => d.message.includes("not_a_real_effect"));
  await eventually("diagnostics", hasUnknownEffect);

  await eventually("hover", async () => {
    const hovers = await run("vscode.executeHoverProvider", uri, at("tiger_test.1.t"));
    return hovers.some((h) => h.contents.some((c) => c.value.includes("Tiger test")));
  });

  await eventually("definition", async () => {
    const found = await run("vscode.executeDefinitionProvider", uri, at("tiger_test.1.t"));
    return found.some((d) => (d.uri ?? d.targetUri).path.endsWith("tiger_test_l_english.yml"));
  });

  await eventually("completion", async () => {
    const found = await run("vscode.executeCompletionItemProvider", uri, at("dd_treasury"));
    return found.items.some((item) => (item.label.label ?? item.label) === "add_treasury");
  });

  await eventually("inlay hints", async () => {
    const all = new vscode.Range(0, 0, document.lineCount, 0);
    return (await run("vscode.executeInlayHintProvider", uri, all)).length > 0;
  });

  await eventually("semantic tokens", async () => {
    const tokens = await run("vscode.provideDocumentSemanticTokens", uri);
    return tokens?.data.length > 0;
  });

  const localization = file("localization/english/tiger_test_l_english.yml");
  const { languageId } = await vscode.workspace.openTextDocument(localization);
  assert.equal(languageId, "pdxlocalization");

  await run("tiger.restart");
  await eventually("diagnostics after a restart", hasUnknownEffect);

  const edit = new vscode.WorkspaceEdit();
  const start = document.positionAt(document.getText().indexOf("not_a_real_effect"));
  edit.delete(uri, document.lineAt(start.line).rangeIncludingLineBreak);
  await vscode.workspace.applyEdit(edit);
  await eventually("diagnostics follow unsaved changes", () => !hasUnknownEffect());

  const config = vscode.workspace.getConfiguration("tiger");
  await config.update("extraArgs", ["--show-vanilla"], vscode.ConfigurationTarget.Global);
  await run("tiger.restart");
  await eventually("hover with extra arguments", async () => {
    const hovers = await run("vscode.executeHoverProvider", uri, at("tiger_test.1.t"));
    return hovers.length > 0;
  });
  report("done");
};
