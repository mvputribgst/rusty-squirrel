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

export interface DupDismissedVisualPair {
  pairKey: string;
  folderKey: string;
  canonPair: string;
  pathA: string;
  pathB: string;
  nameA: string;
  nameB: string;
  createdAt: number;
}

/**
 * Builds canonical false-positive exclusion records for every unordered pair in a visual group.
 */
export function buildDismissedPairsForGroup(
  folderKey: string,
  files: ReadonlyArray<Pick<DupScannedFileMeta, 'relativePath' | 'name'>>,
  createdAt: number = Date.now()
): DupDismissedVisualPair[] {
  if (!folderKey || !Array.isArray(files) || files.length < 2) return [];
  const seen = new Set<string>();
  const out: DupDismissedVisualPair[] = [];
  for (let i = 0; i < files.length; i++) {
    for (let j = i + 1; j < files.length; j++) {
      const a = files[i];
      const b = files[j];
      if (!a?.relativePath || !b?.relativePath || a.relativePath === b.relativePath) continue;
      const first = a.relativePath <= b.relativePath ? a : b;
      const second = a.relativePath <= b.relativePath ? b : a;
      const canonPair = buildCanonicalPathPairKey(first.relativePath, second.relativePath);
      if (seen.has(canonPair)) continue;
      seen.add(canonPair);
      out.push({
        pairKey: `${folderKey}::${canonPair}`,
        folderKey,
        canonPair,
        pathA: first.relativePath,
        pathB: second.relativePath,
        nameA: first.name || first.relativePath.split('/').pop() || first.relativePath,
        nameB: second.name || second.relativePath.split('/').pop() || second.relativePath,
        createdAt,
      });
    }
  }
  return out;
}

/**
 * Builds canonical false-positive exclusion records isolating a single file from every other
 * member of a 3+-file visual group so remaining true duplicates stay grouped together.
 */
export function buildDismissedPairsForFileInGroup(
  folderKey: string,
  targetFile: Pick<DupScannedFileMeta, 'relativePath' | 'name'>,
  groupFiles: ReadonlyArray<Pick<DupScannedFileMeta, 'relativePath' | 'name'>>,
  createdAt: number = Date.now()
): DupDismissedVisualPair[] {
  if (!folderKey || !targetFile?.relativePath || !Array.isArray(groupFiles) || groupFiles.length < 2) {
    return [];
  }
  const seen = new Set<string>();
  const out: DupDismissedVisualPair[] = [];
  for (const other of groupFiles) {
    if (!other?.relativePath || other.relativePath === targetFile.relativePath) continue;
    const first = targetFile.relativePath <= other.relativePath ? targetFile : other;
    const second = targetFile.relativePath <= other.relativePath ? other : targetFile;
    const canonPair = buildCanonicalPathPairKey(first.relativePath, second.relativePath);
    if (seen.has(canonPair)) continue;
    seen.add(canonPair);
    out.push({
      pairKey: `${folderKey}::${canonPair}`,
      folderKey,
      canonPair,
      pathA: first.relativePath,
      pathB: second.relativePath,
      nameA: first.name || first.relativePath.split('/').pop() || first.relativePath,
      nameB: second.name || second.relativePath.split('/').pop() || second.relativePath,
      createdAt,
    });
  }
  return out;
}

/**
 * Filters raw algorithmic visual matches by removing any pair the user flagged as a false positive.
 */
export function filterVisualPairsByDismissed(
  visualPairs: ReadonlyArray<DupCachedVisualPair>,
  dismissedCanonPairKeys: ReadonlySet<string>
): DupCachedVisualPair[] {
  if (!Array.isArray(visualPairs) || visualPairs.length === 0) return [];
  if (!dismissedCanonPairKeys || dismissedCanonPairKeys.size === 0) return [...visualPairs];
  return visualPairs.filter((pair) => {
    if (!pair?.pathA || !pair?.pathB || pair.pathA === pair.pathB) return false;
    return !dismissedCanonPairKeys.has(buildCanonicalPathPairKey(pair.pathA, pair.pathB));
  });
}

/**
 * Rebuilds different-resolution visual duplicate groups from raw visual pair matches after
 * applying user-flagged false-positive exclusions. Used on scans, snapshot restores, flag clicks,
 * and Undo/Restore actions so UI state stays 100% consistent without re-scanning.
 */
