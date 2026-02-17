/**
 * check-folders
 *
 * CLI tool для проверки структуры экспортов в TypeScript проектах
 *
 * Проверяет:
 * - Наличие index.ts в barrel папках (components, hooks, utils и т.д.)
 * - Отсутствие parent imports (выход за пределы модуля)
 * - Глубину путей импорта
 * - Корректность barrel экспортов
 * - Согласованность экспортов между подпапками и корнем модуля
 */

export { ModuleStructureChecker } from './checker.js';
export { formatResults, formatResultsJson, formatResultsShort } from './formatter.js';
export * from './types.js';
export * from './utils.js';
export * from './checks/indexFiles.js';
export * from './checks/imports.js';
export * from './checks/barrelExports.js';
