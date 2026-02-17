import fs from 'node:fs';
import path from 'node:path';
import { glob } from 'glob';
import ts from 'typescript';
import type { ImportInfo, ImportName, ExportInfo, ExportName } from './types.js';

/**
 * Рекурсивно найти все модули в директории
 * Модулем считается папка, содержащая хотя бы одну из barrelFolders
 */
export async function findModules(rootDir: string, barrelFolders: string[]): Promise<string[]> {
  const modules: string[] = [];
  const seen = new Set<string>();

  // Рекурсивно обходим директорию
  function scanDir(dir: string) {
    const normalizedDir = path.normalize(dir);
    if (seen.has(normalizedDir)) return;
    seen.add(normalizedDir);

    if (!fs.existsSync(dir)) return;

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const hasBarrelFolder = entries.some(
      (e) => e.isDirectory() && barrelFolders.includes(e.name)
    );

    // Если это модуль (есть barrel папки), добавляем
    if (hasBarrelFolder) {
      modules.push(normalizedDir);
    }

    // Рекурсивно сканируем подпапки
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const childPath = path.join(dir, entry.name);

        // Пропускаем игнорируемые папки
        if (['node_modules', '.git', 'dist', 'build', 'coverage'].includes(entry.name)) {
          continue;
        }

        scanDir(childPath);
      }
    }
  }

  scanDir(rootDir);

  // Сортируем по глубине - сначала корневые модули
  return modules.sort((a, b) => a.split(path.sep).length - b.split(path.sep).length);
}

/**
 * Получить все подпапки из списка barrelFolders в директории
 */
export function getBarrelSubfolders(
  dir: string,
  barrelFolders: string[]
): Array<{ name: string; path: string }> {
  if (!fs.existsSync(dir)) return [];

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && barrelFolders.includes(e.name))
    .map((e) => ({ name: e.name, path: path.join(dir, e.name) }));
}

/**
 * Считать файл и вернуть его содержимое
 */
export function readFile(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * Проверить существование файла
 */
export function fileExists(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

/**
 * Парсить export из TypeScript кода с помощью TS AST
 */
export function parseExports(content: string, filePath: string): ExportInfo[] {
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  );

  const exports: ExportInfo[] = [];

  ts.forEachChild(sourceFile, (node) => {
    const { line } = getLineAndColumn(sourceFile, node);

    // export { x } from '...' или export * from '...'
    if (ts.isExportDeclaration(node)) {
      const moduleSpecifier = node.moduleSpecifier;
      const from = moduleSpecifier && ts.isStringLiteral(moduleSpecifier) ? moduleSpecifier.text : undefined;

      const names: ExportName[] = [];

      // export * from '...'
      if (node.exportClause && ts.isNamespaceExport(node.exportClause)) {
        names.push({
          name: '*',
          isDefault: false,
          isTypeOnly: node.isTypeOnly ?? false,
        });
      }
      // export { x, y } from '...'
      else if (node.exportClause && ts.isNamedExports(node.exportClause)) {
        for (const element of node.exportClause.elements) {
          names.push({
            name: element.propertyName?.text || element.name.text,
            alias: element.propertyName ? element.name.text : undefined,
            isDefault: false,
            isTypeOnly: node.isTypeOnly ?? false,
          });
        }
      }
      // export {} from '...' (пустой список)
      else if (!node.exportClause) {
        // Пустой экспорт - обычно для побочных эффектов
        names.push({
          name: '*',
          isDefault: false,
          isTypeOnly: node.isTypeOnly ?? false,
        });
      }

      exports.push({
        type: 're-export',
        names,
        from,
        line,
      });
    }

    // export default X
    else if (ts.isExportAssignment(node)) {
      // Пытаемся извлечь имя из выражения для лучшей диагностики
      let name = 'default';

      if (ts.isClassDeclaration(node.expression) || ts.isFunctionDeclaration(node.expression)) {
        if (node.expression.name) {
          name = node.expression.name.text;
        }
      } else if (ts.isIdentifier(node.expression)) {
        name = node.expression.text;
      }

      exports.push({
        type: 'export',
        names: [
          {
            name,
            isDefault: true,
            isTypeOnly: false,
          },
        ],
        line,
      });
    }

    // export const/function/class/type/interface X
    else if (hasExportModifier(node)) {
      const names: ExportName[] = [];

      if (ts.isVariableStatement(node)) {
        // export const x = ..., export const { a, b } = ...
        for (const declaration of node.declarationList.declarations) {
          names.push({
            name: declaration.name.getText(sourceFile),
            isDefault: false,
            isTypeOnly: false,
          });
        }
      } else if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) {
        // export function X() {}, export class X {}
        // export default class X {}, export default function X() {}
        if (node.name) {
          const isDefault =
            ts.canHaveModifiers(node) &&
            (ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword) ?? false);

          names.push({
            name: node.name.text,
            isDefault,
            isTypeOnly: false,
          });
        }
      } else if (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isEnumDeclaration(node)) {
        // export type X = ..., export interface X {}, export enum X {}
        if (node.name) {
          names.push({
            name: node.name.text,
            isDefault: false,
            isTypeOnly: true,
          });
        }
      }

      if (names.length > 0) {
        exports.push({
          type: 'export',
          names,
          line,
        });
      }
    }
  });

  return exports;
}

