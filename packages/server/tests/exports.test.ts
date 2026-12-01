import { describe, expect, it } from 'vitest';
import { neutralizeSpreadsheetFormula, rowsToCsv } from '../src/utils/csv.js';

describe('safe CSV exports', () => {
  it.each(['=1+1', '+SUM(A1:A2)', '-10+20', '@IMPORTXML("x")'])(
    'neutralizes spreadsheet formula prefix %s',
    (value) => expect(neutralizeSpreadsheetFormula(value)).toBe(`'${value}`),
  );

  it('quotes fields, removes NULs, and neutralizes formulas', () => {
    const csv = rowsToCsv([{ actor: '=CMD()', note: 'hello,"world"\0' }], ['actor', 'note']);
    expect(csv).toContain('"\'=CMD()"');
    expect(csv).toContain('"hello,""world"""');
    expect(csv).not.toContain('\0');
  });
});
