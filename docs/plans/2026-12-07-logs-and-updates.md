**План готов. Файл не создан, атом не прошёл приёмку.** Исходный `git status --porcelain` пуст. Единственный разрешённый файл находится в `/root/workspaces/projects/ytDownloader`, за пределами доступного для записи каталога этой сессии. Ниже — английский текст плана для лида. Варианты и основания для выбора подготовлены к решению designer.

## Facts

| Area | Evidence from the checkout |
|---|---|
| Logs UI | The Logs view already groups **Report Issue on GitHub**, **Copy Logs**, and **Clear Logs**. The requested button belongs beside `reportIssueBtn`. `html/index.html:1876`, `html/index.html:1881`, `html/index.html:1885` |
| Diagnostic sources | The main process retains 100 entries in memory and exposes them over IPC. The playlist writer appends up to 2,000 characters of stderr per failed exit to `ytdlp.log`. That append has no total file-size limit. The file sits beside `cookies.txt`. `main.js:104`, `main.js:806`, `main.js:1015`, `src/playlist.js:1505` |
| Privacy | `download_history.json` contains titles, URLs, filenames, local paths and thumbnails. A recursive archive of `userData` would collect substantially more than diagnostics. `src/history.js:12`, `src/history.js:55` |
| Failure signals | The main process receives `render-process-gone` with a reason. Playlist handling distinguishes success, cancellation and a failed exit. It already displays an error on the failed-exit path. `main.js:306`, `src/playlist.js:1488`, `src/playlist.js:1492` |
| App release ownership | The checkout’s `origin` is `arwox-labs/ytDownloader`. The manifest names `aandrew-me/ytDownloader`, and the manual fallback opens that upstream repository. Release write access and signing credentials were not verified. `package.json:33`, `main.js:1242` |
| Tool updates | The app depends on `electron-updater` and `yt-dlp-wrap-plus`. The preload exposes `downloadFromGithub`. Changing the yt-dlp channel already invokes that method with a target path and channel. `package.json:3`, `preload.js:206`, `src/preferences.js:1469` |
| Dependency paths | The Dependencies tab builds its own bundled FFmpeg path. The playlist consumes `window.AppBinaries.ffmpegPath`. The UI can display “Bundled” after a failed probe or when an executable is missing. `src/preferences.js:1398`, `src/preferences.js:1417`, `src/preferences.js:1431`, `src/playlist.js:211` |

## 1. Send Logs and archive delivery

**Starting point.** The UI has a report button, and the diagnostic file shares a directory with cookies. Select archive members explicitly. A directory-level exclusion list would be especially fragile here. `html/index.html:1877`, `src/playlist.js:1507`, `main.js:1015`

| Option | Benefit | Cost and failure mode |
|---|---|---|
| A. `POST https://<host>/upload` through Nginx Proxy Manager | A stable hostname on port 443 lets the receiver move without a client release. The service controls authentication, maximum body size and duplicate handling. | DNS, certificate renewal, NPM and the receiver must work. A lower NPM body limit can produce `413` before the receiver sees the request. A client proxy can require authentication or block the hostname. |
| B. Direct IP and port | Removes the reverse proxy and simplifies an internal smoke test. | A changed IP reaches every client. A nonstandard port can be blocked. TLS needs a certificate valid for the addressed IP. A successful test on the server network gives little evidence about a client proxy. |
| C. GitHub repository | Provides durable storage and an audit trail. | Private uploads need an authenticated user or a broker. A shared write token in the desktop app is recoverable. Repository retention, API limits and permissions complicate deletion and retries. |
| D. Cloud object storage with short-lived upload URLs | Handles bounded uploads without giving clients permanent storage credentials. | Adds a signing service and a storage endpoint. A URL can expire during retry, and a corporate proxy must allow the storage hostname as well. |

**Candidate for designer.** Prefer A if the team operates DNS, TLS renewal and the receiver, and a real proxy test passes. Use D if independent storage scaling justifies the extra endpoint. Count the actual dependencies in each case.

On an explicit click, generate a ZIP containing only `manifest.json` and sanitized `events.jsonl`. Include app/tool versions, platform, mode, timestamps, component, operation and normalized error codes. Exclude history, cookies, settings dumps, raw stderr, command lines, URLs, headers, tokens, proxy credentials and absolute paths. Read legacy `ytdlp.log` through a bounded parser that emits recognized fields and discards unknown text. Test the **decompressed** archive with credential and path canaries.

