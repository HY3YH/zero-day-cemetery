import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { App } from './App';
import { AppProviders } from './state/app-providers';

function renderApp() {
  return render(<AppProviders><App/></AppProviders>);
}

describe('application navigation', () => {
  it('navigates between every integrated workspace view', async () => {
    const user = userEvent.setup();
    renderApp();
    expect(await screen.findByRole('heading', { name: 'The living cemetery' })).toBeTruthy();

    const destinations = [
      ['Threat Intelligence', 'Signals with receipts'],
      ['Zombie Outbreak Simulator', 'Zombie outbreak simulator'],
      ['AI Gravedigger', 'Ask the evidence, not the fog'],
      ['Patch Necromancer', 'Bring risk back under control'],
      ['Asset Inventory', 'Know what carries the risk'],
      ['Reports', 'Operational truth, export ready'],
      ['Settings', 'Set the rules of the grounds'],
    ] as const;

    for (const [navigationLabel, heading] of destinations) {
      await user.click(screen.getByRole('button', { name: navigationLabel }));
      expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
    }
  });

  it('opens a newly selected view at the top instead of the previous scroll position', async () => {
    const user = userEvent.setup();
    const rootScrollWrites: number[] = [];
    const scrollTopSetter = vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function record(this: Element, value: number) {
      if (this === document.documentElement) rootScrollWrites.push(value);
    });
    try {
      renderApp();
      await screen.findByRole('heading', { name: 'The living cemetery' });
      expect(rootScrollWrites).toEqual([]);

      await user.click(screen.getByRole('button', { name: 'Zombie Outbreak Simulator' }));
      expect(await screen.findByRole('heading', { name: 'Zombie outbreak simulator' })).toBeTruthy();
      await waitFor(() => expect(rootScrollWrites).toEqual([0]));
      // The jump to the top must not inherit the global smooth scrolling.
      expect(document.documentElement.style.scrollBehavior).toBe('');
    } finally {
      scrollTopSetter.mockRestore();
    }
  });
});

describe('core accessibility', () => {
  it('provides landmarks, a skip link, exact state text, and semantic grave buttons', async () => {
    renderApp();
    await screen.findByRole('heading', { name: 'The living cemetery' });
    expect(screen.getByRole('link', { name: 'Skip to main content' }).getAttribute('href')).toBe('#main-content');
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeTruthy();
    expect(screen.getByRole('main').getAttribute('id')).toBe('main-content');
    expect((await screen.findByTestId('synthetic-banner')).textContent).toContain('Synthetic demonstration data is active');

    const graves = screen.getAllByRole('button', { name: /CVE-\d{4}-\d+/ });
    expect(graves).toHaveLength(48);
    expect(graves[0]?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(within(graves[0] as HTMLElement).getByText('Official evidence state')).toBeTruthy();
    expect(within(graves[0] as HTMLElement).getByText('Fictional presentation')).toBeTruthy();
  });

  it('opens a rich evidence dialog and restores focus on close', async () => {
    const user = userEvent.setup();
    renderApp();
    const grave = (await screen.findAllByRole('button', { name: /CVE-\d{4}-\d+/ }))[0] as HTMLButtonElement;
    await user.click(grave);
    const dialog = screen.getByRole('dialog', { name: /CVE-/ });
    expect(within(dialog).getByRole('heading', { name: /CVE-/ })).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: 'Internal priority' })).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: 'Provenance & retrieval' })).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Close vulnerability details' }));
    await waitFor(() => expect(document.activeElement).toBe(grave));
  });
});
