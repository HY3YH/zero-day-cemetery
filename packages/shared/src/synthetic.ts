import { z } from "zod";

import { CveIdSchema } from "./cve.js";
import { deriveOfficialState, cvssSeverityForScore } from "./state.js";
import {
  AffectedAssetSchema,
  AssetSchema,
  ProvenanceRecordSchema,
  VulnerabilitySchema,
  type AffectedAsset,
  type Asset,
  type CompensatingControl,
  type ExposureLevel,
  type ProvenanceRecord,
  type Vulnerability,
} from "./schemas.js";

export const SYNTHETIC_DATASET_LABEL =
  "SYNTHETIC DEMONSTRATION DATA — not verified vulnerability intelligence" as const;
export const SYNTHETIC_COMBINATION_LABEL =
  "Synthetic vulnerability/asset combination — not verified intelligence" as const;

export const SyntheticGeneratorOptionsSchema = z
  .object({
    count: z.number().int().min(200).max(2_000).default(500),
    seed: z.number().int().min(0).max(4_294_967_295).default(2_026),
    baseTimestamp: z
      .string()
      .datetime({ offset: true })
      .default("2026-01-01T00:00:00.000Z"),
  })
  .strict();
export type SyntheticGeneratorOptions = z.input<typeof SyntheticGeneratorOptionsSchema>;

export const SyntheticCombinationSchema = z
  .object({
    id: z.string().regex(/^synthetic-combination-\d{4}$/),
    vulnerabilityId: CveIdSchema,
    assetId: z.string().regex(/^synthetic-asset-\d{4}$/),
    assignmentId: z.string().regex(/^synthetic-assignment-\d{4}$/),
    label: z.literal(SYNTHETIC_COMBINATION_LABEL),
    provenance: z.literal("synthetic-seed"),
  })
  .strict();
export type SyntheticCombination = z.infer<typeof SyntheticCombinationSchema>;

export const SyntheticDatasetSchema = z
  .object({
    label: z.literal(SYNTHETIC_DATASET_LABEL),
    provenance: z.literal("synthetic-seed"),
    seed: z.number().int().min(0).max(4_294_967_295),
    generatedAt: z.string().datetime({ offset: true }),
    vulnerabilities: z.array(VulnerabilitySchema).min(200).max(2_000),
    assets: z.array(AssetSchema).min(200).max(2_000),
    combinations: z.array(SyntheticCombinationSchema).min(200).max(2_000),
  })
  .strict()
  .superRefine((dataset, context) => {
    const vulnerabilityIds = dataset.vulnerabilities.map((item) => item.id);
    const assetIds = dataset.assets.map((item) => item.id);
    const combinationIds = dataset.combinations.map((item) => item.id);
    const referencedVulnerabilityIds = dataset.combinations.map((item) => item.vulnerabilityId);
    const referencedAssetIds = dataset.combinations.map((item) => item.assetId);
    const assignmentIds = dataset.combinations.map((item) => item.assignmentId);
    const vulnerabilityIdSet = new Set(vulnerabilityIds);
    const assetIdSet = new Set(assetIds);

    const uniquenessChecks: readonly [readonly string[], string][] = [
      [vulnerabilityIds, "Synthetic vulnerability IDs must be unique"],
      [assetIds, "Synthetic asset IDs must be unique"],
      [combinationIds, "Synthetic combination IDs must be unique"],
      [referencedVulnerabilityIds, "Each synthetic vulnerability may appear in only one combination"],
      [referencedAssetIds, "Each synthetic asset may appear in only one combination"],
      [assignmentIds, "Synthetic assignment IDs must be unique"],
    ];
    for (const [ids, message] of uniquenessChecks) {
      if (new Set(ids).size !== ids.length) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["combinations"],
          message,
        });
      }
    }

    if (
      dataset.vulnerabilities.length !== dataset.combinations.length ||
      dataset.assets.length !== dataset.combinations.length
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["combinations"],
        message: "Each generated combination must have one vulnerability and one asset",
      });
    }

    for (const combination of dataset.combinations) {
      const vulnerability = dataset.vulnerabilities.find(
        (item) => item.id === combination.vulnerabilityId,
      );
      if (!vulnerabilityIdSet.has(combination.vulnerabilityId) || !vulnerability) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["combinations"],
          message: `Combination ${combination.id} references an unknown vulnerability`,
        });
      } else if (
        !vulnerability.affectedAssets.some(
          (assignment) =>
            assignment.assignmentId === combination.assignmentId &&
            assignment.assetId === combination.assetId,
        )
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["combinations"],
          message: `Combination ${combination.id} does not match its vulnerability assignment`,
        });
      }
      if (!assetIdSet.has(combination.assetId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["combinations"],
          message: `Combination ${combination.id} references an unknown asset`,
        });
      }
    }

    if (
      dataset.vulnerabilities.some((item) => item.dataOrigin !== "SYNTHETIC") ||
      dataset.assets.some((item) => item.dataOrigin !== "SYNTHETIC")
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Synthetic datasets may contain only SYNTHETIC records",
      });
    }
  });
