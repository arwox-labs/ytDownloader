# Локальные правила ytDownloader

## Стек
- Node.js и JavaScript; приложение построено на Electron (`main.js`, `preload.js`).
- TypeScript используется для описаний типов (`src/types.d.ts`, `tsconfig.json`); интерфейс использует HTML и CSS.
- Зависимости и скрипты объявлены в `package.json`; lock-файл — `package-lock.json`.

## Команды
- Запуск: `npm start`.
- Тесты Playwright: `npm test`.
- Отладочный запуск: `npm run debug`.
- Сборка: `npm run windows`, `npm run linux`, `npm run mac`.
- Сборка portable: `npm run portable`.
- Установка зависимостей: уточнить по манифесту.

## Границы
- Не помещать секреты и локальные учётные данные в репозиторий.
- Не редактировать выходные артефакты сборки; каталога выпуска в исходниках сейчас нет.
- Соблюдать разделение процессов Electron и renderer, описанное в архитектуре.
- Глобальные правила рабочего пространства: `../AGENTS.md`.

## Архитектура
Подробная структура каталогов и точки входа: [`docs/architecture.md`](docs/architecture.md).
Контракт инициализации: версия 1, 2026-12-06.
