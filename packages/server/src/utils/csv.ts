const dangerousSpreadsheetPrefix = /^[\u0000-\u0020\uFEFF]*[=+\-@]/u;

export function neutralizeSpreadsheetFormula(value: string): string {
  return dangerousSpreadsheetPrefix.test(value) ? `'${value}` : value;
}

function csvCell(value: unknown): string {
  let text: string;
  if (value === null || value === undefined) text = '';
  else if (typeof value === 'object') text = JSON.stringify(value);
  else text = String(value);
  const safe = neutralizeSpreadsheetFormula(text.replaceAll('\0', ''));
  return `"${safe.replaceAll('"', '""')}"`;
}

export function rowsToCsv(rows: readonly Record<string, unknown>[], columns?: readonly string[]): string {
  const resolvedColumns = columns ?? Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  const header = resolvedColumns.map(csvCell).join(',');
  const lines = rows.map((row) => resolvedColumns.map((column) => csvCell(row[column])).join(','));
  return `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
}
