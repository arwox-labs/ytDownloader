# Паспорт: 20261207-drag-crash

Дата: 2026-12-07. Атомы: `20261207-l3-drag-crash` (таймер перетаскивания), `20261207-l4-clip-reason` (причина отказа ссылки), `20261207-d3-roadmap` (дорожная карта).

## Критерии

1. Ошибка владельца `TypeError: Object has been destroyed … main.js:543` устранена по причине, а не по симптому.
   Причина: интервал 16 мс держал ссылку на уничтоженное окно overlay и вызывал `win.setPosition`.
   Правка: `isDestroyed()` в колбэке, `try/catch` вокруг `setPosition`, остановка на `closed`, `will-quit`, `blur`, `visibilitychange`, `pointercancel`, лимит перетаскивания 10 с.
   Проверка: `grep -c "isDestroyed()" main.js` ≥ 2, `grep -c "dragStartedAt" main.js` ≥ 2, `grep -c "visibilitychange" html/floating-drop.js` ≥ 1. Итог: пройдено.
2. Набор тестов после правок.
   Проверка: `npx playwright test tests/floating-drop.spec.js --workers=1`. Вывод дословно: `16 passed (29.8s)`. Итог: пройдено.
3. Синтаксис.
   Проверка: `node --check main.js`. Вывод: `SYNTAX_OK`. Итог: пройдено.
4. Отказ по ссылке из буфера объясняется в логе.
   Правка: `reject host=<host>` и `reject noturl`; URL и текст буфера в лог не попадают.
   Проверка: `grep -c "reject host=" main.js` → `1`. Итог: пройдено.
5. Дорожная карта и методология в репозитории.
   Файл `docs/plans/2026-12-07-roadmap.md`: таблица 6 пунктов, методология, стоп-условия, шаги владельца. Итог: пройдено.

Исполнители: `RUNNER role=builder model=gpt-6-luna sandbox=workspace-write rc=0` для `l3-drag-crash` и `l4-clip-reason`; прогон набора повторён лидом после обоих атомов.

PASSPORT: PASS