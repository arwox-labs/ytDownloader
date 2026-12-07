# Widget, clipboard, and concurrency specification

## Requirements

1. The floating widget displays 3 session counters in this order: total items added, items currently downloading, and successfully completed items. Its large central number shows items still queued and not yet started; adding an item through the clipboard updates the total.
2. Widget number and label typography and progress-bar dimensions scale from the CSS custom property `--fd-scale`, with base number size 12 px, label size 10 px, and progress-bar height 6 px.
3. The widget gear exposes a persistent scale control from 80% through 160%; double-clicking the widget's scale reset affordance restores 100%. The overlay dimensions derive from the 108×64 base size.
4. Clipboard reading uses strategies A–D in increasing cost, records success/empty/garbage health scores, promotes the first successful strategy, advances priority after 3 consecutive failures, logs `strategy=A|B|C score=…`, continues polling on D, and deduplicates normalized video IDs for 5 seconds. Poll every 250 ms and read once per tick, processing only changed text hashes.
5. The interface shows actual simultaneous download count and configured maximum, plus actual fragment concurrency. Default fragment concurrency is 4; the fragment value is passed to yt-dlp when greater than 1.
6. Settings include a “Widget settings” section for size, transparency, autostart, and clipboard behavior. Persist its values in app configuration; persist widget scale as `floatingDropScale` and retain the existing `maxActiveDownloads` and `concurrentFragments` localStorage keys for renderer preferences.

## Acceptance criteria

1. The widget shows the 3 counters in the required order, its queue count, and increments total after clipboard addition. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/floating-drop.spec.js --workers=1`.
2. CSS uses `--fd-scale` to derive the specified type and progress sizes. Check: `node tests/translations-check.js`.
3. Scale values 80–160% persist and apply; double-click reset applies 100%. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/floating-drop.spec.js --workers=1`.
4. Strategies maintain health scores and priority, the log includes the selected strategy, and repeated video IDs within 5 seconds are ignored. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/clipboard-watcher.spec.js --workers=1`.
5. The interface reports current and maximum active downloads and fragment concurrency; a fresh fragment preference defaults to 4 and supplies `--concurrent-fragments 4`. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/preferences.spec.js --workers=1`.
6. A “Widget settings” section exposes and persists size, transparency, autostart, and clipboard preferences. Check: `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/preferences.spec.js --workers=1`.

## Negative cases

- Repeated reads of the same normalized video link within 5 seconds must not add another item.
- An empty clipboard is not a successful strategy result and must not add an item.
- Scale input below 80% or above 160% must be rejected or clamped into range.
- Fragment concurrency 0 is invalid; use the default 4 instead.

## Out of scope

Replacing yt-dlp with a custom downloader is out of scope.
