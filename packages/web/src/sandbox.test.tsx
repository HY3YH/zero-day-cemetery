import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { demoTasks, demoVulnerabilities } from './data/demo-data';
import { apiClient } from './lib/api-client';
import {
  applySandboxTransition,
  createSandboxTask,
  resetSandbox,
  SandboxRejection,
  sandboxAuditTrail,
  sandboxTasks,
  sandboxVulnerabilities,
} from './lib/sandbox';
import { AppProviders } from './state/app-providers';

const NOW = new Date('2026-12-01T00:00:00.000Z');

type User = ReturnType<typeof userEvent.setup>;

function renderAt(hash: string) {
  window.history.replaceState(null, '', hash);
  return render(<AppProviders><App/></AppProviders>);
}

function record(id: string) {
  const vulnerability = sandboxVulnerabilities().find((item) => item.id === id);
  if (!vulnerability) throw new Error(`${id} is not a demo record`);
  return vulnerability;
}

function sandboxEvents() {
  return sandboxAuditTrail().filter((event) => event.actor === 'browser-sandbox');
}

// Opens the Cemetery Overview, searches for one CVE, and returns its grave's accessible label.
async function graveLabel(user: User, cveId: string): Promise<string> {
  await user.click(screen.getByRole('button', { name: 'Cemetery Overview' }));
  await screen.findByRole('heading', { name: 'The living cemetery' });
  await user.type(screen.getByRole('searchbox', { name: /CVE/ }), cveId);
  const grave = await screen.findByRole('button', { name: new RegExp(`${cveId}\\b.*official state`) });
  return grave.getAttribute('aria-label') ?? '';
}

async function openRemediation(user: User) {
  await user.click(screen.getByRole('button', { name: 'Patch Necromancer' }));
  await screen.findByRole('heading', { name: 'Bring risk back under control' });
}

beforeEach(() => resetSandbox());
afterEach(() => vi.unstubAllEnvs());

