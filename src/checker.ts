import path from 'node:path';
import { findModules, getRelativePath } from './utils.js';
import { checkBarrelIndexFiles, checkModuleIndexFile } from './checks/indexFiles.js';
import { checkModuleImports } from './checks/imports.js';
import {
  checkBarrelExports,
  checkExportConsistency,
  checkBarrelOnlyReexports,
} from './checks/barrelExports.js';
import type { CheckResult, CheckConfig } from './types.js';

/**
 * Главный класс для проверки структуры модулей
 */
export class ModuleStructureChecker {
  private config: CheckConfig;

  constructor(config: Partial<CheckConfig> = {}) {
    this.config = {
      targetDir: config.targetDir || process.cwd(),
      barrelFolders: config.barrelFolders || ['components', 'hooks', 'utils', 'types', 'api', 'constants', 'store'],
      maxDepth: config.maxDepth ?? 4,
      ignorePatterns: config.ignorePatterns || ['node_modules', 'dist', 'build', '.git', 'coverage'],
      allowParentImports: config.allowParentImports ?? false,
    };
  }

  /**
   * Запустить все проверки
   */
  async check(): Promise<CheckResult[]> {
    const allResults: CheckResult[] = [];

    // Найти все модули
    const modules = await findModules(this.config.targetDir, this.config.barrelFolders);

    if (modules.length === 0) {
      return [
        {
          type: 'warning',
          file: this.config.targetDir,
          message: 'No modules found with barrel folders (components, hooks, etc.)',
          code: 'NO_MODULES_FOUND',
        },
      ];
    }

    // Проверить каждый модуль
    for (const modulePath of modules) {
      const moduleResults = await this.checkModule(modulePath);
      allResults.push(...moduleResults);
    }

    return allResults;
  }

  /**
   * Проверить отдельный модуль
   */
  async checkModule(modulePath: string): Promise<CheckResult[]> {
    const results: CheckResult[] = [];

    // 1. Проверить наличие barrel index.ts файлов
    const barrelIndexResults = checkBarrelIndexFiles(modulePath, this.config);
    results.push(...barrelIndexResults);

    // 2. Проверить наличие корневого index.ts
    const moduleIndexResult = checkModuleIndexFile(modulePath);
    if (moduleIndexResult) {
      results.push(moduleIndexResult);
    }

    // 3. Проверить импорты во всех файлах модуля
    const importResults = checkModuleImports(modulePath, this.config);
    results.push(...importResults);

    // 4. Проверить barrel экспорты
    const barrelExportResults = checkBarrelExports(modulePath, this.config);
    results.push(...barrelExportResults);

    // 5. Проверить согласованность экспортов
    const consistencyResults = checkExportConsistency(modulePath, this.config);
    results.push(...consistencyResults);

    // 6. Проверить что в barrel только re-exports
    const reexportResults = checkBarrelOnlyReexports(modulePath, this.config);
    results.push(...reexportResults);

    return results;
  }

  /**
   * Получить конфигурацию
   */
  getConfig(): CheckConfig {
    return { ...this.config };
  }
}
