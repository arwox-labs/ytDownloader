## 1. Задача

Обновление portable-приложения должно заменить ровно 1 файл на месте: новая версия занимает путь текущего файла, а старая отправляется в Корзину. Обновление не создаёт ярлыки и вторую копию приложения, не запускает установщик и работает с приложением, размещённым в любом каталоге.

## 2. Что проверено в репозитории

- `node_modules/app-builder-lib/templates/nsis/portable.nsi:78` задаёт `PORTABLE_EXECUTABLE_FILE` равным пути stub-файла. На строке `:86` `ExecWait "$INSTDIR\…"` запускает приложение и ждёт его завершения; на `:90` `RMDir /r $INSTDIR` удаляет временный распакованный каталог после выхода приложения. Следовательно, пока приложение работает, процесс stub остаётся живым, а его исполняемый файл является запущенным образом.
- `main.js:217` задаёт GitHub releases list URL для поиска релизов. `scripts/build-portable.js:66-76` записывает в `latest.json` поля `sha512` и `size` portable-артефакта. В live-примере релиза `v4.5.7` в `latest.json`: `sha512` = `fWzLWNxT3jAvAmOjWfPAa/Gs8h03RoykZgRB6FYoW0S4MG0UwAEPJHv7ou6VRdRZbIyden7rRrZIdjxJO0jvOQ==`, `size` = `102580514`.
- Microsoft Learn документирует `FileSystem.DeleteFile(String, UIOption, RecycleOption)` и значение `RecycleOption.SendToRecycleBin`, отправляющее файл в Корзину: [FileSystem.DeleteFile](https://learn.microsoft.com/en-us/dotnet/api/microsoft.visualbasic.fileio.filesystem.deletefile).

## 3. Архитектурное решение

Принимаю замену 1 файла: цель — `PORTABLE_EXECUTABLE_FILE`, без установщика и ярлыков. Программа остаётся в каталоге, где лежит.

Отклоняю:

- Замену файла самим приложением: в `portable.nsi:86` NSIS-стаб ждёт приложение через `ExecWait` и удерживает свой же exe-образ заблокированным.
- `electron-updater` для portable.
- Привязку обновления к рабочему столу.
- Перенос копии на рабочий стол (`adoptDesktopCopy`) — этот пункт убирается.

Единственный источник обновления — `latest.json` самого нового релиза; его поле `asset` должно иметь значение `YTDownloader_Portable.exe`. Ветки `setup` и `electron-updater` из `main.js` удаляются. Проверка: `grep -c 'electron-updater' main.js` = 0 и `grep -c 'Setup_' main.js` = 0. Установленная копия получает `update:inplace state=unsupported-install`.

## 4. Порядок замены

1. Скачать файл в `%TEMP%\ytdownloader-update-<version>.exe`, сверить `sha512` и `size` с `latest.json`.
2. `sha256` скачанного файла — эталон.
3. Скопировать в `<target>.new`, сверить `sha256` и размер; при расхождении записать `replace error=hash`, `<target>` не тронут.
4. Выполнить один вызов `[System.IO.File]::Replace('<target>.new', '<target>', '<target>.old-<ts>')` — первый аргумент заменяет второй, третий получает резервную копию; `<target>` существует непрерывно.
5. Запустить `<target> --smoke --smoke-file=<json>` и прочитать версию; успех → `replace ok from=… to=… old=… ms=…`.
6. Версия не совпала или процесс не стартовал → `[System.IO.File]::Replace('<target>.old-<ts>', '<target>', $null)`, лог `rollback ok`, копия остаётся на месте.
7. Только после подтверждённой версии отправить `<target>.old-<ts>` в Корзину через `FileSystem.DeleteFile(..., RecycleOption.SendToRecycleBin)`.

При старте приложение вызывает `recoverInplace()`: если `<target>` есть и есть `<target>.old-*`, отправить копию в Корзину; если `<target>` нет и есть `<target>.old-*`, вернуть копию на место, лог `restore ok`. Хелпер ждёт `process.ppid` (NSIS-стаб, `portable.nsi:78,86`) и до 60 с пробует открыть файл на запись; хелпер не запускает `<target>`, если тот отсутствует.

## 5. Критерии приёмки

- **C1 Замена:** `Get-FileHash <target>` = sha256 vB; `PORTABLE_EXECUTABLE_FILE` равен прежнему пути.
- **C2 Версия:** после замены запуск `<target> --smoke` даёт отчёт с `"version":"<vB>"` и `portableEnv` = `<target>`.
- **C3 Корзина:** число элементов до и после отличается на 1, имя совпадает с именем старого файла.
- **C4 Ярлыки:** `Desktop` и `Start Menu` совпадают с замером до запуска, каталога `%LOCALAPPDATA%\Programs\YTDownloader` нет.
- **C5 Чистота:** через 60 с после старта рядом с `<target>` нет `*.new` и `*.old-*`; в `%TEMP%` нет `ytdownloader-inplace-*.ps1` и `ytdownloader-update-*.exe`.
- **C6 Тест-хук:** `--update-from` без `YTDOWNLOADER_TEST=1` игнорируется с `update:inplace state=hook-rejected`.
- **C7 Откат:** при подмене файла на заведомо нерабочий vB (тест кладёт пустой exe) `<target>` восстановлен из резервной копии, `Get-FileHash` = sha256 vA, в логе `rollback ok`.

## 6. Риски и откат

| Признак | Действие кода |
| --- | --- |
| Файл занят дольше 60 с | `replace error=locked`; `.old-<ts>` остаётся, `<target>` — старый файл (переименование уже вернуло его при восстановлении). |
| Антивирус блокирует запись | `replace error=copy`; `.new` удаляется, `<target>` не тронут до переименования. |
| Два экземпляра | Второй заблокирован `requestSingleInstanceLock` (`main.js:735-741`), обновление не начинает; лог `update:inplace state=already-running`. |
| Обрыв сети | `update:download state=error`; `<target>` не тронут. |
| Папка только для чтения | `replace error=readonly` до скачивания, после проверки записью пробного файла. |
| Сбой питания между двумя переименованиями | При старте `recoverInplace()` возвращает `.old-<ts>` или досылает его в Корзину. |

Откат: файл возвращается из Корзины вручную; `.new` и `.old-<ts>` удаляются при следующем старте.

## 7. Границы волны

Не входят в эту волну:

- Установленная копия в `%LOCALAPPDATA%\Programs`: записывается `unsupported-install`.
- Linux и macOS.
- Автоскачивание без нажатия пользователя.
- Удаление старых каталогов распаковки: их удаляет сам стаб, `portable.nsi:90`.
- Установщик как способ обновления.

## 8. Диагностика и владение

- Владелец обновления — единственный экземпляр по single-instance lock; обновление инициируется только кнопкой.
- Строки лога: `update:resolve state=ok version=<v>`, `update:download state=start bytes=<n>`, `update:download state=done ms=<n> bps=<n>`, `update:inplace state=staged|helper-started|hook-rejected|unsupported-install|already-running`, `replace ok|error`.
- Критерий скорости D1: на `windows-latest` локальный HTTP-сервер отдаёт 50 МБ; загрузка укладывается в `size/5 МБ/с + 10 с`, а `bps` в логе отличается от измеренной скорости не более чем на 20 %; при провале — блокер.
- Эталон целостности: `sha512` и `size` из `latest.json` (поля `asset`, `sha512`, `size`, `scripts/build-portable.js:68-76`); `sha256` считается по скачанному файлу и служит эталоном для `.new`.
