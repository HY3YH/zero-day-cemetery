import { render, screen, waitFor } from '@testing-library/react';
// Source cards in browser demo mode must not borrow a timestamp for sources nothing contacted.
import { createElement } from 'react';
import { App } from '../App';
import { AppProviders } from '../state/app-providers';
import { provenanceKind } from './api-client';

describe('provenance labels', () => {
  it('calls only the fixed feed adapters live and keeps imports local', () => {
    for (const feed of ['NVD', 'CISA KEV', 'FIRST EPSS', 'OSV']) expect(provenanceKind(feed, false)).toBe('live');
    expect(provenanceKind('local-import', false)).toBe('local-import');
    expect(provenanceKind('Team spreadsheet', false)).toBe('local-import');
    expect(provenanceKind('nvd-mirror', false)).toBe('local-import');
  });

  it('labels synthetic provenance by flag or by name', () => {
    expect(provenanceKind('synthetic-seed', true)).toBe('synthetic-seed');
    expect(provenanceKind('Synthetic Scenario Registry', false)).toBe('synthetic-seed');
    expect(provenanceKind('NVD', true)).toBe('synthetic-seed');
  });
});

describe('browser demo source cards', () => {
  it('never show a retrieval time for sources that were not contacted', async () => {
    window.history.replaceState(null, '', '#/intelligence');
    render(createElement(AppProviders, null, createElement(App)));
    await waitFor(() => expect(screen.getAllByText('Never retrieved')).toHaveLength(4));
    const cards = Array.from(document.querySelectorAll('.source-card'));
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(card.textContent).toContain('Never retrieved');
      expect(card.textContent).not.toMatch(/UTC/u);
    }
  });
});
