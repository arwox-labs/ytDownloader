# Паспорт приёмки: единая директория логов и защита от дублей, версия 4.6.1

## Что сделано

- Все писатели логов используют `%APPDATA%\ytdownloader\logs\`.
- Убран резервный файл рядом с EXE.
- `ytdlp.log` больше не пишется рендерером в каталог cookies.
- Хелперы обновления и уборки пишут лог в защищённом `try`; падение записи лога не ломает замену файла.
- Отправка получила отпечаток содержимого, отказ от повтора, отказ при пустом наборе и предел 1,8 МБ при серверных 2 МБ.

## Доказательства

Ниже зафиксированы подтверждённые факты, переданные в атоме LGPASS1.

- `grep -n 'dirname(process.execPath)' main.js` → нет совпадений.
- `grep -n 'ytdlp.log' src/playlist.js` → нет совпадений.
- `grep -n 'LOG_DIR, "update.log"\|LOG_DIR, "cleanup.log"\|LOG_DIR, "clipboard.log"\|LOG_DIR, "app.log"' main.js` → 4 совпадения.
- `node -e '…buildHelperScript…'` → `5 5`: все `Add-Content` внутри `try`. Команда приведена в сокращённом виде, как в исходном атоме.
- `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/log-bundle.spec.js tests/logs-retention.spec.js tests/inplace-update.spec.js tests/legacy-cleanup.spec.js --workers=1 --reporter=line` → `26 passed (1.3s)`.
- `node tests/translations-check.js` → `All checks passed successfully!`.
- CI `48493512604` → 3 job со статусом `success`; ассерты `ytdownloader\logs\update.log` и `A log file appeared next to the executable` выполнены.
- Релиз `v4.6.1` → `YTDownloader_Portable.exe 102603818`; `latest.json`: `version 4.6.1`, `size 102603818`.

## Критика

- Критик astra дал `FAIL` с 10 замечаниями; ключевые внесены: падение хелпера из-за лога, отпечаток с манифестом, самоотправка как «новые строки», предел 1 МиБ против 1,5 МиБ хвостов, порядок сегментов событий.

## Что не проверено

- Живой клик кнопки на машине владельца.
- Серверная защита от дублей.
- Read-only `%APPDATA%` на живом профиле.
- Отсутствие логов в Downloads проверено чтением исходников, не файловой системой.

PASSPORT: PASS: единая директория логов и защита от дублей, 4.6.1, CI 48493512604, 26 тестов, верификатор PASS
