import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Icon } from '../components/icon';
import { Badge, DataModeBadge, EmptyState, LoadingBlock, MetricCard, Notice, PageHeader, Panel, PanelHeader } from '../components/ui';
import { useIntelligence, useVulnerabilities } from '../hooks/use-data';
import { apiClient } from '../lib/api-client';
import { formatTimestamp } from '../lib/format';
import { useSettings } from '../state/settings';
import type { ApiResult, IntelSource } from '../types';

export function IntelligencePage() {
  const queryClient = useQueryClient();
  const intelligence = useIntelligence();
  const vulnerabilities = useVulnerabilities();
  const { settings } = useSettings();
  const refresh = useMutation({
    mutationFn: () => apiClient.refreshIntelligence(),
    onSuccess: (result) => {
      queryClient.setQueryData<ApiResult<IntelSource[]>>(['intelligence'], result);
      void queryClient.invalidateQueries({ queryKey: ['vulnerabilities'] });
    },
  });
  const sources = intelligence.data?.data ?? [];
  const records = vulnerabilities.data?.data ?? [];
  const known = useMemo(() => records.filter((item) => item.officialState === 'KNOWN_EXPLOITED').slice(0, 6), [records]);
  const totalRecords = sources.reduce((sum, source) => sum + source.recordCount, 0);
  const stale = sources.filter((source) => source.status === 'STALE' || source.status === 'OFFLINE').length;

  if (intelligence.isLoading) return <LoadingBlock label="Inspecting source freshness"/>;

  return (
    <>
      <PageHeader
        eyebrow="Threat intelligence / Provenance ledger"
        title="Signals with receipts"
        description="Review normalized source health and evidence boundaries before those signals influence remediation work. Live feeds are always opt-in."
        actions={<button type="button" className="primary-button" disabled={!settings.liveFeedsEnabled || refresh.isPending} onClick={() => refresh.mutate()}><Icon name="refresh"/>{refresh.isPending ? 'Refreshing…' : 'Refresh sources'}</button>}
      />
      {!settings.liveFeedsEnabled ? <Notice title="Live feeds are disabled" tone="warning" icon="shield">Enable live-feed preference in Settings before requesting NVD, CISA KEV, FIRST EPSS, or OSV. Local workflows remain available.</Notice> : null}
      {refresh.data?.notice ? <Notice title="Refresh completed in fallback mode" tone="warning" icon="database">{refresh.data.notice}</Notice> : null}
      {refresh.isError ? <Notice title="Refresh was not performed" tone="warning" icon="alert">The local API rejected or could not complete the request. Existing records were left unchanged.</Notice> : null}
      {refresh.isSuccess && !refresh.data.notice ? <Notice title="Refresh request completed" tone="info" icon="check">Source status and the vulnerability queue were reloaded from the local API.</Notice> : null}

      <section className="metric-grid metric-grid-three" aria-label="Intelligence metrics">
        <MetricCard label="Source adapters" value={sources.length} detail="NVD · KEV · EPSS · OSV" icon="radar" tone="cyan"/>
        <MetricCard label="Normalized records" value={totalRecords} detail="Current visible source totals" icon="database"/>
        <MetricCard label="Stale or offline" value={stale} detail="Synthetic demo is tracked separately" icon="clock" tone="violet"/>
      </section>

      <Panel labelledBy="evidence-rule-title">
        <PanelHeader icon="shield" eyebrow="Non-negotiable evidence rule" title="Severity is not exploitation" detail="The product assigns KNOWN_EXPLOITED only from CISA KEV membership or confirmed, attributed exploitation evidence."/>
        <div className="evidence-chain" aria-label="Evidence derivation flow">
          <div><span>1</span><strong>Collect</strong><small>Bounded authoritative input</small></div><Icon name="chevron"/>
          <div><span>2</span><strong>Validate</strong><small>Schema and provenance</small></div><Icon name="chevron"/>
          <div><span>3</span><strong>Normalize</strong><small>Keep exact source fields</small></div><Icon name="chevron"/>
          <div><span>4</span><strong>Derive</strong><small>Evidence-based state</small></div>
        </div>
      </Panel>

      <section className="source-grid" aria-labelledby="source-grid-title">
        <div className="section-title-row"><div><p className="micro-label">Adapter registry</p><h2 id="source-grid-title">Source health</h2></div><DataModeBadge mode={intelligence.data?.mode ?? 'synthetic'}/></div>
        {sources.length ? sources.map((source) => (
          <article className="source-card" key={source.id}>
            <div className="source-card-top"><span className="source-monogram">{source.id === 'cisa-kev' ? 'KEV' : source.id === 'first-epss' ? 'EPSS' : source.id.toUpperCase()}</span><Badge tone={source.status === 'HEALTHY' ? 'success' : source.status === 'DEMO' ? 'warning' : source.status === 'STALE' ? 'high' : 'critical'}>{source.status}</Badge></div>
            <h3>{source.name}</h3><p>{source.purpose}</p>
            <dl><div><dt>Visible records</dt><dd>{source.recordCount}</dd></div><div><dt>Retrieved</dt><dd>{source.lastRetrievedAt ? `${formatTimestamp(source.lastRetrievedAt)} UTC` : <span className="never-retrieved"><Icon name="clock"/>Never retrieved</span>}</dd></div></dl>
            <div className="source-note"><Icon name="database"/><span>{source.note}</span></div>
            <a href={source.url} target="_blank" rel="noreferrer">Visit authoritative source <Icon name="external"/></a>
          </article>
        )) : <EmptyState title="No source status available" detail="The local API returned no adapter health records. No intelligence was invented." icon="radar"/>}
      </section>

      <div className="content-grid-two">
        <Panel labelledBy="known-title">
          <PanelHeader icon="alert" eyebrow="Official evidence state" title="Known-exploited queue" detail="Synthetic flags are visibly labeled and make no real-world claim."/>
          <div className="compact-record-list" id="known-title">{known.length ? known.map((record) => {
            const synthetic = record.provenance.some((source) => source.kind === 'synthetic-seed');
            const label = record.isKev
              ? synthetic ? 'Synthetic KEV scenario' : 'CISA KEV'
              : synthetic ? 'Synthetic confirmed-evidence scenario' : 'Confirmed attributed evidence';
            return <article key={record.id}><div><strong>{record.id}</strong><span>{record.vendor} · {record.product}</span></div><div><b>{label}</b><span>Retrieved {formatTimestamp(record.provenance[0]?.retrievedAt ?? 'Unknown')} UTC</span></div></article>;
          }) : <EmptyState title="No known-exploited records" detail="No current record has KEV membership or confirmed attributed exploitation evidence." icon="shield"/>}</div>
        </Panel>
        <Panel labelledBy="freshness-title">
          <PanelHeader icon="clock" eyebrow="Operational guidance" title="Freshness before action" detail="A stale source can still inform investigation, but should not silently drive a closure decision."/>
          <ol className="numbered-guidance" id="freshness-title"><li><span>01</span><p><strong>Read the timestamp.</strong> Confirm when each statement was retrieved.</p></li><li><span>02</span><p><strong>Follow provenance.</strong> Keep the upstream identifier with normalized fields.</p></li><li><span>03</span><p><strong>Preserve uncertainty.</strong> Missing EPSS or CVSS contributes predictably rather than being invented.</p></li></ol>
        </Panel>
      </div>
    </>
  );
}
