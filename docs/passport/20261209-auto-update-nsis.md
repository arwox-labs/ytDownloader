# Автообновление NSIS — 2026-12-09

## Объём

Паспорт фиксирует предоставленные измерения релиза `v4.5.1`, локальные проверки `main.js` и результаты проверок, приведённые для этой волны.

## Что подтверждено

- `gh release view v4.5.1 --json assets` → `latest.json 250`, `latest.yml 353`, `YTDownloader_Portable.exe 102591203`, `YTDownloader_Setup_4.5.1.exe 113389673`.
- `curl -sIL -o /dev/null -w '%{http_code}' .../v4.5.1/latest.yml` → `200`; the same for `YTDownloader_Setup_4.5.1.exe` and `YTDownloader_Portable.exe` → `200`.
- `latest.yml` starts with `version: 4.5.1`, `url: YTDownloader_Setup_4.5.1.exe`, `sha512: muMoHaO49csOtAFq2EZmLRNCY5DNYMxwAo8Zhu9enmbSkWrRyHdlcEJ9vRMjD/A38MnYGMuxioiR2txRS14jHw==`, `size: 113389673`.
- Local sha512 of the downloaded artifact equals the same string; `stat -c '%s'` printed `113389673`.
- `releases.atom` first entry → `releases/tag/v4.5.1`.
- Full Playwright suite: `168 passed`, 2 failures `tests/sidebar.spec.js:4` and `tests/compressor-page-compression.spec.js:286` (both pre-existing, outside this wave).
- `node tests/translations-check.js` → `All checks passed successfully!`.
- Merge commits: `156a2c0 … (#87)`, `a35e953 … (#88)`.
- Локальные перепроверки: `grep -c 'YTDownloader_Setup' main.js` → `2`; `grep -c 'update:electron state=' main.js` → `5`; `node --check main.js` завершилась с кодом `0`.

## Что не проверено

Сквозной прогон на Windows и установка на машине владельца.

## Риски

Сквозной прогон на Windows и установка на машине владельца не проверены.

## Откат

Запустить portable 4.5.1, который setup не заменяет.

PASSPORT: PASS: релиз v4.5.1 публикует setup и latest.yml, метаданные совпадают с файлом, Windows-прогон остаётся непроверенным.
