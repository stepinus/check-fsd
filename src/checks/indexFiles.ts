import path from 'node:path';
import { fileExists, getBarrelSubfolders, getRelativePath } from '../utils.js';
import type { CheckResult, CheckConfig, ModuleInfo } from '../types.js';

/**
 * Проверить что все barrel папки имеют index.ts
 */
export function checkBarrelIndexFiles(
  modulePath: string,
  config: CheckConfig
): CheckResult[] {
  const results: CheckResult[] = [];

  const subfolders = getBarrelSubfolders(modulePath, config.barrelFolders);

  for (const { name, path: folderPath } of subfolders) {
    const indexPath = path.join(folderPath, 'index.ts');

    if (!fileExists(indexPath)) {
      results.push({
        type: 'error',
        file: folderPath,
        message: `Missing index.ts in barrel folder '${name}'`,
        code: 'MISSING_BARREL_INDEX',
      });
    }
  }

  return results;
}

/**
 * Проверить что корневой index.ts существует в модуле
 */
export function checkModuleIndexFile(modulePath: string): CheckResult | null {
  const indexPath = path.join(modulePath, 'index.ts');

  if (!fileExists(indexPath)) {
    return {
      type: 'warning',
      file: modulePath,
      message: 'Module does not have index.ts',
      code: 'MISSING_MODULE_INDEX',
    };
  }

  return null;
}

/**
 * Собрать информацию о модуле
 */
export function collectModuleInfo(
  modulePath: string,
  config: CheckConfig
): ModuleInfo {
  const subfolders = getBarrelSubfolders(modulePath, config.barrelFolders);

  return {
    path: modulePath,
    name: path.basename(modulePath),
    hasIndex: fileExists(path.join(modulePath, 'index.ts')),
    subfolders: subfolders.map(({ name, path: folderPath }) => ({
      name,
      path: folderPath,
      hasIndex: fileExists(path.join(folderPath, 'index.ts')),
      exports: [], // Заполняется в других проверках
    })),
  };
}
