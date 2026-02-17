import path from 'node:path';
import { readFile, getBarrelSubfolders, parseExports, getRelativePath } from '../utils.js';
import type { CheckResult, CheckConfig } from '../types.js';

/**
 * Проверить barrel экспорты в index.ts файлах
 *
 * Правило: В barrel index.ts (например components/index.ts)
 * должны быть только re-экспорты из подпапок, а не прямые экспорты
 */
export function checkBarrelExports(
  modulePath: string,
  config: CheckConfig
): CheckResult[] {
  const results: CheckResult[] = [];

  const subfolders = getBarrelSubfolders(modulePath, config.barrelFolders);

  for (const { name: barrelName, path: barrelPath } of subfolders) {
    const indexPath = path.join(barrelPath, 'index.ts');
    const content = readFile(indexPath);

    if (!content) continue;

    const exports = parseExports(content, indexPath);

    for (const exp of exports) {
      // Для barrel index.ts проверяем:
      // - Не должно быть прямых экспортов из подпапок
      // - Должны быть только re-exports из текущей папки или подпапок

      if (exp.type === 're-export') {
        const fromPath = exp.from as string;

        // Проверка: export { X } from './components/SubComponent'
        // Должно быть: export { X } from './SubComponent'
        for (const barrel of config.barrelFolders) {
          // Паттерн: ./barrelName/что-то
          const deepPattern = new RegExp(`^\\.\\./${barrel}/.+$`);

          if (deepPattern.test(fromPath)) {
            results.push({
              type: 'error',
              file: indexPath,
              line: exp.line,
              message: `Deep re-export in barrel: '${fromPath}'. Re-export from direct child folders only`,
              code: 'DEEP_BARREL_REEXPORT',
            });
          }
        }

        // Проверка: export { X } from './Something' где Something - это файл, а не папка
        // В barrel index.ts лучше экспортировать только из подпапок
        if (fromPath.startsWith('./') && !fromPath.includes('..')) {
          // Это может быть либо подпапка, либо файл в той же директории
          // Для barrel папок лучше экспортировать только из подпапок
          const localName = fromPath.slice(2);
          const fullPath = path.join(barrelPath, localName);

          // Если это файл (не папка с index.ts) - предупреждение
          if (!fullPath.endsWith('.ts') && !fullPath.endsWith('.tsx')) {
            // Может быть папкой или файлом без расширения
          }
        }
      }
    }
  }

  return results;
}

/**
 * Проверить согласованность экспортов в модуле
 *
 * Правило: Всё что экспортируется из barrel folders (components, hooks и т.д.)
 * должно быть доступно через корневой index.ts модуля
 */
export function checkExportConsistency(
  modulePath: string,
  config: CheckConfig
): CheckResult[] {
  const results: CheckResult[] = [];

  const moduleIndexPath = path.join(modulePath, 'index.ts');
  const moduleContent = readFile(moduleIndexPath);

  if (!moduleContent) {
    // Если нет index.ts - пропускаем эту проверку
    return results;
  }

  const moduleExports = parseExports(moduleContent, moduleIndexPath);

  // Собираем все re-export пути из корневого index.ts
  const reExportPaths = new Set<string>();
  for (const exp of moduleExports) {
    if (exp.type === 're-export' && typeof exp.from === 'string') {
      reExportPaths.add(exp.from.replace(/^\.\//, '').replace(/\/$/, ''));
    }
  }

  // Проверяем что все barrel folders реэкспортируются
  const subfolders = getBarrelSubfolders(modulePath, config.barrelFolders);

  for (const { name: barrelName, path: barrelPath } of subfolders) {
    const barrelIndexExists = path.join(barrelPath, 'index.ts');

    // Если barrel index существует, он должен быть реэкспортирован в модуле
    if (barrelIndexExists) {
      const expectedReexport = barrelName;

      if (!reExportPaths.has(expectedReexport)) {
        results.push({
          type: 'warning',
          file: moduleIndexPath,
          message: `Barrel folder '${barrelName}' exists but is not re-exported from module index. Add: export * from './${barrelName}'`,
          code: 'MISSING_BARREL_REEXPORT',
        });
      }
    }
  }

  return results;
}

/**
 * Проверить что в barrel index.ts нет "прямых" экспортов (не re-export)
 * В barrel файлах должны быть только re-exports
 */
export function checkBarrelOnlyReexports(
  modulePath: string,
  config: CheckConfig
): CheckResult[] {
  const results: CheckResult[] = [];

  const subfolders = getBarrelSubfolders(modulePath, config.barrelFolders);

  for (const { name: barrelName, path: barrelPath } of subfolders) {
    const indexPath = path.join(barrelPath, 'index.ts');
    const content = readFile(indexPath);

    if (!content) continue;

    const exports = parseExports(content, indexPath);

    // Проверяем есть ли прямые экспорты (не re-export)
    const directExports = exports.filter((e) => e.type === 'export');

    if (directExports.length > 0) {
      // В barrel index.ts не должно быть прямых определений
      // Это подозрительно - возможно, должен быть отдельный файл
      results.push({
        type: 'warning',
        file: indexPath,
        message: `Barrel index.ts contains direct exports. Consider moving implementations to separate files`,
        code: 'DIRECT_EXPORT_IN_BARREL',
      });
    }
  }

  return results;
}
