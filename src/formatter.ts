import chalk from 'chalk';
import path from 'node:path';
import type { CheckResult } from './types.js';

export interface FormatterOptions {
  verbose?: boolean;
  color?: boolean;
  linkable?: boolean;  // Кликабельные ссылки в терминале (VSCode)
}

type ChalkType = typeof chalk;

/**
 * Форматировать результаты проверки для вывода в консоль
 */
export function formatResults(
  results: CheckResult[],
  options: FormatterOptions = {}
): string {
  const { verbose = false, color = true, linkable = false } = options;

  // Применить или отключить цвета
  const c: ChalkType = color ? chalk : (chalk as unknown) as ChalkType;

  if (results.length === 0) {
    return c.green('✓ No issues found!');
  }

  const byType = {
    error: results.filter((r) => r.type === 'error'),
    warning: results.filter((r) => r.type === 'warning'),
    success: results.filter((r) => r.type === 'success'),
  };

  const lines: string[] = [];

  // Заголовок
  lines.push('');
  lines.push(c.bold('Module Structure Check Results'));
  lines.push(c.gray('─'.repeat(50)));
  lines.push('');

  // Ошибки
  if (byType.error.length > 0) {
    lines.push(c.red.bold(`❌ Errors (${byType.error.length})`));
    lines.push('');

    for (const result of byType.error) {
      lines.push(formatResult(result, c, verbose, linkable));
      lines.push('');
    }
  }

  // Предупреждения
  if (byType.warning.length > 0) {
    lines.push(c.yellow.bold(`⚠️  Warnings (${byType.warning.length})`));
    lines.push('');

    for (const result of byType.warning) {
      lines.push(formatResult(result, c, verbose, linkable));
      lines.push('');
    }
  }

  // Итого
  const errorCount = byType.error.length;
  const warningCount = byType.warning.length;

  lines.push(c.gray('─'.repeat(50)));
  lines.push(
    c.bold(
      `Total: ${errorCount} error${errorCount !== 1 ? 's' : ''}, ${warningCount} warning${warningCount !== 1 ? 's' : ''}`
    )
  );

  return lines.join('\n');
}

function formatResult(result: CheckResult, c: ChalkType, verbose: boolean, linkable: boolean = false): string {
  const lines: string[] = [];

  const icon = result.type === 'error' ? c.red('✖') : c.yellow('⚠');

  // Файл и строка
  const location = path.basename(result.file);
  const lineInfo = result.line ? `:${result.line}` : '';

  if (linkable && !process.env.CI) {
    // Кликабельная ссылка в формате VSCode: file:///путь:строка:столбец
    const lineNumber = result.line || 1;
    const clickablePath = `\x1b]8;;file://${result.file}:${lineNumber}:1\x07${c.bold(location)}${lineInfo}\x1b]8;;\x07`;
    lines.push(`${icon} ${clickablePath}`);
  } else {
    lines.push(`${icon} ${c.bold(location)}${lineInfo}`);
  }

  // Полный путь при verbose
  if (verbose) {
    lines.push(c.gray(`   ${result.file}`));
  }

  // Сообщение
  lines.push(`   ${result.message}`);

  // Код ошибки
  if (result.code) {
    lines.push(c.gray(`   [${result.code}]`));
  }

  return lines.join('\n');
}

/**
 * JSON форматтер для CI/CD
 */
export function formatResultsJson(results: CheckResult[]): string {
  return JSON.stringify(
    {
      total: results.length,
      errors: results.filter((r) => r.type === 'error').length,
      warnings: results.filter((r) => r.type === 'warning').length,
      results: results.map((r) => ({
        type: r.type,
        file: r.file,
        line: r.line,
        code: r.code,
        message: r.message,
      })),
    },
    null,
    2
  );
}

/**
 * Короткий форматтер для быстрого вывода
 */
export function formatResultsShort(results: CheckResult[]): string {
  if (results.length === 0) {
    return chalk.green('✓ No issues');
  }

  const errors = results.filter((r) => r.type === 'error').length;
  const warnings = results.filter((r) => r.type === 'warning').length;

  if (errors > 0) {
    return chalk.red(`✖ ${errors} error${errors > 1 ? 's' : ''}`);
  }

  return chalk.yellow(`⚠ ${warnings} warning${warnings > 1 ? 's' : ''}`);
}
