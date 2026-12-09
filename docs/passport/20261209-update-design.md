# Паспорт: архитектура автообновления (UPD1, UPD2)

## Объём

Спроектирована архитектура автообновления приложения для Windows. Итог записан в документ `docs/specs/2026-12-09-auto-update-architecture/DESIGN.md` и влит через PR #85 (коммит `1117063 docs(specs): auto-update architecture design (UPD1,UPD2) (#85)`).

## Что подтверждено

- `electron-updater` объявлен в `dependencies` (`package.json:3`, версия `^6.8.9`), но не импортируется ни в `main.js`, ни в `src/*.js` — поиск по этим файлам не нашёл ни одного упоминания.
- `build.win.target` уже содержит `nsis` (`package.json:126-133`: `nsis`, `msi`, `zip`, `portable`).
- Текущий путь обновления — PowerShell-хелпер в `main.js`: он ждёт выхода процесса приложения (`for ($i = 0; $i -lt 60; $i++)`, проверка `Get-Process -Id $processIdToWait`), переносит target в `.old` (`Move-Item -LiteralPath $target -Destination $old`), кладёт source на место цели (`Move-Item -LiteralPath $source -Destination $target`) и затем запускает его (`Start-Process -FilePath $target`).
- Скачанный файл обновления лежит в `app.getPath("temp")/ytdownloader-update.exe` (`main.js:1534`).

## Решение

Вариант A: NSIS-установщик плюс `electron-updater`. Первый переход от portable-сборки выполняет эта portable-сборка, запуская setup тихо; все дальнейшие обновления идут внутри приложения через `electron-updater`.

## Проверки

- `RUNNER role=plan model=gpt-6.2-astra sandbox=read-only rc=0`
- `grep -c '^## ' docs/specs/2026-12-09-auto-update-architecture/DESIGN.md` вернул `9`.
- `git status --porcelain` пуст.
- Ворота синхронизации с origin: `0	0`.

## Ограничения

- Windows-прогон обновления на этом Linux-хосте не исполняется.
- Приёмка варианта A — версия после перезапуска и строка `update:electron state=...` в логе приложения на Windows-машине.

PASSPORT: PASS: архитектура автообновления выбрана и записана, Windows-прогон остаётся за владельцем.