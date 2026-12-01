import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useVulnerabilities } from '../hooks/use-data';
import { applyScoringWeights } from '../lib/priority';
import { ghostCommentaryFor } from '../lib/ghost';
import { formatDate, formatPercent, formatTimestamp, titleCase } from '../lib/format';
import { useMotionAllowed, useSettings } from '../state/settings';
import type { ExploitationEvidence, OfficialState, Severity, Vulnerability } from '../types';
import { Icon } from '../components/icon';
import { CrescentMoon, DeadTree, FriendlyGhost, GraveOrnament, StateOrnamentIcon, TombGlyph } from '../components/haunted-art';
import { DataModeBadge, EmptyState, Field, LoadingBlock, MetricCard, Notice, OfficialStateBadge, PageHeader, Panel, SeverityBadge } from '../components/ui';

type QuickFilterKey = 'KNOWN_EXPLOITED' | 'REOPENED' | 'VERIFYING' | 'INTERNET' | 'MISSING_DATA';
type SortKey = 'priority' | 'cvss' | 'epss' | 'published';
type PriorityBand = 'urgent' | 'high' | 'planned' | 'monitor';

interface Filters {
  query: string;
  severity: 'ALL' | Severity;
  vendor: string;
  product: string;
  exploitation: 'ALL' | 'KEV' | ExploitationEvidence;
  from: string;
  to: string;
  quick: QuickFilterKey[];
}

const EMPTY_FILTERS: Filters = { query: '', severity: 'ALL', vendor: 'ALL', product: 'ALL', exploitation: 'ALL', from: '', to: '', quick: [] };
const WELCOME_STORAGE_KEY = 'zdc.welcome.v1';

const QUICK_FILTERS: ReadonlyArray<{ key: QuickFilterKey; label: string; hint: string; matches: (item: Vulnerability) => boolean }> = [
  { key: 'KNOWN_EXPLOITED', label: 'Known exploited', hint: 'Official state is Known Exploited', matches: (item) => item.officialState === 'KNOWN_EXPLOITED' },
  { key: 'REOPENED', label: 'Reopened', hint: 'Official state is Reopened after a failed verification', matches: (item) => item.officialState === 'REOPENED' },
  { key: 'VERIFYING', label: 'Awaiting verification', hint: 'Remediation status is Verifying', matches: (item) => item.remediationStatus === 'VERIFYING' },
  { key: 'INTERNET', label: 'Internet-exposed', hint: 'At least one affected asset is internet-exposed', matches: (item) => item.affectedAssets.some((asset) => asset.exposure === 'INTERNET') },
  { key: 'MISSING_DATA', label: 'Missing data', hint: 'CVSS or EPSS is missing, or no affected asset is recorded', matches: (item) => item.cvss === null || item.epss === null || item.affectedAssets.length === 0 },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string; phrase: string }> = [
  { value: 'priority', label: 'Internal priority', phrase: 'internal priority' },
  { value: 'cvss', label: 'CVSS score', phrase: 'CVSS score' },
  { value: 'epss', label: 'EPSS probability', phrase: 'EPSS probability' },
  { value: 'published', label: 'Newest published', phrase: 'newest published' },
];

const SORT_NOTES: Partial<Record<SortKey, string>> = {
  cvss: 'CVSS is severity, not evidence of exploitation. Sorting changes the order, never an official state.',
  epss: 'EPSS is a probability estimate, not evidence of exploitation. Sorting changes the order, never an official state.',
};

