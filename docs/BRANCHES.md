# GitHub workflow

## Branches
- `main` is the only long-lived branch and is protected.
- Create each working branch from `main`: `feat/opencode/<slug>`, `fix/opencode/<slug>`, `docs/opencode/<slug>`, `chore/opencode/<slug>`, `refactor/opencode/<slug>`, or `test/opencode/<slug>`.
- Do not commit directly to `main`.

## Commit and pull request prefixes
- Use Conventional Commits prefixes: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `build`, `ci`, and `revert`.
- Example: `fix(basket): stop the progress bar from jumping`.

## Labels and priority
- The repository has these labels: `bug`, `enhancement`, `documentation`, `question`, `duplicate`, `invalid`, `wontfix`, `help wanted`, `good first issue`, and `accessibility`.
- Use `priority:0` for a broken build or download, `priority:1` for broken main basket scenarios, `priority:2` for polish, and `priority:3` for ideas.
- Give each issue 1 type label and 1 priority label.

## When to merge
- Tests are green.
- An independent review gives PASS.
- The diff contains only work for the task.
- The diff contains no secrets.
- The branch was created from a fresh `main`.
- When all 5 checks pass, squash merge and delete the branch. Otherwise, keep the branch waiting; do not merge it into `main`.

## Merge method
- Use squash merge only.
- Do not use `--merge` or `--rebase`.
- Do not force push or rewrite history.

## Rollback
- Every point on `main` is a rollback point.
- Tag each release as `v<version>`.
- Roll back with `git revert <sha>` on a separate branch and open a pull request. Do not delete commits.

## Branch cleanup
- Delete a branch immediately after it is merged.
- Each week, check `git branch --merged main` and `gh api repos/arwox-labs/ytDownloader/branches`.
- Delete a branch whose contents are already in `main`; do not merge it again.

## Stop conditions
- Do not merge if a check fails, the diff is larger than the task, or unrelated files appear.

- [Project workflow](WORKFLOW.md)
