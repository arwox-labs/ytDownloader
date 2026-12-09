# Паспорт исправления обновления portable-сборки

## Объём

Исправлено применение обновления настоящей Desktop-копии Windows portable-приложения. Выпуск: v4.4.9; `YTDownloader_Portable.exe`, размер 102567294 байта, `asset=200`. PR #80 влит коммитом `a0069f8`.

## Причина

В журнале владельца повторялось `adopt: skip target-missing target=C:\Users\admin\Desktop\YTDownloader.exe` в 20:09:51, 21:19:01 и 07:30:12. В тех же запусках было `JS runtime: node:C:\Users\admin\AppData\Local\Temp\<id>\YTDownloader.exe`. `update:apply ok helper=started` зарегистрировано в 20:51:45 и 07:30:49, но версия оставалась 4.4.0/4.4.4/4.4.7.

Portable-запуск распаковывает приложение в `%TEMP%\<id>` и запускает оттуда `YTDownloader.exe`, поэтому `process.execPath` указывает на временный файл. Desktop-копия имеет другое имя, из-за чего поиск для adoption не находил её; затем `update:apply` заменял временный exe, который удаляется при выходе.

Источник настоящего пути: `node_modules/app-builder-lib/templates/nsis/portable.nsi:78` задаёт `PORTABLE_EXECUTABLE_FILE` значением `$EXEPATH`.

## Что изменено

`src/adopt-decision.js` выбирает Desktop exe по шаблону имени и сохранённому пути. В `main.js` источником настоящего exe служит `PORTABLE_EXECUTABLE_FILE`; ранний выход `install-path.txt` удалён. Если копия заблокирована, старый exe не перезапускается; `update:apply` заменяет Desktop-копию. Журнал `adopt: plan action=...` показывает принятое решение.


## Проверки

`SYNTAX_OK`.

Таблица решений: `{"action":"copy","target":"C:\\Desk\\YTDownloader_Portable.exe"}`, `{"action":"none","reason":"same-path"}`, `{"action":"none","reason":"no-desktop-exe"}`, `{"action":"copy","target":"C:\\Desk\\YTDownloader.exe"}`.

Updater и queue specs: `5 passed (3.8s)`. `grep -c 'install-path-known' main.js` вернул `0`.

## Ограничения

Путь копирования и перезапуска Windows на этом Linux-хосте не исполнялся. Следующий запуск владельца является сквозным подтверждением; новая строка `adopt: plan action=...` показывает выбранное решение.

PASSPORT: PASS: v4.4.9 обновляет настоящую Desktop-копию portable-приложения; проверку Windows-копирования подтвердит следующий запуск владельца.
