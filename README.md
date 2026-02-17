# check-folders

CLI tool для проверки структуры экспортов в TypeScript проектах.

## Что проверяет

- **Barrel index files** — наличие `index.ts` в папках `components`, `hooks`, `utils` и др.
- **Parent imports** — импорты не должны выходить за пределы модуля (`../`)
- **Import path depth** — глубина путей импорта не превышает лимит
- **Barrel exports** — в barrel files только re-экспорты, не прямые экспорты из подпапок
- **Export consistency** — экспорты подпапок доступны через корневой `index.ts`

## Установка локально (для системы)

```bash
# Клонировать или скопировать папку check-folders
cd /path/to/check-folders

# Установить зависимости
npm install

# Собрать проект
npm run build

# Ссылка для глобального использования
npm link
```

После этого команда `check-folders` будет доступна из любой директории.

## Использование

Базовая проверка в текущей директории:

```bash
check-folders
```

Проверка конкретной директории:

```bash
check-folders --dir ./src
```

## Опции

| Опция | Описание | По умолчанию |
|-------|----------|--------------|
| `-d, --dir <path>` | Директория для проверки | `.` (текущая) |
| `-v, --verbose` | Подробный вывод | `false` |
| `--json` | Вывод в JSON формате | `false` |
| `--no-color` | Отключить цвета | `false` |
| `--barrel-folders <folders>` | Список barrel папок через запятую | `components,hooks,utils,types,api,constants,store` |
| `--max-depth <number>` | Макс. глубина пути импорта | `4` |
| `--allow-parent-imports` | Разрешить parent imports (`../`) | `false` |
| `--ignore <patterns>` | Игнорируемые паттерны через запятую | `node_modules,dist,build,.git,coverage` |

## Примеры

```bash
# Подробный вывод
check-folders --verbose

# JSON для CI/CD
check-folders --json

# Свой список barrel папок
check-folders --barrel-folders "components,hooks,services"

# Разрешить parent imports
check-folders --allow-parent-imports

# Игнорировать тестовые файлы
check-folders --ignore "node_modules,dist,**/*.test.ts"
```

## Коды ошибок

| Код | Описание |
|-----|----------|
| `MISSING_BARREL_INDEX` | Отсутствует `index.ts` в barrel папке |
| `MISSING_MODULE_INDEX` | Отсутствует `index.ts` в корне модуля |
| `PARENT_IMPORT` | Импорт выходит за пределы модуля |
| `DEEP_IMPORT_PATH` | Путь импорта слишком глубокий |
| `DEEP_BARREL_IMPORT` | Прямой импорт в barrel папку вместо через index |
| `DEEP_BARREL_REEXPORT` | Re-export из глубокой папки в barrel |
| `MISSING_BARREL_REEXPORT` | Barrel папка не реэкспортируется в модуле |
| `DIRECT_EXPORT_IN_BARREL` | Прямой экспорт в barrel index.ts |

## Структура проекта

```
src/
├── cli.ts              # CLI entry point
├── checker.ts          # Main checker class
├── formatter.ts        # Output formatters
├── types.ts            # Type definitions
├── utils.ts            # Helper functions
└── checks/
    ├── indexFiles.ts   # Index file checks
    ├── imports.ts      # Import checks
    └── barrelExports.ts # Barrel export checks
```

## Development

```bash
# Режим разработки с watch
npm run dev

# Запуск без сборки (для тестов)
tsx src/cli.ts

# Тесты (пока не реализованы)
npm test
```
