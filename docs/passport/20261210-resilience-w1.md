# Паспорт волны устойчивости 1

## Объём

Зафиксированы принятые изменения R1 и R2 и их проверки, параметры TZ и сведения о выпуске v4.4.7.

## Что сделано

- TZ: `59bd254` (PR #74), 128 строк, 12 критериев; 20 замечаний критика получили ответы в `CRITIQUE.md`. Фиксированные параметры записаны в `3be6d5c` (TZ4).
- Измеренные значения по `~/.ytDownloader/ytdlp --help`: `-R, --retries RETRIES` — default is 10; `--fragment-retries` — default is 10; `--http-chunk-size` — default is disabled.
- R1: `NETWORK_RESILIENCE_ARGS` определён в `src/utils.js` и передаётся через spread в `src/renderer.js` и в двух местах `src/playlist.js`. Значения: `--retries 20 --fragment-retries 20 --retry-sleep exp=1:8 --socket-timeout 30 --http-chunk-size 10M`.
- TR1: новый тест прошёл дважды, каждый раз `1 passed (4.8s)`.
- Полный прогон после R1: `162 passed (7.9m)`; 2 сбоя — `tests/compressor-page-compression.spec.js:286` и `tests/sidebar.spec.js:4`. Оба подтверждены как существовавшие до этой волны.
- R2: `removeFailedThumbnails` находится в `src/utils.js`, вызов — `src/renderer.js:2638`. Файлы `.part` не удаляются. Спецификация главной страницы: `31 passed (3.2m)`.
- Выпуск v4.4.7: `YTDownloader_Portable.exe`, размер 102587097 байт, `asset=200`. PR #76 слит как `9a0d427`.

## Проверки

Проверки TR1, полного набора после R1 и спецификации главной страницы зафиксированы выше с результатами прогонов.

## Ограничения

Причина SSL EOF остаётся набором гипотез. Сборка Windows на этом хосте не выполнялась.

PASSPORT: PASS: факты волны устойчивости 1 и ограничения зафиксированы
