import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../components/icon';
import { Badge, DataModeBadge, EmptyState, Field, LoadingBlock, MetricCard, Notice, PageHeader, Panel, PanelHeader } from '../components/ui';
import { useAssets, useRemediations, useVulnerabilities } from '../hooks/use-data';
import { apiClient } from '../lib/api-client';
import { MIN_VERIFICATION_EVIDENCE, SANDBOX_NOTICE, SandboxRejection, VALID_NEXT, sandboxAuditEvents } from '../lib/sandbox';
import { DEMO_REFERENCE_TIME } from '../data/demo-data';
import { formatDate, formatTimestamp, titleCase } from '../lib/format';
import type { ApiResult, RemediationTask, TaskStatus } from '../types';

const BOARD_COLUMNS: Array<{ status: TaskStatus; label: string; tone: 'neutral' | 'cyan' | 'violet' | 'critical' | 'success' }> = [
  { status: 'OPEN', label: 'Open', tone: 'neutral' },
  { status: 'IN_PROGRESS', label: 'In progress', tone: 'cyan' },
  { status: 'VERIFYING', label: 'Verifying', tone: 'violet' },
  { status: 'FAILED', label: 'Reopened', tone: 'critical' },
  { status: 'VERIFIED', label: 'Verified', tone: 'success' },
  { status: 'CANCELLED', label: 'Cancelled', tone: 'neutral' },
];

interface NewTaskForm {
  vulnerabilityId: string;
  assetId: string;
  owner: string;
  dueAt: string;
  notes: string;
}

interface SessionAuditEntry {
  id: string;
  action: string;
  detail: string;
  timestamp: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

// API task IDs are UUIDs; show the last four characters. Demo IDs such as task-002 are already short.
function shortTaskId(id: string): string {
  return UUID_PATTERN.test(id) ? `Task …${id.slice(-4)}` : id;
}

// Owners are names ("Mina Patel") or team mailboxes ("remediation-team-4@example.invalid").
function ownerInitials(owner: string): string {
  const name = owner.split('@')[0] ?? '';
  const initials = name
    .split(/[\s._-]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0]?.toUpperCase() ?? '')
    .join('');
  return initials || '?';
}

function TaskCard({ task, selected, onSelect, assetName }: { task: RemediationTask; selected: boolean; onSelect: () => void; assetName: string }) {
  const shortId = shortTaskId(task.id);
  return (
    <button type="button" className={`task-card ${selected ? 'task-card-selected' : ''}`} onClick={onSelect} aria-pressed={selected}>
      <strong>{task.vulnerabilityId}</strong>
      <p>{assetName || 'No asset recorded'}</p>
      <div className="task-owner"><span className="owner-avatar" aria-hidden="true">{ownerInitials(task.owner)}</span><span><small>Owner</small>{task.owner}</span></div>
      <div className="task-due"><Icon name="clock"/><span>Due {formatDate(task.dueAt)}</span></div>
      <div className="task-card-id"><span title={shortId === task.id ? undefined : task.id}>{shortId}</span>{task.status === 'FAILED' ? <Icon name="alert"/> : <Icon name="chevron"/>}</div>
    </button>
  );
}

