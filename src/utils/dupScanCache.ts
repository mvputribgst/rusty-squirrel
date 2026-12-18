export const DUP_CACHE_SCHEMA_VERSION = 1;
export const DUP_RGB32_BYTE_LENGTH = 32 * 32 * 3;

export type DupMediaKind = 'photo' | 'video';

export interface DupVisualFrameRecord {
  dHashHex: string;
  aHashHex: string;
  rgb32: Uint8Array;
}

export interface DupScannedFileMeta {
  id: string;
  name: string;
  relativePath: string;
  sizeBytes: number;
  lastModified: number;
  kind: DupMediaKind;
  sha256?: string | null;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  frames?: DupVisualFrameRecord[] | null;
}

export interface DupCachedFileEntry {
  cacheKey: string;
  folderKey: string;
  relativePath: string;
  name: string;
  kind: DupMediaKind;
  sizeBytes: number;
  lastModified: number;
  schemaVersion: number;
  sha256?: string | null;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  frames?: DupVisualFrameRecord[] | null;
  updatedAt: number;
}

export interface DupVisualPairMatch {
  similarityPct: number;
  maxHammingDist: number;
}

export interface DupCachedVisualPair extends DupVisualPairMatch {
  pathA: string;
  pathB: string;
}

export interface DupSerializedGroupFile {
  id: string;
  name: string;
  relativePath: string;
  sizeBytes: number;
  lastModified: number;
  kind: DupMediaKind;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  sha256?: string | null;
}

export interface DupSerializedExactGroup {
  sha256: string;
  sizeBytes: number;
  keepFileId: string;
  files: DupSerializedGroupFile[];
}

export interface DupSerializedResolutionGroup {
  keepFileId: string;
  hasDifferentResolutions: boolean;
  highestRes: string;
  matchSimilarityPct: number;
  maxHammingDist: number;
  files: DupSerializedGroupFile[];
}

export interface DupFolderCacheSnapshot {
  folderKey: string;
  folderName: string;
  schemaVersion: number;
  scannedAt: string;
  totalFilesScanned: number;
  cachedHitCount: number;
  freshlyProcessedCount: number;
  prunedCount: number;
  visualCandidatePaths: string[];
  visualPairs: DupCachedVisualPair[];
  exactGroups: DupSerializedExactGroup[];
  resolutionGroups: DupSerializedResolutionGroup[];
}

/**
 * Builds a stable IndexedDB namespace key for a scanned folder so separate folders
 * never share cached file entries or scan baselines.
 */
export function computeDupFolderScopeKey(
  folderName: string,
  isMainSyncedFolder: boolean
): string {
  const normalized = String(folderName || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!normalized) return '';
  return `${isMainSyncedFolder ? 'main' : 'folder'}::${normalized}`;
}

/**
 * Builds a canonical order-independent pair key for two relative file paths.
 */
export function buildCanonicalPathPairKey(pathA: string, pathB: string): string {
  return pathA <= pathB ? `${pathA}\u0000${pathB}` : `${pathB}\u0000${pathA}`;
}

function isValidHex64(val: unknown): val is string {
  return typeof val === 'string' && /^[0-9a-f]{16}$/i.test(val);
}

/**
 * Validates that a cached visual frame list has intact dHash, aHash, and 32x32 RGB samples.
 */
export function hasValidCachedVisualFrames(
  entry: Partial<DupCachedFileEntry> | null | undefined,
  kind: DupMediaKind
): boolean {
  if (!entry) return false;
  if (!Number.isFinite(entry.width) || (entry.width || 0) <= 0) return false;
  if (!Number.isFinite(entry.height) || (entry.height || 0) <= 0) return false;
  if (kind === 'video' && (!Number.isFinite(entry.durationSec) || (entry.durationSec || 0) <= 0)) {
    return false;
  }
  const expectedFrames = kind === 'video' ? 3 : 1;
  if (!Array.isArray(entry.frames) || entry.frames.length !== expectedFrames) return false;
  return entry.frames.every(
    (fr) =>
      Boolean(fr) &&
      isValidHex64(fr.dHashHex) &&
      isValidHex64(fr.aHashHex) &&
      fr.rgb32 instanceof Uint8Array &&
      fr.rgb32.byteLength === DUP_RGB32_BYTE_LENGTH
  );
}

