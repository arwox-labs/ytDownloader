# Branches

## Main branch
- `main` is the only long-lived branch.
- It always matches what users build from.

## Task branches
- One task gets one short branch from `main`.
- Use `fix/opencode/<slug>`, `docs/opencode/<slug>`, or `feat/opencode/<slug>`.

## Workflow
- Code, tests, independent review, pull request, squash merge into `main`.
- Delete the branch immediately after the merge.

## Checks
- Do not merge a branch without verification.
- Unverified work stays on its branch and does not enter `main`.

## Already merged work
- If the branch content is already in `main` through another merge, delete the branch instead of merging it again.

## Releases
- Rule: releases are built only from `main`.