describe('browser sandbox rules', () => {
  it('rejects the transitions and missing evidence that the server rejects, without side effects', () => {
    // task-002 is VERIFYING, task-005 is FAILED.
    expect(() => applySandboxTransition({ taskId: 'task-002', status: 'IN_PROGRESS' }, NOW)).toThrow(SandboxRejection);
    expect(() => applySandboxTransition({ taskId: 'task-002', status: 'VERIFIED', verificationEvidence: '  ok  ' }, NOW)).toThrow(/at least 5 characters/);
    expect(() => applySandboxTransition({ taskId: 'task-002', status: 'FAILED' }, NOW)).toThrow(/at least 5 characters/);
    expect(() => applySandboxTransition({ taskId: 'task-005', status: 'VERIFIED', verificationEvidence: 'Synthetic retest passed.' }, NOW)).toThrow(SandboxRejection);
    expect(() => applySandboxTransition({ taskId: 'task-999', status: 'IN_PROGRESS' }, NOW)).toThrow(SandboxRejection);
    expect(() => applySandboxTransition({ taskId: 'task-003', status: 'IN_PROGRESS', control: 'x'.repeat(121) }, NOW)).toThrow(/at most 120 characters/);

    expect(sandboxTasks()).toEqual(demoTasks);
    expect(sandboxVulnerabilities()).toEqual(demoVulnerabilities);
    expect(sandboxEvents()).toHaveLength(0);
  });

  it('derives official state, remediation status, and fictional presentation from the tasks', () => {
    const before = record('CVE-2099-12001');
    expect(before.officialState).toBe('CRITICAL');

    const failed = applySandboxTransition({ taskId: 'task-002', status: 'FAILED', verificationEvidence: 'Synthetic regression check failed on staging.' }, NOW);
    expect(failed.officialState).toBe('REOPENED');
    expect(failed.task).toMatchObject({ status: 'FAILED', updatedAt: NOW.toISOString(), verificationEvidence: 'Synthetic regression check failed on staging.' });
    expect(record('CVE-2099-12001')).toMatchObject({ officialState: 'REOPENED', remediationStatus: 'FAILED', fictionalPresentation: 'Reawakened violet mist' });

    applySandboxTransition({ taskId: 'task-002', status: 'IN_PROGRESS' }, NOW);
    expect(record('CVE-2099-12001')).toMatchObject({ officialState: 'REMEDIATION_IN_PROGRESS', remediationStatus: 'IN_PROGRESS' });
    applySandboxTransition({ taskId: 'task-002', status: 'VERIFYING' }, NOW);
    const verified = applySandboxTransition({ taskId: 'task-002', status: 'VERIFIED', verificationEvidence: 'Synthetic package inventory shows the fixed build.' }, NOW);
    expect(verified.officialState).toBe('REMEDIATED');
    expect(record('CVE-2099-12001')).toMatchObject({ officialState: 'REMEDIATED', remediationStatus: 'VERIFIED', fictionalPresentation: 'Peaceful memorial glow' });

    // Evidence fields never change, and records without sandbox work keep their demo values.
    expect(record('CVE-2099-12001')).toMatchObject({ isKev: before.isKev, exploitationEvidence: before.exploitationEvidence, cvss: before.cvss, epss: before.epss, priority: before.priority });
    expect(sandboxVulnerabilities().filter((item) => item.id !== 'CVE-2099-12001')).toEqual(demoVulnerabilities.filter((item) => item.id !== 'CVE-2099-12001'));

    const events = sandboxEvents();
    expect(events.map((event) => event.action)).toEqual(['VERIFICATION_SUCCEEDED', 'TASK_TRANSITIONED', 'TASK_TRANSITIONED', 'VERIFICATION_FAILED_REOPENED']);
    expect(events[0]?.detail).toBe('task-002 (CVE-2099-12001): VERIFYING → VERIFIED · official state REMEDIATED · evidence recorded');
    expect(events.every((event) => event.dataMode === 'synthetic' && event.entityId === 'task-002' && !event.detail.includes('Synthetic package'))).toBe(true);
  });

  it('creates tasks with the next demo ID and returns cancelled work to the evidence state', () => {
    // CVE-2099-12003 is REMEDIATION_IN_PROGRESS only because of task-004.
    applySandboxTransition({ taskId: 'task-004', status: 'CANCELLED' }, NOW);
    expect(record('CVE-2099-12003')).toMatchObject({ officialState: 'WATCHLIST', remediationStatus: 'CANCELLED' });

    const created = createSandboxTask({ vulnerabilityId: 'CVE-2099-12004', assetId: 'asset-cms-05', owner: ' remediation-team-4@example.invalid ', dueAt: '2026-12-15', notes: 'Synthetic follow-up.' }, NOW);
    expect(created.task).toMatchObject({ id: 'task-007', status: 'OPEN', owner: 'remediation-team-4@example.invalid', vulnerabilityId: 'CVE-2099-12004' });
    expect(created.officialState).toBe('REMEDIATION_IN_PROGRESS');
    expect(sandboxTasks()[0]?.id).toBe('task-007');
    applySandboxTransition({ taskId: 'task-007', status: 'CANCELLED' }, NOW);
    expect(record('CVE-2099-12004').officialState).toBe('DORMANT');

    expect(() => createSandboxTask({ vulnerabilityId: 'CVE-2099-99999', assetId: '', owner: 'Owner', dueAt: '2026-12-15' }, NOW)).toThrow(SandboxRejection);
    expect(() => createSandboxTask({ vulnerabilityId: 'CVE-2099-12004', assetId: 'asset-unknown', owner: 'Owner', dueAt: '2026-12-15' }, NOW)).toThrow(SandboxRejection);
    expect(() => createSandboxTask({ vulnerabilityId: 'CVE-2099-12004', assetId: '', owner: '   ', dueAt: '2026-12-15' }, NOW)).toThrow(SandboxRejection);
    expect(() => createSandboxTask({ vulnerabilityId: 'CVE-2099-12004', assetId: '', owner: 'Owner', dueAt: 'not a date' }, NOW)).toThrow(SandboxRejection);

    resetSandbox();
    expect(sandboxTasks()).toEqual(demoTasks);
    expect(record('CVE-2099-12003').officialState).toBe('REMEDIATION_IN_PROGRESS');
  });
});

