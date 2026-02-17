/**
 * Типы для системы проверки экспортов
 */

export interface CheckResult {
  type: 'error' | 'warning' | 'success';
  file: string;
  message: string;
  line?: number;
  code?: string;
}

export interface ModuleInfo {
  path: string;
  name: string;
  hasIndex: boolean;
  subfolders: SubfolderInfo[];
}

export interface SubfolderInfo {
  name: string;
  path: string;
  hasIndex: boolean;
  exports: ExportInfo[];
}

export interface ExportInfo {
  type: 'export' | 're-export';
  names: ExportName[];
  from?: string;
  line: number;
}

export interface ExportName {
  name: string;
  alias?: string;
  isDefault: boolean;
  isTypeOnly: boolean;
}

export interface ImportInfo {
  from: string;
  line: number;
  isTypeOnly: boolean;
  names: ImportName[];
}

export interface ImportName {
  name: string;
  alias?: string;
  isDefault: boolean;
  isNamespace: boolean;
}

export interface CheckConfig {
  targetDir: string;
  barrelFolders: string[];
  maxDepth: number;
  ignorePatterns: string[];
  allowParentImports: boolean;
  changedFiles?: string[];  // Список файлов для проверки (git-only)
}

export const DEFAULT_CONFIG: CheckConfig = {
  targetDir: process.cwd(),
  barrelFolders: ['components', 'hooks', 'utils', 'types', 'api', 'constants', 'store'],
  maxDepth: 4,
  ignorePatterns: ['node_modules', 'dist', 'build', '.git', 'coverage'],
  allowParentImports: false,
};