export type SyntheticDataset = z.infer<typeof SyntheticDatasetSchema>;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pick<T>(values: readonly T[], random: () => number): T {
  const selected = values[Math.floor(random() * values.length)];
  if (selected === undefined) throw new Error("Cannot pick from an empty collection");
  return selected;
}

function round(value: number, places: number): number {
  const multiplier = 10 ** places;
  return Math.round((value + Number.EPSILON) * multiplier) / multiplier;
}

function timestampFrom(baseTimestamp: string, dayOffset: number): string {
  const base = Date.parse(baseTimestamp);
  return new Date(base + dayOffset * 86_400_000).toISOString();
}

function provenance(
  sourceRecordId: string,
  retrievedAt: string,
): ProvenanceRecord {
  return ProvenanceRecordSchema.parse({
    kind: "synthetic-seed",
    source: "SYNTHETIC",
    sourceName: "Zero-Day Cemetery deterministic synthetic generator",
    sourceRecordId,
    retrievedAt,
    updatedAt: retrievedAt,
  });
}

function makeControl(index: number, effectiveness: number, timestamp: string): CompensatingControl {
  return {
    id: `synthetic-control-${String(index + 1).padStart(4, "0")}`,
    name: "Synthetic network restriction",
    kind: "NETWORK_ISOLATION",
    description: "Demonstration-only control generated without inspecting a real system.",
    effectiveness,
    active: true,
    verifiedAt: timestamp,
  };
}

const EXPOSURES: readonly ExposureLevel[] = ["INTERNAL", "LIMITED", "INTERNET"];
const ENVIRONMENTS = ["PRODUCTION", "STAGING", "DEVELOPMENT", "TEST"] as const;
const VENDORS = ["Synthetic Acme", "Synthetic Nightshade", "Synthetic Lantern", "Synthetic Cryptic"] as const;
const PRODUCTS = ["Demo Gateway", "Training Portal", "Example Database", "Sample Worker"] as const;

