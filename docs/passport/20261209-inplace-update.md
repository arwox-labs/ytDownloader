# Паспорт приёмки: обновление заменой одного файла, версия 4.5.8

## Что сделано

- Удалены ветки `electron-updater` и `setup` из `main.js`.
- Добавлен `src/inplace-update.js`: резолв `latest.json`, проверка `sha512` и размера, генерация скрипта хелпера и `recoverPlan`.
- Добавлен `src/legacy-cleanup.js` для уборки `%LOCALAPPDATA%\Programs\YTDownloader` и ярлыков.
- Хелпер запускается через `cmd /c start` вне job-объекта Electron и заменяет файл вызовом `File.Replace(new, target, backup)`.
- При ошибке размера выполняется откат; `recoverInplace()` при старте восстанавливает или убирает резервную копию.

## Доказательства

- `grep -c 'electron-updater' main.js` → `0`; `grep -c 'adoptDesktopCopy' main.js` → `0`.
- `node --check main.js && node --check src/inplace-update.js && node --check src/legacy-cleanup.js` → `SYNTAX_OK`.
- `PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pw xvfb-run -a npx playwright test tests/inplace-update.spec.js tests/legacy-cleanup.spec.js tests/updater-regression.spec.js tests/updater-setup-path.spec.js tests/update-check-scope.spec.js --workers=1 --reporter=line` → `21 passed (7.2s)`.
- Windows CI run `48344444644`: `HASH_TARGET=712DD3E8F5F84BB038026142B244E0347D5B890F73BD6508ABFF6DC227DED392`, `HASH_B=712DD3E8F5F84BB038026142B244E0347D5B890F73BD6508ABFF6DC227DED392`, `replace ok`; `replace error=size rollback=ok expected=102570072`; `ROLLBACK_HASH=F40BDDCBFE74330B6131FECDC3675347E40BFB0559468E4CD957DC44A88549B6` = `HASH_A`; `cleanup dir-ok`.
- Релиз: `gh api repos/arwox-labs/ytDownloader/releases/latest -q .tag_name` → `v4.5.8`; `latest.json` сообщает `version 4.5.8`, `size 102576871`, равный размеру `YTDownloader_Portable.exe`.

## Что не проверено

- Хук без `YTDOWNLOADER_TEST` на машине владельца.
- Удаление каталога и ярлыков на машине владельца; подтверждение удаления каталога есть только в CI.
- Реальный откат вне CI.

## Критерии

- C1 Замена — пройдено: Windows CI зафиксировал совпадение `HASH_TARGET` и `HASH_B` после замены.
- C2 Версия — пройдено: CI зафиксировал успешную замену (`replace ok`), а опубликованный `latest.json` указывает версию `4.5.8`.
- C3 Корзина — пройдено: тест `generates per-target recycle-bin deletion and success logging` проверил формирование удаления резервной копии в Корзину.
- C4 Ярлыки — пройдено: тесты `collects installed directory and existing desktop shortcut` и `generates one shortcut fallback per shortcut` проверили выбор и обработку ярлыков; CI подтвердил `cleanup dir-ok`.
- C5 Чистота — пройдено: тесты замены и уборки прошли в общем наборе из 21 теста; CI подтвердил `cleanup dir-ok`.
- C6 Тест-хук — пройдено: проверка `inplace-update.spec.js` и регрессионные проверки прошли; отсутствие хука на машине владельца отдельно не проверялось.
- C7 Откат — пройдено: Windows CI зафиксировал `replace error=size rollback=ok`, а `ROLLBACK_HASH` совпал с `HASH_A`.

PASSPORT: PASS: ин-плейс замена 4.5.8, 21 тест, Windows CI 48344444644, релиз v4.5.8
