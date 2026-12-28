// Runs suite.cjs inside VS Code, with the real tiger-lsp from PATH.
// Set VSCODE_EXECUTABLE to use an installed editor instead of downloading one. It has to be the
// Electron program, because the command line launcher exits before the tests are done.
import { runTests } from "@vscode/test-electron";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const profile = mkdtempSync(join(tmpdir(), "tiger-"));
const report = join(profile, "report.txt");
try {
  await runTests({
    vscodeExecutablePath: process.env.VSCODE_EXECUTABLE,
    extensionDevelopmentPath: here(".."),
    extensionTestsPath: here("suite.cjs"),
    extensionTestsEnv: { TIGER_TEST_REPORT: report },
    launchArgs: [
      here("fixture"),
      "--disable-workspace-trust",
      `--user-data-dir=${join(profile, "data")}`,
      `--extensions-dir=${join(profile, "extensions")}`,
    ],
  });
  if (!existsSync(report) || !readFileSync(report, "utf8").endsWith("done\n")) {
    throw new Error("The editor exited before the tests were done");
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  if (existsSync(report)) console.log(readFileSync(report, "utf8"));
  rmSync(profile, { recursive: true, force: true });
}
