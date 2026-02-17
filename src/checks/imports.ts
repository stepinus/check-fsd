import path from 'node:path';
import fs from 'node:fs';
import { readFile, getRelativePath, isParentImport, parseImports, resolveImportPath } from '../utils.js';
import type { CheckResult, CheckConfig } from '../types.js';

/**
 * Проверить импорты в файле на нарушение правил
 */
export function checkFileImports(
  filePath: string,
  modulePath: string,
  config: CheckConfig
): CheckResult[] {
  const results: CheckResult[] = [];
  const content = readFile(filePath);

  if (!content) return results;

  const imports = parseImports(content, filePath);
  const relativeToModule = path.relative(modulePath, filePath).split(path.sep)[0] !== '..';

  // Проверяем только файлы внутри модуля
  if (!relativeToModule) return results;

  for (const imp of imports) {
    // Пропускаем node_modules и внешние пакеты
    if (!imp.from.startsWith('.') && !imp.from.startsWith('/')) {
      continue;
    }

    // Правило 1: Импорты не должны начинаться с '../' (выход за пределы модуля)
    if (!config.allowParentImports && isParentImport(imp.from)) {
      const resolved = resolveImportPath(imp.from, filePath);

      // Если резолвится за пределами модуля - ошибка
      if (!resolved.startsWith(modulePath)) {
        results.push({
          type: 'error',
          file: filePath,
          line: imp.line,
          message: `Parent import detected: '${imp.from}' imports outside module boundaries`,
          code: 'PARENT_IMPORT',
        });
      }
    }

    // Правило 2: Путь не должен быть слишком глубоким
    const depth = imp.from.split('../').length - 1 + imp.from.split('/').length;
    if (depth > config.maxDepth) {
      results.push({
        type: 'warning',
        file: filePath,
        line: imp.line,
        message: `Import path depth (${depth}) exceeds recommended limit (${config.maxDepth}): '${imp.from}'`,
        code: 'DEEP_IMPORT_PATH',
      });
    }

    // Правило 3: Импорты не должны идти напрямую в подпапки barrel folders
    // Должен быть './components' вместо './components/Component'
    if (isDeepBarrelImport(imp.from, modulePath, config)) {
      results.push({
        type: 'error',
        file: filePath,
        line: imp.line,
        message: `Direct import into barrel folder: '${imp.from}'. Import from barrel index instead`,
        code: 'DEEP_BARREL_IMPORT',
      });
    }
  }

  return results;
}

/**
 * Проверить является ли импорт "глубоким" в barrel папку
 */
function isDeepBarrelImport(
  importPath: string,
  modulePath: string,
  config: CheckConfig
): boolean {
  // Убираем ../ в начале
  const cleanPath = importPath.replace(/^(\.\.\/)+/, '');

  // Проверяем паттерн: ./components/Something или components/Something
  for (const barrel of config.barrelFolders) {
    // Паттерн: barrelName/что-то (но не только barrelName)
    const regex = new RegExp(`^\\.?/?${barrel}/.+$`);

    if (regex.test(cleanPath)) {
      return true;
    }
  }

  return false;
}

/**
 * Проверить все файлы в модуле
 */
export function checkModuleImports(
  modulePath: string,
  config: CheckConfig
): CheckResult[] {
  const results: CheckResult[] = [];

  // Найти все .ts и .tsx файлы в модуле
  const allFiles = getAllTsFiles(modulePath);

  for (const file of allFiles) {
    // Пропускаем index.ts файлы - они проверяются отдельно
    if (path.basename(file) === 'index.ts') {
      continue;
    }

    const fileResults = checkFileImports(file, modulePath, config);
    results.push(...fileResults);
  }

  return results;
}

/**
 * Рекурсивно получить все TypeScript файлы
 */
function getAllTsFiles(dir: string, ignorePatterns: string[] = []): string[] {
  const files: string[] = [];

  if (!fs.existsSync(dir)) return files;

  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    // Проверяем ignore patterns
    if (ignorePatterns.some((pattern) => fullPath.includes(pattern))) {
      continue;
    }

    if (entry.isDirectory()) {
      files.push(...getAllTsFiles(fullPath, ignorePatterns));
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
      // Пропускаем .d.ts файлы
      if (!entry.name.endsWith('.d.ts')) {
        files.push(fullPath);
      }
    }
  }

  return files;
}