Use a short-lived upload grant, a random report ID and an idempotent receipt. Set a proposed compressed limit of 1 MiB at client, NPM and receiver. Retry timeouts, `429` and transient `5xx` at most 2 times with backoff and the same ID. Stop on certificate errors, `401`, `403` or `413`. A lost response after server acceptance must yield the existing receipt. Use the Electron session’s proxy configuration and test authenticated proxy access.

## 2. Simple and debug logging

**Starting point.** The 100-entry memory limit and the 2,000-character stderr slice bound different things. Neither bounds total persistent bytes. `main.js:104`, `src/playlist.js:1509`

| Option | Benefit | Cost and failure mode |
|---|---|---|
| A. Memory ring only | Small footprint and easy eviction. | An app crash destroys the evidence needed on restart. A single oversized event can still consume excessive memory. |
| B. Bounded structured files under `userData` | Survives restart and gives the archive builder a predictable input. | Concurrent writers or rotation after append can exceed the limit. Disk-full errors must leave downloads operational. |
| C. Append raw logs and trim at export | Minimal changes to the existing writer. | The client can exhaust disk space and retain sensitive data long before export. |

**Candidate for designer.** Prefer B with a single main-process writer. As initial limits, allow 2 segments, each capped at 256 KiB and 1,000 physical lines, with a 2 KiB maximum encoded record including its newline. Rotate **before** either threshold would be crossed. Serialize writes, evict the oldest segment first, and check existing segment sizes at startup. Retire the existing raw append path in the same change.

Default to **Simple**. Add a **Simple / Debug** control in Logs. Simple records lifecycle, versions and normalized failures. Debug adds phase transitions, elapsed time, retries and tool selection. Apply the same field allowlist before persistence in both modes. Keep the current mode visible and allow immediate return to Simple. Verify both limits with multibyte input, embedded newlines, concurrent events and restart after rotation.

## 3. Silent error detection

**Starting point.** `render-process-gone`, process `error`, process `close` and a subsequent `ytdlp.log` record can describe overlapping events. Playlist cancellation already has a distinct branch. `main.js:306`, `src/playlist.js:1488`, `src/playlist.js:1497`, `src/playlist.js:1505`

| Option | Benefit | Cost and failure mode |
|---|---|---|
| A. Match stderr text | Easy to add and can identify the failing tool. | Progress, warnings and localized messages produce false alarms. An abrupt crash can leave no text. |
| B. Classify lifecycle events and use logs for recovery | Identifies a failed operation even if stderr is empty. Can suppress duplicate signals. | Requires operation IDs, cancellation state and a recovery cursor. FFmpeg attribution can be unknown when yt-dlp owns the child. |
| C. Poll `ytdlp.log` | Can recover a prior playlist failure after restart. | Misses renderer crashes and failures outside that writer. A stale record can repeatedly turn the button red. |

**Candidate for designer.** Prefer B. Set the button red after 1 abnormal renderer termination, spawn failure or nonzero tool exit, excluding a known cancellation or normal shutdown. Use recognized fatal stderr only as corroboration while an exit outcome is pending. Attribute a nested FFmpeg failure only when evidence identifies it. Read new log records from a saved cursor after restart. Deduplicate by operation ID across error, close and log recovery. Coalesce UI updates within 500 ms and keep the state in the main process so a recreated renderer can restore it.

The detector adds no dialog, toast or automatic upload. Give the red button an accessible status label. Clear only incidents acknowledged by a successful upload or explicit dismissal. Test that a newer failure remains visible if an older upload finishes afterward. Existing download-error presentation is a separate behavior at `src/playlist.js:1502`.

## 4. Application, yt-dlp and FFmpeg updates

**Starting point.** Stable maps to `latest`, beta to `beta`, and downgrade is enabled. The yt-dlp channel selector defaults to nightly when no preference is present. Its existing downloader writes to the selected target. `main.js:36`, `main.js:793`, `src/preferences.js:1242`, `src/preferences.js:1475`

| Option | Benefit | Cost and failure mode |
|---|---|---|
| A. Ship all tool updates with app releases | Produces a reproducible tool set and a single rollback unit. | A site change can leave yt-dlp broken until the next app release. |
| B. Separate app and bundled yt-dlp cadence, ship FFmpeg/ffprobe as a pair | Lets yt-dlp recover quickly while keeping the media tools on a tested combination. | An interrupted replacement or an incompatible yt-dlp build can break downloads unless activation is staged. |
| C. Independently auto-update every executable | Shortest path to each upstream version. | More trust sources, more proxy failures and greater risk of a mismatched FFmpeg/ffprobe pair. Updating a system binary can conflict with its package manager. |

