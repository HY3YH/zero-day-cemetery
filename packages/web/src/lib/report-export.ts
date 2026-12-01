import type { AuditEvent, RemediationTask, Vulnerability } from '../types';

function neutralizeSpreadsheetFormula(value: unknown) {
  const text = String(value ?? '').replaceAll('\0', '');
  return /^[\u0000-\u0020\uFEFF]*[=+\-@]/u.test(text) ? `'${text}` : text;
}

function csvCell(value: unknown) {
  const safe = neutralizeSpreadsheetFormula(value).replaceAll('"', '""');
  return `"${safe}"`;
}

export function createAuditCsv(events: AuditEvent[]) {
  const header = ['timestamp', 'actor', 'action', 'entityType', 'entityId', 'detail', 'dataMode'];
  const rows = events.map((event) => [event.timestamp, event.actor, event.action, event.entityType, event.entityId, event.detail, event.dataMode]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function createJsonReport(vulnerabilities: Vulnerability[], tasks: RemediationTask[], events: AuditEvent[]) {
  return JSON.stringify({
    generatedAt: new Date().toISOString(),
    notice: 'Export may contain synthetic demonstration data. Check provenance on each record.',
    privacy: 'Minimized export: asset owners, task owners, notes, verification text, and audit detail are omitted.',
    vulnerabilities: vulnerabilities.map((item) => ({
      id: item.id,
      summary: item.summary,
      vendor: item.vendor,
      product: item.product,
      publishedAt: item.publishedAt,
      cvss: item.cvss,
      severity: item.severity,
      epss: item.epss,
      isKev: item.isKev,
      exploitationEvidence: item.exploitationEvidence,
      officialState: item.officialState,
      priority: item.priority,
      provenance: item.provenance,
    })),
    remediations: tasks.map((task) => ({
      id: task.id,
      vulnerabilityId: task.vulnerabilityId,
      assetId: task.assetId,
      dueAt: task.dueAt,
      status: task.status,
      controlRecorded: Boolean(task.control),
      verificationEvidenceRecorded: Boolean(task.verificationEvidence),
      updatedAt: task.updatedAt,
    })),
    audit: events.map((event) => ({
      id: event.id,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId,
      timestamp: event.timestamp,
      dataMode: event.dataMode,
    })),
  }, null, 2);
}

export function downloadText(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
