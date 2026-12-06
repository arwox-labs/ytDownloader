# Паспорт: refresh не падает на локальных изменениях

Дата: 2026-12-06
Атом: refresh-force
Проверяющий: роль `verifier` (read-only), артефакт `projects/.agent-work/out/20261206/09-verifier-20261206-v1-refresh-verify.md`

## Что изменилось

Скрипт `refresh` в `package.json:19`:

```
git fetch origin && git checkout -f -B work origin/main && npm install --no-audit --no-fund && node scripts/build-portable.js
```

Причина (5 Why): `npm run refresh` падал на `error: Your local changes to the following files would be overwritten by checkout: package-lock.json` → шаг `git switch -C work origin/main` требует чистое дерево → локальный `package-lock.json` изменён предыдущим `npm install` (версии 4.1.0 → 4.2.1) → шаг обновления был несовместим с грязным деревом → команда обрывалась до сборки. Замена `switch` на `checkout -f -B` снимает требование чистого дерева.

## Критерии и результаты (дословно из артефакта verifier)

1. КРИТЕРИЙ 1 — PASS. В строке `19` сценария `refresh` из `origin/main` есть `git checkout -f -B work origin/main` и `node scripts/build-portable.js`. Вхождений `git stash` — `0`.
2. КРИТЕРИЙ 2 — PASS. Изменённых файлов — `0`, расхождение `origin/main...HEAD` — `0 0`.
3. КРИТЕРИЙ 3 — PASS. Найден `1` каталог проекта и `1` Git worktree.
4. КРИТЕРИЙ 4 — PASS. Во временном клоне перед проверкой статус показал ` M package-lock.json`. Команда завершилась с `RC=0`. После неё изменённых файлов — `0`, текущая ветка — `work`.

Доставка: PR #13 влит в `main` squash-слиянием, `main` = `d9cd08c`.

PASSPORT: PASS