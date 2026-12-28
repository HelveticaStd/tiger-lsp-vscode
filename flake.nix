{
  description = "VS Code extension for tiger-lsp, the language server for Victoria 3 mods";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      inherit (nixpkgs) lib;
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
      forAllSystems = f: lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});

      manifest = lib.importJSON ./package.json;
      extensionId = "${manifest.publisher}.${manifest.name}";

      mkExtension =
        pkgs:
        pkgs.buildNpmPackage {
          pname = "vscode-extension-${manifest.name}";
          inherit (manifest) version;

          src = lib.fileset.toSource {
            root = ./.;
            fileset = lib.fileset.unions [
              ./LICENSE
              ./README.md
              ./languages
              ./package-lock.json
              ./package.json
              ./src
              ./syntaxes
              ./tsconfig.json
            ];
          };

          npmDeps = pkgs.importNpmLock { npmRoot = ./.; };
          npmConfigHook = pkgs.importNpmLock.npmConfigHook;
          # The install scripts are for vsce, which isn't used here.
          npmRebuildFlags = [ "--ignore-scripts" ];
          npmBuildScript = "vscode:prepublish";

          installPhase = ''
            runHook preInstall
            target="$out/share/vscode/extensions/${extensionId}"
            mkdir -p "$target"
            cp -r package.json README.md LICENSE dist languages syntaxes "$target"
            runHook postInstall
          '';

          # Nixpkgs and Home Manager read these to register the extension.
          passthru = {
            vscodeExtPublisher = manifest.publisher;
            vscodeExtName = manifest.name;
            vscodeExtUniqueId = extensionId;
          };

          meta = {
            inherit (manifest) description;
            homepage = manifest.repository.url;
            license = lib.licenses.gpl3Plus;
          };
        };
    in
    {
      packages = forAllSystems (pkgs: rec {
        tiger-lsp-vscode = mkExtension pkgs;
        default = tiger-lsp-vscode;
      });

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.just
            pkgs.nodejs
            pkgs.nushell
          ];
        };
      });

      formatter = forAllSystems (pkgs: pkgs.nixfmt);
    };
}
