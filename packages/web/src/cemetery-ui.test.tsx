import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';
import { AppProviders } from './state/app-providers';

const CVE_NAME = /CVE-\d{4}-\d+/;

function renderCemetery() {
  return render(<AppProviders><App/></AppProviders>);
}

async function findGraves() {
  return screen.findAllByRole('button', { name: CVE_NAME });
}

function graveLabels() {
  return screen.getAllByRole('button', { name: CVE_NAME }).map((grave) => grave.getAttribute('aria-label') ?? '');
}

/** Reads a metric exactly as printed on the grave ("8.4", "51.2%", "N/A", "YES"). */
function metricText(grave: HTMLElement, metric: 'CVSS' | 'EPSS' | 'KEV') {
  return within(grave).getByText(metric).parentElement?.querySelector('b')?.textContent ?? '';
}

function numeric(value: string) {
  return value === 'N/A' ? null : Number.parseFloat(value);
}

describe('cemetery sorting', () => {
  it('reorders graves by CVSS without changing any official state or priority', async () => {
    const user = userEvent.setup();
    renderCemetery();
    await findGraves();
    const sort = screen.getByLabelText('Sort graves by') as HTMLSelectElement;
    expect(Array.from(sort.options).map((option) => option.textContent)).toEqual(['Internal priority', 'CVSS score', 'EPSS probability', 'Newest published']);
    expect(sort.value).toBe('priority');
    expect(screen.getByText('Sorted by internal priority · keyboard navigable')).toBeTruthy();

    await user.selectOptions(screen.getByLabelText('Severity'), 'HIGH');
    const byPriority = graveLabels();
    expect(byPriority.length).toBeGreaterThan(1);

    await user.selectOptions(sort, 'CVSS score');
    const byCvss = graveLabels();
    expect(byCvss[0]).not.toBe(byPriority[0]);
    expect(screen.getByText('Sorted by CVSS score · keyboard navigable')).toBeTruthy();
    expect(screen.getByText(/CVSS is severity, not evidence of exploitation/)).toBeTruthy();

    const cvss = screen.getAllByRole('button', { name: CVE_NAME }).map((grave) => numeric(metricText(grave, 'CVSS')) ?? -1);
    expect(cvss[0]).toBe(Math.max(...cvss));
    // Same records with the same official states and priorities, only in a different order.
    expect([...byCvss].sort()).toEqual([...byPriority].sort());
  });

  it('lists missing EPSS values last and keeps arrow keys in the visual order', async () => {
    const user = userEvent.setup();
    renderCemetery();
    await findGraves();
    await user.selectOptions(screen.getByLabelText('Sort graves by'), 'EPSS probability');

    const graves = screen.getAllByRole('button', { name: CVE_NAME });
    const epss = graves.map((grave) => numeric(metricText(grave, 'EPSS')));
    const firstMissing = epss.indexOf(null);
    expect(firstMissing).toBeGreaterThan(0);
    expect(epss.slice(firstMissing).every((value) => value === null)).toBe(true);
    const known = epss.slice(0, firstMissing) as number[];
    expect(known).toEqual([...known].sort((a, b) => b - a));

    graves[0]?.focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(graves[1]);
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(graves.at(-1));
  });
});

