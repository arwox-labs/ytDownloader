# Release policy

## Release cadence

Publish one release per wave, not one release per fix. Fixes accumulate on `main` and ship with the next wave tag.

## Versioning

A tag `vX.Y.Z` must equal the app's `package.json` version `X.Y.Z`. Increment the patch version for fixes and the minor version for features.

## Rollback retention

Keep the latest release plus 1 previous release for rollback. The workflow uses `--keep 2` for that reason; do not reduce it to 1.

## Publishing branch

Never publish from a branch other than `main`.

## In-app update check

The in-app check reads the latest release. A missing version bump hides updates from users.
