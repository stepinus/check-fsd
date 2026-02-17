#!/usr/bin/env node

import { Command } from 'commander';
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { ModuleStructureChecker } from './checker.js';
import { formatResults, formatResultsJson, formatResultsShort } from './formatter.js';
import { DEFAULT_CONFIG } from './types.js';

const program = new Command();

/**
 * Получить список изменённых файлов в git
 */
async function getGitChangedFiles(dir: string, stagedOnly: boolean = false): Promise<string[]> {
  try {
    const gitDir = findGitRoot(dir);
    if (!gitDir) {
      console.error('Not a git repository');
      return [];
    }

    // git diff --name-only для всех изменений или git diff --cached --name-only для staged
    const command = stagedOnly
      ? 'git diff --cached --name-only'
      : 'git diff --name-only';

    const result = execSync(command, {
      cwd: gitDir,
      encoding: 'utf-8',
    });

    // Фильтруем только .ts и .tsx файлы в целевой директории
    const changedFiles = result
      .trim()
      .split('\n')
      .filter(Boolean)
      .filter((file) => file.endsWith('.ts') || file.endsWith('.tsx'))
      .map((file) => path.resolve(gitDir, file))
      .filter((file) => file.startsWith(dir));

    return changedFiles;
  } catch (error) {
    // Если git не доступен или нет репозитория - возвращаем пустой массив
    return [];
  }
}

/**
 * Найти корень git репозитория
 */
function findGitRoot(dir: string): string | null {
  let current = dir;
  while (current !== path.parse(current).root) {
    const gitPath = path.join(current, '.git');
    if (fs.existsSync(gitPath)) {
      return current;
    }
    current = path.dirname(current);
  }
  return null;
}

program
  .name('check-fsd')
  .description('CLI tool to validate TypeScript module export structure')
  .version('1.0.0')
  .option('-d, --dir <path>', 'Target directory to check', process.cwd())
  .option('-v, --verbose', 'Verbose output', false)
  .option('--json', 'Output as JSON', false)
  .option('--no-color', 'Disable colors', false)
  .option('--linkable', 'Make file paths clickable in terminal', false)
  .option('--git-only', 'Check only files changed in git', false)
  .option('--git-staged', 'Check only staged files (git)', false)
  .option('--barrel-folders <folders>', 'Comma-separated list of barrel folders', DEFAULT_CONFIG.barrelFolders.join(','))
  .option('--max-depth <number>', 'Maximum import path depth', DEFAULT_CONFIG.maxDepth.toString())
  .option('--allow-parent-imports', 'Allow parent imports (..)', false)
  .option('--ignore <patterns>', 'Comma-separated ignore patterns', DEFAULT_CONFIG.ignorePatterns.join(','))
  .action(async (options) => {
    try {
      // Проверить что директория существует
      const targetDir = path.resolve(options.dir);
      if (!fs.existsSync(targetDir)) {
        console.error(`Error: Directory not found: ${targetDir}`);
        process.exit(1);
      }

      // Получить список файлов для проверки (если включён git-only)
      let changedFiles: string[] = [];
      if (options.gitOnly || options.gitStaged) {
        changedFiles = await getGitChangedFiles(targetDir, options.gitStaged);
        if (changedFiles.length === 0) {
          console.log('No changed files found in git');
          process.exit(0);
        }
        console.log(`Checking ${changedFiles.length} changed file(s) in git...`);
      } else {
        console.log(`Checking modules in: ${targetDir}`);
      }
      console.log('');

      // Создать checker с конфигурацией
      const checker = new ModuleStructureChecker({
        targetDir,
        barrelFolders: options.barrelFolders.split(',').map((s: string) => s.trim()),
        maxDepth: parseInt(options.maxDepth, 10),
        ignorePatterns: options.ignore.split(',').map((s: string) => s.trim()),
        allowParentImports: options.allowParentImports,
        changedFiles, // Передаём список файлов для проверки
      });

      // Запустить проверку
      const results = await checker.check();

      // Вывести результаты
      if (options.json) {
        console.log(formatResultsJson(results));
      } else {
        console.log(formatResults(results, {
          verbose: options.verbose,
          color: options.color,
          linkable: options.linkable,
        }));
      }

      // Exit code
      const hasErrors = results.some((r) => r.type === 'error');
      process.exit(hasErrors ? 1 : 0);

    } catch (error) {
      console.error('Error running check:', error);
      process.exit(1);
    }
  });

program.parse();
