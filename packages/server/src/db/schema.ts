export const schemaSql = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vulnerabilities (
  id TEXT PRIMARY KEY CHECK (id GLOB 'CVE-[12][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]*'),
  summary TEXT NOT NULL CHECK (length(summary) BETWEEN 1 AND 2000),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 20000),
  vendor TEXT,
  product TEXT,
  published_at TEXT,
  updated_at TEXT,
  retrieved_at TEXT NOT NULL,
  cvss REAL CHECK (cvss IS NULL OR (cvss >= 0 AND cvss <= 10)),
  severity TEXT NOT NULL CHECK (severity IN ('NONE','LOW','MEDIUM','HIGH','CRITICAL','UNKNOWN')),
  epss REAL CHECK (epss IS NULL OR (epss >= 0 AND epss <= 1)),
  epss_percentile REAL CHECK (epss_percentile IS NULL OR (epss_percentile >= 0 AND epss_percentile <= 1)),
  is_kev INTEGER NOT NULL DEFAULT 0 CHECK (is_kev IN (0,1)),
  exploitation_evidence TEXT NOT NULL DEFAULT 'NONE' CHECK (exploitation_evidence IN ('NONE','SUSPECTED','CONFIRMED')),
  exploitation_evidence_source TEXT,
  official_state TEXT NOT NULL DEFAULT 'DORMANT' CHECK (official_state IN ('DORMANT','WATCHLIST','CRITICAL','KNOWN_EXPLOITED','REMEDIATION_IN_PROGRESS','REMEDIATED','REOPENED')),
  remediation_available INTEGER NOT NULL DEFAULT 0 CHECK (remediation_available IN (0,1)),
  provenance_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(provenance_json)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vulnerabilities_filters
  ON vulnerabilities(severity, vendor, product, published_at, exploitation_evidence);
CREATE INDEX IF NOT EXISTS idx_vulnerabilities_state ON vulnerabilities(official_state);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 160),
  criticality INTEGER NOT NULL CHECK (criticality BETWEEN 1 AND 5),
  environment TEXT NOT NULL CHECK (length(environment) BETWEEN 1 AND 80),
  owner TEXT NOT NULL CHECK (length(owner) BETWEEN 1 AND 160),
  exposure TEXT NOT NULL CHECK (exposure IN ('INTERNAL','LIMITED','INTERNET')),
  controls_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(controls_json)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vulnerability_assets (
  vulnerability_id TEXT NOT NULL REFERENCES vulnerabilities(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'AFFECTED' CHECK (relationship IN ('AFFECTED','POTENTIALLY_AFFECTED','REMEDIATED')),
  assigned_at TEXT NOT NULL,
  PRIMARY KEY (vulnerability_id, asset_id)
);
CREATE INDEX IF NOT EXISTS idx_assignments_asset ON vulnerability_assets(asset_id);

CREATE TABLE IF NOT EXISTS remediations (
  id TEXT PRIMARY KEY,
  vulnerability_id TEXT NOT NULL REFERENCES vulnerabilities(id) ON DELETE CASCADE,
  asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL,
  owner TEXT NOT NULL CHECK (length(owner) BETWEEN 1 AND 160),
  due_date TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 8000),
  status TEXT NOT NULL CHECK (status IN ('OPEN','IN_PROGRESS','VERIFYING','VERIFIED','FAILED','CANCELLED')),
  controls_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(controls_json)),
  verification_evidence TEXT CHECK (verification_evidence IS NULL OR length(verification_evidence) <= 8000),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_remediations_vulnerability ON remediations(vulnerability_id);
CREATE INDEX IF NOT EXISTS idx_remediations_due ON remediations(status, due_date);

CREATE TABLE IF NOT EXISTS audit_events (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  actor TEXT NOT NULL CHECK (length(actor) BETWEEN 1 AND 160),
  action TEXT NOT NULL CHECK (length(action) BETWEEN 1 AND 160),
  entity_type TEXT NOT NULL CHECK (length(entity_type) BETWEEN 1 AND 80),
  entity_id TEXT NOT NULL CHECK (length(entity_id) BETWEEN 1 AND 240),
  detail_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(detail_json)),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at DESC, sequence DESC);

CREATE TABLE IF NOT EXISTS source_cache (
  cache_key TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
  retrieved_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cache_expiry ON source_cache(source, expires_at);

CREATE TABLE IF NOT EXISTS source_health (
  source TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('NEVER','FRESH','CACHED','STALE','ERROR','DISABLED')),
  last_attempt_at TEXT,
  last_success_at TEXT,
  record_count INTEGER NOT NULL DEFAULT 0 CHECK (record_count >= 0),
  cached_until TEXT,
  error_message TEXT
);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  weights_json TEXT NOT NULL CHECK (json_valid(weights_json)),
  reduced_motion INTEGER NOT NULL DEFAULT 0 CHECK (reduced_motion IN (0,1)),
  humor_enabled INTEGER NOT NULL DEFAULT 1 CHECK (humor_enabled IN (0,1)),
  live_feeds_enabled INTEGER NOT NULL DEFAULT 0 CHECK (live_feeds_enabled IN (0,1)),
  updated_at TEXT NOT NULL
);
`;
