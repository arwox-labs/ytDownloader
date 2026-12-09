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

## Добавление: пара v4.5.3 → v4.5.4

Маркер проверки: `пару v4.5.3`.

Размеры файлов релиза v4.5.3: `latest.json` — 250 байт, `latest.yml` — 353 байта, `YTDownloader_Portable.exe` — 102592569 байт, `YTDownloader_Setup_4.5.3.exe` — 113389613 байт.

Размеры файлов релиза v4.5.4: `latest.json` — 250 байт, `latest.yml` — 353 байта, `YTDownloader_Portable.exe` — 102580495 байт, `YTDownloader_Setup_4.5.4.exe` — 113389717 байт.

В `latest.yml` версии 4.5.4 указаны `url: YTDownloader_Setup_4.5.4.exe`, `sha512: E508bFzcPNcx469KdG5gWYWQ+DffoI2xRZe4dJJVtFXsJEec+eLRaAXRTAmTGah7VVgEaOKAi3Gcr8KoMiiihg==` и `size: 113389717`. Локальный sha512 скачанного файла совпал с указанным, размер файла тот же.

Атомный фид отдаёт сначала `releases/tag/v4.5.4`, затем `releases/tag/v4.5.3`, поэтому portable 4.5.3 видит 4.5.4 как доступную версию.

Найденный дефект: тихая установка не запускала приложение, потому что NSIS запускает его только при `isForceRun` и `Silent` (`templates/nsis/installSection.nsh`), а подпись `--force-run` есть только у electron-updater (`NsisUpdater.js`). Исправлено в UPD14, PR #90.

Не проверено: сквозной прогон на Windows — запуск portable 4.5.3 и установка 4.5.4 владельцем.

## Причина дефекта 4.5.3 и новая проверка

Дефект из лога владельца, отчёт `04f47622`, версия 4.5.3:

```
error: Error occurred in handler for 'update:check': ReferenceError: electronUpdates is not defined
```

`grep -c 'const electronUpdates' main.js` → `0`: переменная не объявлялась, статическая проверка строк этого не видела, кнопка падала при каждом нажатии.

Проверка обновления вынесена в `src/release-check.js` и вызывается и кнопкой (`performUpdateCheck`), и smoke-прогоном. Локальный прогон смоук-спек: `9 passed (6.9s)`.

Smoke report, исполнение внутри Windows-раннера:

```
{"packaged":true,"version":"4.2.1","checkUpdate":{"ok":true,"status":200,"available":true,"version":"4.5.3","kind":"electron"}}
```

Поля `packaged`, `version`, `execPath`, `portableEnv` и живой ответ сервера обновлений подтверждают, что исполнялся упакованный бинарник и что сетевой вызов дошёл до релиза.

Run `48296389313` завершился кодом 0 — сборка, тихая установка и оба запуска (`--smoke` на установленном и на portable exe) прошли без падения.

Релиз v4.5.5: `latest.yml 353`, `YTDownloader_Setup_4.5.5.exe 113391471`; шаг `Mark release as latest` — `success`. Фид отдаёт новую версию как актуальную, установщик скачивается тем же путём.

PASSPORT: PASS: релиз v4.5.1 публикует setup и latest.yml, метаданные совпадают с файлом, Windows-прогон остаётся непроверенным.