**Candidate for designer.** Prefer B. Use fork-owned stable releases by default and beta by opt-in. Disable ordinary downgrade and reserve rollback for a verified prior build. For an app-managed yt-dlp, reuse `downloadFromGithub` for retrieval. Add scheduling, source verification, staging, a version probe, idle-time activation and rollback around it. The cited wrapper call proves retrieval, not those safeguards. Preserve explicit channel choices. Keep system-managed tools under the system package manager. Update bundled FFmpeg and ffprobe together in tested app releases.

## 5. Executable paths in Dependencies

**Starting point.** Bundled mode starts from `__dirname/../ffmpeg/bin` in one branch. If a portable build runs from an extracted directory, that calculation can legitimately yield a temporary path. The source establishes the calculation. A packaged Windows run is needed to verify the extraction location on the affected machine. System mode resolves FFmpeg and ffprobe separately, but the UI only exposes an FFmpeg path field. `src/preferences.js:1362`, `src/preferences.js:1380`, `src/preferences.js:1398`, `html/index.html:1816`

| Option | Benefit | Cost and failure mode |
|---|---|---|
| A. Display a stable-looking path beside the portable launcher | Easy to recognize. | Can point to a nonexistent directory while the process executes an extracted binary. |
| B. Display the resolved execution paths and verify each tool | Explains what the running app actually uses, including temporary extraction and separate system directories. | Requires the UI and launcher to use the same resolution result. Cached results can become stale after source changes. |
| C. Copy bundled binaries to a persistent directory | Gives the tools a stable on-disk location. | Adds extraction, permissions, versioning and cleanup responsibilities merely to change a label. A stale copy can shadow an upgrade. |

**Candidate for designer.** Prefer B. Show the effective `ffmpeg/bin` directory for a bundled pair and the full executable path for each tool. If the tools resolve to different directories, show both. Label temporary portable extraction explicitly when confirmed. Check each file independently and run a bounded `-version` probe by executable path with an argument array. Distinguish missing, present-but-unusable and ready. Refresh after a source change. Verify with a path containing spaces, a missing ffprobe and a packaged portable launch.

## 6. Fork-owned portable release channel

**Starting point.** Windows targets include NSIS, MSI, ZIP and portable. The portable artifact has its own name. The current update check is gated on packaged `app-update.yml`, and the manual fallback points upstream. The existing `quitAndInstall` call does not demonstrate portable launcher replacement. `package.json:126`, `package.json:136`, `main.js:850`, `main.js:1223`, `main.js:1242`

| Option | Benefit | Cost and failure mode |
|---|---|---|
| A. Use the installed-app updater for every Windows target | Reuses existing update UI. | An installer artifact can be selected for a portable user. A packaged app is insufficient evidence that self-replacement works. |
| B. Fork-owned feed with a tested portable replacement path | Preserves portable operation and allows unattended release delivery. | Requires authenticated metadata, a helper outside the running executable, Windows file-lock handling and recovery across restart. |
| C. Open the fork release page for manual download | Works as a recovery route when automatic activation is unavailable. | Requires user action and cannot satisfy unattended replacement as the primary route. |

**Candidate for designer.** Prefer B for portable builds once the following sequence passes on Windows. Retain the installed-app updater for its supported targets and C as recovery.

1. An authorized release process creates a protected version tag in `arwox-labs/ytDownloader`. The server validates tag, commit and package version, then builds from that tag. The owner runs no commands.
2. Build and sign the portable executable. Generate `latest.yml` with an unambiguous portable asset identity, architecture, version, byte size and SHA-512. Authenticate the metadata with a pinned verification key. A hash distributed beside a modified executable cannot establish publisher identity by itself.
3. Upload the executable, manifest and signature to a draft fork release. Verify the uploaded bytes and publish only when the set is complete. Keep signing and release credentials on the build service.
4. The portable client checks the fork feed, verifies metadata and publisher, rejects incompatible architecture and ordinary downgrades, then stages the verified download on the launcher’s volume. Identify the original launcher independently of the temporary extraction path.
5. After active downloads finish, a helper waits for process exit, retains the previous executable, replaces the launcher, and restarts it with the original working directory. Delete the backup only after the new app confirms healthy startup.
6. On bad metadata, bad signature, insufficient space, read-only media or a locked file, preserve the current executable. On failed first launch, restore the previous version and suppress repeated attempts at the failed version. Test interruption before replacement and after replacement but before confirmation. Every check, download and fallback targets the fork. The author’s release feed must never supply an application update.

## Recommendation