/**
 * Проверить имеет ли узел модификатор export
 */
function hasExportModifier(node: ts.Node): boolean {
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false)
  );
}

/**
 * Получить строку и столбец для узла
 */
function getLineAndColumn(sourceFile: ts.SourceFile, node: ts.Node): { line: number; column: number } {
  const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
  return { line: line + 1, column: character + 1 };
}

/**
 * Парсить import из TypeScript кода с помощью TS AST
 */
export function parseImports(content: string, filePath: string): ImportInfo[] {
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  );

  const imports: ImportInfo[] = [];

  ts.forEachChild(sourceFile, (node) => {
    if (ts.isImportDeclaration(node)) {
      const moduleSpecifier = node.moduleSpecifier;

      if (!ts.isStringLiteral(moduleSpecifier)) {
        return;
      }

      const importPath = moduleSpecifier.text;
      const isTypeOnly = node.importClause?.isTypeOnly ?? false;
      const names: ImportName[] = [];

      // Извлекаем информацию из ImportClause
      if (node.importClause) {
        const clause = node.importClause;

        // Default import: import X from '...'
        if (clause.name) {
          names.push({
            name: clause.name.text,
            isDefault: true,
            isNamespace: false,
          });
        }

        // Named imports: import { A, B as C } from '...' или namespace: import * as X from '...'
        if (clause.namedBindings) {
          if (ts.isNamedImports(clause.namedBindings)) {
            // { A, B as C }
            for (const element of clause.namedBindings.elements) {
              names.push({
                name: element.propertyName?.text || element.name.text,
                alias: element.propertyName ? element.name.text : undefined,
                isDefault: false,
                isNamespace: false,
              });
            }
          } else if (ts.isNamespaceImport(clause.namedBindings)) {
            // * as X
            names.push({
              name: clause.namedBindings.name.text,
              isDefault: false,
              isNamespace: true,
            });
          }
        }
      }

      const { line } = getLineAndColumn(sourceFile, node);

      imports.push({
        from: importPath,
        line,
        isTypeOnly,
        names,
      });
    }
  });

  return imports;
}

/**
 * Нормализовать путь импорта относительно файла
 */
export function resolveImportPath(importPath: string, fromFile: string): string {
  const fromDir = path.dirname(fromFile);

  // Убрать расширение если есть
  const cleanImport = importPath.replace(/\.ts$|\.tsx$|\.js$|\.jsx$/, '');

  // Если начинается с . или .. - относительный путь
  if (cleanImport.startsWith('.')) {
    return path.normalize(path.join(fromDir, cleanImport));
  }

  // node_modules или алиас - возвращаем как есть
  return cleanImport;
}

/**
 * Проверить является ли путь parent import (выходит за пределы модуля)
 */
export function isParentImport(importPath: string): boolean {
  // Убираем кавычки если есть
  const cleaned = importPath.replace(/['"]/g, '');

  // Parent import начинается с ../
  return cleaned.startsWith('../');
}

/**
 * Проверить глубину пути
 */
export function getPathDepth(filePath: string, maxDepth: number): boolean {
  const parts = filePath.split(path.sep).filter(Boolean);

  // Считаем сегменты после src/shared и т.д.
  let depth = 0;
  const interestingParts = ['src', 'lib', 'app', 'shared'];

  for (const part of parts) {
    if (interestingParts.includes(part)) {
      depth = parts.indexOf(part);
      break;
    }
  }

  return parts.length - depth <= maxDepth;
}

/**
 * Относительный путь от root к file
 */
export function getRelativePath(root: string, file: string): string {
  return path.relative(root, file).replace(/\\/g, '/');
}
