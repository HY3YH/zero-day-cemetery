import { demoAssets, demoAuditEvents, demoTasks, demoVulnerabilities } from '../data/demo-data';
import { titleCase } from './format';
import type { AuditEvent, OfficialState, RemediationTask, TaskStatus, Vulnerability } from '../types';

// Browser sandbox for the remediation workflow.
//
// It is active whenever the local API is not connected: the browser fallback and the hosted static
// demo. Transitions and task creation follow the server's rules and update the labeled synthetic
// records held in this module, so a change survives page navigation and query refetches. Nothing
// is written to storage or sent anywhere; a reload starts again from the demo data.

/** Allowed remediation transitions. Mirrors the server state machine. */
export const VALID_NEXT: Readonly<Record<TaskStatus, readonly TaskStatus[]>> = {
  OPEN: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['VERIFYING', 'CANCELLED'],
  VERIFYING: ['VERIFIED', 'FAILED'],
  FAILED: ['IN_PROGRESS', 'CANCELLED'],
  VERIFIED: [],
  CANCELLED: [],
};

/** Characters of verification evidence (after trimming) required to pass or fail verification. */
export const MIN_VERIFICATION_EVIDENCE = 5;

export const SANDBOX_NOTICE = 'Changes stay in this browser tab and reset on reload. Nothing is saved to a server.';

// Field limits of the server's remediation routes.
const MAX_OWNER = 160;
const MAX_TEXT = 8_000;
const MAX_CONTROL_NAME = 120;

/** A change the server would also reject. The message is safe to show to the user. */
export class SandboxRejection extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'SandboxRejection';
  }
}

export interface SandboxTransition {
  taskId: string;
  status: TaskStatus;
  verificationEvidence?: string;
  control?: string;
}

export interface SandboxNewTask {
  vulnerabilityId: string;
  assetId: string;
  owner: string;
  dueAt: string;
  notes?: string;
  status?: 'OPEN' | 'IN_PROGRESS';
  control?: string;
}

export interface SandboxOutcome {
  task: RemediationTask;
  /** Official state of the task's vulnerability after the change. */
  officialState: OfficialState;
}

interface SandboxState {
  tasks: RemediationTask[];
  /** Vulnerabilities whose official state is now derived from sandbox tasks. */
  derived: ReadonlySet<string>;
  /** Newest first. */
  audit: AuditEvent[];
}

function initialState(): SandboxState {
  return { tasks: demoTasks.map((task) => ({ ...task })), derived: new Set(), audit: [] };
}

let state: SandboxState = initialState();

/** Restores the demo data. A page reload has the same effect. */
export function resetSandbox(): void {
  state = initialState();
}

const ACTIVE_STATUSES: readonly TaskStatus[] = ['OPEN', 'IN_PROGRESS', 'VERIFYING'];
const LIFECYCLE_STATES: readonly OfficialState[] = ['REMEDIATION_IN_PROGRESS', 'REMEDIATED', 'REOPENED'];
// Same precedence as remediationStatus() in api-client.ts.
const STATUS_ORDER: readonly TaskStatus[] = ['FAILED', 'VERIFYING', 'IN_PROGRESS', 'OPEN', 'VERIFIED', 'CANCELLED'];

// State when no remediation task decides it. A demo record keeps its evidence state; a record whose
// demo state came from remediation work falls back to the server's evidence order.
function evidenceState(vulnerability: Vulnerability): OfficialState {
  if (!LIFECYCLE_STATES.includes(vulnerability.officialState)) return vulnerability.officialState;
  if (vulnerability.isKev || vulnerability.exploitationEvidence === 'CONFIRMED') return 'KNOWN_EXPLOITED';
  const highSeverity = vulnerability.severity === 'HIGH' || vulnerability.severity === 'CRITICAL';
  if (highSeverity && vulnerability.affectedAssets.some((asset) => asset.exposure === 'INTERNET')) return 'CRITICAL';
  if (vulnerability.exploitationEvidence === 'SUSPECTED' || (vulnerability.epss ?? 0) >= 0.1) return 'WATCHLIST';
  return 'DORMANT';
}

