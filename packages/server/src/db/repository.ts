import { randomUUID } from 'node:crypto';
import {
  assetInventorySchema,
  assetSchema,
  canTransitionRemediation,
  defaultWeights,
  deriveOfficialState,
  remediationSchema,
  vulnerabilitySchema,
  weightsSchema,
  type Asset,
  type AssetInventoryItem,
  type CompensatingControl,
  type OfficialState,
  type PartialPriorityWeights,
  type Provenance,
  type Remediation,
  type RemediationStatus,
  type Vulnerability,
} from '../domain.js';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';
import { parseJson, safeJson } from '../utils/json.js';
import type {
  AssetRow,
  Assignment,
  AuditRow,
  CacheRow,
  RemediationRow,
  SettingsRow,
  SourceHealthRow,
  StoredSettings,
  VulnerabilityRow,
} from './types.js';
import type { SqliteDatabase } from './database.js';

export interface RepositoryOptions {
  now?: () => Date;
  createId?: () => string;
}

export interface VulnerabilityFilters {
  search?: string | undefined;
  severity?: Vulnerability['severity'] | undefined;
  vendor?: string | undefined;
  product?: string | undefined;
  publishedFrom?: string | undefined;
  publishedTo?: string | undefined;
  exploitationStatus?: 'NONE' | 'SUSPECTED' | 'CONFIRMED' | 'KEV' | undefined;
  officialState?: OfficialState | undefined;
  page: number;
  pageSize: number;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AuditEvent {
  sequence: number;
  id: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  detail: unknown;
  createdAt: string;
}

export interface SourceHealth {
  source: string;
  status: SourceHealthRow['status'];
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  recordCount: number;
  cachedUntil: string | null;
  errorMessage: string | null;
}

export interface CacheEntry {
  cacheKey: string;
  source: string;
  payload: unknown;
  sha256: string;
  retrievedAt: string;
  expiresAt: string;
}

export interface Dashboard {
  vulnerabilities: number;
  assets: number;
  openRemediations: number;
  overdueRemediations: number;
  remediated: number;
  knownExploited: number;
  bySeverity: Record<string, number>;
  byState: Record<string, number>;
  sourceFreshness: SourceHealth[];
  remediationOutcomes: { verified: number; failed: number };
}

export interface CreateAssetInput {
  id?: string | undefined;
  name: string;
  criticality: number;
  environment: string;
  owner: string;
  exposure: Asset['exposure'];
  controls?: CompensatingControl[] | undefined;
}

export interface CreateRemediationInput {
  id?: string | undefined;
  vulnerabilityId: string;
  assetId?: string | null | undefined;
  owner: string;
  dueDate: string;
  notes?: string | undefined;
  status?: RemediationStatus | undefined;
  controls?: CompensatingControl[] | undefined;
  verificationEvidence?: string | null | undefined;
}

export interface UpdateRemediationInput {
  id: string;
  owner?: string | undefined;
  dueDate?: string | undefined;
  notes?: string | undefined;
  status?: RemediationStatus | undefined;
  controls?: CompensatingControl[] | undefined;
  verificationEvidence?: string | null | undefined;
}

export interface UpdateSettingsInput {
  weights?: PartialPriorityWeights | undefined;
  reducedMotion?: boolean | undefined;
  humorEnabled?: boolean | undefined;
  liveFeedsEnabled?: boolean | undefined;
}

function vulnerabilityFromRow(row: VulnerabilityRow): Vulnerability {
  return vulnerabilitySchema.parse({
    id: row.id,
    summary: row.summary,
    description: row.description,
    vendor: row.vendor,
    product: row.product,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    retrievedAt: row.retrieved_at,
    cvss: row.cvss,
    severity: row.severity,
    epss: row.epss,
    epssPercentile: row.epss_percentile,
    isKev: row.is_kev === 1,
    exploitationEvidence: row.exploitation_evidence,
    exploitationEvidenceSource: row.exploitation_evidence_source,
    officialState: row.official_state,
    remediationAvailable: row.remediation_available === 1,
    provenance: parseJson<Provenance[]>(row.provenance_json, []),
  });
}

function assetFromRow(row: AssetRow): Asset {
  return assetSchema.parse({
    id: row.id,
    name: row.name,
    criticality: row.criticality,
    environment: row.environment,
    owner: row.owner,
    exposure: row.exposure,
    controls: parseJson<CompensatingControl[]>(row.controls_json, []),
    vulnerabilityCount: row.vulnerability_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function assetInventoryFromRow(row: AssetRow): AssetInventoryItem {
  // GROUP_CONCAT order is unspecified in SQLite, so sort for deterministic output.
  // Stored IDs passed CVE validation on insert and therefore contain no commas.
  const vulnerabilityIds = row.vulnerability_ids ? row.vulnerability_ids.split(',').sort() : [];
  return assetInventorySchema.parse({ ...assetFromRow(row), vulnerabilityIds });
}

function remediationFromRow(row: RemediationRow): Remediation {
  return remediationSchema.parse({
    id: row.id,
    vulnerabilityId: row.vulnerability_id,
    assetId: row.asset_id,
    owner: row.owner,
    dueDate: row.due_date,
    notes: row.notes,
    status: row.status,
    controls: parseJson<CompensatingControl[]>(row.controls_json, []),
    verificationEvidence: row.verification_evidence,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function auditFromRow(row: AuditRow): AuditEvent {
  return {
    sequence: row.sequence,
    id: row.id,
    actor: row.actor,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    detail: parseJson<unknown>(row.detail_json, {}),
    createdAt: row.created_at,
  };
}

function sourceHealthFromRow(row: SourceHealthRow): SourceHealth {
  return {
    source: row.source,
    status: row.status,
    lastAttemptAt: row.last_attempt_at,
    lastSuccessAt: row.last_success_at,
    recordCount: row.record_count,
    cachedUntil: row.cached_until,
    errorMessage: row.error_message,
  };
}

function mergeProvenance(current: readonly Provenance[], incoming: readonly Provenance[]): Provenance[] {
  const values = new Map<string, Provenance>();
  for (const item of [...current, ...incoming]) {
    values.set(`${item.sourceName}:${item.sourceRecordId}`, item);
  }
  return [...values.values()]
    .sort((left, right) => right.retrievedAt.localeCompare(left.retrievedAt))
    .slice(0, 32);
}

export class Repository {
  private readonly now: () => Date;
  private readonly createId: () => string;

  public constructor(
    public readonly database: SqliteDatabase,
    options: RepositoryOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.createId = options.createId ?? randomUUID;
  }

  public close(): void {
    if (this.database.open) this.database.close();
  }

  public ping(): boolean {
    const row = this.database.prepare('SELECT 1 AS ok').get() as { ok: number };
    return row.ok === 1;
  }

  public countVulnerabilities(): number {
    return (this.database.prepare('SELECT COUNT(*) AS count FROM vulnerabilities').get() as { count: number }).count;
  }

  public getVulnerability(id: string): Vulnerability | null {
    const row = this.database.prepare('SELECT * FROM vulnerabilities WHERE id = ?').get(id) as VulnerabilityRow | undefined;
    return row ? vulnerabilityFromRow(row) : null;
  }

  public listVulnerabilityIds(limit = 100): string[] {
    const boundedLimit = Math.max(1, Math.min(500, Math.trunc(limit)));
    return (this.database.prepare('SELECT id FROM vulnerabilities ORDER BY id LIMIT ?').all(boundedLimit) as Array<{ id: string }>).map(
      (row) => row.id,
    );
  }

  public listVulnerabilities(filters: VulnerabilityFilters): Paginated<Vulnerability> {
    const clauses: string[] = [];
    const values: unknown[] = [];
    if (filters.search) {
      clauses.push('(id LIKE ? ESCAPE \'\\\' OR summary LIKE ? ESCAPE \'\\\')');
      const escaped = filters.search.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
      values.push(`%${escaped.toUpperCase()}%`, `%${escaped}%`);
    }
    if (filters.severity) {
      clauses.push('severity = ?');
      values.push(filters.severity);
    }
    if (filters.vendor) {
      clauses.push('vendor = ? COLLATE NOCASE');
      values.push(filters.vendor);
    }
    if (filters.product) {
      clauses.push('product = ? COLLATE NOCASE');
      values.push(filters.product);
    }
    if (filters.publishedFrom) {
      clauses.push('published_at >= ?');
      values.push(filters.publishedFrom);
    }
    if (filters.publishedTo) {
      clauses.push('published_at <= ?');
      values.push(filters.publishedTo);
    }
    if (filters.exploitationStatus) {
      if (filters.exploitationStatus === 'KEV') clauses.push('is_kev = 1');
      else {
        clauses.push('exploitation_evidence = ?');
        values.push(filters.exploitationStatus);
      }
    }
    if (filters.officialState) {
      clauses.push('official_state = ?');
      values.push(filters.officialState);
    }
    const where = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
    const total = (this.database.prepare(`SELECT COUNT(*) AS count FROM vulnerabilities${where}`).get(...values) as { count: number }).count;
    const offset = (filters.page - 1) * filters.pageSize;
    const rows = this.database
      .prepare(`SELECT * FROM vulnerabilities${where} ORDER BY is_kev DESC, cvss DESC, id ASC LIMIT ? OFFSET ?`)
      .all(...values, filters.pageSize, offset) as VulnerabilityRow[];
    return {
      items: rows.map(vulnerabilityFromRow),
      page: filters.page,
      pageSize: filters.pageSize,
      total,
      totalPages: Math.ceil(total / filters.pageSize),
    };
  }

  public upsertVulnerability(input: Vulnerability, actor = 'local-system'): { value: Vulnerability; created: boolean } {
    const parsed = vulnerabilitySchema.parse(input);
    if (parsed.exploitationEvidence !== 'NONE' && !parsed.exploitationEvidenceSource) {
      throw new ValidationError('An exploitation evidence source is required when evidence is suspected or confirmed');
    }
    return this.database.transaction(() => this.upsertVulnerabilityWithinTransaction(parsed, actor))();
  }

  private upsertVulnerabilityWithinTransaction(
    input: Vulnerability,
    actor: string,
  ): { value: Vulnerability; created: boolean } {
    const existing = this.getVulnerability(input.id);
    const createdAt = this.now().toISOString();
    const provenance = mergeProvenance(existing?.provenance ?? [], input.provenance);
    const value = vulnerabilitySchema.parse({ ...input, provenance });
    this.database
      .prepare(`
        INSERT INTO vulnerabilities (
          id, summary, description, vendor, product, published_at, updated_at, retrieved_at,
          cvss, severity, epss, epss_percentile, is_kev, exploitation_evidence,
          exploitation_evidence_source, official_state, remediation_available, provenance_json, created_at
        ) VALUES (
          @id, @summary, @description, @vendor, @product, @publishedAt, @updatedAt, @retrievedAt,
          @cvss, @severity, @epss, @epssPercentile, @isKev, @exploitationEvidence,
          @exploitationEvidenceSource, @officialState, @remediationAvailable, @provenanceJson, @createdAt
        )
        ON CONFLICT(id) DO UPDATE SET
          summary = excluded.summary,
          description = excluded.description,
          vendor = excluded.vendor,
          product = excluded.product,
          published_at = excluded.published_at,
          updated_at = excluded.updated_at,
          retrieved_at = excluded.retrieved_at,
          cvss = excluded.cvss,
          severity = excluded.severity,
          epss = excluded.epss,
          epss_percentile = excluded.epss_percentile,
          is_kev = excluded.is_kev,
          exploitation_evidence = excluded.exploitation_evidence,
          exploitation_evidence_source = excluded.exploitation_evidence_source,
          official_state = excluded.official_state,
          remediation_available = excluded.remediation_available,
          provenance_json = excluded.provenance_json
      `)
      .run({
        id: value.id,
        summary: value.summary,
        description: value.description,
        vendor: value.vendor,
        product: value.product,
        publishedAt: value.publishedAt,
        updatedAt: value.updatedAt,
        retrievedAt: value.retrievedAt,
        cvss: value.cvss,
        severity: value.severity,
        epss: value.epss,
        epssPercentile: value.epssPercentile,
        isKev: value.isKev ? 1 : 0,
        exploitationEvidence: value.exploitationEvidence,
        exploitationEvidenceSource: value.exploitationEvidenceSource,
        officialState: value.officialState,
        remediationAvailable: value.remediationAvailable ? 1 : 0,
        provenanceJson: JSON.stringify(value.provenance),
        createdAt,
      });
    this.appendAudit(actor, existing ? 'vulnerability.updated' : 'vulnerability.created', 'vulnerability', value.id, {
      provenance: value.provenance.map((item) => item.sourceName),
      officialState: value.officialState,
    });
    return { value: this.getVulnerability(value.id) as Vulnerability, created: !existing };
  }

  public mergeVulnerability(
    id: string,
    patch: Partial<Omit<Vulnerability, 'id'>> & Pick<Vulnerability, 'retrievedAt' | 'provenance'>,
    actor: string,
  ): Vulnerability {
    const existing = this.getVulnerability(id);
    const base: Vulnerability = existing ?? vulnerabilitySchema.parse({
      id,
      summary: `Imported record ${id}`,
      description: '',
      retrievedAt: patch.retrievedAt,
      provenance: [],
    });
    const merged = vulnerabilitySchema.parse({
      ...base,
      ...patch,
      isKev: base.isKev || patch.isKev === true,
      exploitationEvidence:
        base.exploitationEvidence === 'CONFIRMED' || patch.exploitationEvidence === 'CONFIRMED'
          ? 'CONFIRMED'
          : patch.exploitationEvidence ?? base.exploitationEvidence,
      exploitationEvidenceSource: patch.exploitationEvidenceSource ?? base.exploitationEvidenceSource,
      provenance: mergeProvenance(base.provenance, patch.provenance),
    });
    const state = deriveOfficialState({
      allAssignmentsVerified: false,
      failedVerification: false,
      hasActiveTask: false,
      isKev: merged.isKev,
      exploitationEvidence: merged.exploitationEvidence,
      severity: merged.severity,
      exposure: this.highestExposure(id),
      epss: merged.epss,
    });
    this.upsertVulnerability({ ...merged, officialState: state }, actor);
    this.recalculateVulnerabilityState(id);
    return this.getVulnerability(id) as Vulnerability;
  }

  public deleteSyntheticData(): void {
    this.database.transaction(() => {
      this.database.prepare("DELETE FROM vulnerabilities WHERE provenance_json LIKE '%\"synthetic-seed\"%'").run();
      this.database.prepare("DELETE FROM assets WHERE name LIKE 'Synthetic asset %'").run();
    })();
  }

  public getAssignments(vulnerabilityId: string): Assignment[] {
    const rows = this.database
      .prepare(`
        SELECT
          va.vulnerability_id, va.asset_id, va.relationship, va.assigned_at,
          a.*, (SELECT COUNT(*) FROM vulnerability_assets count_va WHERE count_va.asset_id = a.id) AS vulnerability_count
        FROM vulnerability_assets va
        JOIN assets a ON a.id = va.asset_id
        WHERE va.vulnerability_id = ?
        ORDER BY a.criticality DESC, a.name ASC
      `)
      .all(vulnerabilityId) as Array<AssetRow & {
        vulnerability_id: string;
        asset_id: string;
        relationship: Assignment['relationship'];
        assigned_at: string;
      }>;
    return rows.map((row) => ({
      vulnerabilityId: row.vulnerability_id,
      assetId: row.asset_id,
      relationship: row.relationship,
      assignedAt: row.assigned_at,
      asset: assetFromRow(row),
    }));
  }

  public assignVulnerability(
    vulnerabilityId: string,
    assetId: string,
    relationship: Assignment['relationship'] = 'AFFECTED',
    actor = 'local-user',
  ): Assignment {
    return this.database.transaction(() => {
      if (!this.getVulnerability(vulnerabilityId)) throw new NotFoundError(`Vulnerability ${vulnerabilityId} was not found`);
      if (!this.getAsset(assetId)) throw new NotFoundError(`Asset ${assetId} was not found`);
      const assignedAt = this.now().toISOString();
      this.database
        .prepare(`
          INSERT INTO vulnerability_assets (vulnerability_id, asset_id, relationship, assigned_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(vulnerability_id, asset_id) DO UPDATE SET relationship = excluded.relationship
        `)
        .run(vulnerabilityId, assetId, relationship, assignedAt);
      const resultingOfficialState = this.recalculateVulnerabilityState(vulnerabilityId);
      this.appendAudit(actor, 'vulnerability.asset_assigned', 'vulnerability', vulnerabilityId, {
        assetId,
        relationship,
        resultingOfficialState,
      });
      return this.getAssignments(vulnerabilityId).find((assignment) => assignment.assetId === assetId) as Assignment;
    })();
  }

  public getAsset(id: string): Asset | null {
    const row = this.database
      .prepare(`
        SELECT a.*, COUNT(va.vulnerability_id) AS vulnerability_count
        FROM assets a
        LEFT JOIN vulnerability_assets va ON va.asset_id = a.id
        WHERE a.id = ?
        GROUP BY a.id
      `)
      .get(id) as AssetRow | undefined;
    return row ? assetFromRow(row) : null;
  }

  public listAssets(page: number, pageSize: number): Paginated<AssetInventoryItem> {
    const total = (this.database.prepare('SELECT COUNT(*) AS count FROM assets').get() as { count: number }).count;
    const rows = this.database
      .prepare(`
        SELECT a.*, COUNT(va.vulnerability_id) AS vulnerability_count,
               GROUP_CONCAT(va.vulnerability_id) AS vulnerability_ids
        FROM assets a
        LEFT JOIN vulnerability_assets va ON va.asset_id = a.id
        GROUP BY a.id
        ORDER BY a.criticality DESC, a.name ASC
        LIMIT ? OFFSET ?
      `)
      .all(pageSize, (page - 1) * pageSize) as AssetRow[];
    return { items: rows.map(assetInventoryFromRow), page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }

  public createAsset(input: CreateAssetInput, actor = 'local-user'): Asset {
    return this.database.transaction(() => {
      const timestamp = this.now().toISOString();
      const value = assetSchema.parse({
        ...input,
        id: input.id ?? this.createId(),
        controls: input.controls ?? [],
        vulnerabilityCount: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      try {
        this.database
          .prepare(`
            INSERT INTO assets (id, name, criticality, environment, owner, exposure, controls_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            value.id,
            value.name,
            value.criticality,
            value.environment,
            value.owner,
            value.exposure,
            JSON.stringify(value.controls),
            value.createdAt,
            value.updatedAt,
          );
      } catch (error) {
        if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
          throw new ConflictError('An asset with this ID or name already exists');
        }
        throw error;
      }
      this.appendAudit(actor, 'asset.created', 'asset', value.id, { name: value.name, ownerAssigned: value.owner.length > 0 });
      return this.getAsset(value.id) as Asset;
    })();
  }

  public listRemediations(filters: { vulnerabilityId?: string | undefined; status?: RemediationStatus | undefined; page: number; pageSize: number }): Paginated<Remediation> {
    const clauses: string[] = [];
    const values: unknown[] = [];
    if (filters.vulnerabilityId) {
      clauses.push('vulnerability_id = ?');
      values.push(filters.vulnerabilityId);
    }
    if (filters.status) {
      clauses.push('status = ?');
      values.push(filters.status);
    }
    const where = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
    const total = (this.database.prepare(`SELECT COUNT(*) AS count FROM remediations${where}`).get(...values) as { count: number }).count;
    const rows = this.database
      .prepare(`SELECT * FROM remediations${where} ORDER BY due_date ASC, created_at DESC LIMIT ? OFFSET ?`)
      .all(...values, filters.pageSize, (filters.page - 1) * filters.pageSize) as RemediationRow[];
    return {
      items: rows.map(remediationFromRow),
      page: filters.page,
      pageSize: filters.pageSize,
      total,
      totalPages: Math.ceil(total / filters.pageSize),
    };
  }

  public getRemediation(id: string): Remediation | null {
    const row = this.database.prepare('SELECT * FROM remediations WHERE id = ?').get(id) as RemediationRow | undefined;
    return row ? remediationFromRow(row) : null;
  }

  public createRemediation(input: CreateRemediationInput, actor = 'local-user'): Remediation {
    return this.database.transaction(() => {
      const vulnerability = this.getVulnerability(input.vulnerabilityId);
      if (!vulnerability) throw new NotFoundError(`Vulnerability ${input.vulnerabilityId} was not found`);
      if (input.assetId && !this.getAsset(input.assetId)) throw new NotFoundError(`Asset ${input.assetId} was not found`);
      const timestamp = this.now().toISOString();
      const value = remediationSchema.parse({
        id: input.id ?? this.createId(),
        vulnerabilityId: input.vulnerabilityId,
        assetId: input.assetId ?? null,
        owner: input.owner,
        dueDate: input.dueDate,
        notes: input.notes ?? '',
        status: input.status ?? 'OPEN',
        controls: input.controls ?? [],
        verificationEvidence: input.verificationEvidence ?? null,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      if ((value.status === 'VERIFIED' || value.status === 'FAILED') && !value.verificationEvidence) {
        throw new ValidationError('Verification evidence is required for VERIFIED and FAILED statuses');
      }
      this.database
        .prepare(`
          INSERT INTO remediations (
            id, vulnerability_id, asset_id, owner, due_date, notes, status,
            controls_json, verification_evidence, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          value.id,
          value.vulnerabilityId,
          value.assetId,
          value.owner,
          value.dueDate,
          value.notes,
          value.status,
          JSON.stringify(value.controls),
          value.verificationEvidence,
          value.createdAt,
          value.updatedAt,
        );
      if (value.assetId) {
        this.database
          .prepare(`
            INSERT INTO vulnerability_assets (vulnerability_id, asset_id, relationship, assigned_at)
            VALUES (?, ?, 'AFFECTED', ?)
            ON CONFLICT(vulnerability_id, asset_id) DO NOTHING
          `)
          .run(value.vulnerabilityId, value.assetId, timestamp);
      }
      const state = this.recalculateVulnerabilityState(value.vulnerabilityId);
      this.appendAudit(actor, 'remediation.created', 'remediation', value.id, {
        vulnerabilityId: value.vulnerabilityId,
        assetId: value.assetId,
        status: value.status,
        resultingOfficialState: state,
      });
      return this.getRemediation(value.id) as Remediation;
    })();
  }

  public updateRemediation(input: UpdateRemediationInput, actor = 'local-user'): Remediation {
    return this.database.transaction(() => {
      const current = this.getRemediation(input.id);
      if (!current) throw new NotFoundError(`Remediation ${input.id} was not found`);
      const next = remediationSchema.parse({
        ...current,
        ...input,
        updatedAt: this.now().toISOString(),
      });
      if (!canTransitionRemediation(current.status, next.status)) {
        throw new ConflictError(`Invalid remediation transition from ${current.status} to ${next.status}`);
      }
      if (next.status === 'VERIFIED' || next.status === 'FAILED') {
        // A verification outcome needs evidence sent with this request. Evidence left over from an
        // earlier outcome, such as a failed check, must never close the task.
        const submitted = input.verificationEvidence?.trim();
        if (!submitted || submitted === current.verificationEvidence) {
          throw new ValidationError('New verification evidence is required for VERIFIED and FAILED statuses');
        }
      }
      this.database
        .prepare(`
          UPDATE remediations
          SET owner = ?, due_date = ?, notes = ?, status = ?, controls_json = ?,
              verification_evidence = ?, updated_at = ?
          WHERE id = ?
        `)
        .run(
          next.owner,
          next.dueDate,
          next.notes,
          next.status,
          JSON.stringify(next.controls),
          next.verificationEvidence,
          next.updatedAt,
          next.id,
        );
      if (next.assetId && next.status === 'VERIFIED') {
        this.database
          .prepare(`UPDATE vulnerability_assets SET relationship = 'REMEDIATED' WHERE vulnerability_id = ? AND asset_id = ?`)
          .run(next.vulnerabilityId, next.assetId);
      } else if (next.assetId && next.status === 'FAILED') {
        this.database
          .prepare(`UPDATE vulnerability_assets SET relationship = 'AFFECTED' WHERE vulnerability_id = ? AND asset_id = ?`)
          .run(next.vulnerabilityId, next.assetId);
      }
      const state = this.recalculateVulnerabilityState(next.vulnerabilityId);
      this.appendAudit(actor, 'remediation.updated', 'remediation', next.id, {
        vulnerabilityId: next.vulnerabilityId,
        previousStatus: current.status,
        status: next.status,
        resultingOfficialState: state,
        evidenceRecorded: Boolean(next.verificationEvidence),
      });
      return this.getRemediation(next.id) as Remediation;
    })();
  }

  private highestExposure(vulnerabilityId: string): Asset['exposure'] | null {
    const row = this.database
      .prepare(`
        SELECT a.exposure
        FROM vulnerability_assets va
        JOIN assets a ON a.id = va.asset_id
        WHERE va.vulnerability_id = ?
        ORDER BY CASE a.exposure WHEN 'INTERNET' THEN 3 WHEN 'LIMITED' THEN 2 ELSE 1 END DESC
        LIMIT 1
      `)
      .get(vulnerabilityId) as { exposure: Asset['exposure'] } | undefined;
    return row?.exposure ?? null;
  }

  private recalculateVulnerabilityState(vulnerabilityId: string): OfficialState {
    const vulnerability = this.getVulnerability(vulnerabilityId);
    if (!vulnerability) throw new NotFoundError(`Vulnerability ${vulnerabilityId} was not found`);
    const counts = this.database
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status IN ('OPEN','IN_PROGRESS','VERIFYING') THEN 1 ELSE 0 END) AS active,
          SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed,
          SUM(CASE WHEN status = 'VERIFIED' THEN 1 ELSE 0 END) AS verified
        FROM remediations
        WHERE vulnerability_id = ? AND status != 'CANCELLED'
      `)
      .get(vulnerabilityId) as { total: number; active: number | null; failed: number | null; verified: number | null };
    const assignmentCounts = this.database
      .prepare(`
        SELECT COUNT(*) AS total,
               SUM(CASE WHEN relationship = 'REMEDIATED' THEN 1 ELSE 0 END) AS remediated
        FROM vulnerability_assets WHERE vulnerability_id = ?
      `)
      .get(vulnerabilityId) as { total: number; remediated: number | null };
    const allAssignmentsVerified = assignmentCounts.total > 0
      ? (assignmentCounts.remediated ?? 0) === assignmentCounts.total
      : (counts.verified ?? 0) > 0 && (counts.active ?? 0) === 0;
    const state = deriveOfficialState({
      allAssignmentsVerified,
      failedVerification: (counts.failed ?? 0) > 0 && (counts.active ?? 0) === 0,
      hasActiveTask: (counts.active ?? 0) > 0,
      isKev: vulnerability.isKev,
      exploitationEvidence: vulnerability.exploitationEvidence,
      severity: vulnerability.severity,
      exposure: this.highestExposure(vulnerabilityId),
      epss: vulnerability.epss,
    });
    this.database.prepare('UPDATE vulnerabilities SET official_state = ? WHERE id = ?').run(state, vulnerabilityId);
    return state;
  }

  public getSettings(): StoredSettings {
    const row = this.database.prepare('SELECT * FROM settings WHERE id = 1').get() as SettingsRow;
    const weights = weightsSchema.catch(defaultWeights).parse(parseJson(row.weights_json, defaultWeights));
    return {
      weights,
      reducedMotion: row.reduced_motion === 1,
      humorEnabled: row.humor_enabled === 1,
      liveFeedsEnabled: row.live_feeds_enabled === 1,
      updatedAt: row.updated_at,
    };
  }

  public updateSettings(input: UpdateSettingsInput, actor = 'local-user'): StoredSettings {
    return this.database.transaction(() => {
      const current = this.getSettings();
      const weights = weightsSchema.parse({ ...current.weights, ...input.weights });
      if (Object.values(weights).every((weight) => weight === 0)) {
        throw new ValidationError('At least one priority weight must be greater than zero');
      }
      const next: StoredSettings = {
        weights,
        reducedMotion: input.reducedMotion ?? current.reducedMotion,
        humorEnabled: input.humorEnabled ?? current.humorEnabled,
        liveFeedsEnabled: input.liveFeedsEnabled ?? current.liveFeedsEnabled,
        updatedAt: this.now().toISOString(),
      };
      this.database
        .prepare(`
          UPDATE settings
          SET weights_json = ?, reduced_motion = ?, humor_enabled = ?, live_feeds_enabled = ?, updated_at = ?
          WHERE id = 1
        `)
        .run(
          JSON.stringify(next.weights),
          next.reducedMotion ? 1 : 0,
          next.humorEnabled ? 1 : 0,
          next.liveFeedsEnabled ? 1 : 0,
          next.updatedAt,
        );
      this.appendAudit(actor, 'settings.updated', 'settings', 'local', {
        reducedMotion: next.reducedMotion,
        humorEnabled: next.humorEnabled,
        liveFeedsEnabled: next.liveFeedsEnabled,
        weights: next.weights,
      });
      return next;
    })();
  }

  public appendAudit(actor: string, action: string, entityType: string, entityId: string, detail: unknown): AuditEvent {
    const timestamp = this.now().toISOString();
    const id = this.createId();
    const boundedActor = actor.trim().slice(0, 160) || 'local-user';
    this.database
      .prepare(`
        INSERT INTO audit_events (id, actor, action, entity_type, entity_id, detail_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        boundedActor,
        action.slice(0, 160),
        entityType.slice(0, 80),
        entityId.slice(0, 240),
        safeJson(detail),
        timestamp,
      );
    const row = this.database.prepare('SELECT * FROM audit_events WHERE id = ?').get(id) as AuditRow;
    return auditFromRow(row);
  }

  public listAudit(page: number, pageSize: number): Paginated<AuditEvent> {
    const total = (this.database.prepare('SELECT COUNT(*) AS count FROM audit_events').get() as { count: number }).count;
    const rows = this.database
      .prepare('SELECT * FROM audit_events ORDER BY sequence DESC LIMIT ? OFFSET ?')
      .all(pageSize, (page - 1) * pageSize) as AuditRow[];
    return { items: rows.map(auditFromRow), page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }

  public allAudit(): AuditEvent[] {
    return (this.database.prepare('SELECT * FROM audit_events ORDER BY sequence ASC').all() as AuditRow[]).map(auditFromRow);
  }

  public putCache(entry: CacheEntry): void {
    this.database
      .prepare(`
        INSERT INTO source_cache (cache_key, source, payload_json, sha256, retrieved_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET
          source = excluded.source,
          payload_json = excluded.payload_json,
          sha256 = excluded.sha256,
          retrieved_at = excluded.retrieved_at,
          expires_at = excluded.expires_at
      `)
      .run(entry.cacheKey, entry.source, JSON.stringify(entry.payload), entry.sha256, entry.retrievedAt, entry.expiresAt);
  }

  public getCache(cacheKey: string): CacheEntry | null {
    const row = this.database.prepare('SELECT * FROM source_cache WHERE cache_key = ?').get(cacheKey) as CacheRow | undefined;
    return row
      ? {
          cacheKey: row.cache_key,
          source: row.source,
          payload: parseJson<unknown>(row.payload_json, null),
          sha256: row.sha256,
          retrievedAt: row.retrieved_at,
          expiresAt: row.expires_at,
        }
      : null;
  }

  public purgeExpiredCache(now = this.now().toISOString()): number {
    const result = this.database.prepare('DELETE FROM source_cache WHERE expires_at < ?').run(now);
    return result.changes;
  }

  public setSourceHealth(input: SourceHealth): void {
    this.database
      .prepare(`
        INSERT INTO source_health (
          source, status, last_attempt_at, last_success_at, record_count, cached_until, error_message
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(source) DO UPDATE SET
          status = excluded.status,
          last_attempt_at = excluded.last_attempt_at,
          last_success_at = excluded.last_success_at,
          record_count = excluded.record_count,
          cached_until = excluded.cached_until,
          error_message = excluded.error_message
      `)
      .run(
        input.source,
        input.status,
        input.lastAttemptAt,
        input.lastSuccessAt,
        input.recordCount,
        input.cachedUntil,
        input.errorMessage?.slice(0, 1_000) ?? null,
      );
  }

  public listSourceHealth(): SourceHealth[] {
    return (this.database.prepare('SELECT * FROM source_health ORDER BY source').all() as SourceHealthRow[]).map(sourceHealthFromRow);
  }

  public dashboard(): Dashboard {
    const scalar = (sql: string, ...values: unknown[]): number =>
      (this.database.prepare(sql).get(...values) as { count: number }).count;
    const bySeverity = Object.fromEntries(
      (this.database.prepare('SELECT severity AS key, COUNT(*) AS count FROM vulnerabilities GROUP BY severity').all() as Array<{ key: string; count: number }>).map(
        (row) => [row.key, row.count],
      ),
    );
    const byState = Object.fromEntries(
      (this.database.prepare('SELECT official_state AS key, COUNT(*) AS count FROM vulnerabilities GROUP BY official_state').all() as Array<{ key: string; count: number }>).map(
        (row) => [row.key, row.count],
      ),
    );
    const now = this.now().toISOString();
    return {
      vulnerabilities: scalar('SELECT COUNT(*) AS count FROM vulnerabilities'),
      assets: scalar('SELECT COUNT(*) AS count FROM assets'),
      openRemediations: scalar("SELECT COUNT(*) AS count FROM remediations WHERE status IN ('OPEN','IN_PROGRESS','VERIFYING')"),
      overdueRemediations: scalar(
        "SELECT COUNT(*) AS count FROM remediations WHERE status IN ('OPEN','IN_PROGRESS','VERIFYING') AND due_date < ?",
        now,
      ),
      remediated: scalar("SELECT COUNT(*) AS count FROM vulnerabilities WHERE official_state = 'REMEDIATED'"),
      knownExploited: scalar("SELECT COUNT(*) AS count FROM vulnerabilities WHERE official_state = 'KNOWN_EXPLOITED'"),
      bySeverity,
      byState,
      sourceFreshness: this.listSourceHealth(),
      remediationOutcomes: {
        verified: scalar("SELECT COUNT(*) AS count FROM remediations WHERE status = 'VERIFIED'"),
        failed: scalar("SELECT COUNT(*) AS count FROM remediations WHERE status = 'FAILED'"),
      },
    };
  }

  public reportSnapshot(): {
    vulnerabilities: Vulnerability[];
    assets: Asset[];
    remediations: Remediation[];
    audit: AuditEvent[];
  } {
    const vulnerabilities = (this.database.prepare('SELECT * FROM vulnerabilities ORDER BY id').all() as VulnerabilityRow[]).map(vulnerabilityFromRow);
    const assets = (this.database
      .prepare(`
        SELECT a.*, COUNT(va.vulnerability_id) AS vulnerability_count
        FROM assets a LEFT JOIN vulnerability_assets va ON va.asset_id = a.id
        GROUP BY a.id ORDER BY a.name
      `)
      .all() as AssetRow[]).map(assetFromRow);
    const remediations = (this.database.prepare('SELECT * FROM remediations ORDER BY created_at').all() as RemediationRow[]).map(remediationFromRow);
    return { vulnerabilities, assets, remediations, audit: this.allAudit() };
  }
}
