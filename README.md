# Tiger for Victoria 3

A VS Code extension for [`tiger-lsp`](https://github.com/HelveticaStd/tiger), the language server for Victoria 3 mods.

- Reports from `vic3-tiger` as diagnostics, while typing or on save
- Quick fix that adds a [`#tiger-inject`](https://github.com/HelveticaStd/tiger/blob/main/annotations.md#injected-modifier-values) comment with the current totals of injected modifiers
- Completion, hover and go-to-definition for triggers, effects, items, variables and localization keys
- Completion, hover and highlighting for datafunction expressions such as `[GetPlayer.GetName]` in gui and localization files
- Inlay hints with the scope types of script blocks
- Syntax highlighting for script and localization, refined by the server's semantic tokens

## Installation

Build the server in a checkout of [tiger](https://github.com/HelveticaStd/tiger):

```sh
cargo build --release -p vic3-tiger -p tiger-lsp
```

Put `tiger-lsp` and `vic3-tiger` from `target/release` in your `PATH`, or set `tiger.serverPath` to the path of `tiger-lsp`. With Nix, `nix profile install github:HelveticaStd/tiger` installs both.

Then download the `.vsix` from the [latest release](https://github.com/HelveticaStd/tiger-lsp-vscode/releases/latest) and install it:

```sh
code --install-extension tiger-lsp-*.vsix
```

To build the `.vsix` yourself, run `npm install` and `npm run package`.

### Nix

The flake provides the extension as `packages.<system>.default`. For example, with Home Manager and this flake as the input `tiger-lsp-vscode`:

```nix
programs.vscode.profiles.default.extensions = [
  inputs.tiger-lsp-vscode.packages.${pkgs.stdenv.hostPlatform.system}.default
];
```

## Usage

Open a mod, or a folder that contains mods up to three levels down. A mod is a directory with a `.metadata/metadata.json`.

## Settings

| Setting | Description |
| --- | --- |
| `tiger.serverPath` | The `tiger-lsp` executable. Default: `tiger-lsp` in `PATH` |
| `tiger.tigerPath` | The `vic3-tiger` executable. Default: next to `tiger-lsp`, then in `PATH` |
| `tiger.gamePath` | The main directory of Victoria 3. Default: found through Steam |
| `tiger.extraArgs` | More options for `vic3-tiger` |
| `tiger.checkOnSaveOnly` | Check on save, and not while typing |
| `tiger.trace.server` | Log the communication with the server |

The commands `Tiger: Restart Language Server` and `Tiger: Show Output` are in the command palette.

If another Paradox extension claims the same files, choose the language with `files.associations`:

```json
"files.associations": {
  "**/{common,events}/**/*.txt": "pdxscript",
  "*_l_*.yml": "pdxlocalization"
}
```

## Development

Press F5 in VS Code to run the extension. `npm test` runs the integration test in a downloaded VS Code. It needs `tiger-lsp` and `vic3-tiger` in `PATH`, and Victoria 3 installed.

To test with an installed editor, set `VSCODE_EXECUTABLE` to its Electron program.

Run `just release` to release the next `YY.M.PATCH` version. It pushes a tag, and a GitHub workflow builds the extension and publishes the release.
