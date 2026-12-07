# Паспорт: 20261207-widget-scale-clipboard

**07.12.2026 · Независимая проверка T3–T5 · Пройдено 5 из 5 критериев.** Все команды выполнены в `/root/workspaces/projects/ytDownloader`. Для успешного прогона Playwright потребовалось перенести каталог результатов в `/tmp`. Файл паспорта оставлен лиду по инструкции.

**1. Масштаб виджета — пройдено.** Получено 8 строк с `scale` при минимуме 6 и 1 строка с `fd-scale` при минимуме 1. Границы `0.8` и `1.6` указаны у самого `floatingDropScale`.

```console
$ grep -c "scale" main.js
8
$ grep -c "fd-scale" html/floating-drop.js
1
$ grep -o 'id="floatingDropScale" min="0.8" max="1.6"' html/index.html
id="floatingDropScale" min="0.8" max="1.6"
```

**2. Цепочка стратегий — пройдено.** Оба счётчика выше порога 3. При повторном `videoId` в пределах 5000 мс включительно обработчик записывает событие в журнал и пропускает повтор.

```console
$ grep -c "clipboardHealth" main.js
12
$ grep -c "recentClipboardIds" main.js
5
$ sed -n '583,588p' main.js | sed 's/^[[:space:]]*//'
const previous = recentClipboardIds.get(videoId);
if (previous !== undefined && now - previous <= 5000) {
appendClipboardLog(`dedupe videoId=${videoId}`);
continue;
}
recentClipboardIds.set(videoId, now);
```

**3. Параллельность — пройдено.** В `src/playlist.js` найдены 2 строки с `|| 4`. При отсутствии соответствующих ключей код записывает в `localStorage` строки `"5"` и `"4"`. Подсказка `concurrentFragmentsSubtitle` содержит 4 во всех 23 файлах перевода.

```console
$ grep -c "|| 4" src/playlist.js
2
$ sed -n '982,985p;1000,1003p' src/preferences.js | sed 's/^[[:space:]]*//'
if (localStorage.getItem("maxActiveDownloads")) {
maxDownloadsInput.value = localStorage.getItem("maxActiveDownloads");
} else {
localStorage.setItem("maxActiveDownloads", "5");
if (localStorage.getItem("concurrentFragments")) {
concurrentFragmentsInput.value = localStorage.getItem("concurrentFragments");
} else {
localStorage.setItem("concurrentFragments", "4");
$ grep -lE '"concurrentFragmentsSubtitle".*[^0-9]4([^0-9]|$)' translations/*.json | wc -l
23
$ ls translations/*.json | wc -l
23
```

**4. Переводы — пройдено.** Валидатор завершился с кодом 0 и ожидаемой финальной строкой.

```console
$ node tests/translations-check.js
Running translations validation check...
✓ All 23 translation files have identical 362 keys.
✓ All 321 data-translate attributes reference valid translation keys.
✓ All 9 sidebar buttons have data-translate-title attributes.
✓ All i18n.__ calls in src/ reference valid translation keys.
✓ All 23 translation files have populated log page keys.
All checks passed successfully!
```

**5. Поведение — пройдено.** Исходная команда завершилась с кодом 1 при записи служебного файла. При повторе изменён только каталог результатов Playwright. С теми же 4 файлами тестов, 1 worker и тайм-аутом 900 секунд прошли 49 из 49 тестов. Код завершения 0 подтверждён с `pipefail`.

```console
$ set -o pipefail; PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pwv2 timeout 900 xvfb-run -a npx playwright test tests/floating-drop.spec.js tests/preferences-page.spec.js tests/preferences-integration.spec.js tests/playlist-preferences-integration.spec.js --workers=1 --reporter=line 2>&1 | tail -2
Error: EROFS: read-only file system, open '/root/workspaces/projects/ytDownloader/test-results/.last-run.json'

$ set -o pipefail
$ PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/pwv2 timeout 900 xvfb-run -a npx playwright test tests/floating-drop.spec.js tests/preferences-page.spec.js tests/preferences-integration.spec.js tests/playlist-preferences-integration.spec.js --workers=1 --reporter=line --output="$(mktemp -d /tmp/pwv2-results.XXXXXX)" 2>&1 | tail -2
[49/49] tests/preferences-page.spec.js:335:2 › Preferences Page Tests › add cookie block button creates cookie cards and updates domain badges and localStorage
  49 passed (1.9m)
```

**Дальнейшие шаги**

- Лид переносит строку ниже в паспорт. Решение владельца не требуется.

PASSPORT: PASS
