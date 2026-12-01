import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { App } from './App';
import { AppProviders } from './state/app-providers';

const TIMESTAMP = '2026-12-01T00:00:00.000Z';
const TASK_ID = '00000000-0000-4005-8000-000000000019';
const ASSET_ID = '00000000-0000-4004-8000-000000000019';

const health = {
  status: 'ok',
  database: 'available',
  mode: 'OFFLINE',
  liveFeedsAllowed: false,
  liveFeedsEnabled: false,
  syntheticRecords: 500,
  time: TIMESTAMP,
};

function page(items: unknown[]) {
  return { items, page: 1, pageSize: 200, total: items.length, totalPages: 1 };
}

// Answers only the listed local API paths; every other request fails like an absent server,
// so the affected queries keep their labeled browser fallback.
function mockLocalApi(routes: Record<string, unknown>) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input).replace(/^https?:\/\/[^/]+/u, '').split('?')[0] ?? '';
    if (!(path in routes)) throw new TypeError(`Local API offline for ${path}`);
    const body = JSON.stringify(routes[path]);
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => body } as unknown as Response;
  }));
}

function renderAt(hash: string) {
  window.history.replaceState(null, '', hash);
  return render(<AppProviders><App/></AppProviders>);
}

describe('connected local API mode', () => {
  it('replaces browser fallback tasks with persisted API tasks and keeps the synthetic label', async () => {
    mockLocalApi({
      '/api/health': health,
      '/api/remediations': page([{
        id: TASK_ID,
        vulnerabilityId: 'CVE-2099-10019',
        assetId: ASSET_ID,
        owner: 'remediation-team-4@example.invalid',
        dueDate: TIMESTAMP,
        notes: 'Synthetic remediation task for local demonstration.',
        status: 'OPEN',
        controls: [],
        verificationEvidence: null,
        createdAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      }]),
    });
    renderAt('#/remediation');

    expect(await screen.findByText(TASK_ID)).toBeTruthy();
    expect(screen.queryByText('task-001')).toBeNull();
    await waitFor(() => expect(screen.queryByText('Read-only browser fallback')).toBeNull());
    const boardHeading = screen.getByRole('heading', { name: 'Remediation board' });
    const boardHeader = boardHeading.closest('.section-title-row') as HTMLElement;
    expect(within(boardHeader).getByText('Synthetic demo')).toBeTruthy();
    expect(within(boardHeader).queryByText('Live source')).toBeNull();
  });

  it('shows the vulnerability IDs the API links to each asset', async () => {
    mockLocalApi({
      '/api/health': health,
      '/api/assets': page([{
        id: ASSET_ID,
        name: 'Synthetic asset 019',
        criticality: 5,
        environment: 'staging',
        owner: 'team-4@example.invalid',
        exposure: 'INTERNAL',
        controls: [],
        vulnerabilityCount: 2,
        vulnerabilityIds: ['CVE-2099-10019', 'CVE-2099-10069'],
        createdAt: TIMESTAMP,
        updatedAt: TIMESTAMP,
      }]),
    });
    renderAt('#/assets');

    expect(await screen.findByText('CVE-2099-10019')).toBeTruthy();
    expect(screen.getByText('CVE-2099-10069')).toBeTruthy();
    // The browser fallback only loaded demo records, so the page says so instead of inventing details.
    expect(screen.getAllByText('Outside the loaded cemetery page')).toHaveLength(2);
    const row = screen.getAllByRole('row').find((candidate) => candidate.textContent?.includes('Synthetic asset 019')) as HTMLElement;
    expect(within(row).getAllByRole('cell').at(-2)?.textContent).toBe('2');
  });
});

describe('source freshness', () => {
  it('says a source was never retrieved instead of showing a placeholder time', async () => {
    mockLocalApi({
      '/api/health': health,
      '/api/intelligence/status': {
        sources: ['NVD', 'CISA_KEV', 'FIRST_EPSS', 'OSV'].map((source) => ({
          source,
          status: 'NEVER',
          lastAttemptAt: null,
          lastSuccessAt: null,
          recordCount: 0,
          cachedUntil: null,
          errorMessage: null,
        })),
      },
    });
    renderAt('#/intelligence');

    await waitFor(() => expect(screen.getAllByText('Never retrieved')).toHaveLength(4));
    expect(screen.queryByText('Live source')).toBeNull();
  });
});

describe('skip link', () => {
  it('moves focus to the main region without leaving the current page', async () => {
    const user = userEvent.setup();
    renderAt('#/settings');
    await screen.findByRole('heading', { name: 'Set the rules of the grounds' });

    await user.click(screen.getByRole('link', { name: 'Skip to main content' }));

    expect(window.location.hash).toBe('#/settings');
    expect(screen.getByRole('heading', { name: 'Set the rules of the grounds' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });
});

describe('connected remediation writes', () => {
  it('sends transitions to the local API, never to the browser sandbox, and keeps the board readable', async () => {
    let stored: Record<string, unknown> = {
      id: TASK_ID,
      vulnerabilityId: 'CVE-2099-10019',
      assetId: ASSET_ID,
      owner: 'remediation-team-4@example.invalid',
      dueDate: TIMESTAMP,
      notes: 'Synthetic remediation task for local demonstration.',
      status: 'OPEN',
      controls: [],
      verificationEvidence: null,
      createdAt: TIMESTAMP,
      updatedAt: TIMESTAMP,
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input).replace(/^https?:\/\/[^/]+/u, '').split('?')[0] ?? '';
      const method = init?.method ?? 'GET';
      let body: unknown;
      if (path === '/api/health') body = health;
      else if (path === '/api/remediations' && method === 'GET') body = page([stored]);
      else if (path === '/api/remediations' && method === 'PATCH') {
        stored = { ...stored, ...(JSON.parse(String(init?.body)) as Record<string, unknown>), updatedAt: TIMESTAMP };
        body = stored;
      } else throw new TypeError(`Local API offline for ${method} ${path}`);
      const text = JSON.stringify(body);
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => text } as unknown as Response;
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderAt('#/remediation');

    expect(await screen.findByText(TASK_ID)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Start work' }));

    expect(await screen.findByText('Remediation saved')).toBeTruthy();
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patch?.[1]?.body))).toMatchObject({ id: TASK_ID, status: 'IN_PROGRESS' });
    expect(screen.queryByText('Browser sandbox')).toBeNull();
    expect(screen.queryByText('Sandbox change applied')).toBeNull();

    // Card title is the CVE; the UUID is shortened, with the full ID kept as a tooltip.
    const card = within(screen.getByRole('region', { name: 'In progress' })).getByRole('button', { name: /CVE-2099-10019/ });
    expect(card.textContent?.startsWith('CVE-2099-10019')).toBe(true);
    expect(within(card).getByText('Task …0019').getAttribute('title')).toBe(TASK_ID);
    expect(within(card).getByText('RT')).toBeTruthy();
    expect(card.getAttribute('aria-pressed')).toBe('true');
  });
});
