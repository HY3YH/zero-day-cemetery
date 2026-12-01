import { useMutation } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Icon } from '../components/icon';
import { Badge, Field, Notice, PageHeader, Panel, PanelHeader, Toggle } from '../components/ui';
import { titleCase } from '../lib/format';
import { apiClient } from '../lib/api-client';
import { DEFAULT_SETTINGS, useSettings } from '../state/settings';
import type { AppSettings, ScoringWeights } from '../types';

const WEIGHT_HELP: Record<keyof ScoringWeights, string> = {
  exploitation: 'KEV membership or confirmed evidence',
  epss: 'FIRST probability when available',
  cvss: 'Official severity score divided by ten',
  asset: 'Highest assigned asset criticality',
  exposure: 'Internet, limited, or internal reachability',
  remediation: 'Whether an actionable fix is available',
  controls: 'Risk remaining after strongest control',
};

// Acronyms keep their capitals ("EPSS", not "Epss").
const WEIGHT_LABEL: Record<keyof ScoringWeights, string> = {
  exploitation: 'Exploitation',
  epss: 'EPSS',
  cvss: 'CVSS',
  asset: 'Asset',
  exposure: 'Exposure',
  remediation: 'Remediation',
  controls: 'Controls',
};

export function SettingsPage() {
  const { settings, updateSettings, updateWeight, resetSettings } = useSettings();
  const [saved, setSaved] = useState(false);
  const total = Object.values(settings.scoringWeights).reduce((sum, value) => sum + value, 0);
  const normalized = useMemo(() => Object.fromEntries(Object.entries(settings.scoringWeights).map(([key, value]) => [key, total > 0 ? Math.round((value / total) * 1000) / 10 : 0])) as Record<keyof ScoringWeights, number>, [settings.scoringWeights, total]);
  const highestWeight = (Object.entries(settings.scoringWeights) as Array<[keyof ScoringWeights, number]>).sort((a, b) => b[1] - a[1])[0]?.[0];
  const serverSync = useMutation({ mutationFn: (update: Partial<AppSettings>) => apiClient.updateSettings(update) });
  const notify = () => { setSaved(true); window.setTimeout(() => setSaved(false), 1600); };
  const persist = (update: Partial<AppSettings>) => {
    updateSettings(update);
    notify();
    serverSync.mutate(update);
  };
  const persistWeight = (key: keyof ScoringWeights, value: number) => {
    const bounded = Math.min(1_000, Math.max(0, Number.isFinite(value) ? value : 0));
    const scoringWeights = { ...settings.scoringWeights, [key]: bounded };
    updateWeight(key, bounded);
    notify();
    serverSync.mutate({ scoringWeights });
  };
  const reset = () => {
    resetSettings();
    notify();
    serverSync.mutate(DEFAULT_SETTINGS);
  };

  return (
    <>
      <PageHeader eyebrow="Settings / Stored in this browser" title="Set the rules of the grounds" description="Tune explainable scoring and presentation preferences. Settings persist locally and never expose credentials." actions={<Badge tone="success"><Icon name="check" className="h-3.5 w-3.5"/> Browser settings saved locally</Badge>}/>
      {serverSync.isPending ? <Notice title="Synchronizing with local API" tone="info" icon="refresh">The browser copy is saved. The local server is validating the same setting.</Notice> : null}
      {serverSync.isError ? <Notice title="Server settings unchanged" tone="warning" icon="alert">The browser preference was saved locally, but the local API was unavailable or rejected it.</Notice> : null}
      {serverSync.isSuccess && settings.liveFeedsEnabled && !serverSync.data.data.liveFeedsEnabled ? <Notice title="Live feeds remain blocked" tone="warning" icon="shield">The browser requested live feeds, but the server environment gate is disabled. No external request will be made.</Notice> : null}
      <div className="settings-layout">
        <div className="settings-main">
          <Panel labelledBy="preferences-title">
            <PanelHeader icon="settings" eyebrow="Experience" title="Interface preferences" titleId="preferences-title" detail="Operational information stays visible regardless of presentation settings."/>
            <div className="toggle-stack settings-groups">
              <div className="settings-group" role="group" aria-labelledby="settings-group-comfort">
                <h3 id="settings-group-comfort">Comfort</h3>
                <Toggle checked={settings.reducedMotion} onChange={(checked) => persist({ reducedMotion: checked })} label="Reduce motion" description="Disable fog drift, pulses, animated charts, and page transitions."/>
                <p className="settings-group-note"><Icon name="clock"/>Motion also stays reduced when your operating system asks for reduced motion.</p>
              </div>
              <div className="settings-group" role="group" aria-labelledby="settings-group-presentation">
                <h3 id="settings-group-presentation">Presentation</h3>
                <Toggle checked={settings.humorEnabled} onChange={(checked) => persist({ humorEnabled: checked })} label="Ghost commentary" description="Show deterministic, respectful fictional commentary. Critical content never depends on it."/>
                <p className="settings-group-note"><Icon name="shield"/>Commentary is fictional and labeled. Evidence, states, and scores stay the same when it is off.</p>
              </div>
              <div className="settings-group" role="group" aria-labelledby="settings-group-sources">
                <h3 id="settings-group-sources">Threat intelligence sources</h3>
                <Toggle checked={settings.liveFeedsEnabled} onChange={(checked) => persist({ liveFeedsEnabled: checked })} label="Enable live threat feeds" description="Opt in to local-server refresh requests for NVD, CISA KEV, FIRST EPSS, and OSV."/>
                <p className="settings-group-note"><Icon name="radar"/>The local server must also allow live feeds (ENABLE_LIVE_FEEDS=true). While that gate is closed, no external request is made.</p>
              </div>
            </div>
          </Panel>

          <Panel labelledBy="weights-title"><PanelHeader icon="simulation" eyebrow="Explainable priority" title="Scoring weights" detail="Weights must be nonnegative. The local preview normalizes them to 100%; the server remains authoritative when connected."/>
            <div className="weight-summary" id="weights-title"><div><span>Total raw weight</span><strong>{total}</strong></div><p>{total === 0 ? 'All weights are zero. Priority has no weighted signal until at least one weight is positive.' : 'Normalization preserves relative influence; raw values do not need to sum to 100.'}</p></div>
            <div className="weight-list">{(Object.keys(settings.scoringWeights) as Array<keyof ScoringWeights>).map((key) => <div className="weight-row" key={key}><div><label htmlFor={`weight-${key}`}>{WEIGHT_LABEL[key]}</label><p>{WEIGHT_HELP[key]}</p></div><div className="weight-input"><input id={`weight-${key}`} type="number" min="0" max="1000" step="1" value={settings.scoringWeights[key]} onChange={(event) => persistWeight(key, Number(event.target.value))}/><span>{normalized[key]}%</span></div><div className="weight-bar"><i style={{ width: `${normalized[key]}%` }}/></div></div>)}</div>
          </Panel>

          <Panel labelledBy="storage-title"><PanelHeader icon="database" eyebrow="Local persistence" title="Storage & privacy" detail="Only display preferences and scoring weights are written to browser localStorage."/><div className="storage-grid" id="storage-title"><div><Icon name="database"/><span><strong>zdc.settings.v1</strong><small>Single versioned local record</small></span></div><div><Icon name="shield"/><span><strong>No secrets</strong><small>API keys never enter client settings</small></span></div><div><Icon name="refresh"/><span><strong>Reversible</strong><small>Restore defaults at any time</small></span></div></div><button type="button" className="secondary-button" onClick={reset}><Icon name="refresh"/>Restore default settings</button></Panel>

          <Panel labelledBy="about-title" className="about-panel">
            <PanelHeader icon="moon" eyebrow="About" title="Zero-Day Cemetery" titleId="about-title" detail="Built with Kiro for Kiroween 2026"/>
            <p className="about-rules"><strong>Evidence rules.</strong> CVSS and EPSS never prove exploitation: Known Exploited requires CISA KEV membership or confirmed, attributed evidence, and the KEV flags in demo data are synthetic scenario flags, not real CISA KEV membership. Official states are data, while ghosts, fog, and outbreaks are fictional presentation. Every demo record is synthetic and labeled, simulator results are hypothetical and never exploitation evidence, and internal priority (0–100) is a product score, separate from CVSS and EPSS.</p>
          </Panel>
        </div>

        <aside className="settings-aside" aria-label="Settings preview and boundaries">
          <Panel><p className="micro-label">Live preview</p><div className="settings-preview"><div className={`mini-grave ${settings.reducedMotion ? 'mini-grave-static' : ''}`} aria-hidden="true"><span>†</span></div><div><Badge tone="critical">CRITICAL</Badge><strong>CVE-2026-DEMO</strong><span>Official state: Watchlist</span><small>Fictional: quiet drifting fog</small></div></div>{settings.humorEnabled ? <div className="preview-ghost">“A tidy weight table. Music to these old spectral spreadsheets.”<small>Fictional commentary</small></div> : <p className="preview-disabled">Ghost commentary is disabled. Evidence and status labels remain unchanged.</p>}</Panel>
          <Notice title="Evidence settings cannot be weakened" tone="info" icon="shield">No setting can relabel severity as exploitation, hide provenance, remove synthetic labels, or enable active scanning.</Notice>
          <Panel><p className="micro-label">Current profile</p><dl className="profile-list"><div><dt>Motion</dt><dd>{settings.reducedMotion ? 'Reduced' : 'System preference'}</dd></div><div><dt>Commentary</dt><dd>{settings.humorEnabled ? 'Enabled' : 'Disabled'}</dd></div><div><dt>Live feeds</dt><dd>{settings.liveFeedsEnabled ? 'Opted in' : 'Disabled'}</dd></div><div><dt>Highest weight</dt><dd>{highestWeight ? WEIGHT_LABEL[highestWeight] : titleCase('none')}</dd></div></dl></Panel>
        </aside>
      </div>
      <div className="save-toast" role="status" aria-live="polite" aria-atomic="true">{saved ? <span><Icon name="check"/>Settings saved locally</span> : null}</div>
      <p className="settings-default-note">Default profile: exploitation {DEFAULT_SETTINGS.scoringWeights.exploitation}, EPSS {DEFAULT_SETTINGS.scoringWeights.epss}, CVSS {DEFAULT_SETTINGS.scoringWeights.cvss}, asset {DEFAULT_SETTINGS.scoringWeights.asset}, exposure {DEFAULT_SETTINGS.scoringWeights.exposure}, remediation {DEFAULT_SETTINGS.scoringWeights.remediation}, controls {DEFAULT_SETTINGS.scoringWeights.controls}.</p>
    </>
  );
}