/**
 * Official state from the vulnerability's tasks: any failed verification reopens it, any open,
 * in-progress, or verifying task means remediation is in progress, and only verified tasks
 * (cancelled ones ignored) mean remediated. CVSS and EPSS never decide exploitation here.
 */
export function deriveSandboxState(vulnerability: Vulnerability, tasks: readonly RemediationTask[]): OfficialState {
  const statuses = tasks
    .filter((task) => task.vulnerabilityId === vulnerability.id && task.status !== 'CANCELLED')
    .map((task) => task.status);
  if (statuses.includes('FAILED')) return 'REOPENED';
  if (statuses.some((status) => ACTIVE_STATUSES.includes(status))) return 'REMEDIATION_IN_PROGRESS';
  if (statuses.length > 0 && statuses.every((status) => status === 'VERIFIED')) return 'REMEDIATED';
  return evidenceState(vulnerability);
}

function remediationStatusFor(vulnerabilityId: string, tasks: readonly RemediationTask[]): Vulnerability['remediationStatus'] {
  const statuses = tasks.filter((task) => task.vulnerabilityId === vulnerabilityId).map((task) => task.status);
  return STATUS_ORDER.find((status) => statuses.includes(status)) ?? 'UNASSIGNED';
}

// Same wording as the demo records in data/demo-data.ts.
function fictionalPresentationFor(officialState: OfficialState): string {
  if (officialState === 'REMEDIATED') return 'Peaceful memorial glow';
  if (officialState === 'KNOWN_EXPLOITED') return 'Restless crimson apparition';
  if (officialState === 'REOPENED') return 'Reawakened violet mist';
  return 'Quiet drifting cemetery fog';
}

function withSandboxState(vulnerability: Vulnerability): Vulnerability {
  if (!state.derived.has(vulnerability.id)) return vulnerability;
  const officialState = deriveSandboxState(vulnerability, state.tasks);
  return {
    ...vulnerability,
    officialState,
    remediationStatus: remediationStatusFor(vulnerability.id, state.tasks),
    fictionalPresentation: fictionalPresentationFor(officialState),
  };
}

/** The synthetic demo records with every sandbox change applied. */
export function sandboxVulnerabilities(): Vulnerability[] {
  return demoVulnerabilities.map(withSandboxState);
}

/** The synthetic demo tasks with every sandbox change applied; created tasks come first. */
export function sandboxTasks(): RemediationTask[] {
  return state.tasks.map((task) => ({ ...task }));
}

/** Audit events recorded by sandbox changes, newest first. */
export function sandboxAuditEvents(): AuditEvent[] {
  return state.audit.map((event) => ({ ...event }));
}

/** Sandbox audit events followed by the demo audit events. */
export function sandboxAuditTrail(): AuditEvent[] {
  return [...sandboxAuditEvents(), ...demoAuditEvents];
}

/** Text for the "Sandbox change applied" notice. */
export function sandboxChangeNotice(outcome: SandboxOutcome): string {
  return `${outcome.task.id} is now ${titleCase(outcome.task.status)}. ${outcome.task.vulnerabilityId} official state in this tab: ${titleCase(outcome.officialState)}. Nothing was sent to a server.`;
}

function officialStateOf(vulnerabilityId: string): OfficialState {
  const vulnerability = demoVulnerabilities.find((item) => item.id === vulnerabilityId);
  return vulnerability ? withSandboxState(vulnerability).officialState : 'DORMANT';
}

function recordAudit(action: string, task: RemediationTask, detail: string, now: Date): void {
  const event: AuditEvent = {
    id: `sandbox-audit-${String(state.audit.length + 1).padStart(3, '0')}`,
    actor: 'browser-sandbox',
    action,
    entityType: 'remediation',
    entityId: task.id,
    timestamp: now.toISOString(),
    // Like the server's audit detail: no owner, notes, or evidence text.
    detail,
    dataMode: 'synthetic',
  };
  state = { ...state, audit: [event, ...state.audit] };
}

function checkedControl(value: string | undefined): string {
  const control = value?.trim() ?? '';
  if (control.length > MAX_CONTROL_NAME) {
    throw new SandboxRejection(`A compensating control can have at most ${MAX_CONTROL_NAME} characters.`);
  }
  return control;
}

