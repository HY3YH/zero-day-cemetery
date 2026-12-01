import type { AuditEvent } from '../types';

/**
 * Human-readable audit trail rows. Display only: exports and the API keep the raw action,
 * entity ID, and detail values.
 */

/** Longest formatted detail shown in the audit table. */
export const AUDIT_DETAIL_MAX_LENGTH = 200;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const NO_DETAIL = 'No detail recorded';
const ENTITY_KINDS = ['vulnerability', 'remediation', 'asset', 'settings', 'intelligence', 'report'] as const;

export type AuditEntityKind = (typeof ENTITY_KINDS)[number];

export interface DisplayId {
  /** Visible text: "…" plus the last four characters for a UUID, otherwise the ID itself. */
  text: string;
  /** The untouched identifier, for a title attribute. */
  full: string;
  shortened: boolean;
}

export interface AuditDisplay {
  event: AuditEvent;
  action: string;
  detail: string;
  entityKind: AuditEntityKind;
  entityLabel: string;
  entityId: DisplayId;
  /** Vulnerability that a remediation event belongs to, when the detail names it. */
  relatedVulnerabilityId?: string;
  /** Lowercase raw and formatted values, so a search matches what the table shows. */
  searchText: string;
}

type JsonObject = Record<string, unknown>;
interface FormatContext { entityId?: string; previousDetail?: string }
type Formatter = (detail: JsonObject, context: FormatContext) => string | null;

const NOT_STRUCTURED = Symbol('not-structured');
const BROKEN = Symbol('broken');

const SETTING_LABELS: Array<[key: string, label: string]> = [
  ['reducedMotion', 'reduce motion'],
  ['humorEnabled', 'ghost commentary'],
  ['liveFeedsEnabled', 'live threat feeds'],
];
const WEIGHT_LABELS: Record<string, string> = {
  exploitation: 'exploitation',
  epss: 'EPSS',
  cvss: 'CVSS',
  assetCriticality: 'asset criticality',
  exposure: 'exposure',
  remediationAvailability: 'remediation availability',
  controls: 'controls',
};

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function count(value: number, noun: string) {
  return `${value.toLocaleString('en-US')} ${noun}${value === 1 ? '' : 's'}`;
}

function capitalize(value: string) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function sentence(parts: Array<string | undefined>) {
  const present = parts.filter((part): part is string => Boolean(part));
  return present.length ? capitalize(present.join(' · ')) : null;
}

function truncate(value: string, max = AUDIT_DETAIL_MAX_LENGTH) {
  return value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;
}

function parseStructured(detail: string): unknown {
  const trimmed = detail.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return NOT_STRUCTURED;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return BROKEN;
  }
}

function parseObject(detail: string | undefined): JsonObject | null {
  if (detail === undefined) return null;
  const parsed = parseStructured(detail);
  return isObject(parsed) ? parsed : null;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return 'none';
  if (Array.isArray(value)) return value.map(formatValue).join(', ');
  if (isObject(value)) return `{${Object.entries(value).map(([key, item]) => `${key}: ${formatValue(item)}`).join(', ')}}`;
  return String(value);
}

function formatPairs(detail: JsonObject) {
  return Object.entries(detail).map(([key, value]) => `${key}: ${formatValue(value)}`).join(' · ');
}

function settingsChange(next: JsonObject, previousDetail: string | undefined): string | null {
  const previous = parseObject(previousDetail);
  const toggles = SETTING_LABELS.filter(([key]) => typeof next[key] === 'boolean');
  const nextWeights = isObject(next.weights) ? next.weights : {};
  // The server records the full resulting settings, not the patch. Without an older event to
  // compare with, show the saved values instead of guessing what changed.
  if (!previous) {
    const saved = toggles.map(([key, label]) => `${label} ${next[key] ? 'on' : 'off'}`);
    if (Object.keys(nextWeights).length) saved.push('scoring weights');
    return saved.length ? `Saved: ${saved.join(' · ')}` : null;
  }
  const previousWeights = isObject(previous.weights) ? previous.weights : {};
  const changes = toggles
    .filter(([key]) => previous[key] !== next[key])
    .map(([key, label]) => `${label} ${next[key] ? 'on' : 'off'}`);
  for (const [key, value] of Object.entries(nextWeights)) {
    if (previousWeights[key] === value) continue;
    changes.push(`${WEIGHT_LABELS[key] ?? key} weight ${formatValue(previousWeights[key])} → ${formatValue(value)}`);
  }
  return changes.length ? `Changed: ${changes.join(' · ')}` : 'Saved with no changes';
}

const vulnerabilityRecord: Formatter = (detail) => {
  const sources = Array.isArray(detail.provenance) ? detail.provenance.map(text).filter((item): item is string => Boolean(item)) : [];
  const state = text(detail.officialState);
  return sentence([state && `official state ${state}`, sources.length ? `source ${sources.join(', ')}` : undefined]);
};

