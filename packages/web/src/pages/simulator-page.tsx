import { useMutation } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/icon';
import { Badge, DataModeBadge, Field, Notice, PageHeader, Panel, PanelHeader } from '../components/ui';
import { apiClient } from '../lib/api-client';
import { deterministicSimulation, SIMULATION_STRATEGIES, STRATEGY_LABELS, STRATEGY_SUMMARIES } from '../lib/simulation';
import { useMotionAllowed } from '../state/settings';
import type { SimulationInput, SimulationPoint, SimulationStrategy } from '../types';

const DEFAULT_INPUT: SimulationInput = {
  patchDelayDays: 21,
  internetExposure: 0.75,
  businessCriticality: 5,
  controlEffectiveness: 0.35,
  strategy: 'ISOLATE_THEN_PATCH',
  systemCount: 24,
};

function dayUnit(count: number) {
  return count === 1 ? 'day' : 'days';
}

function ExposureChart({ points }: { points: SimulationPoint[] }) {
  const width = 720;
  const height = 240;
  const padding = 40;
  const maxDay = Math.max(1, ...points.map((point) => point.day));
  const maxValue = Math.max(1, ...points.flatMap((point) => [point.baselineExposure, point.strategyExposure]));
  const path = (key: 'baselineExposure' | 'strategyExposure') => points.map((point, index) => {
    const x = padding + (point.day / maxDay) * (width - padding * 2);
    const y = height - padding - (point[key] / maxValue) * (height - padding * 2);
    return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
  const motionAllowed = useMotionAllowed();

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby="exposure-chart-title exposure-chart-description">
        <title id="exposure-chart-title">Simulated exposure trajectory</title>
        <desc id="exposure-chart-description">Baseline exposure compared with the selected defensive strategy over {maxDay} days. This is a hypothetical model, not exploitation evidence.</desc>
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = padding + fraction * (height - padding * 2);
          const value = Math.round((1 - fraction) * maxValue);
          return <g key={fraction}><line x1={padding} x2={width - padding} y1={y} y2={y} className="chart-gridline"/><text x={padding - 5} y={y + 3} textAnchor="end">{value}</text></g>;
        })}
        <motion.path d={path('baselineExposure')} className="chart-baseline" pathLength={1} initial={motionAllowed ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }}/>
        <motion.path d={path('strategyExposure')} className="chart-strategy" pathLength={1} initial={motionAllowed ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.8, delay: 0.1 }}/>
        <text x={padding} y={height - 5}>Day 0</text><text x={width - padding} y={height - 5} textAnchor="end">Day {maxDay}</text>
      </svg>
      <div className="chart-legend"><span><i className="legend-baseline"/>Dashed baseline delay · exposure units/day</span><span><i className="legend-strategy"/>Solid defensive strategy · exposure units/day</span></div>
    </div>
  );
}

