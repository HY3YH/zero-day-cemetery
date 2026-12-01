import { demoAuditEvents } from '../data/demo-data';
import type { AuditEvent } from '../types';
import {
  AUDIT_DETAIL_MAX_LENGTH,
  describeAuditEvent,
  describeAuditTrail,
  formatAuditAction,
  formatAuditDetail,
  shortenId,
} from './audit-format';
import { createAuditCsv } from './report-export';

const TASK_ID = '00000000-0000-4005-8000-000000000019';
const ASSET_ID = '00000000-0000-4004-8000-000000000049';

function serverEvent(overrides: Partial<AuditEvent> & Pick<AuditEvent, 'action' | 'detail'>): AuditEvent {
  return {
    id: `audit-${overrides.action}`,
    actor: 'local-user',
    entityType: 'remediation',
    entityId: TASK_ID,
    timestamp: '2026-12-01T00:00:00.000Z',
    dataMode: 'synthetic',
    ...overrides,
  };
}

const settingsDetail = (overrides: Record<string, unknown> = {}) => JSON.stringify({
  reducedMotion: false,
  humorEnabled: true,
  liveFeedsEnabled: false,
  weights: { exploitation: 30, epss: 18, cvss: 14, assetCriticality: 16, exposure: 14, remediationAvailability: 4, controls: 4 },
  ...overrides,
});

describe('audit action labels', () => {
  it('turns dotted server actions and browser demo actions into sentence case', () => {
    expect(formatAuditAction('remediation.updated')).toBe('Remediation updated');
    expect(formatAuditAction('vulnerability.asset_assigned')).toBe('Vulnerability asset assigned');
    expect(formatAuditAction('report.exported')).toBe('Report exported');
    expect(formatAuditAction('TASK_TRANSITIONED')).toBe('Task transitioned');
  });
});

describe('audit detail formatting', () => {
  it('summarizes a remediation transition with the resulting official state', () => {
    const detail = JSON.stringify({
      vulnerabilityId: 'CVE-2099-10019',
      previousStatus: 'VERIFYING',
      status: 'VERIFIED',
      resultingOfficialState: 'REMEDIATED',
      evidenceRecorded: true,
    });
    expect(formatAuditDetail('remediation.updated', detail)).toBe('VERIFYING → VERIFIED · official state REMEDIATED · evidence recorded');
    expect(formatAuditDetail('remediation.updated', JSON.stringify({ previousStatus: 'OPEN', status: 'IN_PROGRESS', resultingOfficialState: 'REMEDIATION_IN_PROGRESS', evidenceRecorded: false })))
      .toBe('OPEN → IN_PROGRESS · official state REMEDIATION_IN_PROGRESS');
  });

  it('shows the asset name for asset.created', () => {
    expect(formatAuditDetail('asset.created', JSON.stringify({ name: 'Synthetic asset 049', ownerAssigned: true }))).toBe('Synthetic asset 049');
  });

  it('shows the format and section for report.exported', () => {
    const detail = JSON.stringify({ format: 'csv', recordCount: 1070, personalDataIncluded: false });
    expect(formatAuditDetail('report.exported', detail, { entityId: 'audit' })).toBe('CSV export · audit section · 1,070 records');
  });

  it('names the changed settings by comparing with the previous settings event', () => {
    const previous = settingsDetail();
    expect(formatAuditDetail('settings.updated', settingsDetail({ humorEnabled: false }), { previousDetail: previous }))
      .toBe('Changed: ghost commentary off');
    expect(formatAuditDetail('settings.updated', settingsDetail({ weights: { exploitation: 30, epss: 25, cvss: 14, assetCriticality: 16, exposure: 14, remediationAvailability: 4, controls: 4 } }), { previousDetail: previous }))
      .toBe('Changed: EPSS weight 18 → 25');
    expect(formatAuditDetail('settings.updated', previous, { previousDetail: previous })).toBe('Saved with no changes');
    expect(formatAuditDetail('settings.updated', previous))
      .toBe('Saved: reduce motion off · ghost commentary on · live threat feeds off · scoring weights');
  });

  it('formats intelligence refresh outcomes per source', () => {
    const detail = JSON.stringify({ outcomes: [{ source: 'NVD', status: 'DISABLED', recordsMerged: 0 }, { source: 'CISA_KEV', status: 'SUCCESS', recordsMerged: 12 }] });
    expect(formatAuditDetail('intelligence.refreshed', detail)).toBe('NVD DISABLED · CISA_KEV SUCCESS (12 records merged)');
  });

  it('renders unknown objects as key: value pairs capped at 200 characters', () => {
    expect(formatAuditDetail('custom.event', JSON.stringify({ alpha: 1, beta: 'two', gamma: true, delta: null, list: ['a', 'b'] })))
      .toBe('alpha: 1 · beta: two · gamma: true · delta: none · list: a, b');
    const long = formatAuditDetail('custom.event', JSON.stringify({ note: 'x'.repeat(500) }));
    expect(long.length).toBeLessThanOrEqual(AUDIT_DETAIL_MAX_LENGTH);
    expect(long.endsWith('…')).toBe(true);
    expect(formatAuditDetail('custom.event', '{}')).toBe('No detail recorded');
    expect(formatAuditDetail('custom.event', `{"cut": "${'y'.repeat(400)}`).length).toBeLessThanOrEqual(AUDIT_DETAIL_MAX_LENGTH);
  });

  it('leaves browser demo sentences unchanged', () => {
    for (const event of demoAuditEvents) {
      expect(formatAuditDetail(event.action, event.detail)).toBe(event.detail);
    }
  });
});