export function rebuildResolutionGroupsFromVisualPairs<
  T extends Pick<
    DupScannedFileMeta,
    'id' | 'name' | 'relativePath' | 'sizeBytes' | 'lastModified' | 'kind' | 'width' | 'height' | 'durationSec' | 'sha256'
  >
>(
  filesByPath: ReadonlyMap<string, T>,
  rawVisualPairs: ReadonlyArray<DupCachedVisualPair>,
  dismissedCanonPairKeys: ReadonlySet<string>
): Array<{
  keepFileId: string;
  hasDifferentResolutions: boolean;
  highestRes: string;
  matchSimilarityPct: number;
  maxHammingDist: number;
  files: T[];
}> {
  const activePairs = filterVisualPairsByDismissed(rawVisualPairs, dismissedCanonPairKeys);
  if (activePairs.length === 0) return [];

  const parent = new Map<string, string>();
  const ensure = (pathStr: string) => {
    if (!parent.has(pathStr)) parent.set(pathStr, pathStr);
  };
  const findRoot = (pathStr: string): string => {
    let curr = pathStr;
    while (parent.get(curr) !== curr) {
      curr = parent.get(curr)!;
    }
    let walk = pathStr;
    while (parent.get(walk) !== curr) {
      const next = parent.get(walk)!;
      parent.set(walk, curr);
      walk = next;
    }
    return curr;
  };

  const pairStatsByCanon = new Map<string, DupVisualPairMatch>();
  const participatingPaths = new Set<string>();
  for (const pair of activePairs) {
    const a = filesByPath.get(pair.pathA);
    const b = filesByPath.get(pair.pathB);
    if (!a || !b) continue;
    if (a.sha256 && b.sha256 && a.sha256 === b.sha256 && a.sizeBytes === b.sizeBytes) continue;
    ensure(pair.pathA);
    ensure(pair.pathB);
    participatingPaths.add(pair.pathA);
    participatingPaths.add(pair.pathB);
    const ra = findRoot(pair.pathA);
    const rb = findRoot(pair.pathB);
    if (ra !== rb) parent.set(rb, ra);
    pairStatsByCanon.set(buildCanonicalPathPairKey(pair.pathA, pair.pathB), {
      similarityPct: pair.similarityPct,
      maxHammingDist: pair.maxHammingDist,
    });
  }

  const clusters = new Map<string, T[]>();
  for (const pathStr of participatingPaths) {
    const file = filesByPath.get(pathStr);
    if (!file) continue;
    const root = findRoot(pathStr);
    const list = clusters.get(root) || [];
    list.push(file);
    clusters.set(root, list);
  }

  const groups: Array<{
    keepFileId: string;
    hasDifferentResolutions: boolean;
    highestRes: string;
    matchSimilarityPct: number;
    maxHammingDist: number;
    files: T[];
  }> = [];

  for (const list of clusters.values()) {
    if (list.length < 2) continue;
    const ordered = [...list].sort(
      (a, b) =>
        (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0) ||
        (b.sizeBytes || 0) - (a.sizeBytes || 0) ||
        a.relativePath.localeCompare(b.relativePath)
    );
    let simSum = 0;
    let cnt = 0;
    let worstH = 0;
    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const st = pairStatsByCanon.get(
          buildCanonicalPathPairKey(ordered[i].relativePath, ordered[j].relativePath)
        );
        if (st) {
          simSum += st.similarityPct;
          cnt++;
          worstH = Math.max(worstH, st.maxHammingDist);
        }
      }
    }
    const resSet = new Set(ordered.map((f) => `${f.width || 0}x${f.height || 0}`));
    const top = ordered[0];
    groups.push({
      keepFileId: top.id,
      hasDifferentResolutions: resSet.size > 1,
      highestRes: top.width && top.height ? `${top.width}×${top.height}` : '—',
      matchSimilarityPct: cnt > 0 ? Number((simSum / cnt).toFixed(1)) : 99.0,
      maxHammingDist: worstH,
      files: ordered,
    });
  }

  return groups;
}

/**
 * Prunes dismissed false-positive pairs that reference any deleted file path.
 */