describe('browser sandbox when the local API is unavailable', () => {
  it('applies remediation transitions in the browser and the cemetery shows the derived official state', async () => {
    const user = userEvent.setup();
    renderAt('#/remediation');

    expect(await screen.findByText('Browser sandbox')).toBeTruthy();
    expect(screen.getByText('Changes stay in this browser tab and reset on reload. Nothing is saved to a server.')).toBeTruthy();
    expect(screen.queryByText('Read-only browser fallback')).toBeNull();

    await user.click(screen.getByRole('button', { name: /task-002/ }));
    await user.type(screen.getByRole('textbox', { name: /Verification evidence/ }), 'Synthetic regression check failed on staging.');
    await user.click(screen.getByRole('button', { name: 'Verification failed · reopen' }));

    expect(await within(screen.getByRole('region', { name: 'Reopened' })).findByRole('button', { name: /task-002/ })).toBeTruthy();
    expect(screen.getByText('Browser sandbox')).toBeTruthy();
    expect(screen.getByText('Sandbox change applied')).toBeTruthy();
    expect(screen.getByText('task-002 is now Failed. CVE-2099-12001 official state in this tab: Reopened. Nothing was sent to a server.')).toBeTruthy();
    expect(screen.queryByText('Remediation saved')).toBeNull();
    expect(screen.getByText('VERIFICATION_FAILED_REOPENED')).toBeTruthy();
    const boardHeader = screen.getByRole('heading', { name: 'Remediation board' }).closest('.section-title-row') as HTMLElement;
    expect(within(boardHeader).getByText('Synthetic demo')).toBeTruthy();

    expect(await graveLabel(user, 'CVE-2099-12001')).toContain('official state Reopened');

    await openRemediation(user);
    // The change survived navigation, including the session audit preview.
    await user.click(await within(screen.getByRole('region', { name: 'Reopened' })).findByRole('button', { name: /task-002/ }));
    expect(screen.getByText('VERIFICATION_FAILED_REOPENED')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Return to work' }));
    await user.click(await screen.findByRole('button', { name: 'Send to verification' }));
    await user.type(await screen.findByRole('textbox', { name: /Verification evidence/ }), 'Synthetic package inventory shows the fixed build.');
    await user.click(screen.getByRole('button', { name: 'Verification succeeded' }));
    expect(await within(screen.getByRole('region', { name: 'Verified' })).findByRole('button', { name: /task-002/ })).toBeTruthy();

    expect(await graveLabel(user, 'CVE-2099-12001')).toContain('official state Remediated');
  });
});

describe('hosted static demo (VITE_STATIC_DEMO=true)', () => {
  it('labels the build as a browser-only synthetic demo and never calls fetch', async () => {
    vi.stubEnv('VITE_STATIC_DEMO', 'true');
    const user = userEvent.setup();
    renderAt('#/cemetery');

    const banner = await screen.findByTestId('synthetic-banner');
    expect(banner.textContent).toContain('Hosted demo: synthetic data only');
    expect(banner.textContent).toContain('This build runs entirely in your browser with invented, labeled records. No server, live feed, or AI provider is contacted.');
    expect(screen.getByText('STATIC BROWSER DEMO')).toBeTruthy();
    expect(await screen.findAllByRole('button', { name: /CVE-2099-\d+/ })).toHaveLength(48);

    await openRemediation(user);
    expect(await screen.findByText('Browser sandbox')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /task-003/ }));
    await user.click(screen.getByRole('button', { name: 'Start work' }));
    expect(await screen.findByText('Sandbox change applied')).toBeTruthy();

    for (const [label, heading] of [
      ['Threat Intelligence', 'Signals with receipts'],
      ['AI Gravedigger', 'Ask the evidence, not the fog'],
      ['Asset Inventory', 'Know what carries the risk'],
      ['Reports', 'Operational truth, export ready'],
    ] as const) {
      await user.click(screen.getByRole('button', { name: label }));
      await screen.findByRole('heading', { name: heading });
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('answers every API client call from the browser without a network request', async () => {
    vi.stubEnv('VITE_STATIC_DEMO', 'true');
    const connection = await apiClient.connection();
    expect(connection).toMatchObject({ mode: 'synthetic', connected: false, data: { online: false } });
    expect(connection.notice).toMatch(/synthetic/i);

    const results = await Promise.all([apiClient.vulnerabilities(), apiClient.assets(), apiClient.remediations(), apiClient.intelligence(), apiClient.audit()]);
    expect(results.every((result) => result.mode === 'synthetic' && !result.connected)).toBe(true);
    expect((await apiClient.vulnerabilities()).data).toHaveLength(48);

    const analysis = await apiClient.analyze(demoVulnerabilities[0], 'ANALYST', 'Explain the evidence.');
    expect(analysis.connected).toBe(false);
    const simulation = await apiClient.simulate({ patchDelayDays: 21, internetExposure: 0.75, businessCriticality: 5, controlEffectiveness: 0.35, strategy: 'ISOLATE_THEN_PATCH', systemCount: 24 });
    expect(simulation.data.label).toBe('Hypothetical simulation — not exploitation evidence.');

    const started = await apiClient.updateRemediation({ ...demoTasks[2], status: 'IN_PROGRESS' });
    expect(started).toMatchObject({ connected: false, mode: 'synthetic', data: { id: 'task-003', status: 'IN_PROGRESS' } });
    await expect(apiClient.refreshIntelligence()).rejects.toThrow();
    await expect(apiClient.settings()).rejects.toThrow();
    await expect(apiClient.updateSettings({ humorEnabled: false })).rejects.toThrow();

    expect(fetch).not.toHaveBeenCalled();
  });
});
