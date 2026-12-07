# Testing rules

## Local runs
An agent runs at most one spec file or one `-g` selector per local run. `npm test` (the full suite) is forbidden locally.

## CI runs
The full suite runs only in GitHub Actions on a pull request, never as an agent command.

## One feature one spec
Extend the existing spec for a feature. A new spec file is allowed only when the registry has no spec for that feature.

## Duplicate definition
A new spec whose test titles overlap an existing spec by 2 or more titles, or which restates the same behaviour with different words, is a duplicate and is rejected by `scripts/test-guard.js`.

## Registry updates
Adding a spec means adding its registry entry in the same PR.

## Budget
Run 1 regression test per fix and 1 full CI run per pull request. A second identical local run is a defect.
