import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../components/icon';
import { Badge, DataModeBadge, EmptyState, Field, LoadingBlock, MetricCard, Notice, PageHeader, Panel, PanelHeader } from '../components/ui';
import { useAssets, useVulnerabilities } from '../hooks/use-data';
import { shortenId } from '../lib/audit-format';
import { titleCase } from '../lib/format';
import type { Asset } from '../types';

// Lets an email wrap only before "@" instead of after the hyphen in "team-5". Text is unchanged.
function breakableOwner(owner: string) {
  const at = owner.indexOf('@');
  if (at <= 0) return owner;
  return <><span className="no-wrap">{owner.slice(0, at)}</span><wbr/>{owner.slice(at)}</>;
}

function assetIdLabel(id: string) {
  const display = shortenId(id);
  return display.shortened ? <abbr title={display.full}>ID {display.text}</abbr> : id;
}

export function AssetsPage() {
  const assetQuery = useAssets();
  const vulnerabilityQuery = useVulnerabilities();
  const [assets, setAssets] = useState<Asset[]>([]);
  // null = not hydrated yet; false = hydrated from browser fallback; true = hydrated from the local API.
  const hydratedFromApi = useRef<boolean | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [exposure, setExposure] = useState('ALL');
  const [assignment, setAssignment] = useState('');
  const [controlName, setControlName] = useState('');
  const [controlEffectiveness, setControlEffectiveness] = useState(50);
  const [controlDetail, setControlDetail] = useState('');
  const [notice, setNotice] = useState('');
  const vulnerabilities = vulnerabilityQuery.data?.data ?? [];

  useEffect(() => {
    const result = assetQuery.data;
    if (!result) return;
    // The query starts with browser fallback data; replace it once the local API answers.
    if (hydratedFromApi.current === null || (result.connected && !hydratedFromApi.current)) {
      setAssets(result.data.map((asset) => ({ ...asset, controls: [...asset.controls], vulnerabilityIds: [...asset.vulnerabilityIds] })));
      setSelectedId((current) => result.data.some((asset) => asset.id === current) ? current : result.data[0]?.id ?? null);
      hydratedFromApi.current = result.connected;
    }
  }, [assetQuery.data]);

  const filtered = useMemo(() => assets.filter((asset) => {
    const haystack = `${asset.name} ${asset.owner} ${asset.environment}`.toLowerCase();
    return (!search || haystack.includes(search.toLowerCase())) && (exposure === 'ALL' || asset.exposure === exposure);
  }), [assets, exposure, search]);
  const selected = assets.find((asset) => asset.id === selectedId) ?? null;
  const internetFacing = assets.filter((asset) => asset.exposure === 'INTERNET').length;
  const critical = assets.filter((asset) => asset.criticality === 5).length;
  const controlled = assets.filter((asset) => asset.controls.length > 0).length;
  const assignments = assets.reduce((sum, asset) => sum + asset.vulnerabilityIds.length, 0);

  const assignVulnerability = () => {
    if (!selected || !assignment || selected.vulnerabilityIds.includes(assignment)) return;
    setAssets((current) => current.map((asset) => asset.id === selected.id ? { ...asset, vulnerabilityIds: [...asset.vulnerabilityIds, assignment] } : asset));
    setNotice(`${assignment} assigned to ${selected.name} in this browser-session preview.`);
    setAssignment('');
  };
  const addControl = (event: FormEvent) => {
    event.preventDefault();
    if (!selected || !controlName.trim()) return;
    setAssets((current) => current.map((asset) => asset.id === selected.id ? {
      ...asset,
      controls: [...asset.controls, { id: `local-control-${asset.controls.length + 1}`, name: controlName.trim(), effectiveness: controlEffectiveness / 100, detail: controlDetail.trim() || 'No additional detail recorded.' }],
    } : asset));
    setNotice(`Compensating control “${controlName.trim()}” recorded for ${selected.name}.`);
    setControlName(''); setControlEffectiveness(50); setControlDetail('');
  };

  if (assetQuery.isLoading || vulnerabilityQuery.isLoading) return <LoadingBlock label="Mapping assigned assets"/>;

  return (
    <>
      <PageHeader eyebrow="Asset inventory / Declared scope only" title="Know what carries the risk" description="Review owner-declared systems, exposure, criticality, controls, and vulnerability relationships. Zero-Day Cemetery performs no asset discovery." actions={<DataModeBadge mode={assetQuery.data?.mode ?? 'synthetic'}/>}/>
      <Notice title="No discovery or scanning" tone="info" icon="shield">Assets enter this inventory through local records or explicit API operations. Internet exposure is supplied context, not an observed scan result.</Notice>
      <section className="metric-grid" aria-label="Asset metrics"><MetricCard label="Declared assets" value={assets.length} detail="Across all environments" icon="assets" tone="cyan"/><MetricCard label="Internet exposed" value={internetFacing} detail="Owner-declared exposure" icon="radar" tone="ember"/><MetricCard label="Critical assets" value={critical} detail="Criticality 5 of 5" icon="alert" tone="violet"/><MetricCard label="Recorded controls" value={`${controlled}/${assets.length}`} detail={`${assignments} vulnerability relationships`} icon="shield"/></section>

      <Panel className="asset-filter-panel" labelledBy="asset-filter-title"><div className="filter-heading"><div><p className="micro-label">Inventory controls</p><h2 id="asset-filter-title">Find an asset</h2></div><span>{filtered.length} visible</span></div><div className="asset-filters"><Field label="Name, owner, or environment"><span className="input-with-icon"><Icon name="search"/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search inventory…"/></span></Field><Field label="Exposure"><select value={exposure} onChange={(event) => setExposure(event.target.value)}><option value="ALL">All exposure levels</option><option value="INTERNET">Internet</option><option value="LIMITED">Limited</option><option value="INTERNAL">Internal</option></select></Field></div></Panel>

      <div className="asset-layout">
        <Panel className="asset-table-panel" labelledBy="asset-table-title"><div className="section-title-row"><div><p className="micro-label">Owner-declared inventory</p><h2 id="asset-table-title">Systems</h2></div></div>{filtered.length ? <div className="responsive-table-wrap"><table className="data-table"><thead><tr><th>Asset</th><th>Environment</th><th>Exposure</th><th>Criticality</th><th>Controls</th><th>Vulnerabilities</th><th><span className="sr-only">Open</span></th></tr></thead><tbody>{filtered.map((asset) => <tr key={asset.id} className={selectedId === asset.id ? 'row-selected' : ''}><td><button type="button" className="table-primary-button" onClick={() => setSelectedId(asset.id)}>{asset.name}<span>{breakableOwner(asset.owner)}</span></button></td><td><Badge tone="neutral">{asset.environment}</Badge></td><td><Badge tone={asset.exposure === 'INTERNET' ? 'critical' : asset.exposure === 'LIMITED' ? 'warning' : 'success'}>{titleCase(asset.exposure)}</Badge></td><td><span className="criticality"><b>{asset.criticality}</b>/5<span>{Array.from({ length: 5 }, (_, index) => <i key={index} className={index < asset.criticality ? 'filled' : ''}/>)}</span></span></td><td>{asset.controls.length}</td><td>{asset.vulnerabilityIds.length}</td><td><button type="button" className="icon-button small" aria-label={`Inspect ${asset.name}`} onClick={() => setSelectedId(asset.id)}><Icon name="chevron"/></button></td></tr>)}</tbody></table></div> : <EmptyState title="No assets match" detail="Try a different owner, environment, or exposure filter." icon="assets"/>}</Panel>

        <Panel className="asset-detail" labelledBy="asset-detail-title">{selected ? <><PanelHeader icon="assets" eyebrow={assetIdLabel(selected.id)} title={selected.name} detail={<>{breakableOwner(selected.owner)} · {selected.environment}</>} action={<Badge tone={selected.exposure === 'INTERNET' ? 'critical' : selected.exposure === 'LIMITED' ? 'warning' : 'success'}>{titleCase(selected.exposure)}</Badge>}/><div id="asset-detail-title"><dl className="asset-stat-row"><div><dt>Criticality</dt><dd>{selected.criticality}<small>/5</small></dd></div><div><dt>Assignments</dt><dd>{selected.vulnerabilityIds.length}</dd></div><div><dt>Controls</dt><dd>{selected.controls.length}</dd></div></dl><section className="asset-detail-section"><div className="subsection-heading"><h3>Vulnerability assignments</h3><Badge tone="violet">Local context</Badge></div><div className="asset-vulnerabilities">{selected.vulnerabilityIds.slice(0, 8).map((id) => { const vulnerability = vulnerabilities.find((item) => item.id === id); return <article key={id}><div><strong>{id}</strong><span>{vulnerability?.product ?? 'Outside the loaded cemetery page'}</span></div><Badge tone={vulnerability?.severity === 'CRITICAL' ? 'critical' : vulnerability?.severity === 'HIGH' ? 'high' : 'neutral'}>{vulnerability?.severity ?? 'Not loaded'}</Badge></article>; })}{selected.vulnerabilityIds.length > 8 ? <p>+ {selected.vulnerabilityIds.length - 8} additional assignments</p> : null}</div><div className="inline-assignment"><select aria-label="Vulnerability to assign" value={assignment} onChange={(event) => setAssignment(event.target.value)}><option value="">Choose a vulnerability…</option>{vulnerabilities.filter((item) => !selected.vulnerabilityIds.includes(item.id)).map((item) => <option key={item.id} value={item.id}>{item.id}</option>)}</select><button type="button" className="secondary-button" onClick={assignVulnerability} disabled={!assignment}><Icon name="plus"/>Assign</button></div></section><section className="asset-detail-section"><h3>Compensating controls</h3><div className="control-list">{selected.controls.map((control) => <article key={control.id}><div className="control-score"><strong>{Math.round(control.effectiveness * 100)}%</strong><span>effectiveness</span></div><div><b>{control.name}</b><p>{control.detail}</p></div></article>)}</div><form onSubmit={addControl} className="control-form"><Field label="Control name"><input required maxLength={100} value={controlName} onChange={(event) => setControlName(event.target.value)} placeholder="Example: temporary ingress rule"/></Field><Field label="Effectiveness" hint={`${controlEffectiveness}% recorded estimate`}><input type="range" min="0" max="100" value={controlEffectiveness} onChange={(event) => setControlEffectiveness(Number(event.target.value))}/></Field><Field label="Evidence or detail"><textarea rows={2} maxLength={400} value={controlDetail} onChange={(event) => setControlDetail(event.target.value)} placeholder="How is this control enforced and monitored?"/></Field><button type="submit" className="secondary-button w-full justify-center"><Icon name="plus"/>Record control</button></form></section></div></> : <EmptyState title="Select an asset" detail="Choose a row to inspect controls and relationships." icon="assets"/>}</Panel>
      </div>
      {notice ? <Notice title="Local inventory preview" tone="warning" icon="database">{notice} API assignment routes are not yet advertised, so this demo change is not persisted.</Notice> : null}
    </>
  );
}
