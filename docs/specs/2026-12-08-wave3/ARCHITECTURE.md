# Архитектура зависимостей

## Dependency directory

Текущий поиск FFmpeg в `main.js:246 resolveFfmpegDir()` проверяет `resources/ffmpeg/bin`, `__dirname/ffmpeg/bin`, `userData/ffmpeg/bin`, затем PATH; в Windows статическая сборка загружается в `userData/ffmpeg/bin`. Сейчас `src/renderer.js:1098 ensureYtDlpBinary()` загружает yt-dlp в `homedir()/.ytDownloader`.

Роли реализации: `main.js` — основной процесс и разрешение путей FFmpeg; `src/renderer.js` — получение yt-dlp в renderer.

Решение: единый доступный для записи корень — `userData/bin` с `ffmpeg.exe`, `ffprobe.exe` и `ytdlp.exe`. `userData/ffmpeg/bin` остаётся читаемым источником для обновления. При первом запуске legacy-файл `homedir()/.ytDownloader/ytdlp.exe` копируется в новый корень; исходник никогда не удаляется. Реализация: `main.js` (основной процесс) и `src/renderer.js` (загрузчик yt-dlp).

## First run

Порядок первого запуска: загрузить конфигурацию → разрешить доступные бинарные файлы → скачать отсутствующие → проверить каждый через `-version` → опубликовать `binaries:ready` → включить кнопку загрузки. Каждый шаг пишет одну строку `action:`. Пользователь видит окно прогресса; экран не должен зависать.

Роли реализации: `main.js` — загрузка конфигурации, разрешение и публикация бинарных файлов; `src/renderer.js` — получение yt-dlp и доступность загрузки; `src/preferences.js` — отображение состояния зависимостей.

Решение: использовать указанный последовательный процесс с одной строкой `action:` на шаг и видимым окном прогресса до готовности. Реализация: `main.js` (основной процесс), `src/renderer.js` (renderer и кнопка загрузки), `src/preferences.js` (настройки).

## Update channels

Текущие значения по умолчанию: `main.js:431 updateChannel: "stable"` и `src/preferences.js:536 ytdlpSource` со значением `stable`.

Роли реализации: `src/preferences.js` — выбор канала в настройках; `src/renderer.js` — обновление yt-dlp; `main.js` — разрешение и публикация путей бинарных файлов.

Решение: yt-dlp по умолчанию использует `stable`; `nightly` можно выбрать в настройках. При старте приложение обновляет yt-dlp, только если выбранный канал содержит более новый релиз, и возвращает предыдущий бинарный файл, если проверка `-version` не проходит. Версии ffmpeg и ffprobe закреплены за релизом приложения и не обновляются незаметно. Реализация: `src/preferences.js` (настройка канала), `src/renderer.js` (обновление yt-dlp), `main.js` (FFmpeg и публикация бинарных файлов).

## Settings contract

Роли реализации: `src/preferences.js` — строка сведений о зависимостях и выбор канала; `main.js` — значения, публикуемые через `binaries`; `src/renderer.js` — yt-dlp и его версия.

Решение: строка настройки показывает путь к исполняемому файлу и первую строку `-version` из `binaries`. Через 3 секунды без результата показывается `Не найдено` с причиной. Значение `проверка` является временным состоянием и никогда не сохраняется. Реализация: `src/preferences.js` (интерфейс и сохранение), `main.js` (данные бинарных файлов), `src/renderer.js` (данные yt-dlp).

## Log archive

Сейчас `main.js` и `clipboard.log` пишутся в `userData`; `src/playlist.js:1525` пишет `ytdlp.log` в каталог загрузки. Роли реализации: `main.js` — сборка архива и журналы основного процесса/буфера обмена; `src/playlist.js` — журнал yt-dlp.

Решение: каждая загрузка журнала содержит `manifest.json`, `events.jsonl`, `main.log`, `clipboard.log` и `ytdlp.log`, если соответствующий журнал существует. Реализация: `main.js` (сборка архива, `main.log`, `clipboard.log`) и `src/playlist.js` (`ytdlp.log`).

## Work list

1. **M1 — перенести yt-dlp в `userData/bin`.** Файлы: `main.js` (основной процесс и разрешение каталога), `src/renderer.js` (загрузчик yt-dlp). Проверка: `rg -n 'userData.*bin|\.ytDownloader|ensureYtDlpBinary' main.js src/renderer.js`.
2. **M2 — переключение канала с откатом.** Файлы: `src/preferences.js` (выбор канала), `src/renderer.js` (обновление и проверка версии), `main.js` (публикация бинарных файлов). Проверка: `rg -n 'stable|nightly|rollback|-version' src/preferences.js src/renderer.js main.js`.
3. **M3 — закрепить ffmpeg и ffprobe за релизом.** Файл: `main.js` (разрешение FFmpeg и выбор источника). Проверка: `rg -n 'resolveFfmpegDir|ffmpeg/bin|PATH|downloadFfmpegBuild' main.js`.