const FORMATTERS: Record<string, Formatter> = {
  'remediation.updated': (detail) => {
    const from = text(detail.previousStatus);
    const to = text(detail.status);
    const state = text(detail.resultingOfficialState);
    return sentence([
      from && to ? `${from} → ${to}` : to && `status ${to}`,
      state && `official state ${state}`,
      detail.evidenceRecorded === true ? 'evidence recorded' : undefined,
    ]);
  },
  'remediation.created': (detail) => {
    const status = text(detail.status);
    const state = text(detail.resultingOfficialState);
    const asset = text(detail.assetId);
    return sentence([status && `status ${status}`, state && `official state ${state}`, asset && `asset ${shortenId(asset).text}`]);
  },
  'asset.created': (detail) => text(detail.name) ?? null,
  'settings.updated': (detail, context) => settingsChange(detail, context.previousDetail),
  'report.exported': (detail, context) => {
    const format = text(detail.format)?.toUpperCase();
    const section = text(detail.section) ?? (context.entityId && !UUID_PATTERN.test(context.entityId) ? context.entityId : undefined);
    if (!format && !section) return null;
    return sentence([
      format ? `${format} export` : 'export',
      section && `${section} section`,
      typeof detail.recordCount === 'number' ? count(detail.recordCount, 'record') : undefined,
    ]);
  },
  'intelligence.refreshed': (detail) => {
    if (!Array.isArray(detail.outcomes)) return null;
    const outcomes = detail.outcomes.filter(isObject).map((outcome) => {
      const merged = typeof outcome.recordsMerged === 'number' && outcome.recordsMerged > 0 ? ` (${count(outcome.recordsMerged, 'record')} merged)` : '';
      return `${text(outcome.source) ?? 'Source'} ${text(outcome.status) ?? 'UNKNOWN'}${merged}`;
    });
    return outcomes.length ? outcomes.join(' · ') : 'No sources requested';
  },
  'vulnerability.created': vulnerabilityRecord,
  'vulnerability.updated': vulnerabilityRecord,
  'vulnerability.asset_assigned': (detail) => {
    const asset = text(detail.assetId);
    const relationship = text(detail.relationship);
    const state = text(detail.resultingOfficialState);
    return sentence([
      asset && `asset ${shortenId(asset).text}${relationship ? ` (${relationship})` : ''}`,
      state && `official state ${state}`,
    ]);
  },
};

/** Shortens UUIDs to "…" plus their last four characters; other IDs (CVE IDs, "local") stay whole. */
export function shortenId(id: string): DisplayId {
  const full = id.trim();
  return UUID_PATTERN.test(full) ? { text: `…${full.slice(-4)}`, full, shortened: true } : { text: full, full, shortened: false };
}

/** "remediation.updated" → "Remediation updated"; "TASK_TRANSITIONED" → "Task transitioned". */
export function formatAuditAction(action: string): string {
  const words = action.trim().split(/[._\s]+/u).filter(Boolean);
  return words.length ? capitalize(words.join(' ').toLowerCase()) : action;
}

/**
 * Formats an audit detail for display. Server details arrive as JSON text; browser demo events
 * already carry a sentence and are returned unchanged.
 */
export function formatAuditDetail(action: string, detail: string, context: FormatContext = {}): string {
  const parsed = parseStructured(detail);
  if (parsed === NOT_STRUCTURED) return detail;
  if (parsed === BROKEN) return truncate(detail.trim());
  if (!isObject(parsed)) return truncate(formatValue(parsed)) || NO_DETAIL;
  const formatted = FORMATTERS[action]?.(parsed, context) || formatPairs(parsed);
  return truncate(formatted || NO_DETAIL);
}

function entityKind(event: AuditEvent): AuditEntityKind {
  const prefix = event.action.includes('.') ? event.action.split('.')[0]?.toLowerCase() : undefined;
  return ENTITY_KINDS.find((kind) => kind === prefix) ?? event.entityType;
}

export function describeAuditEvent(event: AuditEvent, previousSettingsDetail?: string): AuditDisplay {
  const kind = entityKind(event);
  const action = formatAuditAction(event.action);
  const detail = formatAuditDetail(event.action, event.detail, { entityId: event.entityId, previousDetail: previousSettingsDetail });
  const parsed = kind === 'remediation' ? parseObject(event.detail) : null;
  const related = parsed ? text(parsed.vulnerabilityId) : undefined;
  const relatedVulnerabilityId = related && related !== event.entityId ? related : undefined;
  const entityLabel = capitalize(kind);
  return {
    event,
    action,
    detail,
    entityKind: kind,
    entityLabel,
    entityId: shortenId(event.entityId),
    ...(relatedVulnerabilityId ? { relatedVulnerabilityId } : {}),
    searchText: [event.action, action, event.actor, event.entityId, entityLabel, event.detail, detail, relatedVulnerabilityId ?? '']
      .join(' ')
      .toLowerCase(),
  };
}

/** Describes a whole list (newest first or any order) and keeps the input order. */
export function describeAuditTrail(events: readonly AuditEvent[]): AuditDisplay[] {
  // Each settings event is compared with the settings event recorded just before it.
  const settings = events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => event.action === 'settings.updated')
    .sort((a, b) => (Date.parse(a.event.timestamp) || 0) - (Date.parse(b.event.timestamp) || 0) || b.index - a.index);
  const previousDetail = new Map<number, string>();
  settings.forEach(({ index }, position) => {
    const before = settings[position - 1];
    if (before) previousDetail.set(index, before.event.detail);
  });
  return events.map((event, index) => describeAuditEvent(event, previousDetail.get(index)));
}
