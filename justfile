set shell := ["nu", "-c"]

# List the recipes
default:
    @just --list

# Release a new version: bump, commit, tag and push (VERSION defaults to the next YY.M.PATCH)
release version="":
    #!/usr/bin/env nu
    jj git fetch
    if (jj log --no-graph -r @ -T empty) != "true" {
        error make --unspanned { msg: "the working copy has changes, commit them first" }
    }
    if (jj log --no-graph -r "main & ::@" -T commit_id | is-empty) {
        error make --unspanned { msg: "the working copy is not on top of main" }
    }

    let old = open package.json | get version
    let new = if "{{version}}" != "" { "{{version}}" } else {
        let month = date now | format date "%y.%-m"
        let patch = if ($old | str starts-with $"($month).") { ($old | split row "." | last | into int) + 1 } else { 0 }
        $"($month).($patch)"
    }
    if $new !~ '^\d+\.\d+\.\d+$' {
        error make --unspanned { msg: $"($new) is not a MAJOR.MINOR.PATCH version" }
    }
    let tag = $"v($new)"
    if $tag in (jj tag list -T 'name ++ "\n"' | lines) {
        error make --unspanned { msg: $"($tag) already exists" }
    }

    npm ci
    npm run check

    print $"Releasing ($old) -> ($new) with these unpushed commits:"
    jj log --no-pager -r "main@origin..@-"
    if (input $"Push ($tag) to GitHub? [y/N] ") != "y" { exit 1 }

    npm version --no-git-tag-version $new
    jj commit -m $"($new) release"
    jj bookmark set main -r @-
    jj tag set $tag -r @-
    jj git push --bookmark main --tag $tag