/**
 * Returns true iff the cached metadata matches the live file on disk (same path, kind,
 * exact byte size, exact lastModified timestamp, and current cache schema version).
 */
export function isDupCacheMetadataFresh(
  entry: Partial<DupCachedFileEntry> | null | undefined,
  fileMeta: Pick<DupScannedFileMeta, 'relativePath' | 'sizeBytes' | 'lastModified' | 'kind'>,
  schemaVersion: number = DUP_CACHE_SCHEMA_VERSION
): boolean {
  if (!entry) return false;
  if (entry.schemaVersion !== schemaVersion) return false;
  if (entry.relativePath !== fileMeta.relativePath) return false;
  if (entry.kind !== fileMeta.kind) return false;
  if (!Number.isFinite(fileMeta.sizeBytes) || fileMeta.sizeBytes <= 0) return false;
  if (entry.sizeBytes !== fileMeta.sizeBytes) return false;
  if (entry.lastModified !== fileMeta.lastModified) return false;
  return true;
}

/**
 * Returns true iff a cached SHA-256 digest can be safely reused for a file
 * (final byte-for-byte verification still runs on live file handles for matching groups).
 */
export function canReuseCachedSha256(
  entry: Partial<DupCachedFileEntry> | null | undefined,
  fileMeta: Pick<DupScannedFileMeta, 'relativePath' | 'sizeBytes' | 'lastModified' | 'kind'>,
  schemaVersion: number = DUP_CACHE_SCHEMA_VERSION
): boolean {
  if (!isDupCacheMetadataFresh(entry, fileMeta, schemaVersion)) return false;
  return typeof entry?.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(entry.sha256);
}

/**
 * Returns true iff a cached visual signature (dHash + aHash + 32x32 RGB + dimensions/duration)
 * can be safely reused without re-decoding the image or video.
 */
export function canReuseCachedVisual(
  entry: Partial<DupCachedFileEntry> | null | undefined,
  fileMeta: Pick<DupScannedFileMeta, 'relativePath' | 'sizeBytes' | 'lastModified' | 'kind'>,
  schemaVersion: number = DUP_CACHE_SCHEMA_VERSION
): boolean {
  if (!isDupCacheMetadataFresh(entry, fileMeta, schemaVersion)) return false;
  return hasValidCachedVisualFrames(entry, fileMeta.kind);
}

export interface DupCachePartitionResult<T extends DupScannedFileMeta> {
  unchangedPaths: Set<string>;
  changedOrNewPaths: Set<string>;
  removedPaths: string[];
  shaHitCount: number;
  visualHitCount: number;
  visualMissFiles: T[];
}

/**
 * Hydrates reusable SHA-256 and visual fingerprints from cache into live scanned files
 * (when not forcing a full rescan) and identifies changed/new files plus deleted paths to prune.
 */
export function hydrateFilesFromDupCache<T extends DupScannedFileMeta>(
  currentFiles: T[],
  cachedByPath: Map<string, DupCachedFileEntry>,
  forceFullRescan: boolean = false,
  schemaVersion: number = DUP_CACHE_SCHEMA_VERSION
): DupCachePartitionResult<T> {
  const unchangedPaths = new Set<string>();
  const changedOrNewPaths = new Set<string>();
  const currentPathSet = new Set<string>();
  const visualMissFiles: T[] = [];
  let shaHitCount = 0;
  let visualHitCount = 0;

  for (const file of currentFiles) {
    currentPathSet.add(file.relativePath);
    const cached = forceFullRescan ? undefined : cachedByPath.get(file.relativePath);
    if (cached && isDupCacheMetadataFresh(cached, file, schemaVersion)) {
      unchangedPaths.add(file.relativePath);
      if (canReuseCachedSha256(cached, file, schemaVersion)) {
        file.sha256 = cached.sha256 || null;
        shaHitCount++;
      }
      if (canReuseCachedVisual(cached, file, schemaVersion)) {
        file.width = cached.width ?? null;
        file.height = cached.height ?? null;
        file.durationSec = cached.durationSec ?? null;
        file.frames = cached.frames ?? null;
        visualHitCount++;
      } else {
        visualMissFiles.push(file);
      }
    } else {
      changedOrNewPaths.add(file.relativePath);
      visualMissFiles.push(file);
    }
  }

  const removedPaths: string[] = [];
  for (const cachedPath of cachedByPath.keys()) {
    if (!currentPathSet.has(cachedPath)) {
      removedPaths.push(cachedPath);
    }
  }

  return {
    unchangedPaths,
    changedOrNewPaths,
    removedPaths,
    shaHitCount,
    visualHitCount,
    visualMissFiles,
  };
}

