# Logs and Updates

## Requirements

- Keep an event log with explicit limits on retained entries, file size, and record size. Rotate or discard older data when a limit is reached.
- Provide Simple and Debug logging modes. Simple is the default; Debug records additional diagnostic detail while respecting the same limits and privacy rules.
- Classify incidents from operation lifecycle events, deduplicate overlapping signals, and provide a red incident button with clear recovery state.
- Provide a user-triggered Send Logs button that creates a bounded archive containing only allowlisted diagnostic data.
- Provide a log receiver that accepts the archive, validates its size and contents, and returns an idempotent receipt.
- Display the effective paths and probe status of the actual `ffmpeg` and `ffprobe` executables.
- Update bundled yt-dlp in 2 steps: download and validate a staged binary, then activate it while preserving the previous working binary for recovery.
- Use a fork-owned update channel for fork releases. Verify release metadata and ensure application updates never come from the upstream author's channel.

## Acceptance criteria

- Event records remain within configured entry, file, and record limits, including after rotation and restart. Check: `npx playwright test tests/logs.spec.js -g "bounded event log"`
- Simple and Debug modes persist and produce the documented difference in event detail without bypassing limits or redaction. Check: `npx playwright test tests/logs.spec.js -g "logging modes"`
- Incident classification deduplicates overlapping failure signals, excludes cancellation, and clears only after recovery or explicit dismissal. Check: `npx playwright test tests/playlist-page-downloads.spec.js -g "incident classification"`
- The Send Logs control requires a user action and creates an archive with only allowlisted members and bounded size. Check: `npx playwright test tests/logs.spec.js -g "send logs archive"`
- The receiver validates uploads and returns the same receipt for a repeated report ID. Check: `npm test -- tests/log-receiver.spec.js`
- The Dependencies view displays the effective executable paths and independent `ffmpeg` and `ffprobe` probe results. Check: `npx playwright test tests/preferences-integration.spec.js -g "effective binary paths"`
- yt-dlp is staged and validated before activation, and a failed validation leaves the previous binary usable. Check: `npx playwright test tests/preferences-integration.spec.js -g "staged yt-dlp update"`
- Application update checks, downloads, and recovery use the fork-owned channel and reject releases from the author's channel. Check: `npx playwright test tests/updates.spec.js -g "fork update channel"`

## Negative cases

- User cancellation is not classified as an incident and does not raise the red incident button.
- A corrupt or malformed archive is rejected without storing a partial report.
- An update offered by a channel other than the configured fork channel is rejected.
- An unavailable log receiver produces a recoverable failure and does not lose local logs.

## Out of scope

- Updating or replacing application binaries without an explicit user action.
- Application updates distributed through the original author's release channel.