const LEGEND_ROWS: ReadonlyArray<{ state: OfficialState; ornament: string; meaning: string }> = [
  { state: 'KNOWN_EXPLOITED', ornament: 'Cracked stone, ember glow', meaning: 'KEV membership or confirmed exploitation evidence is recorded.' },
  { state: 'CRITICAL', ornament: 'Toxic green glow', meaning: 'High or critical severity on an internet-exposed asset. Not proof of exploitation.' },
  { state: 'WATCHLIST', ornament: 'Lantern', meaning: 'Suspected exploitation evidence, or an EPSS probability of 10% or more.' },
  { state: 'REMEDIATION_IN_PROGRESS', ornament: 'Gravedigger’s shovel', meaning: 'A remediation task is active.' },
  { state: 'REMEDIATED', ornament: 'Moss, flowers, soft light', meaning: 'Remediation is verified for every active assignment.' },
  { state: 'REOPENED', ornament: 'Disturbed soil, violet mist', meaning: 'A remediation verification failed, so the risk is open again.' },
  { state: 'DORMANT', ornament: 'Moss, dimmed stone', meaning: 'None of the rules above applies. Keep monitoring.' },
];

const PRIORITY_KEY: ReadonlyArray<{ band: PriorityBand; label: string; range: string }> = [
  { band: 'urgent', label: 'Urgent', range: '80 and up' },
  { band: 'high', label: 'High', range: '60 to under 80' },
  { band: 'planned', label: 'Planned', range: '35 to under 60' },
  { band: 'monitor', label: 'Monitor', range: 'under 35' },
];

function priorityBand(score: number): { band: PriorityBand; label: string } {
  if (score >= 80) return { band: 'urgent', label: 'Urgent' };
  if (score >= 60) return { band: 'high', label: 'High' };
  if (score >= 35) return { band: 'planned', label: 'Planned' };
  return { band: 'monitor', label: 'Monitor' };
}

function formatScore(score: number): string {
  return Number.isFinite(score) ? String(Number(score.toFixed(2))) : '0';
}

function finiteOrNull(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null;
}

function descendingNullsLast(a: number | null, b: number | null): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return b - a;
}

