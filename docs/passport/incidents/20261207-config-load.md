# Incident: boot crash, missing loadConfiguration/saveConfiguration

## Date

2026-12-07

## Build

Release tag: `v4.2.3`. Asset: `YTDownloader_Portable.exe`, 102585065 bytes; HTTP `200`.

## Verbatim error

```text
2026-12-07T14:38:08.337Z error: (node:4672) UnhandledPromiseRejectionWarning: ReferenceError: loadConfiguration is not defined at initialize (C:\Users\admin\AppData\Local\Temp\3N9LEVJTlCXd56TZkCRy4LEU5Nt\resources\app\main.js:412:16)
```

## 5 Whys

1. The application booted into an unhandled rejection because `initialize` called an undefined `loadConfiguration()` at `main.js:412`.
2. The configuration-loading function was missing from `main.js`.
3. The startup path depended on configuration loading without a defined implementation.
4. The related `saveConfiguration()` call at `main.js:394` was also undefined, leaving both configuration operations absent.
5. The root cause was missing configuration load and save function definitions in `main.js`.

## Fix

PR #47 added `loadConfiguration()` at `main.js:277` to read `path.join(USER_DATA_PATH, "config.json")` and `saveConfiguration(config = appState.config)` at `main.js:291` to write it. Both functions send errors to `writeMainLog` and swallow them.

## Check

- `node --check main.js` → rc=0.
- `xvfb-run -a npx electron . --no-sandbox` ran for 30 seconds without the ReferenceError; rc=124 (timeout kill).

## Regression test

`PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pwR1 xvfb-run -a npx playwright test tests/regressions/config-load.spec.js --workers=1` → 3 passed.

PASSPORT: PASS