export function RemediationPage() {
  const queryClient = useQueryClient();
  const remediationQuery = useRemediations();
  const vulnerabilitiesQuery = useVulnerabilities();
  const assetsQuery = useAssets();
  const vulnerabilities = vulnerabilitiesQuery.data?.data ?? [];
  const assets = assetsQuery.data?.data ?? [];
  const [tasks, setTasks] = useState<RemediationTask[]>([]);
  // null = not hydrated yet; false = hydrated from browser fallback; true = hydrated from the local API.
  const hydratedFromApi = useRef<boolean | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [evidence, setEvidence] = useState('');
  const [control, setControl] = useState('');
  const [mutationNotice, setMutationNotice] = useState<ApiResult<RemediationTask> | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [localAudit, setLocalAudit] = useState<SessionAuditEntry[]>([]);
  // Browser sandbox events live in lib/sandbox.ts, so they are still listed after navigating away.
  const [sandboxAudit, setSandboxAudit] = useState<SessionAuditEntry[]>(() => sandboxAuditEvents());
  const [newTask, setNewTask] = useState<NewTaskForm>({ vulnerabilityId: '', assetId: '', owner: '', dueAt: '', notes: '' });

  useEffect(() => {
    const result = remediationQuery.data;
    if (!result) return;
    // The query starts with browser fallback tasks; replace them once the local API answers so
    // transitions target persisted task IDs. Later refetches keep the locally updated board.
    if (hydratedFromApi.current === null || (result.connected && !hydratedFromApi.current)) {
      setTasks(result.data);
      setSelectedId((current) => result.data.some((task) => task.id === current) ? current : result.data[0]?.id ?? null);
      hydratedFromApi.current = result.connected;
    } else if (!result.connected) {
      // Browser sandbox: every fallback result is read from the sandbox store, so follow it.
      setTasks(result.data);
      setSelectedId((current) => result.data.some((task) => task.id === current) ? current : result.data[0]?.id ?? null);
      hydratedFromApi.current = false;
    }
  }, [remediationQuery.data]);

  const updateMutation = useMutation({
    mutationFn: ({ task, sandbox }: { task: RemediationTask; sandbox: boolean }) => apiClient.updateRemediation(task, { sandbox }),
  });
  const createMutation = useMutation({
    mutationFn: ({ task, sandbox }: { task: RemediationTask; sandbox: boolean }) => apiClient.createRemediation(task, { sandbox }),
  });
  const connected = remediationQuery.data?.connected === true;
  // Until the first request settles it is unknown whether a change would go to the API or the sandbox.
  const modeKnown = remediationQuery.isFetched;
  const sandboxActive = modeKnown && !connected;
  const sessionAudit = connected ? localAudit : sandboxAudit;
  const selected = tasks.find((task) => task.id === selectedId) ?? null;
  const selectedVulnerability = vulnerabilities.find((item) => item.id === selected?.vulnerabilityId);
  const selectedAsset = assets.find((item) => item.id === selected?.assetId);
  const activeCount = tasks.filter((task) => ['OPEN', 'IN_PROGRESS', 'VERIFYING', 'FAILED'].includes(task.status)).length;
  const verifyingCount = tasks.filter((task) => task.status === 'VERIFYING').length;
  const verifiedCount = tasks.filter((task) => task.status === 'VERIFIED').length;
  const failedCount = tasks.filter((task) => task.status === 'FAILED').length;

  const projection = useMemo(() => {
    const currentRemediatedIds = new Set(vulnerabilities.filter((item) => item.officialState === 'REMEDIATED').map((item) => item.id));
    const activeVulnerabilityIds = new Set(
      tasks
        .filter((task) => ['OPEN', 'IN_PROGRESS', 'VERIFYING', 'FAILED'].includes(task.status))
        .map((task) => task.vulnerabilityId)
        .filter((id) => !currentRemediatedIds.has(id)),
    );
    const currentActiveIds = new Set(
      vulnerabilities
        .filter((item) => item.officialState === 'REMEDIATION_IN_PROGRESS' || item.officialState === 'REOPENED')
        .map((item) => item.id),
    );
    const reopened = new Set(tasks.filter((task) => task.status === 'FAILED').map((task) => task.vulnerabilityId)).size;
    const projectedResolvedActive = [...activeVulnerabilityIds].filter((id) => currentActiveIds.has(id)).length;
    return {
      currentRemediated: currentRemediatedIds.size,
      projectedRemediated: currentRemediatedIds.size + activeVulnerabilityIds.size,
      currentActive: currentActiveIds.size,
      projectedActive: Math.max(0, currentActiveIds.size - projectedResolvedActive),
      reopened,
    };
  }, [tasks, vulnerabilities]);

  const appendAudit = (action: string, detail: string) => {
    setLocalAudit((current) => [{ id: `local-audit-${current.length + 1}`, action, detail, timestamp: new Date().toISOString() }, ...current]);
  };

  const refreshAfterChange = () => {
    void queryClient.invalidateQueries({ queryKey: ['vulnerabilities'] });
    void queryClient.invalidateQueries({ queryKey: ['remediations'] });
    void queryClient.invalidateQueries({ queryKey: ['audit'] });
  };

  // Without a connected API, changes run in the browser sandbox (lib/sandbox.ts) with the server's rules.
  const sandboxFailure = (error: unknown, fallback: string) => error instanceof SandboxRejection
    ? `${error.message} Nothing was changed.`
    : fallback;

  const transition = (status: TaskStatus) => {
    if (!selected || updateMutation.isPending || !VALID_NEXT[selected.status].includes(status)) return;
    if (!modeKnown) {
      setMutationError('Still checking whether the local API is available. Try again in a moment.');
      return;
    }
    if ((status === 'VERIFIED' || status === 'FAILED') && evidence.trim().length < MIN_VERIFICATION_EVIDENCE) return;
    const updated: RemediationTask = {
      ...selected,
      status,
      updatedAt: new Date().toISOString(),
      control: control.trim() || selected.control,
      verificationEvidence: (status === 'VERIFIED' || status === 'FAILED') ? evidence.trim() : selected.verificationEvidence,
    };
    const previousStatus = selected.status;
    const sandbox = !connected;
    setMutationError(null);
    updateMutation.mutate({ task: updated, sandbox }, {
      onSuccess: (result) => {
        setTasks((current) => current.map((task) => task.id === result.data.id ? result.data : task));
        setMutationNotice(result);
        if (result.connected) {
          const action = status === 'VERIFIED' ? 'VERIFICATION_SUCCEEDED' : status === 'FAILED' ? 'VERIFICATION_FAILED_REOPENED' : 'TASK_TRANSITIONED';
          appendAudit(action, `${result.data.id}: ${previousStatus} → ${status}${status === 'FAILED' ? '; vulnerability reopened' : ''}`);
        } else {
          setSandboxAudit(sandboxAuditEvents());
        }
        setEvidence('');
        setControl('');
        refreshAfterChange();
      },
      onError: (error) => setMutationError(sandbox
        ? sandboxFailure(error, 'The browser sandbox could not apply this transition. Nothing was changed.')
        : 'The local API rejected or could not persist this transition. No task state was changed.'),
    });
  };

  const createTask = (event: FormEvent) => {
    event.preventDefault();
    if (!modeKnown) {
      setMutationError('Still checking whether the local API is available. Try again in a moment.');
      return;
    }
    const vulnerabilityId = newTask.vulnerabilityId;
    const assetId = newTask.assetId;
    if (!vulnerabilityId || !assetId || !newTask.owner.trim() || !newTask.dueAt) {
      setMutationError('Choose an affected vulnerability and asset, owner, and due date.');
      return;
    }
    const task: RemediationTask = {
      id: `pending-${Date.now()}`,
      vulnerabilityId,
      assetId,
      owner: newTask.owner.trim(),
      dueAt: newTask.dueAt,
      notes: newTask.notes.trim(),
      status: 'OPEN',
      updatedAt: new Date().toISOString(),
    };
    const sandbox = !connected;
    setMutationError(null);
    createMutation.mutate({ task, sandbox }, {
      onSuccess: (result) => {
        setTasks((current) => [result.data, ...current.filter((item) => item.id !== result.data.id)]);
        setSelectedId(result.data.id);
        setMutationNotice(result);
        if (result.connected) appendAudit('TASK_CREATED', `${result.data.id} assigned to ${result.data.owner}`);
        else setSandboxAudit(sandboxAuditEvents());
        setNewTask({ vulnerabilityId: '', assetId: '', owner: '', dueAt: '', notes: '' });
        setShowCreate(false);
        refreshAfterChange();
      },
      onError: (error) => setMutationError(sandbox
        ? sandboxFailure(error, 'The browser sandbox could not create this task. Nothing was changed.')
        : 'The local API rejected or could not persist this task. No task was created.'),
    });
  };

  if (remediationQuery.isLoading || vulnerabilitiesQuery.isLoading || assetsQuery.isLoading) return <LoadingBlock label="Raising the remediation board"/>;

  return (
    <>
      <PageHeader eyebrow="Patch Necromancer / Auditable workflow" title="Bring risk back under control" description="Assign owners, enforce valid transitions, capture controls, and require verification evidence before a grave can rest." actions={<button type="button" className="primary-button" onClick={() => setShowCreate((value) => !value)} aria-expanded={showCreate}><Icon name={showCreate ? 'close' : 'plus'}/>{showCreate ? 'Close form' : 'Create task'}</button>}/>
      {sandboxActive ? <Notice title="Browser sandbox" tone="warning" icon="shield">{SANDBOX_NOTICE}</Notice> : null}
      {mutationError ? <Notice title={connected ? 'Change not saved' : 'Change not applied'} tone="warning" icon="alert">{mutationError}</Notice> : null}
      {mutationNotice?.connected ? <Notice title="Remediation saved" tone="info" icon="check">The local API persisted the change and appended an audit event.</Notice> : null}
      {mutationNotice && !mutationNotice.connected && !connected ? <Notice title="Sandbox change applied" tone="info" icon="check">{mutationNotice.notice}</Notice> : null}
      <section className="metric-grid" aria-label="Remediation metrics"><MetricCard label="Active work" value={activeCount} detail="Open through failed" icon="remediation" tone="cyan"/><MetricCard label="Awaiting verification" value={verifyingCount} detail="Evidence required" icon="clock" tone="violet"/><MetricCard label="Verified" value={verifiedCount} detail="Closure checks passed" icon="check"/><MetricCard label="Reopened" value={failedCount} detail="Verification failed" icon="alert" tone="ember"/></section>

      {showCreate ? <Panel className="create-task-panel" labelledBy="new-task-title"><PanelHeader icon="plus" eyebrow="New auditable assignment" title="Create remediation task" detail="Owner, due date, notes, and asset relationship are recorded together."/><form onSubmit={createTask} id="new-task-title" className="create-task-grid"><Field label="Vulnerability"><select required value={newTask.vulnerabilityId} onChange={(event) => setNewTask((current) => ({ ...current, vulnerabilityId: event.target.value }))}><option value="">Select vulnerability</option>{vulnerabilities.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.product}</option>)}</select></Field><Field label="Affected asset"><select required value={newTask.assetId} onChange={(event) => setNewTask((current) => ({ ...current, assetId: event.target.value }))}><option value="">Select asset</option>{assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select></Field><Field label="Owner"><input required maxLength={80} value={newTask.owner} onChange={(event) => setNewTask((current) => ({ ...current, owner: event.target.value }))} placeholder="Name or team"/></Field><Field label="Due date"><input required type="date" value={newTask.dueAt} onChange={(event) => setNewTask((current) => ({ ...current, dueAt: event.target.value }))}/></Field><Field label="Notes" className="create-task-notes"><textarea maxLength={500} rows={2} value={newTask.notes} onChange={(event) => setNewTask((current) => ({ ...current, notes: event.target.value }))} placeholder="Maintenance plan, dependencies, rollback…"/></Field><button className="primary-button self-end justify-center" type="submit" disabled={createMutation.isPending || !modeKnown}><Icon name="plus"/>{createMutation.isPending ? 'Creating…' : 'Create open task'}</button></form></Panel> : null}

      <Panel className="before-after-panel" labelledBy="preview-title">
        <div className="preview-copy"><p className="micro-label">Cemetery state preview</p><h2 id="preview-title">Before and after active plans</h2><p>Projection assumes every active task passes verification. It does not change official state.</p></div>
        <div className="state-preview"><div><small>NOW</small><strong>{projection.currentRemediated}</strong><span>remediated graves</span><b>{projection.currentActive} active or reopened</b></div><Icon name="arrow"/><div className="state-preview-after"><small>PROJECTED</small><strong>{projection.projectedRemediated}</strong><span>remediated graves</span><b>{projection.projectedActive} active after verification</b></div></div>
        {projection.reopened > 0 ? <div className="preview-warning"><Icon name="alert"/>{projection.reopened} failed verification{projection.reopened === 1 ? ' remains' : 's remain'} reopened until corrected.</div> : null}
      </Panel>

      <section aria-labelledby="task-board-title"><div className="section-title-row"><div><p className="micro-label">Shared lifecycle state machine</p><h2 id="task-board-title">Remediation board</h2></div><DataModeBadge mode={remediationQuery.data?.mode ?? 'synthetic'}/></div><div className="task-board">{BOARD_COLUMNS.map((column) => { const columnTasks = tasks.filter((task) => task.status === column.status); return <section className="task-column" key={column.status} aria-labelledby={`column-${column.status}`}><header><div><span className={`column-dot column-${column.tone}`}/><h3 id={`column-${column.status}`}>{column.label}</h3></div><Badge tone={column.tone}>{columnTasks.length}</Badge></header><div>{columnTasks.length ? columnTasks.map((task) => <TaskCard key={task.id} task={task} selected={selectedId === task.id} onSelect={() => { setSelectedId(task.id); setEvidence(''); setControl(''); }} assetName={assets.find((asset) => asset.id === task.assetId)?.name ?? task.assetId}/>) : <p className="column-empty">No tasks</p>}</div></section>; })}</div></section>

      <div className="remediation-detail-grid">
        <Panel labelledBy="task-detail-title">
          {selected ? <><PanelHeader icon="remediation" eyebrow={`Selected task · ${shortTaskId(selected.id)}`} title={selected.vulnerabilityId} detail={`${selectedAsset?.name ?? (selected.assetId || 'No asset recorded')} · owned by ${selected.owner}`} action={<Badge tone={selected.status === 'FAILED' ? 'critical' : selected.status === 'VERIFIED' ? 'success' : 'cyan'}>{titleCase(selected.status)}</Badge>}/><div className="task-detail-body" id="task-detail-title"><dl className="definition-grid"><div><dt>Task ID</dt><dd className="break-words">{selected.id}</dd></div><div><dt>Due date</dt><dd>{formatDate(selected.dueAt)}</dd></div><div><dt>Last updated</dt><dd>{formatTimestamp(selected.updatedAt || DEMO_REFERENCE_TIME)} UTC</dd></div><div><dt>Official state</dt><dd>{selected.status === 'FAILED' ? 'Reopened' : selectedVulnerability ? titleCase(selectedVulnerability.officialState) : 'Unknown'}</dd></div><div><dt>Available transitions</dt><dd>{VALID_NEXT[selected.status].length ? VALID_NEXT[selected.status].map(titleCase).join(', ') : 'Terminal state'}</dd></div></dl><div className="task-notes"><small>Owner notes</small><p>{selected.notes || 'No notes recorded.'}</p></div><Field label="Compensating control" hint="Saved with the next transition"><textarea rows={2} maxLength={500} value={control} onChange={(event) => setControl(event.target.value)} placeholder={selected.control || 'Document an interim defensive control…'}/></Field>{selected.status === 'VERIFYING' ? <Field label="Verification evidence" hint="At least 5 characters are required for pass or fail"><textarea rows={3} maxLength={1000} value={evidence} onChange={(event) => setEvidence(event.target.value)} placeholder={selected.verificationEvidence || 'Package inventory, test result, observation…'}/></Field> : selected.verificationEvidence ? <div className="evidence-record"><Icon name="database"/><p><small>Recorded verification evidence</small>{selected.verificationEvidence}</p></div> : null}<div className="transition-actions">{selected.status === 'OPEN' ? <button className="primary-button" type="button" onClick={() => transition('IN_PROGRESS')}><Icon name="arrow"/>Start work</button> : null}{selected.status === 'IN_PROGRESS' ? <button className="primary-button" type="button" onClick={() => transition('VERIFYING')}><Icon name="shield"/>Send to verification</button> : null}{selected.status === 'VERIFYING' ? <><button className="success-button" type="button" disabled={evidence.trim().length < MIN_VERIFICATION_EVIDENCE} onClick={() => transition('VERIFIED')}><Icon name="check"/>Verification succeeded</button><button className="danger-button" type="button" disabled={evidence.trim().length < MIN_VERIFICATION_EVIDENCE} onClick={() => transition('FAILED')}><Icon name="alert"/>Verification failed · reopen</button></> : null}{selected.status === 'FAILED' ? <button className="primary-button" type="button" onClick={() => transition('IN_PROGRESS')}><Icon name="refresh"/>Return to work</button> : null}{VALID_NEXT[selected.status].includes('CANCELLED') ? <button className="secondary-button" type="button" onClick={() => transition('CANCELLED')}>Cancel task</button> : null}</div></div></> : <EmptyState title="Select a remediation task" detail="Choose a card on the board to inspect transitions and verification evidence." icon="remediation"/>}
        </Panel>
        <Panel labelledBy="audit-preview-title"><PanelHeader icon="database" eyebrow="Append-only preview" title="Session audit events" detail="Every local mutation adds an event. API-backed deployments persist the same transitions server-side."/><div className="session-audit" id="audit-preview-title">{sessionAudit.length ? sessionAudit.map((event) => <article key={event.id}><span className="audit-line"/><div><strong>{event.action}</strong><p>{event.detail}</p><time>{formatTimestamp(event.timestamp)} UTC</time></div></article>) : <EmptyState title="No session mutations yet" detail="Create or transition a task to append an audit preview." icon="database"/>}</div></Panel>
      </div>
    </>
  );
}