export interface IncrementalVisualCompareResult {
  pairStatsByIdKey: Map<string, DupVisualPairMatch>;
  matchedPairs: DupCachedVisualPair[];
  comparisonsRun: number;
  reusedPairCount: number;
  usedIncrementalMode: boolean;
}

/**
 * Computes visual duplicate pair matches incrementally in O(K * N) while guaranteeing
 * mathematical equivalence with a full O(N^2) scan:
 * - Any file that is new, modified, or was NOT in the previous scan's visual candidate set
 *   (e.g., an exact-duplicate copy promoted after its original was deleted) is marked dirty
 *   and compared against ALL current visual candidates.
 * - Pairs where BOTH files were unchanged AND participated in the previous scan's visual
 *   comparison reuse the previous scan's verified match list directly.
 */
export function computeIncrementalVisualPairMatches<T extends DupScannedFileMeta>(
  visualCands: T[],
  changedOrNewPaths: Set<string>,
  priorSnapshot: Pick<
    DupFolderCacheSnapshot,
    'schemaVersion' | 'visualCandidatePaths' | 'visualPairs'
  > | null | undefined,
  verifyPair: (a: T, b: T) => DupVisualPairMatch | null,
  forceFullRescan: boolean = false,
  schemaVersion: number = DUP_CACHE_SCHEMA_VERSION
): IncrementalVisualCompareResult {
  const byPath = new Map<string, T>();
  for (const cand of visualCands) {
    byPath.set(cand.relativePath, cand);
  }

  const hasValidBaseline =
    !forceFullRescan &&
    Boolean(priorSnapshot) &&
    priorSnapshot!.schemaVersion === schemaVersion &&
    Array.isArray(priorSnapshot!.visualCandidatePaths) &&
    Array.isArray(priorSnapshot!.visualPairs);

  const priorCandidateSet = hasValidBaseline
    ? new Set(priorSnapshot!.visualCandidatePaths)
    : null;

  const dirtyPaths = new Set<string>();
  if (hasValidBaseline && priorCandidateSet) {
    for (const cand of visualCands) {
      if (
        changedOrNewPaths.has(cand.relativePath) ||
        !priorCandidateSet.has(cand.relativePath)
      ) {
        dirtyPaths.add(cand.relativePath);
      }
    }
  } else {
    for (const cand of visualCands) {
      dirtyPaths.add(cand.relativePath);
    }
  }

  const pairStatsByIdKey = new Map<string, DupVisualPairMatch>();
  const matchedPairByCanon = new Map<string, DupCachedVisualPair>();
  let reusedPairCount = 0;
  let comparisonsRun = 0;

  // Step 1: Carry forward still-valid verified pairs where both files are unchanged & still present
  if (hasValidBaseline && priorSnapshot) {
    for (const pair of priorSnapshot.visualPairs) {
      if (!pair?.pathA || !pair?.pathB || pair.pathA === pair.pathB) continue;
      if (dirtyPaths.has(pair.pathA) || dirtyPaths.has(pair.pathB)) continue;
      const a = byPath.get(pair.pathA);
      const b = byPath.get(pair.pathB);
      if (!a || !b) continue;
      if (a.sha256 && b.sha256 && a.sha256 === b.sha256 && a.sizeBytes === b.sizeBytes) continue;
      const canon = buildCanonicalPathPairKey(pair.pathA, pair.pathB);
      if (matchedPairByCanon.has(canon)) continue;
      const stats: DupVisualPairMatch = {
        similarityPct: pair.similarityPct,
        maxHammingDist: pair.maxHammingDist,
      };
      matchedPairByCanon.set(canon, {
        pathA: pair.pathA <= pair.pathB ? pair.pathA : pair.pathB,
        pathB: pair.pathA <= pair.pathB ? pair.pathB : pair.pathA,
        ...stats,
      });
      pairStatsByIdKey.set(`${a.id}::${b.id}`, stats);
      reusedPairCount++;
    }
  }

  // Step 2: Compare every dirty file against all visual candidates (or full N*(N-1)/2 on full scan)
  const visitedPairs = new Set<string>();
  if (!hasValidBaseline) {
    for (let i = 0; i < visualCands.length; i++) {
      const a = visualCands[i];
      for (let j = i + 1; j < visualCands.length; j++) {
        const b = visualCands[j];
        if (a.sha256 && b.sha256 && a.sha256 === b.sha256 && a.sizeBytes === b.sizeBytes) continue;
        comparisonsRun++;
        const m = verifyPair(a, b);
        if (m) {
          const canon = buildCanonicalPathPairKey(a.relativePath, b.relativePath);
          matchedPairByCanon.set(canon, {
            pathA: a.relativePath <= b.relativePath ? a.relativePath : b.relativePath,
            pathB: a.relativePath <= b.relativePath ? b.relativePath : a.relativePath,
            ...m,
          });
          pairStatsByIdKey.set(`${a.id}::${b.id}`, m);
        }
      }
    }
  } else if (dirtyPaths.size > 0) {
    for (let i = 0; i < visualCands.length; i++) {
      const a = visualCands[i];
      if (!dirtyPaths.has(a.relativePath)) continue;
      for (let j = 0; j < visualCands.length; j++) {
        if (i === j) continue;
        const b = visualCands[j];
        const canon = buildCanonicalPathPairKey(a.relativePath, b.relativePath);
        if (visitedPairs.has(canon)) continue;
        visitedPairs.add(canon);
        if (a.sha256 && b.sha256 && a.sha256 === b.sha256 && a.sizeBytes === b.sizeBytes) continue;
        comparisonsRun++;
        const m = verifyPair(a, b);
        if (m) {
          matchedPairByCanon.set(canon, {
            pathA: a.relativePath <= b.relativePath ? a.relativePath : b.relativePath,
            pathB: a.relativePath <= b.relativePath ? b.relativePath : a.relativePath,
            ...m,
          });
          pairStatsByIdKey.set(`${a.id}::${b.id}`, m);
        }
      }
    }
  }

  return {
    pairStatsByIdKey,
    matchedPairs: Array.from(matchedPairByCanon.values()),
    comparisonsRun,
    reusedPairCount,
    usedIncrementalMode: hasValidBaseline,
  };
}