Review the decisions in dependency order. Set the privacy schema and byte budget before approving upload transport. Agree on incident identity before implementing the red button. Establish the effective executable paths before automating binary replacement. Verify the fork’s generated release metadata and the original portable launcher path before enabling unattended updates. The open evidence gates are a real client proxy, a packaged Windows path trace, fork publication authority and a signed rollback rehearsal.

## Roadmap

The files below are proposed work surfaces for later atoms. Commands are acceptance commands for those atoms. Existing test filenames were verified in the checkout. The named scenarios must be added to the relevant suites before a passing run can establish the behavior.

| ID | Work and dependency | Files, maximum 3 | Verification command and required observation |
|---|---|---|---|
| L1 | Establish the sanitized event schema, single writer, rotation and legacy-log handling. | `main.js`, `src/playlist.js`, `tests/logs.spec.js` | `npm test -- tests/logs.spec.js` — force multibyte overflow, concurrency and restart. Assert both ceilings and absence of canaries on disk. |
| L2 | Expose Simple/Debug and verify that changing the mode changes event detail. Depends on L1. | `html/index.html`, `src/logs.js`, `tests/logs.spec.js` | `npm test -- tests/logs.spec.js` — switch modes through the UI, reopen Logs and compare event fields and redaction. |
| L3 | Add the incident classifier, deduplication and recovery state. Depends on L1. | `main.js`, `src/playlist.js`, `tests/playlist-page-downloads.spec.js` | `npm test -- tests/playlist-page-downloads.spec.js` — inject success, cancellation, warning, crash and duplicate close/log signals. Assert incident count and recovery state. |
| L4 | Bind the send button and accessible incident indicator. Depends on L2 and L3. | `html/index.html`, `src/logs.js`, `tests/logs.spec.js` | `npm test -- tests/logs.spec.js` — assert adjacency, red state after renderer recovery, no detector dialog, and no submission before a click. |
| L5 | Package the allowlisted archive and submit it to a provisioned test receiver. Depends on L1 and L4. | `main.js`, `preload.js`, `tests/logs.spec.js` | `npm test -- tests/logs.spec.js` — decompress and inspect members, exercise proxy authentication, `413`, and a lost receipt. Verify 1 stored report after retry. Repeat through staging NPM before rollout. |
| L6 | Display effective directories, executable paths and independent probe results. | `src/preferences.js`, `html/index.html`, `tests/preferences-integration.spec.js` | `npm test -- tests/preferences-integration.spec.js` — cover bundled, system, paths with spaces and missing ffprobe. Compare the packaged Windows display with the launched executables. |
| L7 | Stage bundled yt-dlp updates and validate rollback. Depends on L6. | `src/preferences.js`, `preload.js`, `tests/preferences-integration.spec.js` | `npm test -- tests/preferences-integration.spec.js` — interrupt retrieval, fail the version probe and retry. Verify the previous binary still runs and system mode receives no writes. |
| L8 | Build a signed fork release and qualify portable replacement. Depends on L6 and confirmed signing and publishing authority. | `.github/workflows/main.yml`, `scripts/build-portable.js`, `main.js` | `npm run portable` — on a disposable Windows runner, launch version N and publish signed N+1 to the fork staging feed. Require a same-path restart on N+1, recovery to N after an injected startup failure, and a trace containing zero upstream app-update requests. Inspect the generated feed configuration because `package.json:33` currently names upstream. |

## Acceptance evidence

Run from `/root/workspaces/projects/ytDownloader` after the document is written.

| Criterion | Check | Pass condition |
|---|---|---|
| English structure | `grep -c '^## ' docs/plans/2026-12-07-logs-and-updates.md` | At least 10 headings. Facts, the 6 topics, Recommendation, Roadmap and Acceptance evidence are present. |
| Roadmap completeness | `grep '^| L' docs/plans/2026-12-07-logs-and-updates.md` | Exactly L1–L8 in order, each with at most 3 files, a command and an observable outcome. This also satisfies the requested count of at least 8. |
| Evidence and reasoning | Review each topic against its cited `path:line` and the option tables. | Each topic identifies current behavior, alternatives, benefit, cost, failure mode and reason for the candidate choice. Packaged behavior and service access are explicitly marked where unverified. |
| File boundary | `git status --porcelain --untracked-files=all` | Exactly `?? docs/plans/2026-12-07-logs-and-updates.md`. No installation, code change or Git delivery is part of this atom. |

**Дальнейшие шаги**

- Лиду нужен сеанс с правом записи в `ytDownloader`, чтобы сохранить план по разрешённому пути и выполнить 3 файловые проверки. Выбор или техническое действие владельца не требуется.
