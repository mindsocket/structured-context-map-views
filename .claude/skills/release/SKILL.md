---
name: release
description: Cut an npm release of structured-context-map-views and sctx-map-views. Use when the user asks to cut a release, publish a new version, or run /release <major|minor|patch>.
---

## Task

Cut a **$ARGUMENTS** release (major, minor, or patch) of the library in `packages/map-views` and the plugin in `packages/sctx-map-views`, which always share one version. The navigator app is private and isn't released. Releases run in GitHub Actions (`.github/workflows/release.yml`), which runs CI checks, bumps both packages (and freezes `schemas/generated/<version>/` if the definition format changed), pushes the commit and tag to `main` atomically, publishes both packages to npm with provenance, and creates the GitHub release.

1. Check whether local `main` has unpushed commits or uncommitted changes that should land first (`git status -sb`). If anything looks intended for this release, stop and check with the user.

2. Trigger the Release workflow on `main`:
   ```
   gh workflow run release.yml --ref main -f bump=$ARGUMENTS
   ```

3. Watch the workflow run to completion:
   ```
   sleep 5
   id=$(gh run list --workflow release.yml --branch main --event workflow_dispatch --limit 1 --json databaseId --jq '.[0].databaseId')
   gh run watch "$id" --exit-status
   ```
   If it fails, show the user `gh run view "$id" --log-failed`. For a transient failure after the tag is pushed, offer `gh run rerun "$id" --failed`. If the code needs a fix, fix it on `main` and cut a new patch release; never move or reuse a tag.

4. Fetch the new tag and wait for npm to serve both packages (polling for up to 5 minutes):
   ```
   git fetch origin main --tags
   v=$(git describe --tags --abbrev=0 origin/main | sed 's/^v//')
   for i in $(seq 20); do [ "$(npm view structured-context-map-views@$v version 2>/dev/null)" = "$v" ] && [ "$(npm view sctx-map-views@$v version 2>/dev/null)" = "$v" ] && break; sleep 15; done
   npm view structured-context-map-views dist-tags
   npm view sctx-map-views dist-tags
   ```
   If `latest` is not the new version after 5 minutes, stop and tell the user.

5. Schema freeze: check whether `schemas/generated/$v/` exists on `origin/main` (`git ls-tree --name-only origin/main schemas/generated/ | grep -qx "schemas/generated/$v"`). If it does, say its URLs are now frozen. If not, say the format didn't change.
