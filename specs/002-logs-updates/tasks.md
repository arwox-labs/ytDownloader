# Wave 2 Roadmap

| id | goal | files (≤3) | check command | state |
|---|---|---|---|---|
| L1 | Add bounded structured event logging and rotation. | `main.js`, `src/playlist.js`, `tests/logs.spec.js` | `npx playwright test tests/logs.spec.js -g "bounded event log"` | done |
| L2 | Add Simple and Debug logging modes. | `html/index.html`, `src/logs.js`, `tests/logs.spec.js` | `npx playwright test tests/logs.spec.js -g "logging modes"` | done |
| L3 | Classify incidents and deduplicate lifecycle signals. | `main.js`, `src/playlist.js`, `tests/playlist-page-downloads.spec.js` | `npx playwright test tests/playlist-page-downloads.spec.js -g "incident classification"` | done |
| L4 | Add the incident indicator and user-triggered log button. | `html/index.html`, `src/logs.js`, `tests/logs.spec.js` | `npx playwright test tests/logs.spec.js -g "send logs archive"` | done |
| L5 | Build and validate an allowlisted diagnostic archive. | `main.js`, `preload.js`, `tests/logs.spec.js` | `npx playwright test tests/logs.spec.js -g "send logs archive"` | done |
| L6 | Implement the log receiver and idempotent receipt. | `server/log-receiver.js`, `tests/log-receiver.spec.js` | `npm test -- tests/log-receiver.spec.js` | done |
| L7 | Display effective `ffmpeg` and `ffprobe` paths and probe results. | `src/preferences.js`, `html/index.html`, `tests/preferences-integration.spec.js` | `npx playwright test tests/preferences-integration.spec.js -g "effective binary paths"` | done |
| L8 | Stage, validate, and safely activate yt-dlp updates. | `src/preferences.js`, `preload.js`, `tests/preferences-integration.spec.js` | `npx playwright test tests/preferences-integration.spec.js -g "staged yt-dlp update"` | done |
| L9 | Route application updates through the fork-owned channel. | `.github/workflows/main.yml`, `scripts/build-portable.js`, `main.js` | `npx playwright test tests/updates.spec.js -g "fork update channel"` | done |
| L10 | Run the complete wave acceptance suite and resolve any remaining failures before merge. | `tests/logs.spec.js`, `tests/preferences-integration.spec.js`, `tests/updates.spec.js` | `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test --workers=1` | todo |
