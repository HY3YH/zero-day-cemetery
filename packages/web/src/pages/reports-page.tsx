import { useMemo, useState, type CSSProperties } from 'react';
import { Icon } from '../components/icon';
import { Badge, DataModeBadge, EmptyState, Field, LoadingBlock, MetricCard, Notice, PageHeader, Panel, PanelHeader } from '../components/ui';
import { useAudit, useIntelligence, useRemediations, useVulnerabilities } from '../hooks/use-data';
import { describeAuditTrail } from '../lib/audit-format';
import { createAuditCsv, createJsonReport, downloadText } from '../lib/report-export';
import { formatTimestamp, titleCase } from '../lib/format';

export function ReportsPage() {
  const vulnerabilityQuery = useVulnerabilities();
  const remediationQuery = useRemediations();
  const auditQuery = useAudit();
  const intelQuery = useIntelligence();
  const vulnerabilities = vulnerabilityQuery.data?.data ?? [];
  const tasks = remediationQuery.data?.data ?? [];
  const audit = auditQuery.data?.data;
  const sources = intelQuery.data?.data ?? [];
  const [eventFilter, setEventFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  // Rows are formatted for reading; exports below still receive the raw events.
  const auditRows = useMemo(() => describeAuditTrail(audit ?? []), [audit]);
  const filteredRows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return auditRows.filter((row) => (eventFilter === 'ALL' || row.entityKind === eventFilter) && (!needle || row.searchText.includes(needle)));
  }, [auditRows, eventFilter, search]);
  const filteredAudit = useMemo(() => filteredRows.map((row) => row.event), [filteredRows]);
  const verified = tasks.filter((task) => task.status === 'VERIFIED').length;
  const failed = tasks.filter((task) => task.status === 'FAILED').length;
  const active = tasks.filter((task) => ['OPEN', 'IN_PROGRESS', 'VERIFYING'].includes(task.status)).length;
  const coverage = tasks.length ? Math.round((verified / tasks.length) * 100) : 0;
  const stateCounts = ['KNOWN_EXPLOITED', 'CRITICAL', 'WATCHLIST', 'REMEDIATION_IN_PROGRESS', 'REMEDIATED', 'REOPENED', 'DORMANT'].map((state) => ({ state, count: vulnerabilities.filter((item) => item.officialState === state).length }));
  const maxState = Math.max(1, ...stateCounts.map((item) => item.count));
  const exportCsv = () => downloadText('zdc-audit.csv', createAuditCsv(filteredAudit), 'text/csv;charset=utf-8');
  const exportJson = () => downloadText('zdc-report.json', createJsonReport(vulnerabilities, tasks, filteredAudit), 'application/json');

  if (vulnerabilityQuery.isLoading || remediationQuery.isLoading || auditQuery.isLoading || intelQuery.isLoading) return <LoadingBlock label="Assembling local reports"/>;

  return (
    <>
      <PageHeader eyebrow="Reports / Evidence-preserving exports" title="Operational truth, export ready" description="Track lifecycle outcomes, source freshness, and append-only changes. Exports retain synthetic labels and neutralize spreadsheet formulas." actions={<div className="button-group"><button type="button" className="secondary-button" onClick={exportCsv}><Icon name="download"/>CSV audit</button><button type="button" className="primary-button" onClick={exportJson}><Icon name="download"/>JSON report</button></div>}/>
      <Notice title="Export safety" tone="info" icon="shield">CSV values beginning with =, +, -, or @ receive a leading apostrophe. JSON preserves provenance and data-mode labels.</Notice>
      <section className="metric-grid" aria-label="Report metrics"><MetricCard label="Tracked records" value={vulnerabilities.length} detail="Current vulnerability set" icon="cemetery" tone="violet"/><MetricCard label="Active remediations" value={active} detail="Open, working, or verifying" icon="remediation" tone="cyan"/><MetricCard label="Verified outcomes" value={verified} detail={`${coverage}% of visible tasks`} icon="check"/><MetricCard label="Failed verification" value={failed} detail="Reopened for more work" icon="alert" tone="ember"/></section>

      <div className="report-grid">
        <Panel labelledBy="state-distribution-title"><PanelHeader icon="cemetery" eyebrow="Official lifecycle only" title="Cemetery state distribution" detail="Fictional presentation states are excluded from this report."/><div className="bar-chart" id="state-distribution-title">{stateCounts.map((item) => <div key={item.state}><span>{titleCase(item.state)}</span><div><i style={{ width: `${(item.count / maxState) * 100}%` }}/></div><strong>{item.count}</strong></div>)}</div></Panel>
        <Panel labelledBy="outcomes-title"><PanelHeader icon="remediation" eyebrow="Closure quality" title="Remediation outcomes" detail="Verified completion and failed verification remain distinct."/><div className="outcome-visual" id="outcomes-title"><div className="outcome-ring" style={{ '--completion': `${coverage * 3.6}deg` } as CSSProperties}><span><strong>{coverage}%</strong><small>verified</small></span></div><dl><div><dt><i className="dot-success"/>Verified</dt><dd>{verified}</dd></div><div><dt><i className="dot-cyan"/>Active</dt><dd>{active}</dd></div><div><dt><i className="dot-critical"/>Failed / reopened</dt><dd>{failed}</dd></div><div><dt><i className="dot-muted"/>Cancelled</dt><dd>{tasks.filter((task) => task.status === 'CANCELLED').length}</dd></div></dl></div></Panel>
      </div>

      <Panel labelledBy="freshness-report-title"><div className="section-title-row"><div><p className="micro-label">Source accountability</p><h2 id="freshness-report-title">Intelligence freshness</h2></div><DataModeBadge mode={intelQuery.data?.mode ?? 'synthetic'}/></div><div className="freshness-table">{sources.map((source) => <article key={source.id}><div className="source-monogram">{source.id === 'cisa-kev' ? 'KEV' : source.id === 'first-epss' ? 'EPSS' : source.id.toUpperCase()}</div><div><strong>{source.name}</strong><p>{source.purpose}</p></div><Badge tone={source.status === 'HEALTHY' ? 'success' : source.status === 'DEMO' ? 'warning' : 'critical'}>{source.status}</Badge>{source.lastRetrievedAt ? <time dateTime={source.lastRetrievedAt}>{formatTimestamp(source.lastRetrievedAt)} UTC</time> : <span className="never-retrieved"><Icon name="clock"/>Never retrieved</span>}</article>)}</div></Panel>

      <Panel labelledBy="audit-title">
        <div className="audit-heading"><div><p className="micro-label">Append-only history</p><h2 id="audit-title">Audit trail</h2></div><div className="audit-filters"><Field label="Search events"><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Actor, action, or entity…"/></Field><Field label="Entity type"><select value={eventFilter} onChange={(event) => setEventFilter(event.target.value)}><option value="ALL">All entities</option><option value="vulnerability">Vulnerability</option><option value="remediation">Remediation</option><option value="asset">Asset</option><option value="settings">Settings</option><option value="intelligence">Intelligence</option><option value="report">Report</option></select></Field></div></div>
        {filteredRows.length ? <div className="responsive-table-wrap"><table className="data-table audit-table"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Detail</th><th>Mode</th></tr></thead><tbody>{filteredRows.map((row) => <tr key={row.event.id}><td><time dateTime={row.event.timestamp}>{formatTimestamp(row.event.timestamp)} UTC</time></td><td>{row.event.actor}</td><td><strong>{row.action}</strong></td><td><span className="audit-entity"><span>{row.entityLabel}</span>{row.entityId.shortened ? <abbr title={row.entityId.full}>{row.entityId.text}</abbr> : <small>{row.entityId.text}</small>}{row.relatedVulnerabilityId ? <small>{row.relatedVulnerabilityId}</small> : null}</span></td><td className="audit-detail">{row.detail}</td><td><DataModeBadge mode={row.event.dataMode}/></td></tr>)}</tbody></table></div> : <EmptyState title="No audit events match" detail="Clear the search or entity filter to restore the event list." icon="reports"/>}
      </Panel>
    </>
  );
}
