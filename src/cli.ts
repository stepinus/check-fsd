#!/usr/bin/env node

import { Command } from 'commander';
import path from 'node:path';
import fs from 'node:fs';
import { ModuleStructureChecker } from './checker.js';
import { formatResults, formatResultsJson, formatResultsShort } from './formatter.js';
import { DEFAULT_CONFIG } from './types.js';

const program = new Command();

program
  .name('check-folders')
  .description('CLI tool to validate TypeScript module export structure')
  .version('1.0.0')
  .option('-d, --dir <path>', 'Target directory to check', process.cwd())
  .option('-v, --verbose', 'Verbose output', false)
  .option('--json', 'Output as JSON', false)
  .option('--no-color', 'Disable colors', false)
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

      // Создать checker с конфигурацией
      const checker = new ModuleStructureChecker({
        targetDir,
        barrelFolders: options.barrelFolders.split(',').map((s: string) => s.trim()),
        maxDepth: parseInt(options.maxDepth, 10),
        ignorePatterns: options.ignore.split(',').map((s: string) => s.trim()),
        allowParentImports: options.allowParentImports,
      });

      // Запустить проверку
      console.log(`Checking modules in: ${targetDir}`);
      console.log('');

      const results = await checker.check();

      // Вывести результаты
      if (options.json) {
        console.log(formatResultsJson(results));
      } else {
        console.log(formatResults(results, { verbose: options.verbose, color: options.color }));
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