/** Generates only local demonstration records. It never fetches or discovers systems. */
export function generateSyntheticDataset(
  options: SyntheticGeneratorOptions = {},
): SyntheticDataset {
  const value = SyntheticGeneratorOptionsSchema.parse(options);
  const random = mulberry32(value.seed);
  const vulnerabilities: Vulnerability[] = [];
  const assets: Asset[] = [];
  const combinations: SyntheticCombination[] = [];

  for (let index = 0; index < value.count; index += 1) {
    const ordinal = String(index + 1).padStart(4, "0");
    const year = 2020 + (index % 7);
    const sequence = String(1_000 + Math.floor(index / 7)).padStart(4, "0");
    const vulnerabilityId = `CVE-${year}-${sequence}`;
    const assetId = `synthetic-asset-${ordinal}`;
    const assignmentId = `synthetic-assignment-${ordinal}`;
    const generatedTimestamp = timestampFrom(value.baseTimestamp, -(index % 365));
    const publishedTimestamp = timestampFrom(value.baseTimestamp, -365 - (index % 1_000));
    const cvss = round(random() * 10, 1);
    const epss = round(random(), 4);
    const epssPercentile = round(random(), 4);
    const exposure = pick(EXPOSURES, random);
    const criticality = 1 + Math.floor(random() * 5);
    const hasControl = index % 3 !== 0;
    const controls = hasControl
      ? [makeControl(index, round(0.2 + random() * 0.65, 2), generatedTimestamp)]
      : [];
    const isKev = index % 19 === 0;
    const exploitationEvidence = isKev || index % 31 === 0
      ? "CONFIRMED"
      : index % 11 === 0
        ? "SUSPECTED"
        : "NONE";
    const recordProvenance = provenance(`synthetic-vulnerability-${ordinal}`, generatedTimestamp);
    const evidenceSources = exploitationEvidence === "NONE"
      ? []
      : [
          {
            source: "SYNTHETIC" as const,
            sourceName: "Zero-Day Cemetery synthetic scenario evidence",
            sourceRecordId: `synthetic-evidence-${ordinal}`,
            retrievedAt: generatedTimestamp,
            observedAt: generatedTimestamp,
            note: "Fictional evidence for demonstration only; it does not describe real exploitation.",
          },
        ];

    const affectedAsset: AffectedAsset = AffectedAssetSchema.parse({
      assignmentId,
      assetId,
      assetName: `Synthetic ${pick(PRODUCTS, random)} Host ${ordinal}`,
      criticality,
      environment: pick(ENVIRONMENTS, random),
      exposure,
      owner: `Synthetic Team ${(index % 12) + 1}`,
      controls,
      status: "ACTIVE",
      assignedAt: generatedTimestamp,
      remediationTaskIds: [],
    });

    const remediationAvailable = index % 4 !== 0;
    const severity = cvssSeverityForScore(cvss);
    const officialState = deriveOfficialState({
      isKev,
      exploitationEvidence,
      cvss,
      severity,
      epss,
      maxExposure: exposure,
    });
    const vendor = pick(VENDORS, random);
    const product = pick(PRODUCTS, random);

    const vulnerability = VulnerabilitySchema.parse({
      id: vulnerabilityId,
      summary: `[SYNTHETIC] Demonstration vulnerability ${ordinal} in ${product}`,
      description: "Synthetic training record generated locally. It is not verified intelligence and does not identify a real vulnerable deployment.",
      cvss,
      cvssVector: null,
      cvssVersion: "3.1",
      severity,
      epss,
      epssPercentile,
      isKev,
      exploitationEvidence,
      exploitationEvidenceSources: evidenceSources,
      officialState,
      vendors: [vendor],
      products: [product],
      publishedAt: publishedTimestamp,
      updatedAt: generatedTimestamp,
      remediationAvailable,
      remediationSummary: remediationAvailable
        ? "Synthetic scenario: test and apply the fictional vendor update, then record verification evidence."
        : "Synthetic scenario: review and strengthen compensating controls while awaiting fictional guidance.",
      affectedAssets: [affectedAsset],
      dataOrigin: "SYNTHETIC",
      provenance: [recordProvenance],
      references: [],
    });

    const asset = AssetSchema.parse({
      id: assetId,
      name: affectedAsset.assetName,
      description: "Synthetic asset generated for a local defensive workflow demonstration.",
      criticality,
      environment: affectedAsset.environment,
      owner: affectedAsset.owner,
      exposure,
      controls,
      vulnerabilityCount: 1,
      dataOrigin: "SYNTHETIC",
      provenance: [provenance(`synthetic-asset-record-${ordinal}`, generatedTimestamp)],
      tags: ["synthetic", "demo-only"],
    });

    vulnerabilities.push(vulnerability);
    assets.push(asset);
    combinations.push(
      SyntheticCombinationSchema.parse({
        id: `synthetic-combination-${ordinal}`,
        vulnerabilityId,
        assetId,
        assignmentId,
        label: SYNTHETIC_COMBINATION_LABEL,
        provenance: "synthetic-seed",
      }),
    );
  }

  return SyntheticDatasetSchema.parse({
    label: SYNTHETIC_DATASET_LABEL,
    provenance: "synthetic-seed",
    seed: value.seed,
    generatedAt: new Date(value.baseTimestamp).toISOString(),
    vulnerabilities,
    assets,
    combinations,
  });
}
