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

/** Return the type of the semantic token at `position`. */
async function tokenType(uri, position) {
  const legend = await run("vscode.provideDocumentSemanticTokensLegend", uri);
  const { data } = (await run("vscode.provideDocumentSemanticTokens", uri)) ?? { data: [] };
  let line = 0;
  let start = 0;
  for (let i = 0; i < data.length; i += 5) {
    start = data[i] > 0 ? data[i + 1] : start + data[i + 1];
    line += data[i];
    if (line === position.line && start === position.character) {
      return legend.tokenTypes[data[i + 3]];
    }
  }
}

/** Test the datafunction expression `[GetPlayer.GetName]` in a file. */
async function testExpression(uri, languageId) {
  const document = await vscode.workspace.openTextDocument(uri);
  const editor = await vscode.window.showTextDocument(document);
  assert.equal(document.languageId, languageId);
  const name = document.positionAt(document.getText().indexOf("GetName"));

  await eventually(`hover in ${languageId}`, async () => {
    const hovers = await run("vscode.executeHoverProvider", uri, name.translate(0, 1));
    return hovers.some((h) => h.contents.some((c) => c.value.includes("Country.GetName: CString")));
  });
  await eventually(`completion in ${languageId}`, async () => {
    const at = name.translate(0, 4);
    const found = await run("vscode.executeCompletionItemProvider", uri, at);
    return found.items.some((item) => (item.label.label ?? item.label) === "GetPlayer.GetName");
  });
  await eventually(`semantic tokens in ${languageId}`, async () => {
    return (await tokenType(uri, name)) === "function";
  });
  const settings = vscode.workspace.getConfiguration("editor", document);
  assert.equal(settings.get("semanticHighlighting.enabled"), true);

  // Suggestions also have to appear for a letter that is not a trigger character.
  const end = name.translate(0, "GetName".length);
  editor.selection = new vscode.Selection(name, end);
  await run("type", { text: "GetCapi" });
  await run("hideSuggestWidget");
  await run("type", { text: "t" });
  await eventually(`suggestions while typing in ${languageId}`, async () => {
    await run("acceptSelectedSuggestion");
    return document.getText().includes("[GetPlayer.GetCapital]");
  });
}

/** Apply the quick fix for a modifier without a sum annotation. */
async function testQuickFix(uri) {
  const document = await vscode.workspace.openTextDocument(uri);
  await vscode.window.showTextDocument(document);
  const findProblem = () =>
    vscode.languages.getDiagnostics(uri).find((d) => d.message.includes("missing sum annotation"));
  const { range } = await eventually("diagnostics for an injection", findProblem);
  const action = await eventually("quick fix", async () => {
    const kind = vscode.CodeActionKind.QuickFix.value;
    const actions = await run("vscode.executeCodeActionProvider", uri, range, kind);
    return actions.find((a) => a.title.includes("#tiger-inject"));
  });
  assert.ok(await vscode.workspace.applyEdit(action.edit));
  assert.match(
    document.getText(),
    /\n\t#tiger-inject\(country_authority_add = [\d.]+\)\r?\n\tmodifier = \{/,
  );
  await eventually("the quick fix solves the problem", () => !findProblem());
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
  await testExpression(localization, "pdxlocalization");
  await testExpression(file("gui/tiger_test.gui"), "pdxscript");
  await testQuickFix(file("common/laws/tiger_test.txt"));
  await vscode.window.showTextDocument(document);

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
