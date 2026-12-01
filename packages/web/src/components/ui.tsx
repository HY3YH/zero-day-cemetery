import type { ReactNode } from 'react';
import { Icon, type IconName } from './icon';
import { cx, titleCase } from '../lib/format';
import type { DataMode, OfficialState, Severity } from '../types';

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

export function Panel({ children, className, as = 'section', labelledBy }: { children: ReactNode; className?: string; as?: 'section' | 'article' | 'div' | 'aside'; labelledBy?: string }) {
  const Component = as;
  return <Component className={cx('panel', className)} aria-labelledby={labelledBy}>{children}</Component>;
}

export function PanelHeader({ icon, eyebrow, title, titleId, detail, action }: { icon?: IconName; eyebrow?: ReactNode; title: string; titleId?: string; detail?: ReactNode; action?: ReactNode }) {
  return (
    <div className="panel-header">
      <div className="flex min-w-0 items-start gap-3">
        {icon ? <span className="icon-well"><Icon name={icon} /></span> : null}
        <div className="min-w-0">
          {eyebrow ? <p className="micro-label">{eyebrow}</p> : null}
          <h2 id={titleId}>{title}</h2>
          {detail ? <p>{detail}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'critical' | 'high' | 'medium' | 'low' | 'success' | 'violet' | 'cyan' | 'warning'; className?: string }) {
  return <span className={cx('badge', `badge-${tone}`, className)}>{children}</span>;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const tone = severity === 'CRITICAL' ? 'critical' : severity === 'HIGH' ? 'high' : severity === 'MEDIUM' ? 'medium' : 'low';
  return <Badge tone={tone}>{severity}</Badge>;
}

export function OfficialStateBadge({ state }: { state: OfficialState }) {
  const tone = state === 'KNOWN_EXPLOITED' || state === 'REOPENED'
    ? 'critical'
    : state === 'REMEDIATED'
      ? 'success'
      : state === 'REMEDIATION_IN_PROGRESS'
        ? 'cyan'
        : state === 'CRITICAL'
          ? 'high'
          : state === 'WATCHLIST'
            ? 'warning'
            : 'neutral';
  return <Badge tone={tone}>{titleCase(state)}</Badge>;
}

export function DataModeBadge({ mode }: { mode: DataMode }) {
  const label = mode === 'synthetic' ? 'Synthetic demo' : mode === 'cached' ? 'Cached live' : mode === 'local' ? 'Local records' : 'Live source';
  return <Badge tone={mode === 'live' ? 'success' : mode === 'cached' ? 'cyan' : mode === 'local' ? 'neutral' : 'warning'}>{label}</Badge>;
}

export function MetricCard({ label, value, detail, icon, tone = 'ecto' }: { label: string; value: string | number; detail: string; icon: IconName; tone?: 'ecto' | 'violet' | 'ember' | 'cyan' }) {
  return (
    <article className={cx('metric-card', `metric-${tone}`)}>
      <div className="metric-icon"><Icon name={icon} /></div>
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{detail}</span>
    </article>
  );
}

export function EmptyState({ title, detail, icon = 'search' }: { title: string; detail: string; icon?: IconName }) {
  return <div className="empty-state"><Icon name={icon} className="h-7 w-7"/><strong>{title}</strong><p>{detail}</p></div>;
}

export function LoadingBlock({ label = 'Loading local intelligence' }: { label?: string }) {
  return <div className="loading-block" role="status"><span className="loading-orb"/><span>{label}</span></div>;
}

export function Toggle({ checked, onChange, label, description, disabled = false }: { checked: boolean; onChange: (checked: boolean) => void; label: string; description: string; disabled?: boolean }) {
  return (
    <label className={cx('toggle-row', disabled && 'opacity-60')}>
      <span><strong>{label}</strong><small>{description}</small></span>
      <input className="sr-only peer" type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} disabled={disabled}/>
      <span className="toggle-track" aria-hidden="true"><span className="toggle-thumb"/></span>
    </label>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return <label className={cx('field', className)}><span>{label}</span>{children}{hint ? <small>{hint}</small> : null}</label>;
}

export function Notice({ title, children, tone = 'info', icon = 'shield' }: { title: string; children: ReactNode; tone?: 'info' | 'warning' | 'critical' | 'success'; icon?: IconName }) {
  return (
    <div className={cx('notice', `notice-${tone}`)} role={tone === 'critical' ? 'alert' : 'note'}>
      <Icon name={icon}/><div><strong>{title}</strong><p>{children}</p></div>
    </div>
  );
}