/**
 * Updates a saved folder scan snapshot immediately after the user deletes duplicate files,
 * removing deleted paths from visual candidate lists, visual pairs, and both group lists.
 */
export function pruneDeletedPathsFromFolderSnapshot(
  snapshot: DupFolderCacheSnapshot,
  deletedPaths: Iterable<string>
): DupFolderCacheSnapshot {
  const deletedSet = new Set<string>();
  for (const p of deletedPaths) {
    const trimmed = String(p || '').trim();
    if (trimmed) deletedSet.add(trimmed);
  }
  if (deletedSet.size === 0) return snapshot;

  const pruneGroupFiles = <T extends { keepFileId: string; files: DupSerializedGroupFile[] }>(
    groups: T[]
  ): T[] => {
    const next: T[] = [];
    for (const grp of groups || []) {
      const rem = (grp.files || []).filter((f) => !deletedSet.has(f.relativePath));
      if (rem.length < 2) continue;
      const keepFileId = rem.some((f) => f.id === grp.keepFileId) ? grp.keepFileId : rem[0].id;
      next.push({ ...grp, keepFileId, files: rem });
    }
    return next;
  };

  return {
    ...snapshot,
    totalFilesScanned: Math.max(0, (snapshot.totalFilesScanned || 0) - deletedSet.size),
    visualCandidatePaths: (snapshot.visualCandidatePaths || []).filter((p) => !deletedSet.has(p)),
    visualPairs: (snapshot.visualPairs || []).filter(
      (pair) => !deletedSet.has(pair.pathA) && !deletedSet.has(pair.pathB)
    ),
    exactGroups: pruneGroupFiles(snapshot.exactGroups || []),
    resolutionGroups: pruneGroupFiles(snapshot.resolutionGroups || []),
  };
}
