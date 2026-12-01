import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { App } from '../App';
import { AppProviders } from '../state/app-providers';
import type { Severity } from '../types';
import { demoVulnerabilities } from './demo-data';

// CVSS v3 qualitative bands.
function cvssBand(score: number): Severity {
  if (score === 0) return 'NONE';
  if (score < 4) return 'LOW';
  if (score < 7) return 'MEDIUM';
  if (score < 9) return 'HIGH';
  return 'CRITICAL';
}

describe('browser demo records', () => {
  it('keep severity, percentile, and the priority breakdown consistent with the CVSS and EPSS they show', () => {
    for (const record of demoVulnerabilities) {
      const factor = (key: string) => record.priority.factors.find((item) => item.key === key)?.evidence;
      if (record.cvss !== null) {
        expect(record.severity, record.id).toBe(cvssBand(record.cvss));
        expect(factor('cvss'), record.id).toBe(`Synthetic CVSS ${record.cvss.toFixed(1)}`);
      }
      if (record.epss !== null) {
        expect(factor('epss'), record.id).toBe(`Synthetic EPSS ${(record.epss * 100).toFixed(1)}%`);
        expect(record.epssPercentile ?? 0, record.id).toBeGreaterThanOrEqual(record.epss);
      }
    }
  });
});

describe('remediation preview wording', () => {
  it('uses the singular when one failed verification is reopened', async () => {
    window.history.replaceState(null, '', '#/remediation');
    render(createElement(AppProviders, null, createElement(App)));
    expect(await screen.findByText('1 failed verification remains reopened until corrected.')).toBeTruthy();
  });
});
