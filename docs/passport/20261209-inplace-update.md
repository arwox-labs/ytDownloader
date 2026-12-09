# Паспорт приёмки: обновление заменой одного файла, версия 4.5.9

## Что сделано

- Удалены использование `electron-updater` и путь принятия старой desktop-копии через `adoptDesktopCopy` из `main.js`.
- Добавлена общая функция `downloadForkUpdate` для кнопки обновления и безголового запуска.
- Резолв обновления возвращает `sha512` из `metadata.sha512` для проверки загруженного файла.
- Добавлен `src/inplace-update.js` для резолва `latest.json`, проверки размера и хеша, запуска помощника и плана восстановления.
- Помощник выполняет ин-плейс замену файла; при ошибке проверки размера восстанавливает исходный файл.
- Опубликован релиз `v4.5.9`: размер Portable EXE совпадает с размером в `latest.json`.

## Доказательства

- `grep -c 'electron-updater' main.js` → `0`; `grep -c 'adoptDesktopCopy' main.js` → `0`; `grep -c 'sha512: metadata.sha512' main.js` → `1`; `grep -c 'downloadForkUpdate' main.js` → `3`.
- `node --check main.js && node --check src/inplace-update.js && node --check src/legacy-cleanup.js` → `SYNTAX_OK`.
- `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/inplace-update.spec.js tests/legacy-cleanup.spec.js tests/updater-regression.spec.js tests/updater-setup-path.spec.js tests/update-check-scope.spec.js --workers=1 --reporter=line` → `21 passed (7.2s)`.
- `CI run 48355900264` → три job: `success`; `ELAPSED_SEC=20`; `update:download state=done ms=2008 bps=51091675`; `TARGET_SIZE=102592084 EXPECTED=102592084`; `HASH_TARGET=F783EC…3181E` = `HASH_B`; `replace error=size rollback=ok expected=102590254`; `ROLLBACK_HASH=E27E5A…CD57D` = `HASH_A`.
- `gh api repos/arwox-labs/ytDownloader/releases/latest -q .tag_name` → `v4.5.9`.
- `YTDownloader_Portable.exe` → `102592084` байт; `latest.json` → `version 4.5.9`, `size 102592084`.

## Что не проверено

- Живое обновление на машине владельца.
- Хук без `YTDOWNLOADER_TEST`.
- Поведение на медленной сети; в CI скорость составила около `51 МБ/с`.

## Критерии

- C1 — пройдено: `grep` подтвердил отсутствие `electron-updater` и `adoptDesktopCopy` в `main.js`.
- C2 — пройдено: резолв возвращает `sha512: metadata.sha512` ровно в 1 месте.
- C3 — пройдено: `downloadForkUpdate` используется 3 раза и служит общей функцией кнопки и безголового запуска.
- C4 — пройдено: синтаксическая проверка 3 файлов завершилась `SYNTAX_OK`.
- C5 — пройдено: 5 Playwright-спек завершились результатом `21 passed (7.2s)`.
- C6 — пройдено: CI run `48355900264` подтвердил скачивание, совпадение размера и хеша после замены; 3 job завершились `success`.
- C7 — пройдено: CI подтвердил откат при ошибке размера (`rollback=ok`) и совпадение `ROLLBACK_HASH` с `HASH_A`; релиз `v4.5.9` и размер EXE совпадают с `latest.json`.

PASSPORT: PASS: ин-плейс замена, релиз v4.5.9, CI 48355900264 (три job), 21 тест, верификатор PASS
