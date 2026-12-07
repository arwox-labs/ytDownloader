# Паспорт: 20261207-watch-diag

Дата: 2026-12-07. Атом: `20261207-l5-watch-diag`.

## Факты от владельца

- `main.log` создаётся: `boot pid=2016 …, userData=C:\Users\admin\AppData\Roaming\ytdownloader`, `Log file: …\main.log`, `Build: 4.2.1 commit: 1af6b80`, `main window loaded`.
- `clipboard.log` после запуска не пополняется, ссылки не попадают в корзину.

## Причина молчания (по коду)

`resumeClipboardWatcher` выходил без записи в лог по трём поводам: таймер уже запущен, нет главного окна, `appState.config.floatingDrop?.clipboard === false`. Третий повод отключал опрос целиком, поэтому `clipboard.log` оставался пустым и причину нельзя было увидеть.

## Критерии

1. Опрос буфера больше не отключается настройкой `floatingDrop.clipboard`.
   Проверка: `grep -c "watcher-start" main.js` → `1`. Итог: пройдено.
2. Каждый выход и каждый тик видны в `clipboard.log`: `watcher-skip: running|no-main-window`, `watcher-start interval=500 enabled=…`, `watcher-busy`, `watch-tick empty`, `watch-tick same len=…`, `watcher-paused`.
   Проверка: `grep -c "watcher-skip" main.js` → `2`. Итог: пройдено.
3. Набор тестов после правки.
   Проверка: `npx playwright test tests/floating-drop.spec.js --workers=1`. Вывод дословно: `16 passed (32.0s)`. Итог: пройдено.
4. Синтаксис: `node --check main.js` → `SYNTAX_OK`. Итог: пройдено.
5. Уведомления GitHub по репозиторию отключены.
   Проверка: `gh api -X PUT repos/arwox-labs/ytDownloader/subscription -F subscribed=false -F ignored=true`. Вывод: `false` / `true`. Итог: пройдено.

PASSPORT: PASS