describe('audit entity IDs', () => {
  it('shortens UUIDs to their last four characters and keeps the full ID', () => {
    expect(shortenId(TASK_ID)).toEqual({ text: '…0019', full: TASK_ID, shortened: true });
    expect(shortenId('CVE-2099-10019')).toEqual({ text: 'CVE-2099-10019', full: 'CVE-2099-10019', shortened: false });
    expect(shortenId('local').shortened).toBe(false);
  });
});

describe('audit trail rows', () => {
  it('labels report exports as reports even when the entity type was coerced', () => {
    const row = describeAuditEvent(serverEvent({ action: 'report.exported', entityType: 'vulnerability', entityId: 'audit', detail: JSON.stringify({ format: 'json', recordCount: 1 }) }));
    expect(row.entityKind).toBe('report');
    expect(row.entityLabel).toBe('Report');
    expect(row.detail).toBe('JSON export · audit section · 1 record');
  });

  it('links remediation events to their vulnerability and searches formatted text', () => {
    const row = describeAuditEvent(serverEvent({
      action: 'remediation.updated',
      detail: JSON.stringify({ vulnerabilityId: 'CVE-2099-10019', previousStatus: 'VERIFYING', status: 'FAILED', resultingOfficialState: 'REOPENED', evidenceRecorded: true }),
    }));
    expect(row.action).toBe('Remediation updated');
    expect(row.entityId.text).toBe('…0019');
    expect(row.relatedVulnerabilityId).toBe('CVE-2099-10019');
    expect(row.searchText).toContain('remediation updated');
    expect(row.searchText).toContain('official state reopened');
    expect(row.searchText).toContain(TASK_ID);
  });

  it('diffs settings events in a newest-first list and keeps the order', () => {
    const newest = serverEvent({ id: 'settings-2', action: 'settings.updated', entityType: 'settings', entityId: 'local', timestamp: '2026-12-01T00:02:00.000Z', detail: settingsDetail({ reducedMotion: true }) });
    const asset = serverEvent({ id: 'asset-1', action: 'asset.created', entityType: 'asset', entityId: ASSET_ID, timestamp: '2026-12-01T00:01:00.000Z', detail: JSON.stringify({ name: 'Synthetic asset 049' }) });
    const oldest = serverEvent({ id: 'settings-1', action: 'settings.updated', entityType: 'settings', entityId: 'local', timestamp: '2026-12-01T00:00:00.000Z', detail: settingsDetail() });
    const rows = describeAuditTrail([newest, asset, oldest]);
    expect(rows.map((row) => row.event.id)).toEqual(['settings-2', 'asset-1', 'settings-1']);
    expect(rows[0]?.detail).toBe('Changed: reduce motion on');
    expect(rows[1]?.detail).toBe('Synthetic asset 049');
    expect(rows[1]?.entityId).toEqual({ text: '…0049', full: ASSET_ID, shortened: true });
    expect(rows[2]?.detail).toMatch(/^Saved: /u);
  });

  it('keeps raw values in the CSV export', () => {
    const event = serverEvent({ action: 'remediation.updated', detail: JSON.stringify({ previousStatus: 'VERIFYING', status: 'VERIFIED' }) });
    const csv = createAuditCsv([event]);
    expect(csv).toContain('"remediation.updated"');
    expect(csv).toContain(`"${TASK_ID}"`);
    expect(csv).toContain('""previousStatus"":""VERIFYING""');
    expect(csv).not.toContain('Remediation updated');
  });
});
