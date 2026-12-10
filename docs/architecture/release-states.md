# Observable release states

For branch, merge, tag and rollback rules, see [docs/BRANCHES.md](../BRANCHES.md).

## dev: running from source

Run `npm pkg get scripts.start`: it returns `"electron ."`, as defined in `package.json:11`. Start the source application with `npm start`.

Test mode is separate: `main.js:256` enables it with `NODE_ENV=test`, `--is-test`, or `YTDOWNLOADER_TEST=true`. For example, `NODE_ENV=test npm start` runs the source application in test mode.

## packaged candidate

`isZipBuild()` requires `app.isPackaged` and `win32` before looking for `Uninstall YTDownloader.exe` (`main.js:2130`). This identifies a packaged Windows build without an uninstaller; a source check does not prove a candidate.

Run `gh workflow run smoke.yml` to request the packaged smoke workflow (`.github/workflows/smoke.yml:3-4`). Inspect its completed run with `gh run view <run-id> --log`. A candidate requires successful smoke runs of both the installed and portable builds: the installed report is printed at `.github/workflows/smoke.yml:44`, and the portable result is checked at `.github/workflows/smoke.yml:52`.

## prod: published release

Run `gh release view <tag> --json tagName,isDraft,isPrerelease,publishedAt,assets`. It must show the expected tag, `isDraft=false`, `isPrerelease=false`, a publication date and the expected asset, such as `YTDownloader_Portable.exe`. The publication command and asset names are defined in `.github/workflows/release.yml:36-39`.

A tag push publishes the release through `.github/workflows/release.yml:3-5`; verify the resulting release state with the command above.

## failure and release admission

- A failed install or portable smoke blocks delivery. The installed and portable smoke step is defined at `.github/workflows/smoke.yml:16`; inspect its outcome with `gh run view <run-id> --log`.
- The GitHub label `priority:0` marks a broken build or download (`docs/BRANCHES.md:14`). Run `gh issue list --label 'priority:0' --state open` to observe these failures.
- Record the critical work item as `P0` in the same todo list and preserve the roadmap. Follow the [todo interruption protocol](/root/workspaces/projects/docs/decisions/20261207-todo-interrupt.md) without copying it here.
