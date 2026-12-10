# Project workflow

## Task intake
- Describe every task in 6 fields: goal, up to 3 files, contract, 1–3 checks, prohibitions, and failure condition.
- Keep the task text under 2,500 characters.

## Delegation
- Only Codex (`tools/bin/codex-role`) writes code, tests, configs, and documents.
- The lead reads, writes atom cards, handles Git delivery, and runs gates.
- Record proof as `RUNNER role=… rc=0`.

## Quality gates
- Do not merge without green tests and an independent `verifier` check with `PASSPORT: PASS`.

## Logs
- Store `main.log`, `clipboard.log`, and `ytdlp.log` in the application data folder.
- Each build writes `build-info.json`.
- The first log line shows the version, commit, and time as `Build:`.

## Release
- Build with `npm run refresh`.
- The output is `release/YTDownloader_Portable.exe`.
- A tag push publishes the release through `.github/workflows/release.yml`.

## Branches and merge
- Follow [docs/BRANCHES.md](BRANCHES.md).

## Stop conditions
- Do not deliver a task if a check was not run, the diff is larger than the task, or unrelated files changed.

## Evidence
- Record the command, return code, and key output for each step; without this evidence, the step remains open.

## Failure handling
- After 2 failed attempts of the same class, stop, record a hypothesis table, and change approach.
