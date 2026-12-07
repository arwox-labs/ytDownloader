# Implementation plan

## Technical context

- Electron version: `^44.6.0`.
- Renderer files use native ES modules; `main.js` uses CommonJS.
- The current renderer localStorage keys are `maxActiveDownloads` (default 5) and `concurrentFragments` (currently bounded to 1–16); set the fragment default to 4.
- Persist overlay configuration in the existing app configuration's `floatingDrop` object and widget scale under `floatingDropScale`.
- Existing clipboard integration is in `main.js`; playlist downloads pass `--concurrent-fragments` from `src/playlist.js`.

## Phase breakdown

1. **Widget counters:** define the 3 displayed counters and update total for clipboard additions. Files: `src/renderer.js`, `html/floating-drop.js`. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/floating-drop.spec.js --workers=1`.
2. **Widget typography and scale variable:** derive typography and progress dimensions from `--fd-scale`. File: `html/floating-drop.css`. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/floating-drop.spec.js --workers=1`.
3. **Scale control and reset:** add 80–160% gear control, persistent value, and double-click reset. Files: `src/preferences.js`, `html/index.html`, `main.js`. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/preferences.spec.js --workers=1`.
4. **Clipboard strategy chain:** implement health scoring, strategy priority, 250 ms polling, changed-text processing, and 5-second video-ID deduplication. File: `main.js`. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/clipboard-watcher.spec.js --workers=1`.
5. **Concurrency visibility and fragment default:** display actual active/max and fragment counts; set default fragments to 4. Files: `src/preferences.js`, `src/playlist.js`. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/preferences.spec.js --workers=1`.
6. **Widget settings section:** expose size, transparency, autostart, and clipboard controls backed by persisted configuration. Files: `src/preferences.js`, `html/index.html`. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/preferences.spec.js --workers=1`.

## Risks

- Counter semantics must stay consistent across manual and clipboard additions, queue state, and completed downloads.
- Clipboard strategies must avoid duplicate processing while distinguishing empty text from garbage and valid video URLs.
- Scale must be bounded before applying CSS and window dimensions; invalid persisted values must not break overlay layout.
- Reported concurrency must distinguish simultaneous downloads from per-download fragment concurrency; fragment values above 8 may increase YouTube 403 risk.
- The named Playwright specs in these checks must exist or be added during implementation; verify paths before coding.
