# Tasks

| id | goal | files | check | state |
|---|---|---|---|---|
| T1 | Show the 3 session counters and queued count; update total on clipboard add | `src/renderer.js`, `html/floating-drop.js` | `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/floating-drop.spec.js --workers=1` | todo |
| T2 | Scale widget typography and progress bar through `--fd-scale` | `html/floating-drop.css` | `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/floating-drop.spec.js --workers=1` | todo |
| T3 | Add persistent 80–160% scale control and double-click reset | `src/preferences.js`, `html/index.html`, `main.js` | `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/preferences.spec.js --workers=1` | todo |
| T4 | Add clipboard strategy health scoring, priority, and 5-second deduplication | `main.js` | `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/clipboard-watcher.spec.js --workers=1` | todo |
| T5 | Show actual concurrency and default fragment concurrency to 4 | `src/preferences.js`, `src/playlist.js` | `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/preferences.spec.js --workers=1` | todo |
| T6 | Add persisted “Widget settings” section | `src/preferences.js`, `html/index.html` | `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/preferences.spec.js --workers=1` | todo |