export function pruneDismissedPairsForDeletedPaths(
  dismissedPairs: ReadonlyArray<DupDismissedVisualPair>,
  deletedPaths: Iterable<string>
): { remaining: DupDismissedVisualPair[]; removedPairKeys: string[] } {
  const deletedSet = new Set<string>();
  for (const p of deletedPaths) {
    const trimmed = String(p || '').trim();
    if (trimmed) deletedSet.add(trimmed);
  }
  if (deletedSet.size === 0) {
    return { remaining: [...dismissedPairs], removedPairKeys: [] };
  }
  const remaining: DupDismissedVisualPair[] = [];
  const removedPairKeys: string[] = [];
  for (const rec of dismissedPairs || []) {
    if (deletedSet.has(rec.pathA) || deletedSet.has(rec.pathB)) {
      removedPairKeys.push(rec.pairKey);
    } else {
      remaining.push(rec);
    }
  }
  return { remaining, removedPairKeys };
}

export interface DupDisplayGroupLike {
  sha256?: string;
  keepFileId: string;
  files: ReadonlyArray<{
    id: string;
    name?: string;
    relativePath?: string;
    sizeBytes?: number;
  }>;
}

/**
 * Computes the exact filtered, sorted, and paginated slice of duplicate groups currently visible
 * on screen. Both list rendering and bulk "Select" actions MUST use this exact slice so bulk
 * selection never silently selects off-page or filtered-out files.
 */
export function selectVisibleDupGroupsForDisplay<T extends DupDisplayGroupLike>(
  groups: ReadonlyArray<T>,
  opts: {
    filterQuery?: string;
    sortBy?: 'savings' | 'copies' | 'name' | string;
    visibleLimit?: number;
    pageSize?: number;
  } = {}
): {
  filteredGroups: T[];
  visibleGroups: T[];
  visibleRedundantCount: number;
  isSubset: boolean;
} {
  const all: readonly T[] = Array.isArray(groups) ? groups : [];
  const query = String(opts.filterQuery || '').trim().toLowerCase();
  const filteredGroups = query
    ? all.filter((grp) => {
        if (grp.sha256 && grp.sha256.toLowerCase().includes(query)) return true;
        return grp.files.some(
          (f) =>
            String(f.name || '').toLowerCase().includes(query) ||
            String(f.relativePath || '').toLowerCase().includes(query)
        );
      })
    : [...all];

  const getReclaim = (grp: T) =>
    grp.files.reduce((sum, f) => (f.id === grp.keepFileId ? sum : sum + (f.sizeBytes || 0)), 0);

  const sortBy = opts.sortBy || 'savings';
  if (sortBy === 'copies') {
    filteredGroups.sort((a, b) => b.files.length - a.files.length || getReclaim(b) - getReclaim(a));
  } else if (sortBy === 'name') {
    filteredGroups.sort((a, b) => String(a.files[0]?.name || '').localeCompare(String(b.files[0]?.name || '')));
  } else {
    filteredGroups.sort((a, b) => getReclaim(b) - getReclaim(a) || b.files.length - a.files.length);
  }

  const pageSize = Math.max(1, opts.pageSize || 30);
  const limit = Math.max(pageSize, opts.visibleLimit || pageSize);
  const visibleGroups = filteredGroups.slice(0, limit);
  const visibleRedundantCount = visibleGroups.reduce(
    (sum, grp) => sum + Math.max(0, (grp.files?.length || 0) - 1),
    0
  );

  return {
    filteredGroups,
    visibleGroups,
    visibleRedundantCount,
    isSubset: visibleGroups.length < all.length,
  };
}

/**
 * Collects redundant file IDs strictly from the currently visible duplicate groups (excluding each
 * group's kept file). Guarantees paginated or filtered-out groups are never touched.
 */
export function collectVisibleRedundantFileIds<T extends DupDisplayGroupLike>(
  visibleGroups: ReadonlyArray<T>
): { toSelect: string[]; toKeep: string[] } {
  const toSelect: string[] = [];
  const toKeep: string[] = [];
  for (const grp of visibleGroups || []) {
    const keepId = grp.keepFileId || grp.files?.[0]?.id;
    for (const f of grp.files || []) {
      if (f.id === keepId) toKeep.push(f.id);
      else toSelect.push(f.id);
    }
  }
  return { toSelect, toKeep };
}