export function SimulatorPage() {
  const [input, setInput] = useState<SimulationInput>(DEFAULT_INPUT);
  const [submittedInput, setSubmittedInput] = useState<SimulationInput>(DEFAULT_INPUT);
  const initial = useMemo(() => deterministicSimulation(DEFAULT_INPUT), []);
  const simulation = useMutation({ mutationFn: (payload: SimulationInput) => apiClient.simulate(payload) });
  const result = simulation.data?.data ?? initial;
  const mode = simulation.data?.mode ?? 'synthetic';
  const dirty = JSON.stringify(input) !== JSON.stringify(submittedInput);
  const update = <Key extends keyof SimulationInput>(key: Key, value: SimulationInput[Key]) => setInput((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmittedInput({ ...input });
    simulation.mutate(input);
  };

  return (
    <>
      <PageHeader eyebrow="Safe what-if lab / Local records only" title="Zombie outbreak simulator" description="Compare defensive timing and controls with a deterministic exposure model. It does not scan systems, execute exploits, or predict compromise." actions={<DataModeBadge mode={mode}/>}/>
      <Notice title="Hypothetical simulation — not exploitation evidence." tone="warning" icon="simulation">Every value below models risk exposure in a synthetic environment. “Affected” means included in the scenario, not compromised.</Notice>
      <div className="simulator-layout">
        <Panel className="simulator-controls" labelledBy="sim-controls-title">
          <PanelHeader icon="settings" eyebrow="Scenario inputs" title="Tune defensive conditions" detail="Submitting identical values always produces identical output."/>
          <form onSubmit={submit} id="sim-controls-title">
            <Field label="Patch delay" hint={`${input.patchDelayDays} days before baseline rollout`}><input type="range" min="1" max="90" value={input.patchDelayDays} onChange={(event) => update('patchDelayDays', Number(event.target.value))}/></Field>
            <Field label="Internet exposure" hint={`${Math.round(input.internetExposure * 100)}% · modeled as ${input.internetExposure > 0 ? 'internet-facing' : 'internal only'}`}><input type="range" min="0" max="1" step="0.05" value={input.internetExposure} onChange={(event) => update('internetExposure', Number(event.target.value))}/></Field>
            <Field label="Business criticality" hint={`${input.businessCriticality}/5 asset criticality`}><input type="range" min="1" max="5" step="1" value={input.businessCriticality} onChange={(event) => update('businessCriticality', Number(event.target.value))}/></Field>
            <Field label="Compensating controls" hint={`${Math.round(input.controlEffectiveness * 100)}% modeled effectiveness`}><input type="range" min="0" max="1" step="0.05" value={input.controlEffectiveness} onChange={(event) => update('controlEffectiveness', Number(event.target.value))}/></Field>
            <div className="form-row-two"><Field label="Systems in scenario"><input type="number" min="1" max="500" value={input.systemCount} onChange={(event) => update('systemCount', Number(event.target.value))}/></Field><Field label="Remediation strategy"><select value={input.strategy} onChange={(event) => update('strategy', event.target.value as SimulationStrategy)}>{SIMULATION_STRATEGIES.map((strategy) => <option key={strategy} value={strategy}>{STRATEGY_LABELS[strategy]}</option>)}</select></Field></div>
            <button type="submit" className="primary-button w-full justify-center" disabled={simulation.isPending}><Icon name="simulation"/>{simulation.isPending ? 'Running safe model…' : 'Run deterministic scenario'}</button>
          </form>
          <div className="model-boundary"><Icon name="shield"/><p><strong>Model boundary</strong><span>Pure daily exposure arithmetic. No randomness, scanning, exploit execution, or breach language.</span></p></div>
        </Panel>

        <div className="simulator-results" aria-live="polite">
          {!simulation.data ? <Notice title="Illustrative baseline preview" tone="info" icon="simulation">Run the scenario to compute the modeled outcome for these inputs through the local API or the deterministic browser fallback.</Notice> : dirty ? <Notice title="Inputs changed" tone="warning" icon="alert">The visible outcome describes the last submitted inputs. Run the scenario again to update it.</Notice> : null}
          <Panel className="result-hero" labelledBy="simulation-result-title">
            <div className="result-topline"><div><p className="micro-label">{result.label}</p><h2 id="simulation-result-title">Modeled defensive outcome</h2></div><Badge tone={result.impactTier === 'SEVERE' ? 'critical' : result.impactTier === 'HIGH' ? 'high' : result.impactTier === 'MODERATE' ? 'warning' : 'success'}>{result.impactTier} IMPACT TIER</Badge></div>
            <div className="result-metrics"><div><small>Systems in scenario</small><strong>{result.affectedSystems}</strong><span>Not compromised systems</span></div><div><small>Estimated remediation</small><strong>{result.estimatedRemediationDays}<b> {dayUnit(result.estimatedRemediationDays)}</b></strong><span>Baseline: {result.baselineRemediationDays} {dayUnit(result.baselineRemediationDays)}</span></div><div><small>Exposure reduction</small><strong>{result.reductionPercent}<b>%</b></strong><span>Versus baseline delay</span></div></div>
          </Panel>
          <Panel labelledBy="trajectory-title"><PanelHeader icon="simulation" eyebrow="Hypothetical simulation — not exploitation evidence." title="Exposure trajectory" detail="Lower is better; the chart tracks modeled exposure units, not compromise probability."/><div id="trajectory-title"><ExposureChart points={result.trajectory}/></div><div className="sr-only"><table><caption>Selected exposure trajectory values</caption><thead><tr><th>Day</th><th>Baseline</th><th>Strategy</th></tr></thead><tbody>{result.trajectory.map((point) => <tr key={point.day}><td>{point.day}</td><td>{point.baselineExposure}</td><td>{point.strategyExposure}</td></tr>)}</tbody></table></div></Panel>
          <Panel className="alternative-panel" labelledBy="alternative-title"><div className="alternative-icon"><Icon name="spark"/></div><div><p className="micro-label">Alternative defensive outcome</p><h2 id="alternative-title">{STRATEGY_LABELS[result.strategy]}</h2><p>{STRATEGY_SUMMARIES[result.strategy]}</p></div><div className="alternative-score"><strong>{result.reductionPercent}%</strong><span>estimated reduction</span></div></Panel>
          {simulation.data?.notice ? <Notice title="Local fallback result" tone="info" icon="database">{simulation.data.notice}</Notice> : null}
        </div>
      </div>
    </>
  );
}