describe('cemetery quick filters', () => {
  it('narrows the graves, reports the pressed state, and combines with other filters', async () => {
    const user = userEvent.setup();
    renderCemetery();
    expect(await findGraves()).toHaveLength(48);

    const group = screen.getByRole('group', { name: 'Quick filters' });
    expect(within(group).getAllByRole('button').map((button) => button.textContent)).toEqual(['Known exploited', 'Reopened', 'Awaiting verification', 'Internet-exposed', 'Missing data']);
    const knownExploited = within(group).getByRole('button', { name: 'Known exploited' });
    expect(knownExploited.getAttribute('aria-pressed')).toBe('false');

    await user.click(knownExploited);
    expect(knownExploited.getAttribute('aria-pressed')).toBe('true');
    const labels = graveLabels();
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.length).toBeLessThan(48);
    expect(labels.every((label) => label.includes('official state Known Exploited'))).toBe(true);
    expect(document.getElementById('result-count')?.textContent).toBe(`${labels.length} of 48 loaded records`);

    // Quick filters are AND-combined: no grave is both Known Exploited and Reopened.
    await user.click(within(group).getByRole('button', { name: 'Reopened' }));
    expect(screen.queryAllByRole('button', { name: CVE_NAME })).toHaveLength(0);
    expect(screen.getByText('No graves match these filters')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(within(group).getAllByRole('button').every((button) => button.getAttribute('aria-pressed') === 'false')).toBe(true);
    expect(screen.getAllByRole('button', { name: CVE_NAME })).toHaveLength(48);
  });
});

describe('cemetery evidence labels', () => {
  it('labels every grave as a synthetic record, also for screen readers', async () => {
    renderCemetery();
    const graves = await findGraves();
    for (const grave of graves) {
      expect(within(grave).getByText('Synthetic record')).toBeTruthy();
      expect(document.getElementById(grave.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Synthetic record');
    }
    const kevGraves = graves.filter((grave) => metricText(grave, 'KEV') === 'YES');
    expect(kevGraves.length).toBeGreaterThan(0);
    expect(kevGraves.every((grave) => within(grave).queryByText('synthetic flag') !== null)).toBe(true);
  });
});

describe('cemetery guidance', () => {
  it('explains the ornaments in a native collapsible legend', async () => {
    renderCemetery();
    await findGraves();
    const summary = screen.getByText('How to read a grave').closest('summary');
    expect(summary).toBeTruthy();
    const legend = summary?.closest('details') as HTMLDetailsElement;
    expect(legend.open).toBe(false);
    for (const state of ['Known Exploited', 'Critical', 'Watchlist', 'Remediation In Progress', 'Remediated', 'Reopened', 'Dormant']) {
      expect(within(legend).getByText(state)).toBeTruthy();
    }
    expect(within(legend).getByText('Ornaments are fictional presentation. The text on each grave is the record.')).toBeTruthy();
  });

  it('remembers that the first-visit card was dismissed', async () => {
    const user = userEvent.setup();
    const view = renderCemetery();
    await findGraves();
    const card = screen.getByRole('heading', { name: 'Three things to try' }).closest('section') as HTMLElement;
    expect(within(card).getAllByRole('button').map((button) => button.textContent)).toEqual(['Got it']);
    expect(within(card).queryAllByRole('link')).toHaveLength(0);
    // Graves stay the only controls named with a CVE ID, and navigation labels stay unique.
    expect(screen.getAllByRole('button', { name: CVE_NAME }).every((button) => button.dataset.grave === 'true')).toBe(true);
    expect(screen.getAllByRole('button', { name: 'Patch Necromancer' })).toHaveLength(1);

    await user.click(within(card).getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('heading', { name: 'Three things to try' })).toBeNull();
    expect(window.localStorage.getItem('zdc.welcome.v1')).not.toBeNull();

    view.unmount();
    renderCemetery();
    expect(await findGraves()).toHaveLength(48);
    expect(screen.queryByRole('heading', { name: 'Three things to try' })).toBeNull();
  });

  it('keeps the operational summary when ghost commentary is turned off', async () => {
    window.localStorage.setItem('zdc.settings.v1', JSON.stringify({ humorEnabled: false }));
    renderCemetery();
    await findGraves();
    expect(screen.getByText(/^OPERATIONAL SUMMARY · CVE-\d{4}-\d+$/)).toBeTruthy();
    expect(screen.queryByText(/GHOST COMMENTARY/)).toBeNull();
    expect(document.querySelector('.cem-ghost-svg')).toBeNull();
  });
});
