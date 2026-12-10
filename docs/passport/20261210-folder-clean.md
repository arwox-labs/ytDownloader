# FC1 — проверка чистоты каталога

**Дата:** 10.12.2026  
**Цель:** проверить каталог `ytDownloader` по 4 критериям приёмки.  
**Вердикт:** PASS по 4 из 4 критериев. Проверенная ветка — `main`.

| Проверка | Команда | Дословный вывод | Код выхода |
|---|---|---|---|
| 1. Рабочее дерево чистое | `git --no-optional-locks status --porcelain` | ∅ | 0 |
| 1. Расхождение с `origin/main` | `git rev-list --left-right --count origin/main...HEAD` | `0	0` | 0 |
| 2. Посторонние файлы | `find . -maxdepth 2 \( -name '*.bak*' -o -name '*.orig' -o -name '*.tmp' -o -name '*.new' -o -name '*.log' -o -name '*-copy*' -o -name '*-wt-*' \) -not -path './node_modules/*'` | ∅ | 0 |
| 3. Каталог `test-results` отсутствует | `test -d test-results` | ∅ | 1 (ожидаемый) |
| 4. Файлы кроме `*.lock` | `find .agent-work -type f ! -name '*.lock' \| wc -l` | `0` | 0 |
| 4. Файлы блокировки | `find .agent-work -name '*.lock'` | `.agent-work/codex-role.lock` | 0 |

∅ обозначает пустой вывод. Между значениями `0` в проверке 1 стоит табуляция.

В `.agent-work` все вложенные каталоги пусты. Единственный объект помимо каталогов — `.agent-work/codex-role.lock`. Команда `git check-ignore -v .agent-work/` подтвердила правило игнорирования:

```text
.gitignore:4:.*	.agent-work/
```

По записи в атоме, `safe-delete` удалил `test-results` с ID `151075`, а для `safe-delete dir .agent-work` вернул `запрещённый сегмент: .../\.agent-work/\.codex`. Текущая проверка подтвердила состояние каталогов. Удаление повторно не запускалось.

PASSPORT: PASS
