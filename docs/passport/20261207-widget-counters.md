# Паспорт: 20261207-widget-counters

Дата: 2026-12-07. Задача T1: первое число виджета показывает, сколько ссылок добавлено.

## Таблица гипотез (после двух неудач класса — смена подхода)

| Попытка | Гипотеза | Наблюдение |
|---|---|---|
| 1 | `waiting = batchQueue + downloadQueue` покрывает добавленное | `0 2 2` при 4 строках: не покрывает |
| 2 | поле `total` не доходит до виджета | рендерер присылает `total`, главный процесс его терял |
| 3 | порядок инкремента до отправки исправит | тест `widget waiting counter` всё равно `Received: "0"` |
| 4 | считать в пути `_addFloatingDrop` | тест не проходит: канал виджета не обновлялся |
| 5 | считать в главном процессе и отдавать числом в рабочем канале состояния | `17 passed` |

## Критерии

1. Виджет получает число добавленных из главного процесса.
   Проверка: `grep -c "sessionAdded" main.js` ≥ 3, `grep -c "state.total" html/floating-drop.js` ≥ 1. Итог: пройдено.
2. Тест на рост первого числа проходит.
   Проверка: `npx playwright test tests/floating-drop.spec.js --workers=1 -g "widget waiting counter"` → `1 passed`. Итог: пройдено.
3. Весь набор после правок.
   Проверка: `npx playwright test tests/floating-drop.spec.js --workers=1`. Вывод дословно: `17 passed (29.1s)`. Итог: пройдено.
4. Шрифт и полоса прогресса крупнее через `--fd-scale`.
   Проверка: `grep -c "fd-scale" html/floating-drop.css` → `5`. Итог: пройдено.
5. Синтаксис: `node --check main.js` → `SYNTAX_OK`. Итог: пройдено.

Исполнители: `RUNNER role=builder model=gpt-6-luna sandbox=workspace-write rc=0` (атомы `c1`…`c7`), `RUNNER role=tester … rc=0` (тест `widget waiting counter`).

PASSPORT: PASS