function nextTaskId(tasks: readonly RemediationTask[]): string {
  const highest = tasks.reduce((max, task) => {
    const match = /^task-(\d+)$/u.exec(task.id);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `task-${String(highest + 1).padStart(3, '0')}`;
}

/** Applies one transition with the server's rules or throws SandboxRejection without changing anything. */
export function applySandboxTransition(change: SandboxTransition, now: Date = new Date()): SandboxOutcome {
  const current = state.tasks.find((task) => task.id === change.taskId);
  if (!current) throw new SandboxRejection(`Task ${change.taskId} is not part of this browser sandbox.`);
  if (!VALID_NEXT[current.status].includes(change.status)) {
    throw new SandboxRejection(`A ${titleCase(current.status)} task cannot move to ${titleCase(change.status)}.`);
  }
  const needsEvidence = change.status === 'VERIFIED' || change.status === 'FAILED';
  const evidence = change.verificationEvidence?.trim() ?? '';
  if (needsEvidence && evidence.length < MIN_VERIFICATION_EVIDENCE) {
    throw new SandboxRejection(`Verification evidence needs at least ${MIN_VERIFICATION_EVIDENCE} characters.`);
  }
  if (evidence.length > MAX_TEXT) throw new SandboxRejection(`Verification evidence can have at most ${MAX_TEXT} characters.`);
  const control = checkedControl(change.control);
  const updated: RemediationTask = {
    ...current,
    status: change.status,
    updatedAt: now.toISOString(),
    ...(control ? { control } : {}),
    ...(needsEvidence ? { verificationEvidence: evidence } : {}),
  };
  state = {
    ...state,
    tasks: state.tasks.map((task) => (task.id === updated.id ? updated : task)),
    derived: new Set([...state.derived, updated.vulnerabilityId]),
  };
  const officialState = officialStateOf(updated.vulnerabilityId);
  const action = change.status === 'VERIFIED'
    ? 'VERIFICATION_SUCCEEDED'
    : change.status === 'FAILED' ? 'VERIFICATION_FAILED_REOPENED' : 'TASK_TRANSITIONED';
  recordAudit(
    action,
    updated,
    `${updated.id} (${updated.vulnerabilityId}): ${current.status} → ${updated.status} · official state ${officialState}${needsEvidence ? ' · evidence recorded' : ''}`,
    now,
  );
  return { task: { ...updated }, officialState };
}

/** Creates an open (or in-progress) task with the server's rules or throws SandboxRejection. */
export function createSandboxTask(input: SandboxNewTask, now: Date = new Date()): SandboxOutcome {
  const vulnerability = demoVulnerabilities.find((item) => item.id === input.vulnerabilityId);
  if (!vulnerability) throw new SandboxRejection('Choose one of the synthetic demo vulnerabilities.');
  if (input.assetId && !demoAssets.some((asset) => asset.id === input.assetId)) {
    throw new SandboxRejection('Choose one of the synthetic demo assets.');
  }
  const owner = input.owner.trim();
  if (owner.length === 0 || owner.length > MAX_OWNER) throw new SandboxRejection(`The owner needs 1 to ${MAX_OWNER} characters.`);
  const dueAt = input.dueAt.trim();
  if (!Number.isFinite(Date.parse(dueAt))) throw new SandboxRejection('Choose a valid due date.');
  const notes = (input.notes ?? '').trim();
  if (notes.length > MAX_TEXT) throw new SandboxRejection(`Notes can have at most ${MAX_TEXT} characters.`);
  const control = checkedControl(input.control);
  const task: RemediationTask = {
    id: nextTaskId(state.tasks),
    vulnerabilityId: vulnerability.id,
    assetId: input.assetId,
    owner,
    dueAt,
    notes,
    status: input.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'OPEN',
    ...(control ? { control } : {}),
    updatedAt: now.toISOString(),
  };
  state = {
    ...state,
    tasks: [task, ...state.tasks],
    derived: new Set([...state.derived, vulnerability.id]),
  };
  const officialState = officialStateOf(vulnerability.id);
  recordAudit('TASK_CREATED', task, `${task.id} (${task.vulnerabilityId}): created as ${task.status} · official state ${officialState}`, now);
  return { task: { ...task }, officialState };
}
