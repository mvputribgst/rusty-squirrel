import crypto from 'node:crypto';
import type {
  DiagnosticLogBatchRecord,
  DiagnosticPlatform,
  DiagnosticSeverity,
} from './logRedactor.ts';

export interface TelemetryRuntimeConfig {
  endpointUrl: string;
  ingestToken: string;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests = 25, windowMs = 60_000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string, now = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const prev = this.buckets.get(key) || [];
    const active = prev.filter((ts) => ts > cutoff);
    if (active.length >= this.maxRequests) {
      const oldest = active[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, active);
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    active.push(now);
    this.buckets.set(key, active);
    if (this.buckets.size > 500) {
      for (const [bucketKey, stamps] of this.buckets.entries()) {
        if (stamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(bucketKey);
        }
      }
    }
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSec: 0,
    };
  }
}

/**
 * Constant-time token comparison preventing timing side-channel leaks.
 */
export function verifyIngestToken(providedToken: unknown, expectedSecret: string): boolean {
  if (typeof providedToken !== 'string' || !providedToken || !expectedSecret) {
    return false;
  }
  const providedBuf = Buffer.from(providedToken.trim(), 'utf8');
  const expectedBuf = Buffer.from(expectedSecret.trim(), 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Converts a sanitized DiagnosticLogBatchRecord into Firestore v1 REST API fields
 * (excluding receivedAt, which is assigned server-side via REQUEST_TIME transform).
 */
export function toFirestoreLogBatchFields(
  batch: DiagnosticLogBatchRecord
): Record<string, Record<string, unknown>> {
  return {
    batchId: { stringValue: batch.batchId },
    platform: { stringValue: batch.platform },
    extensionVersion: { stringValue: batch.extensionVersion },
    browser: { stringValue: batch.browser },
    downloadMode: { stringValue: batch.downloadMode },
    severity: { stringValue: batch.severity },
    trigger: { stringValue: batch.trigger },
    sessionId: { stringValue: batch.sessionId },
    pageRoute: { stringValue: batch.pageRoute },
    summary: { stringValue: batch.summary },
    errorCodes: {
      arrayValue: {
        values: batch.errorCodes.map((code) => ({ stringValue: code })),
      },
    },
    entries: {
      arrayValue: {
        values: batch.entries.map((line) => ({ stringValue: line })),
      },
    },
    entryCount: { integerValue: String(batch.entryCount) },
    redacted: { booleanValue: true },
    containsPii: { booleanValue: false },
    redactionVersion: { stringValue: batch.redactionVersion },
  };
}

interface FirestoreFieldValue {
  stringValue?: string;
  integerValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreFieldValue[] };
}

export interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreFieldValue>;
  createTime?: string;
}

/**
 * Parses a Firestore v1 REST API document back into DiagnosticLogBatchRecord.
 */
export function fromFirestoreRestDocument(
  doc: FirestoreRestDocument
): DiagnosticLogBatchRecord | null {
  const f = doc.fields;
  if (!f || !f.batchId?.stringValue) return null;

  const errorCodes = (f.errorCodes?.arrayValue?.values || [])
    .map((v) => v.stringValue || '')
    .filter(Boolean);
  const entries = (f.entries?.arrayValue?.values || [])
    .map((v) => v.stringValue || '')
    .filter(Boolean);

  return {
    batchId: f.batchId.stringValue,
    platform: (f.platform?.stringValue || 'extension') as DiagnosticPlatform,
    extensionVersion: f.extensionVersion?.stringValue || '0.0.0',
    browser: f.browser?.stringValue || 'Unknown',
    downloadMode: (f.downloadMode?.stringValue || 'unknown') as DiagnosticLogBatchRecord['downloadMode'],
    severity: (f.severity?.stringValue || 'info') as DiagnosticSeverity,
    trigger: (f.trigger?.stringValue || 'manual') as DiagnosticLogBatchRecord['trigger'],
    sessionId: f.sessionId?.stringValue || 'sess_unknown',
    pageRoute: f.pageRoute?.stringValue || 'unknown',
    summary: f.summary?.stringValue || '',
    errorCodes,
    entries,
    entryCount: Number(f.entryCount?.integerValue ?? entries.length) || entries.length,
    redacted: true,
    containsPii: false,
    redactionVersion: 'v1',
    receivedAt: f.receivedAt?.timestampValue || doc.createTime || new Date().toISOString(),
  };
}

export interface DiagnosticSummaryReport {
  totalBatches: number;
  byPlatform: Record<string, number>;
  bySeverity: Record<string, number>;
  byVersion: Record<string, number>;
  topErrorCodes: { code: string; count: number }[];
  latestReceivedAt: string | null;
}

/**
 * Aggregates redacted log batches into a quick diagnostic summary for dashboard & AI analysis.
 */
export function summarizeDiagnosticBatches(
  batches: DiagnosticLogBatchRecord[]
): DiagnosticSummaryReport {
  const byPlatform: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};
  const byVersion: Record<string, number> = {};
  const codeCounts = new Map<string, number>();

  for (const batch of batches) {
    byPlatform[batch.platform] = (byPlatform[batch.platform] || 0) + 1;
    bySeverity[batch.severity] = (bySeverity[batch.severity] || 0) + 1;
    byVersion[batch.extensionVersion] = (byVersion[batch.extensionVersion] || 0) + 1;
    for (const code of batch.errorCodes) {
      codeCounts.set(code, (codeCounts.get(code) || 0) + 1);
    }
  }

  const topErrorCodes = Array.from(codeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([code, count]) => ({ code, count }));

  const sortedDates = batches
    .map((b) => b.receivedAt || '')
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a));

  return {
    totalBatches: batches.length,
    byPlatform,
    bySeverity,
    byVersion,
    topErrorCodes,
    latestReceivedAt: sortedDates[0] || null,
  };
}

export interface DiagnosticQueryFilter {
  platform?: string;
  severity?: string;
  version?: string;
  search?: string;
  limit?: number;
}

export function filterAndSortDiagnosticBatches(
  batches: DiagnosticLogBatchRecord[],
  filter: DiagnosticQueryFilter
): DiagnosticLogBatchRecord[] {
  const platform = (filter.platform || '').trim().toLowerCase();
  const severity = (filter.severity || '').trim().toLowerCase();
  const version = (filter.version || '').trim();
  const search = (filter.search || '').trim().toLowerCase();
  const maxLimit = Math.min(200, Math.max(1, Number(filter.limit) || 50));

  const filtered = batches.filter((b) => {
    if (platform && platform !== 'all' && b.platform !== platform) return false;
    if (severity && severity !== 'all' && b.severity !== severity) return false;
    if (version && version !== 'all' && b.extensionVersion !== version) return false;
    if (search) {
      const hay = `${b.summary} ${b.pageRoute} ${b.errorCodes.join(' ')} ${b.entries.join(' ')}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => (b.receivedAt || '').localeCompare(a.receivedAt || ''));
  return filtered.slice(0, maxLimit);
}