function publishedTime(value: string): number | null {
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

/** Display order only. Sorting never changes a record, its official state, or its priority. */
function sortGraves(items: readonly Vulnerability[], key: SortKey): Vulnerability[] {
  const primary = (a: Vulnerability, b: Vulnerability) => {
    if (key === 'cvss') return descendingNullsLast(finiteOrNull(a.cvss), finiteOrNull(b.cvss));
    if (key === 'epss') return descendingNullsLast(finiteOrNull(a.epss), finiteOrNull(b.epss));
    if (key === 'published') return descendingNullsLast(publishedTime(a.publishedAt), publishedTime(b.publishedAt));
    return b.priority.score - a.priority.score;
  };
  return [...items].sort((a, b) => primary(a, b)
    || b.priority.score - a.priority.score
    || descendingNullsLast(finiteOrNull(a.cvss), finiteOrNull(b.cvss))
    || a.id.localeCompare(b.id));
}

function highestExposure(item: Vulnerability): string {
  if (item.affectedAssets.length === 0) return 'Not recorded';
  if (item.affectedAssets.some((asset) => asset.exposure === 'INTERNET')) return 'Internet';
  if (item.affectedAssets.some((asset) => asset.exposure === 'LIMITED')) return 'Limited';
  return 'Internal';
}

function isSynthetic(item: Vulnerability): boolean {
  return item.provenance.some((source) => source.kind === 'synthetic-seed');
}

/** Names where the record came from; never claims a live feed that the provenance does not show. */
function recordSource(item: Vulnerability): string {
  if (isSynthetic(item)) return 'Synthetic record';
  const cached = item.provenance.find((source) => source.kind === 'cached-live');
  if (cached) return `Cached: ${cached.sourceName}`;
  return `Source: ${item.provenance[0]?.sourceName ?? 'not recorded'}`;
}

function welcomeDismissed(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/** Columns in the rendered grid, measured from layout so arrow keys follow what is on screen. */
function gridColumns(cards: readonly HTMLElement[]): number {
  const first = cards[0];
  if (!first || first.offsetWidth === 0) return 1;
  let columns = 0;
  for (const card of cards) {
    if (Math.abs(card.offsetTop - first.offsetTop) > 4) break;
    columns += 1;
  }
  return Math.max(1, columns);
}

function GraveCard({ vulnerability, selected, onSelect, onKeyDown }: {
  vulnerability: Vulnerability;
  selected: boolean;
  onSelect: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const { band, label } = priorityBand(vulnerability.priority.score);
  const kevCaption = vulnerability.isKev ? isSynthetic(vulnerability) ? 'synthetic flag' : 'CISA listed' : 'not listed';
  const assetCount = vulnerability.affectedAssets.length;
  const sourceId = `tomb-source-${vulnerability.id}`;
  return (
    <button
      type="button"
      className="tomb"
      data-grave="true"
      data-vulnerability-id={vulnerability.id}
      data-state={vulnerability.officialState}
      data-band={band}
      aria-label={`${vulnerability.id}, ${vulnerability.severity}, official state ${titleCase(vulnerability.officialState)}, internal priority ${vulnerability.priority.score}`}
      aria-describedby={sourceId}
      aria-haspopup="dialog"
      aria-expanded={selected}
      title={`Open evidence for ${vulnerability.id}`}
      onClick={onSelect}
      onKeyDown={onKeyDown}
    >
      <span className="tomb-glow" aria-hidden="true"/>
      <span className="tomb-base" aria-hidden="true"/>
      <span className="tomb-stone" aria-hidden="true"/>
      <GraveOrnament state={vulnerability.officialState}/>
      <span className="tomb-content">
        <span className="tomb-priority"><span>{`Priority ${formatScore(vulnerability.priority.score)}/100`}</span><span className="tomb-priority-band">{label}</span></span>
        <strong className="tomb-cve">{vulnerability.id}</strong>
        <span className="tomb-product">{vulnerability.vendor} · {vulnerability.product}</span>
        <span className="tomb-divider" aria-hidden="true"/>
        <span className="tomb-metrics">
          <span><small>CVSS</small><b>{vulnerability.cvss === null ? 'N/A' : vulnerability.cvss.toFixed(1)}</b><em data-severity={vulnerability.severity}>{vulnerability.severity}</em></span>
          <span><small>EPSS</small><b>{vulnerability.epss === null ? 'N/A' : formatPercent(vulnerability.epss)}</b><em>probability</em></span>
          <span><small>KEV</small><b>{vulnerability.isKev ? 'YES' : 'NO'}</b><em>{kevCaption}</em></span>
        </span>
        <span className="tomb-official"><small>Official evidence state</small><b>{titleCase(vulnerability.officialState)}</b></span>
        <span className="tomb-facts">
          <span><small>Evidence</small><b>{titleCase(vulnerability.exploitationEvidence)}</b></span>
          <span><small>Exposure</small><b>{highestExposure(vulnerability)}</b></span>
          <span><small>Remediation</small><b>{titleCase(vulnerability.remediationStatus)}</b></span>
          <span><small>Assets</small><b>{assetCount}</b></span>
        </span>
        <span className="tomb-fiction"><small>Fictional presentation</small><b>{vulnerability.fictionalPresentation}</b></span>
        <span className="tomb-foot"><span className="tomb-source" id={sourceId}>{recordSource(vulnerability)}</span><span className="tomb-open">Inspect evidence<Icon name="arrow" className="tomb-open-icon"/></span></span>
      </span>
    </button>
  );
}

function GraveLegend() {
  return (
    <details className="cem-legend">
      <summary>
        <TombGlyph className="cem-legend-glyph"/>
        <span>How to read a grave</span>
        <Icon name="chevron" className="cem-legend-chevron"/>
      </summary>
      <div className="cem-legend-body">
        <ul className="cem-legend-rows">
          {LEGEND_ROWS.map((row) => (
            <li key={row.state} data-state={row.state}>
              <span className="cem-legend-state">{titleCase(row.state)}</span>
              <span className="cem-legend-ornament"><StateOrnamentIcon state={row.state}/><span>{row.ornament}</span></span>
              <span className="cem-legend-meaning">{row.meaning}</span>
            </li>
          ))}
        </ul>
        <div className="cem-legend-priority">
          <p>The priority badge shows internal priority from 0 to 100. It is a product score, separate from CVSS and EPSS. Its color follows the band:</p>
          <ul>
            {PRIORITY_KEY.map((item) => <li key={item.band} data-band={item.band}><span className="cem-band-chip">{item.label}</span><span>{item.range}</span></li>)}
          </ul>
        </div>
        <p className="cem-legend-foot">Ornaments are fictional presentation. The text on each grave is the record.</p>
      </div>
    </details>
  );
}

function WelcomeCard({ onDismiss }: { onDismiss: () => void }) {
  return (
    <section className="cem-welcome" aria-labelledby="cem-welcome-title">
      <div className="cem-welcome-copy">
        <p className="cem-kicker">Start here</p>
        <h2 id="cem-welcome-title">Three things to try</h2>
        <ol className="cem-welcome-steps">
          <li>Open the top grave to see why it ranks first.</li>
          <li>Switch “Sort graves by” to CVSS score: severity reorders the graves, but no grave becomes known exploited.</li>
          <li>In Patch Necromancer, fail a verification and watch a grave reopen.</li>
        </ol>
      </div>
      <button type="button" className="cem-welcome-dismiss" onClick={onDismiss}>Got it</button>
    </section>
  );
}

function DetailDrawer({ vulnerability, onClose }: { vulnerability: Vulnerability | null; onClose: () => void }) {
  const motionAllowed = useMotionAllowed();
  const drawerRef = useRef<HTMLElement>(null);
  const closeAndRestore = useCallback(() => {
    const id = vulnerability?.id;
    onClose();
    window.setTimeout(() => {
      if (!id) return;
      const grave = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-vulnerability-id]'))
        .find((candidate) => candidate.dataset.vulnerabilityId === id);
      grave?.focus();
    }, 0);
  }, [onClose, vulnerability?.id]);

  useEffect(() => {
    if (!vulnerability) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeAndRestore();
        return;
      }
      if (event.key !== 'Tab' || !drawerRef.current) return;
      const focusable = Array.from(drawerRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [closeAndRestore, vulnerability]);

  return (
    <AnimatePresence>
      {vulnerability ? (
        <div className="drawer-layer">
          <motion.button
            type="button"
            className="drawer-scrim"
            aria-label="Close vulnerability details"
            onClick={closeAndRestore}
            initial={motionAllowed ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            exit={motionAllowed ? { opacity: 0 } : undefined}
          />
          <motion.aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="vulnerability-drawer-title"
            className="detail-drawer"
            initial={motionAllowed ? { x: '100%' } : false}
            animate={{ x: 0 }}
            exit={motionAllowed ? { x: '100%' } : undefined}
            transition={{ type: 'spring', stiffness: 260, damping: 30 }}
          >
            <header className="drawer-header">
              <div><p className="eyebrow">Evidence dossier</p><h2 id="vulnerability-drawer-title">{vulnerability.id}</h2><p>{vulnerability.vendor} · {vulnerability.product}</p></div>
              <button type="button" className="icon-button" aria-label="Close vulnerability details" onClick={closeAndRestore} autoFocus><Icon name="close"/></button>
            </header>
            <div className="drawer-body">
              <div className="flex flex-wrap gap-2"><SeverityBadge severity={vulnerability.severity}/><OfficialStateBadge state={vulnerability.officialState}/><DataModeBadge mode={vulnerability.provenance.some((item) => item.kind === 'synthetic-seed') ? 'synthetic' : vulnerability.provenance.some((item) => item.kind === 'live') ? 'live' : vulnerability.provenance.some((item) => item.kind === 'cached-live') ? 'cached' : 'local'}/></div>
              <div className="state-separation">
                <div><small>Official evidence state</small><strong>{titleCase(vulnerability.officialState)}</strong><p>Derived from validated evidence and remediation lifecycle.</p></div>
                <div><small>Fictional presentation only</small><strong>{vulnerability.fictionalPresentation}</strong><p>A visual theme. It is not security evidence.</p></div>
              </div>
              <section aria-labelledby="summary-title"><h3 id="summary-title">Record summary</h3><p className="drawer-copy">{vulnerability.description}</p><dl className="definition-grid"><div><dt>Published</dt><dd>{formatDate(vulnerability.publishedAt)}</dd></div><div><dt>CVSS</dt><dd>{vulnerability.cvss === null ? 'Not available' : `${vulnerability.cvss.toFixed(1)} · ${vulnerability.severity}`}</dd></div><div><dt>EPSS</dt><dd>{formatPercent(vulnerability.epss)} probability</dd></div><div><dt>EPSS percentile</dt><dd>{formatPercent(vulnerability.epssPercentile)}</dd></div><div><dt>CISA KEV</dt><dd>{vulnerability.isKev ? vulnerability.provenance.some((source) => source.kind === 'synthetic-seed') ? 'Synthetic KEV scenario only' : 'Listed by CISA KEV' : 'Not listed in available evidence'}</dd></div><div><dt>Exploitation evidence</dt><dd>{titleCase(vulnerability.exploitationEvidence)}</dd></div></dl></section>
              <section aria-labelledby="priority-title">
                <div className="drawer-section-heading"><div><h3 id="priority-title">Internal priority</h3><p>Product score, separate from CVSS and EPSS</p></div><span className="priority-score-large">{vulnerability.priority.score}<small>/100</small></span></div>
                <div className="factor-list">{vulnerability.priority.factors.map((factor) => <div className="factor-row" key={factor.key}><div><span>{factor.label}</span><strong>{factor.contribution.toFixed(1)} pts</strong></div><div className="factor-track"><span style={{ width: `${factor.weight > 0 ? Math.min(100, (factor.contribution / factor.weight) * 100) : 0}%` }}/></div><p>{factor.evidence} · Normalized weight {factor.weight.toFixed(1)}% · bar shows the factor’s used share</p></div>)}</div>
              </section>
              <section aria-labelledby="assets-title"><h3 id="assets-title">Affected assets & relationships</h3><div className="drawer-list">{vulnerability.affectedAssets.map((asset) => <article key={asset.id}><div><strong>{asset.name}</strong><span>{asset.environment} · {asset.owner}</span></div><div className="text-right"><b>Criticality {asset.criticality}/5</b><span>{titleCase(asset.exposure)}</span></div></article>)}</div><ul className="relationship-list">{vulnerability.relationships.map((relationship) => <li key={relationship}>{relationship}</li>)}</ul></section>
              <section aria-labelledby="remediation-title"><h3 id="remediation-title">Remediation</h3><div className="remediation-callout"><div><small>Workflow status</small><strong>{titleCase(vulnerability.remediationStatus)}</strong></div><p>{vulnerability.remediationGuidance}</p></div></section>
              <section aria-labelledby="sources-title"><h3 id="sources-title">Provenance & retrieval</h3><div className="drawer-list">{vulnerability.provenance.map((source) => <article key={source.sourceRecordId}><div><strong>{source.sourceName}</strong><span>{source.sourceRecordId}</span></div><div className="text-right"><b>{titleCase(source.kind)}</b><span>Retrieved {formatTimestamp(source.retrievedAt)} UTC</span></div></article>)}</div></section>
            </div>
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

export function CemeteryPage() {
  const query = useVulnerabilities();
  const sourceVulnerabilities = query.data?.data ?? [];
  const mode = query.data?.mode ?? 'synthetic';
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sortKey, setSortKey] = useState<SortKey>('priority');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !welcomeDismissed());
  const gridRef = useRef<HTMLDivElement>(null);
  const { settings } = useSettings();
  const vulnerabilities = useMemo(
    () => sourceVulnerabilities.map((item) => applyScoringWeights(item, settings.scoringWeights)),
    [settings.scoringWeights, sourceVulnerabilities],
  );

  const vendors = useMemo(() => [...new Set(vulnerabilities.map((item) => item.vendor))].sort(), [vulnerabilities]);
  const products = useMemo(() => [...new Set(vulnerabilities.map((item) => item.product))].sort(), [vulnerabilities]);
  const matches = useMemo(() => {
    const needle = filters.query.trim().toLowerCase();
    const quickRules = QUICK_FILTERS.filter((rule) => filters.quick.includes(rule.key));
    return vulnerabilities.filter((item) => {
      if (needle && !item.id.toLowerCase().includes(needle)) return false;
      if (filters.severity !== 'ALL' && item.severity !== filters.severity) return false;
      if (filters.vendor !== 'ALL' && item.vendor !== filters.vendor) return false;
      if (filters.product !== 'ALL' && item.product !== filters.product) return false;
      if (filters.exploitation === 'KEV' && !item.isKev) return false;
      if (filters.exploitation !== 'ALL' && filters.exploitation !== 'KEV' && item.exploitationEvidence !== filters.exploitation) return false;
      const published = item.publishedAt.slice(0, 10);
      if (filters.from && published < filters.from) return false;
      if (filters.to && published > filters.to) return false;
      return quickRules.every((rule) => rule.matches(item));
    });
  }, [vulnerabilities, filters]);
  const byPriority = useMemo(() => sortGraves(matches, 'priority'), [matches]);
  const ordered = useMemo(() => (sortKey === 'priority' ? byPriority : sortGraves(matches, sortKey)), [byPriority, matches, sortKey]);
  const selected = vulnerabilities.find((item) => item.id === selectedId) ?? null;
  const critical = vulnerabilities.filter((item) => item.severity === 'CRITICAL').length;
  const known = vulnerabilities.filter((item) => item.officialState === 'KNOWN_EXPLOITED').length;
  const active = vulnerabilities.filter((item) => item.remediationStatus === 'IN_PROGRESS' || item.remediationStatus === 'VERIFYING').length;
  const protectedAssets = new Set(vulnerabilities.flatMap((item) => item.affectedAssets.filter((asset) => asset.controls.length > 0).map((asset) => asset.id))).size;
  // The ghost always speaks about the highest internal priority match (or the open grave), whatever the display order.
  const commentaryTarget = selected ?? byPriority[0] ?? null;
  const ghost = commentaryTarget ? ghostCommentaryFor(commentaryTarget) : null;
  const sortOption = SORT_OPTIONS.find((option) => option.value === sortKey) ?? SORT_OPTIONS[0];
  const sortNote = SORT_NOTES[sortKey];
  const hasActiveFilters = filters.query !== '' || filters.severity !== 'ALL' || filters.vendor !== 'ALL' || filters.product !== 'ALL'
    || filters.exploitation !== 'ALL' || filters.from !== '' || filters.to !== '' || filters.quick.length > 0;

  const updateFilter = <Key extends keyof Filters>(key: Key, value: Filters[Key]) => setFilters((current) => ({ ...current, [key]: value }));
  const toggleQuickFilter = (key: QuickFilterKey) => setFilters((current) => {
    const next = current.quick.includes(key) ? current.quick.filter((item) => item !== key) : [...current.quick, key];
    return { ...current, quick: QUICK_FILTERS.map((rule) => rule.key).filter((item) => next.includes(item)) };
  });
  const changeSort = (value: string) => setSortKey(SORT_OPTIONS.find((option) => option.value === value)?.value ?? 'priority');
  const dismissWelcome = () => {
    try {
      window.localStorage.setItem(WELCOME_STORAGE_KEY, 'dismissed');
    } catch {
      // Storage can be unavailable (private browsing); the card still closes for this visit.
    }
    setWelcomeOpen(false);
    window.setTimeout(() => document.getElementById('main-content')?.focus({ preventScroll: true }), 0);
  };
  const handleGraveKeyDown = useCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const cards = Array.from(gridRef.current?.querySelectorAll<HTMLButtonElement>('[data-grave="true"]') ?? []);
    const index = cards.indexOf(event.currentTarget);
    if (index < 0) return;
    event.preventDefault();
    const columns = gridColumns(cards);
    const last = cards.length - 1;
    const target = event.key === 'Home' ? 0
      : event.key === 'End' ? last
        : event.key === 'ArrowRight' ? Math.min(last, index + 1)
          : event.key === 'ArrowLeft' ? Math.max(0, index - 1)
            : event.key === 'ArrowDown' ? Math.min(last, index + columns)
              : Math.max(0, index - columns);
    cards[target]?.focus();
  }, []);

  if (query.isLoading) return <LoadingBlock label="Opening the living cemetery"/>;

  return (
    <>
      <PageHeader eyebrow="Living Cemetery / Operational view" title="The living cemetery" description="Evidence-rich graves turn a vulnerability queue into an explorable defensive workspace. Every visual state remains anchored to exact values." actions={<DataModeBadge mode={mode}/>}/>
      {welcomeOpen ? <WelcomeCard onDismiss={dismissWelcome}/> : null}
      <section className="metric-grid" aria-label="Cemetery metrics">
        <MetricCard label="Critical severity" value={critical} detail="Official CVSS band" icon="alert" tone="ember"/>
        <MetricCard label="Known exploited" value={known} detail="KEV or confirmed evidence" icon="radar" tone="violet"/>
        <MetricCard label="Active remediation" value={active} detail="In progress or verifying" icon="remediation" tone="cyan"/>
        <MetricCard label="Controlled assets" value={protectedAssets} detail="At least one recorded control" icon="shield"/>
      </section>

      <div className="evidence-boundary-grid">
        <Notice title="Official evidence state" tone="info" icon="shield">Lifecycle labels use KEV, explicit exploitation evidence, local exposure, and verified remediation. CVSS or EPSS alone never means known exploited.</Notice>
        <Notice title="Fictional presentation" tone="warning" icon="spark">Fog, apparitions, grave ornaments, restless graves, and commentary are fictional interface metaphors. They never indicate compromise.</Notice>
      </div>
      <GraveLegend/>

      {settings.humorEnabled && ghost ? (
        <div className="ghost-commentary cem-ghost" role="note" aria-label="Optional ghost commentary">
          <span className="cem-ghost-figure" aria-hidden="true"><FriendlyGhost className="cem-ghost-svg"/></span>
          <p><small>GHOST COMMENTARY · FICTIONAL · {commentaryTarget?.id}</small>“{ghost.commentary}”<em><span className="cem-ghost-summary-label">Operational summary</span>{ghost.operationalSummary}</em></p>
        </div>
      ) : !settings.humorEnabled && ghost ? (
        <div className="ghost-commentary ghost-commentary-muted cem-ghost cem-ghost-muted" role="note" aria-label="Operational summary">
          <span className="cem-ghost-figure" aria-hidden="true"><Icon name="reports"/></span>
          <p><small>OPERATIONAL SUMMARY · {commentaryTarget?.id}</small>{ghost.operationalSummary}</p>
        </div>
      ) : null}

      <Panel className="filter-panel cem-filters" labelledBy="filter-title">
        <div className="filter-heading"><div><p className="micro-label">Query controls</p><h2 id="filter-title">Search the grounds</h2></div><button type="button" className="text-button cem-clear" onClick={() => setFilters(EMPTY_FILTERS)} disabled={!hasActiveFilters}>Clear all</button></div>
        <div className="cem-quick-row">
          <span className="cem-quick-label" aria-hidden="true">Quick filters</span>
          <div role="group" aria-label="Quick filters" className="cem-quick">
            {QUICK_FILTERS.map((rule) => {
              const pressed = filters.quick.includes(rule.key);
              return (
                <button key={rule.key} type="button" className="cem-chip" aria-pressed={pressed} title={rule.hint} onClick={() => toggleQuickFilter(rule.key)}>
                  <Icon name={pressed ? 'check' : 'plus'} className="cem-chip-icon"/>{rule.label}
                </button>
              );
            })}
          </div>
          <p className="cem-quick-help">Quick filters combine with each other and with the fields below.</p>
        </div>
        <div className="cem-filter-grid">
          <Field label="CVE ID" className="cem-field-search"><span className="input-with-icon"><Icon name="search"/><input type="search" value={filters.query} onChange={(event) => updateFilter('query', event.target.value)} placeholder="Search by CVE ID…" aria-describedby="result-count"/></span></Field>
          <Field label="Severity"><select value={filters.severity} onChange={(event) => updateFilter('severity', event.target.value as Filters['severity'])}><option value="ALL">All severities</option><option>CRITICAL</option><option>HIGH</option><option>MEDIUM</option><option>LOW</option></select></Field>
          <Field label="Exploitation status"><select value={filters.exploitation} onChange={(event) => updateFilter('exploitation', event.target.value as Filters['exploitation'])}><option value="ALL">All evidence</option><option value="KEV">KEV membership</option><option value="CONFIRMED">Confirmed evidence</option><option value="SUSPECTED">Suspected evidence</option><option value="NONE">No evidence</option></select></Field>
          <Field label="Vendor"><select value={filters.vendor} onChange={(event) => updateFilter('vendor', event.target.value)}><option value="ALL">All vendors</option>{vendors.map((vendor) => <option key={vendor}>{vendor}</option>)}</select></Field>
          <Field label="Product"><select value={filters.product} onChange={(event) => updateFilter('product', event.target.value)}><option value="ALL">All products</option>{products.map((product) => <option key={product}>{product}</option>)}</select></Field>
          <Field label="Published from"><input type="date" value={filters.from} onChange={(event) => updateFilter('from', event.target.value)} max={filters.to || undefined}/></Field>
          <Field label="Published to"><input type="date" value={filters.to} onChange={(event) => updateFilter('to', event.target.value)} min={filters.from || undefined}/></Field>
        </div>
      </Panel>

      <section className="cem-scene" aria-labelledby="cemetery-grid-title">
        <div className="cem-sky" aria-hidden="true"><span className="cem-stars"/><span className="cem-moon"><CrescentMoon className="cem-moon-svg"/></span></div>
        <div className="cem-toolbar">
          <div className="cem-toolbar-heading">
            <p className="micro-label cem-sort-status">{`Sorted by ${sortOption.phrase} · keyboard navigable`}</p>
            <h2 id="cemetery-grid-title">Vulnerability graves</h2>
            <div id="result-count" role="status"><strong>{ordered.length}</strong> of {vulnerabilities.length} loaded records</div>
          </div>
          <div className="cem-sort">
            <label htmlFor="cem-sort-select">Sort graves by</label>
            <select id="cem-sort-select" value={sortKey} onChange={(event) => changeSort(event.target.value)}>
              {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          {sortNote ? <p className="cem-sort-note"><Icon name="shield" className="cem-sort-note-icon"/>{sortNote}</p> : null}
        </div>
        <div className="cem-horizon" aria-hidden="true">
          <DeadTree className="cem-tree cem-tree-left"/>
          <DeadTree className="cem-tree cem-tree-right"/>
          <span className="cem-fence"/>
          <span className="cem-fog cem-fog-back"/>
        </div>
        {ordered.length ? (
          <div className="cem-grid" ref={gridRef}>
            {ordered.map((vulnerability) => <GraveCard key={vulnerability.id} vulnerability={vulnerability} selected={selectedId === vulnerability.id} onSelect={() => setSelectedId(vulnerability.id)} onKeyDown={handleGraveKeyDown}/>)}
          </div>
        ) : (
          <div className="cem-empty"><EmptyState title="No graves match these filters" detail="Clear a filter or widen the publication range. No records were removed." icon="filter"/></div>
        )}
        <div className="cem-ground" aria-hidden="true"><span className="cem-fog cem-fog-front"/></div>
      </section>
      <p className="keyboard-hint cem-keyboard-hint"><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> move between graves · <kbd>Enter</kbd> opens evidence · <kbd>Esc</kbd> closes details</p>
      <DetailDrawer vulnerability={selected} onClose={() => setSelectedId(null)}/>
    </>
  );
}
