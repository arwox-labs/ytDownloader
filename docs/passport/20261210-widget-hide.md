# Паспорт приёмки: скрытие виджета и возврат из трея, версия 4.6.0

## Что сделано
- `src/widget-visibility.js` — 3 чистые функции (`canShowWidget`, `trayShowAction`, `afterSettingsChange`), 6 тестов.
- Меню виджета получило пункт «Скрыть виджет» (`main.js:1392`).
- Меню трея получило строку «Показать виджет» (`main.js:1540`).
- Показ подавляется флагом `appState.floatingDropHidden`; включение настройки в параметрах сбрасывает флаг (`afterSettingsChange`).

## Доказательства
- `grep -n 'hideWidget' main.js` → пункт внутри обработчика `floating-drop:menu`; `grep -n 'showWidget' main.js` → строка в шаблоне трея.
- `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/widget-visibility.spec.js tests/widget-menu.spec.js tests/floating-drop.spec.js --workers=1 --reporter=line` → `37 passed (42.5s)`.
- `node tests/translations-check.js` → `All checks passed successfully!`.
- CI `48484797178`: `windows-smoke success`, `inplace-experiment success`, `real-update success`; упакованный артефакт содержит `hideWidget` и `showWidget`.
- Релиз `v4.6.0`: `YTDownloader_Portable.exe 102581750`, `latest.json` `version 4.6.0`, `size 102581750`.

## Что не проверено
- Автоматизированный клик по нативным пунктам меню: меню проверены статически и юнит-тестами обработчиков.
- Автоматизированный клик по нативным пунктам меню остаётся неподтверждённым; машина владельца подтверждена его собственным сообщением ниже.

## Подтверждение владельца
10.12.2026, дословно: «все отлично рабоатет авто обновление работает подтверждают» (сообщение владельца в чате, не вывод инструмента).
Следствие: автообновление на машине владельца работает. Признаётся как отчёт владельца; загрузок логов после 09.12 14:37 UTC в приёмнике нет, инструментального подтверждения этой сессии нет.

## Известные красные тесты
- `tests/sidebar.spec.js:4` и `tests/compressor-page-compression.spec.js:286` падали до этой волны (полный прогон `200 passed, 2 failed`); заведён атом в Beads.

PASSPORT: PASS: скрытие виджета и возврат из трея, 4.6.0, CI 48484797178, 37 тестов, верификатор PASS
