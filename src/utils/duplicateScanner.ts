/**
 * Rusty Squirrel — Verified Local Duplicate Detector
 *
 * Guarantees strict multi-stage verification before reporting any duplicate:
 * 1. Exact Duplicates (Byte-for-Byte):
 *    - Stage 1: Exact file size pre-filter (candidate grouping only)
 *    - Stage 2: Full-file SHA-256 cryptographic digest (Web Crypto API)
 *    - Stage 3: Direct byte-for-byte Uint8Array verification against the anchor file
 *    -> Never declares a duplicate by filename or file size alone.
 *
 * 2. Resolution-Variant Duplicates (Listed Separately):
 *    - Only runs on distinct-content representatives (excludes already-exact copies)
 *    - Images: Aspect-ratio gate (<= 4%) -> 64-bit dHash & aHash Hamming distance
 *      -> Normalized 32x32 RGB pixel similarity (>= 94%) & Pearson color correlation (>= 0.96)
 *    - Videos: Duration gate (<= 0.35s) + Aspect-ratio gate (<= 4%) -> 3-frame
 *      (15%, 50%, 85%) dHash + 32x32 RGB pixel verification across all sampled frames
 *    -> Automatically ranks highest pixel resolution first so lower-res copies can be cleaned safely.
 */

export type ScannedMediaKind = 'photo' | 'video';

export interface FrameVisualSignature {
  dHashHex: string; // 16-char hex representing 64-bit difference hash
  aHashHex: string; // 16-char hex representing 64-bit average hash
  rgb32: Uint8Array; // 32 * 32 * 3 = 3072 RGB channel bytes
}

export interface ScannedMediaFile {
  id: string;
  name: string;
  relativePath: string;
  sizeBytes: number;
  lastModified: number;
  kind: ScannedMediaKind;
  mimeType: string;
  width?: number;
  height?: number;
  durationSec?: number;
  sha256?: string;
  previewUrl?: string;
  frames?: FrameVisualSignature[];
  /** Present when scanned via File System Access API (readwrite) for real deletion */
  parentDirHandle?: FileSystemDirectoryHandle;
  fileHandle?: FileSystemFileHandle;
  /** Used in read-only or in-memory simulation mode */
  rawBytes?: Uint8Array;
  fileObj?: File;
}

export interface ExactDuplicateGroup {
  id: string;
  sha256: string;
  sizeBytes: number;
  kind: ScannedMediaKind;
  byteVerified: true;
  keepFileId: string;
  files: ScannedMediaFile[];
  reclaimableBytes: number;
}

export interface ResolutionDuplicateGroup {
  id: string;
  kind: ScannedMediaKind;
  matchSimilarityPct: number;
  maxHammingDist: number;
  minCorrelation: number;
  hasDifferentResolutions: boolean;
  highestResolutionLabel: string;
  keepFileId: string;
  files: ScannedMediaFile[];
  reclaimableBytes: number;
}

export interface DuplicateScanSummary {
  folderName: string;
  totalFilesScanned: number;
  totalPhotos: number;
  totalVideos: number;
  exactGroups: ExactDuplicateGroup[];
  resolutionGroups: ResolutionDuplicateGroup[];
  exactDuplicateFilesCount: number;
  resolutionDuplicateFilesCount: number;
  exactReclaimableBytes: number;
  resolutionReclaimableBytes: number;
  canDeleteDirectly: boolean;
  isSimulation: boolean;
  durationMs: number;
  skippedUnreadableCount: number;
}

export interface ScanProgressInfo {
  phase: 'listing' | 'hashing' | 'verifying_bytes' | 'visual_fingerprinting' | 'matching' | 'done';
  processed: number;
  total: number;
  currentPath?: string;
}

const PHOTO_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'bmp']);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'm4v', 'webm', 'mkv']);

export function classifyMediaKind(filename: string, mimeType = ''): ScannedMediaKind | null {
  const ext = String(filename || '')
    .split('.')
    .pop()
    ?.toLowerCase();
  if (ext && PHOTO_EXTS.has(ext)) return 'photo';
  if (ext && VIDEO_EXTS.has(ext)) return 'video';
  if (mimeType.startsWith('image/')) return 'photo';
  if (mimeType.startsWith('video/')) return 'video';
  return null;
}

/**
 * Direct byte-for-byte equality verification.
 * Always checks exact length and every single byte.
 */
export function areByteArraysIdentical(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Computes 64-bit Difference Hash (dHash) from 9x8 grayscale luma values (length 72).
 * Each row compares pixel[x] > pixel[x+1] producing 8 bits * 8 rows = 64 bits.
 */
export function computeDHashHexFromGray9x8(gray9x8: Uint8Array): string {
  if (gray9x8.length < 72) {
    throw new Error('Expected 72 grayscale pixels (9x8) for dHash');
  }
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    const rowOffset = y * 9;
    for (let x = 0; x < 8; x++) {
      bits <<= 1n;
      if (gray9x8[rowOffset + x] > gray9x8[rowOffset + x + 1]) {
        bits |= 1n;
      }
    }
  }
  return bits.toString(16).padStart(16, '0');
}

/**
 * Computes 64-bit Average Hash (aHash) from 8x8 grayscale luma values (length 64).
 */
export function computeAHashHexFromGray8x8(gray8x8: Uint8Array): string {
  if (gray8x8.length < 64) {
    throw new Error('Expected 64 grayscale pixels (8x8) for aHash');
  }
  let sum = 0;
  for (let i = 0; i < 64; i++) sum += gray8x8[i];
  const avg = sum / 64;

  let bits = 0n;
  for (let i = 0; i < 64; i++) {
    bits <<= 1n;
    if (gray8x8[i] >= avg) {
      bits |= 1n;
    }
  }
  return bits.toString(16).padStart(16, '0');
}

/**
 * Computes Hamming distance (0..64) between two 16-character hex 64-bit hashes.
 */
export function hammingDistanceHex64(hexA: string, hexB: string): number {
  if (!hexA || !hexB || hexA.length !== 16 || hexB.length !== 16) return 64;
  let xor = BigInt('0x' + hexA) ^ BigInt('0x' + hexB);
  let dist = 0;
  while (xor > 0n) {
    xor &= xor - 1n;
    dist++;
  }
  return dist;
}

/**
 * Computes pixel-level normalized RGB similarity (0..1) and Pearson color correlation (-1..1)
 * between two 32x32 RGB grids (length 3072).
 */
export function compareRgb32Buffers(
  rgbA: Uint8Array,
  rgbB: Uint8Array
): { similarity: number; correlation: number; meanAbsDiff: number } {
  const len = Math.min(rgbA.length, rgbB.length);
  if (len === 0 || rgbA.length !== rgbB.length) {
    return { similarity: 0, correlation: 0, meanAbsDiff: 255 };
  }

  let absDiffSum = 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < len; i++) {
    const a = rgbA[i];
    const b = rgbB[i];
    absDiffSum += Math.abs(a - b);
    sumA += a;
    sumB += b;
  }

  const meanA = sumA / len;
  const meanB = sumB / len;
  let num = 0;
  let denA = 0;
  let denB = 0;

  for (let i = 0; i < len; i++) {
    const da = rgbA[i] - meanA;
    const db = rgbB[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }

  const meanAbsDiff = absDiffSum / len;
  const similarity = Math.max(0, 1 - meanAbsDiff / 255);

  let correlation = 0;
  if (denA < 1e-6 && denB < 1e-6) {
    // Both solid uniform color images — rely strictly on exact color closeness
    correlation = meanAbsDiff <= 4 ? 1 : 0;
  } else if (denA > 0 && denB > 0) {
    correlation = num / Math.sqrt(denA * denB);
  }

  return { similarity, correlation, meanAbsDiff };
}

/**
 * Downsamples RGBA ImageData pixels (e.g. 32x32) into RGB32 + Gray9x8 + Gray8x8
 * using area-box averaging (pure JS, deterministic in both browser and Node tests).
 */
export function buildFrameVisualSignatureFromRgba(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number
): FrameVisualSignature {
  const rgb32 = new Uint8Array(32 * 32 * 3);
  for (let ty = 0; ty < 32; ty++) {
    const y0 = Math.floor((ty * height) / 32);
    const y1 = Math.max(y0 + 1, Math.floor(((ty + 1) * height) / 32));
    for (let tx = 0; tx < 32; tx++) {
      const x0 = Math.floor((tx * width) / 32);
      const x1 = Math.max(x0 + 1, Math.floor(((tx + 1) * width) / 32));
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = (y * width + x) * 4;
          r += rgba[idx];
          g += rgba[idx + 1];
          b += rgba[idx + 2];
          count++;
        }
      }
      const outIdx = (ty * 32 + tx) * 3;
      rgb32[outIdx] = Math.round(r / count);
      rgb32[outIdx + 1] = Math.round(g / count);
      rgb32[outIdx + 2] = Math.round(b / count);
    }
  }

  const sampleGray = (targetW: number, targetH: number): Uint8Array => {
    const out = new Uint8Array(targetW * targetH);
    for (let ty = 0; ty < targetH; ty++) {
      const y0 = Math.floor((ty * 32) / targetH);
      const y1 = Math.max(y0 + 1, Math.floor(((ty + 1) * 32) / targetH));
      for (let tx = 0; tx < targetW; tx++) {
        const x0 = Math.floor((tx * 32) / targetW);
        const x1 = Math.max(x0 + 1, Math.floor(((tx + 1) * 32) / targetW));
        let luma = 0;
        let count = 0;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const idx = (y * 32 + x) * 3;
            luma += 0.299 * rgb32[idx] + 0.587 * rgb32[idx + 1] + 0.114 * rgb32[idx + 2];
            count++;
          }
        }
        out[ty * targetW + tx] = Math.round(luma / count);
      }
    }
    return out;
  };

  const gray9x8 = sampleGray(9, 8);
  const gray8x8 = sampleGray(8, 8);

  return {
    dHashHex: computeDHashHexFromGray9x8(gray9x8),
    aHashHex: computeAHashHexFromGray8x8(gray8x8),
    rgb32,
  };
}

export interface VisualVerificationResult {
  matched: boolean;
  similarityPct: number;
  maxHammingDist: number;
  minCorrelation: number;
}

/**
 * Strict multi-stage visual verification between two media items.
 * Requires:
 *  - Same media kind (photo vs photo, or video vs video)
 *  - Aspect ratio within 4% tolerance (allows Instagram rounding e.g. 1080x1350 vs 640x800)
 *  - For videos: duration within 0.35s tolerance
 *  - Every sampled frame passes dHash <= 6, aHash <= 8, RGB similarity >= 94%, Pearson correlation >= 0.96
 */
export function verifyVisualDuplicatePair(
  a: Pick<ScannedMediaFile, 'kind' | 'width' | 'height' | 'durationSec' | 'frames'>,
  b: Pick<ScannedMediaFile, 'kind' | 'width' | 'height' | 'durationSec' | 'frames'>
): VisualVerificationResult {
  const fail: VisualVerificationResult = {
    matched: false,
    similarityPct: 0,
    maxHammingDist: 64,
    minCorrelation: 0,
  };

  if (a.kind !== b.kind) return fail;
  if (!a.width || !a.height || !b.width || !b.height) return fail;
  if (!a.frames?.length || !b.frames?.length || a.frames.length !== b.frames.length) return fail;

  const arA = a.width / a.height;
  const arB = b.width / b.height;
  const arDelta = Math.abs(arA - arB) / Math.max(arA, arB);
  if (arDelta > 0.04) return fail;

  if (a.kind === 'video') {
    if (typeof a.durationSec !== 'number' || typeof b.durationSec !== 'number') return fail;
    if (Math.abs(a.durationSec - b.durationSec) > 0.35) return fail;
  }

  let simSum = 0;
  let worstHamming = 0;
  let minCorr = 1;

  for (let i = 0; i < a.frames.length; i++) {
    const fa = a.frames[i];
    const fb = b.frames[i];

    const dDist = hammingDistanceHex64(fa.dHashHex, fb.dHashHex);
    const aDist = hammingDistanceHex64(fa.aHashHex, fb.aHashHex);
    if (dDist > 6 || aDist > 8) return fail;

    const rgb = compareRgb32Buffers(fa.rgb32, fb.rgb32);
    if (rgb.similarity < 0.94 || rgb.correlation < 0.96) {
      return fail;
    }

    simSum += rgb.similarity;
    worstHamming = Math.max(worstHamming, dDist);
    minCorr = Math.min(minCorr, rgb.correlation);
  }

  return {
    matched: true,
    similarityPct: Number(((simSum / a.frames.length) * 100).toFixed(1)),
    maxHammingDist: worstHamming,
    minCorrelation: Number(minCorr.toFixed(4)),
  };
}

/**
 * Picks the cleanest copy to keep among byte-for-byte identical files:
 * prefers files without OS duplicate suffixes like " (1)" / " (2)", then shorter path,
 * then oldest modified timestamp.
 */
export function pickBestExactKeepFile(files: ScannedMediaFile[]): ScannedMediaFile {
  const duplicateSuffixRe = /\s*\(\d+\)(?=\.[^.]+$)|_\d+(?=\.[^.]+$)/;
  return [...files].sort((a, b) => {
    const aDupName = duplicateSuffixRe.test(a.name) ? 1 : 0;
    const bDupName = duplicateSuffixRe.test(b.name) ? 1 : 0;
    if (aDupName !== bDupName) return aDupName - bDupName;
    if (a.relativePath.length !== b.relativePath.length) {
      return a.relativePath.length - b.relativePath.length;
    }
    if (a.lastModified !== b.lastModified) return a.lastModified - b.lastModified;
    return a.relativePath.localeCompare(b.relativePath);
  })[0];
}

/**
 * Ranks files by highest resolution (pixel area), then largest file size, then cleanest name.
 */
export function sortFilesByHighestResolution(files: ScannedMediaFile[]): ScannedMediaFile[] {
  const duplicateSuffixRe = /\s*\(\d+\)(?=\.[^.]+$)/;
  return [...files].sort((a, b) => {
    const areaA = (a.width || 0) * (a.height || 0);
    const areaB = (b.width || 0) * (b.height || 0);
    if (areaB !== areaA) return areaB - areaA;
    if (b.sizeBytes !== a.sizeBytes) return b.sizeBytes - a.sizeBytes;
    const aDupName = duplicateSuffixRe.test(a.name) ? 1 : 0;
    const bDupName = duplicateSuffixRe.test(b.name) ? 1 : 0;
    if (aDupName !== bDupName) return aDupName - bDupName;
    return a.relativePath.localeCompare(b.relativePath);
  });
}

/**
 * Pure 3-stage exact duplicate grouper:
 * 1. Candidate pre-filter by sizeBytes
 * 2. SHA-256 hash verification
 * 3. Direct byte-for-byte comparison against each bucket's anchor bytes
 */
export async function groupVerifiedExactDuplicates(
  files: ScannedMediaFile[],
  readBytes: (file: ScannedMediaFile) => Promise<Uint8Array>,
  onProgress?: (processed: number, total: number, currentPath?: string) => void
): Promise<ExactDuplicateGroup[]> {
  const bySize = new Map<number, ScannedMediaFile[]>();
  for (const file of files) {
    if (file.sizeBytes <= 0) continue;
    const list = bySize.get(file.sizeBytes);
    if (list) list.push(file);
    else bySize.set(file.sizeBytes, [file]);
  }

  const sizeCandidates: ScannedMediaFile[] = [];
  for (const group of bySize.values()) {
    if (group.length >= 2) {
      sizeCandidates.push(...group);
    }
  }

  if (sizeCandidates.length === 0) return [];

  // Stage 2: Full SHA-256 hashing on size-matching candidates
  const byHash = new Map<string, ScannedMediaFile[]>();
  let done = 0;
  for (const file of sizeCandidates) {
    done++;
    onProgress?.(done, sizeCandidates.length, file.relativePath);
    const bytes = await readBytes(file);
    const sha256 = await computeSha256Hex(bytes);
    file.sha256 = sha256;
    const key = `${file.sizeBytes}:${sha256}`;
    const list = byHash.get(key);
    if (list) list.push(file);
    else byHash.set(key, [file]);
  }

  // Stage 3: Direct byte-for-byte verification to eliminate any theoretical hash collision
  const exactGroups: ExactDuplicateGroup[] = [];
  let groupIndex = 0;

  for (const candidates of byHash.values()) {
    if (candidates.length < 2) continue;

    const verifiedBuckets: { anchorBytes: Uint8Array; files: ScannedMediaFile[] }[] = [];
    for (const candidate of candidates) {
      const candBytes = await readBytes(candidate);
      let matchedBucket: { anchorBytes: Uint8Array; files: ScannedMediaFile[] } | null = null;

      for (const bucket of verifiedBuckets) {
        if (areByteArraysIdentical(bucket.anchorBytes, candBytes)) {
          matchedBucket = bucket;
          break;
        }
      }

      if (matchedBucket) {
        matchedBucket.files.push(candidate);
      } else {
        verifiedBuckets.push({ anchorBytes: candBytes, files: [candidate] });
      }
    }

    for (const bucket of verifiedBuckets) {
      if (bucket.files.length < 2) continue;
      groupIndex++;
      const keep = pickBestExactKeepFile(bucket.files);
      const ordered = [
        keep,
        ...bucket.files
          .filter((f) => f.id !== keep.id)
          .sort((a, b) => a.relativePath.localeCompare(b.relativePath)),
      ];
      exactGroups.push({
        id: `exact-${groupIndex}`,
        sha256: keep.sha256 || '',
        sizeBytes: keep.sizeBytes,
        kind: keep.kind,
        byteVerified: true,
        keepFileId: keep.id,
        files: ordered,
        reclaimableBytes: keep.sizeBytes * (ordered.length - 1),
      });
    }
  }

  return exactGroups.sort((a, b) => b.reclaimableBytes - a.reclaimableBytes);
}

/**
 * Pure visual duplicate grouper for resolution-variant / re-encoded duplicates.
 * Strictly operates on files that are NOT byte-for-byte duplicates of each other
 * (caller passes unique files + 1 kept representative per exact group).
 */
export function groupVerifiedResolutionDuplicates(
  representatives: ScannedMediaFile[]
): ResolutionDuplicateGroup[] {
  const candidates = representatives.filter(
    (f) => Boolean(f.width && f.height && f.frames && f.frames.length > 0)
  );
  if (candidates.length < 2) return [];

  // Disjoint-set union to form connected verified visual clusters
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let cur = id;
    while (parent.get(cur) !== cur) {
      cur = parent.get(cur)!;
    }
    let walk = id;
    while (parent.get(walk) !== cur) {
      const next = parent.get(walk)!;
      parent.set(walk, cur);
      walk = next;
    }
    return cur;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  for (const c of candidates) parent.set(c.id, c.id);

  const pairStats = new Map<string, VisualVerificationResult>();

  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i];
      const b = candidates[j];
      // Skip if already identical SHA-256 & byte size (handled in Exact Duplicates)
      if (a.sha256 && b.sha256 && a.sha256 === b.sha256 && a.sizeBytes === b.sizeBytes) {
        continue;
      }
      const res = verifyVisualDuplicatePair(a, b);
      if (res.matched) {
        union(a.id, b.id);
        pairStats.set(`${a.id}::${b.id}`, res);
      }
    }
  }

  const clusters = new Map<string, ScannedMediaFile[]>();
  for (const c of candidates) {
    const root = find(c.id);
    const list = clusters.get(root);
    if (list) list.push(c);
    else clusters.set(root, [c]);
  }

  const groups: ResolutionDuplicateGroup[] = [];
  let idx = 0;

  for (const cluster of clusters.values()) {
    if (cluster.length < 2) continue;
    idx++;

    const ordered = sortFilesByHighestResolution(cluster);
    const keep = ordered[0];
    const resolutionSet = new Set(ordered.map((f) => `${f.width}x${f.height}`));
    const hasDifferentResolutions = resolutionSet.size > 1;

    // Collect verified metrics across pairs in this cluster
    let simSum = 0;
    let pairCount = 0;
    let maxHamming = 0;
    let minCorr = 1;
    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const stat =
          pairStats.get(`${ordered[i].id}::${ordered[j].id}`) ||
          pairStats.get(`${ordered[j].id}::${ordered[i].id}`);
        if (stat) {
          simSum += stat.similarityPct;
          pairCount++;
          maxHamming = Math.max(maxHamming, stat.maxHammingDist);
          minCorr = Math.min(minCorr, stat.minCorrelation);
        }
      }
    }

    const reclaimableBytes = ordered
      .slice(1)
      .reduce((acc, file) => acc + file.sizeBytes, 0);

    groups.push({
      id: `res-${idx}`,
      kind: keep.kind,
      matchSimilarityPct: pairCount > 0 ? Number((simSum / pairCount).toFixed(1)) : 99.0,
      maxHammingDist: maxHamming,
      minCorrelation: Number(minCorr.toFixed(4)),
      hasDifferentResolutions,
      highestResolutionLabel: `${keep.width}×${keep.height}`,
      keepFileId: keep.id,
      files: ordered,
      reclaimableBytes,
    });
  }

  return groups.sort((a, b) => {
    // Prioritize true different-resolution groups first, then largest reclaimable space
    if (a.hasDifferentResolutions !== b.hasDifferentResolutions) {
      return a.hasDifferentResolutions ? -1 : 1;
    }
    return b.reclaimableBytes - a.reclaimableBytes;
  });
}

/**
 * Safety guard: ensures a deletion selection NEVER selects every copy inside any duplicate group.
 * At least one file per group is always preserved.
 */
export function sanitizeDeletionSelection(
  selectedIds: Set<string>,
  groups: Array<{ keepFileId: string; files: Array<{ id: string }> }>
): Set<string> {
  const safe = new Set(selectedIds);
  for (const group of groups) {
    if (group.files.length === 0) continue;
    const allSelected = group.files.every((f) => safe.has(f.id));
    if (allSelected) {
      const protectedId =
        group.files.find((f) => f.id === group.keepFileId)?.id ?? group.files[0].id;
      safe.delete(protectedId);
    }
  }
  return safe;
}

export type DupLightboxKeyAction =
  | 'close'
  | 'prev_file'
  | 'next_file'
  | 'toggle_select'
  | 'not_dup_next'
  | 'next_group'
  | 'ignore';

export interface DupLightboxKeyInput {
  key: string;
  lightboxOpen: boolean;
  confirmOpen?: boolean;
  hasModifier: boolean;
  isRepeat: boolean;
  isEditableTarget: boolean;
  busy?: boolean;
  canSelect: boolean;
  isVisualGroup: boolean;
  hasMultipleFiles: boolean;
  hasMultipleGroups?: boolean;
}

/**
 * Guarded keyboard dispatcher for the Duplicate Scanner comparison lightbox,
 * aligned with Forage Mode shortcuts:
 * - `Y`: Toggle select/mark duplicate for deletion (never deletes immediately)
 * - `N`: On visual groups, flag as Not a duplicate & auto-advance; on exact groups, skip to next group
 * - `H` / `ArrowRight`: Flip to next photo in the current group
 * - `ArrowLeft`: Flip to previous photo in the current group
 * - `Escape`: Close lightbox (yields to confirm overlay when confirmOpen is true)
 */
export function classifyDupLightboxKeyEvent(input: DupLightboxKeyInput): DupLightboxKeyAction {
  if (!input.lightboxOpen || input.confirmOpen || input.hasModifier || input.isRepeat) {
    return 'ignore';
  }
  const normalizedKey = String(input.key || '').trim().toLowerCase();
  if (normalizedKey === 'escape') {
    return 'close';
  }
  if (input.isEditableTarget || input.busy) {
    return 'ignore';
  }
  if (normalizedKey === 'arrowleft') {
    return input.hasMultipleFiles ? 'prev_file' : 'ignore';
  }
  if (normalizedKey === 'arrowright' || normalizedKey === 'h') {
    return input.hasMultipleFiles ? 'next_file' : 'ignore';
  }
  if (normalizedKey === 'y') {
    return input.canSelect ? 'toggle_select' : 'ignore';
  }
  if (normalizedKey === 'n') {
    if (input.isVisualGroup) return 'not_dup_next';
    return input.hasMultipleGroups ? 'next_group' : 'ignore';
  }
  return 'ignore';
}

/**
 * Resolves the next group signature to display inside the lightbox after the
 * current group is flagged as "Not a duplicate" (or skipped), preserving the
 * user's active filter/sort order and wrapping around when at the last group.
 */
export function resolveNextLightboxGroupSig(
  prevOrderedSigs: string[],
  currentSig: string,
  nextAvailableSigs: Iterable<string>
): string | null {
  const available = new Set<string>();
  for (const sig of nextAvailableSigs) {
    if (sig && sig !== currentSig) available.add(sig);
  }
  if (available.size === 0) return null;

  const list = Array.isArray(prevOrderedSigs) ? prevOrderedSigs : [];
  const startIdx = list.indexOf(currentSig);
  if (list.length > 0) {
    const offset = startIdx >= 0 ? startIdx + 1 : 0;
    for (let step = 0; step < list.length; step++) {
      const candidate = list[(offset + step) % list.length];
      if (candidate && available.has(candidate)) {
        return candidate;
      }
    }
  }

  for (const fallback of available) {
    return fallback;
  }
  return null;
}

// ============================================================================
// Browser File System Access API & Canvas Fingerprinting Implementation
// ============================================================================

async function readScannedFileBytes(file: ScannedMediaFile): Promise<Uint8Array> {
  if (file.rawBytes) return file.rawBytes;
  if (file.fileObj) {
    return new Uint8Array(await file.fileObj.arrayBuffer());
  }
  if (file.fileHandle) {
    const f = await file.fileHandle.getFile();
    return new Uint8Array(await f.arrayBuffer());
  }
  throw new Error(`Cannot read bytes for ${file.relativePath}`);
}

async function getBrowserBlob(file: ScannedMediaFile): Promise<Blob> {
  if (file.fileObj) return file.fileObj;
  if (file.fileHandle) return file.fileHandle.getFile();
  if (file.rawBytes) {
    const copy = new Uint8Array(file.rawBytes.byteLength);
    copy.set(file.rawBytes);
    return new Blob([copy.buffer], { type: file.mimeType || 'application/octet-stream' });
  }
  throw new Error(`No binary source for ${file.relativePath}`);
}

function drawSourceToSignature(
  source: CanvasImageSource,
  naturalW: number,
  naturalH: number
): FrameVisualSignature {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, naturalW, naturalH, 0, 0, 32, 32);
  const imgData = ctx.getImageData(0, 0, 32, 32);
  return buildFrameVisualSignatureFromRgba(imgData.data, 32, 32);
}

async function extractPhotoVisualMetadata(file: ScannedMediaFile): Promise<boolean> {
  const blob = await getBrowserBlob(file);
  const previewUrl = URL.createObjectURL(blob);
  file.previewUrl = previewUrl;

  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(blob);
      try {
        file.width = bitmap.width;
        file.height = bitmap.height;
        file.frames = [drawSourceToSignature(bitmap, bitmap.width, bitmap.height)];
        return true;
      } finally {
        bitmap.close();
      }
    }
  } catch {
    // Fallback to HTMLImageElement below
  }

  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        file.width = img.naturalWidth;
        file.height = img.naturalHeight;
        file.frames = [drawSourceToSignature(img, img.naturalWidth, img.naturalHeight)];
        resolve(true);
      } catch {
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    img.src = previewUrl;
  });
}

async function extractVideoVisualMetadata(file: ScannedMediaFile): Promise<boolean> {
  const blob = await getBrowserBlob(file);
  const objectUrl = URL.createObjectURL(blob);

  return new Promise<boolean>((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(ok);
    };

    const timeout = window.setTimeout(() => finish(false), 7000);

    const seekTo = (sec: number) =>
      new Promise<void>((res, rej) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          video.removeEventListener('error', onErr);
          res();
        };
        const onErr = () => {
          video.removeEventListener('seeked', onSeeked);
          video.removeEventListener('error', onErr);
          rej(new Error('seek error'));
        };
        video.addEventListener('seeked', onSeeked, { once: true });
        video.addEventListener('error', onErr, { once: true });
        video.currentTime = Math.max(0, sec);
      });

    video.addEventListener(
      'loadeddata',
      async () => {
        try {
          const w = video.videoWidth;
          const h = video.videoHeight;
          const dur = Number.isFinite(video.duration) ? video.duration : 0;
          if (!w || !h || dur <= 0) {
            window.clearTimeout(timeout);
            finish(false);
            return;
          }

          file.width = w;
          file.height = h;
          file.durationSec = Number(dur.toFixed(2));

          const sampleTimes = [dur * 0.15, dur * 0.5, dur * 0.85].map((t) =>
            Math.min(Math.max(0.05, t), Math.max(0.05, dur - 0.05))
          );

          const frames: FrameVisualSignature[] = [];
          for (let i = 0; i < sampleTimes.length; i++) {
            await seekTo(sampleTimes[i]);
            frames.push(drawSourceToSignature(video, w, h));

            // Capture middle frame as a lightweight JPEG thumbnail preview
            if (i === 1 && !file.previewUrl) {
              const thumbCanvas = document.createElement('canvas');
              const maxThumb = 240;
              const scale = Math.min(1, maxThumb / Math.max(w, h));
              thumbCanvas.width = Math.max(1, Math.round(w * scale));
              thumbCanvas.height = Math.max(1, Math.round(h * scale));
              const tCtx = thumbCanvas.getContext('2d');
              if (tCtx) {
                tCtx.drawImage(video, 0, 0, thumbCanvas.width, thumbCanvas.height);
                file.previewUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);
              }
            }
          }

          file.frames = frames;
          window.clearTimeout(timeout);
          finish(true);
        } catch {
          window.clearTimeout(timeout);
          finish(false);
        }
      },
      { once: true }
    );

    video.addEventListener(
      'error',
      () => {
        window.clearTimeout(timeout);
        finish(false);
      },
      { once: true }
    );

    video.src = objectUrl;
  });
}

async function collectDirectoryFilesRecursive(
  dirHandle: FileSystemDirectoryHandle,
  prefix = '',
  out: ScannedMediaFile[] = [],
  onFound?: (count: number, currentPath: string) => void
): Promise<ScannedMediaFile[]> {
  const entries = (
    dirHandle as unknown as {
      values: () => AsyncIterable<FileSystemHandle>;
    }
  ).values();

  for await (const handle of entries) {
    if (handle.kind === 'directory') {
      // Skip hidden system/git directories
      if (handle.name.startsWith('.')) continue;
      const subPrefix = prefix ? `${prefix}/${handle.name}` : handle.name;
      await collectDirectoryFilesRecursive(
        handle as FileSystemDirectoryHandle,
        subPrefix,
        out,
        onFound
      );
    } else if (handle.kind === 'file') {
      const fileHandle = handle as FileSystemFileHandle;
      const fileObj = await fileHandle.getFile();
      const kind = classifyMediaKind(fileObj.name, fileObj.type);
      if (!kind) continue;
      const relativePath = prefix ? `${prefix}/${fileObj.name}` : fileObj.name;
      out.push({
        id: `fs:${relativePath}:${fileObj.size}:${fileObj.lastModified}`,
        name: fileObj.name,
        relativePath,
        sizeBytes: fileObj.size,
        lastModified: fileObj.lastModified,
        kind,
        mimeType: fileObj.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
        parentDirHandle: dirHandle,
        fileHandle,
        fileObj,
      });
      onFound?.(out.length, relativePath);
    }
  }
  return out;
}

export async function runVerifiedDuplicateScan(
  files: ScannedMediaFile[],
  folderName: string,
  options: {
    canDeleteDirectly: boolean;
    isSimulation: boolean;
    onProgress?: (info: ScanProgressInfo) => void;
  }
): Promise<DuplicateScanSummary> {
  const startedAt = performance.now();

  // Stage 1-3: Verified Exact Duplicates (Size -> SHA-256 -> Direct Byte-for-Byte)
  const exactGroups = await groupVerifiedExactDuplicates(
    files,
    readScannedFileBytes,
    (processed, total, currentPath) => {
      options.onProgress?.({
        phase: 'hashing',
        processed,
        total,
        currentPath,
      });
    }
  );

  // Exclude redundant exact duplicates from visual fingerprinting (keep only 1 representative per exact group)
  const exactRedundantIds = new Set<string>();
  for (const grp of exactGroups) {
    for (const f of grp.files) {
      if (f.id !== grp.keepFileId) {
        exactRedundantIds.add(f.id);
      }
    }
  }

  // Extract visual fingerprints + thumbnails for all non-redundant files (plus thumbnails for exact duplicates)
  const uniqueForVisual = files.filter((f) => !exactRedundantIds.has(f.id));
  let skippedUnreadableCount = 0;

  for (let i = 0; i < uniqueForVisual.length; i++) {
    const f = uniqueForVisual[i];
    options.onProgress?.({
      phase: 'visual_fingerprinting',
      processed: i + 1,
      total: uniqueForVisual.length,
      currentPath: f.relativePath,
    });
    const ok =
      f.kind === 'photo'
        ? await extractPhotoVisualMetadata(f)
        : await extractVideoVisualMetadata(f);
    if (!ok) skippedUnreadableCount++;
  }

  // Share representative's previewUrl & dimensions with its byte-identical copies for fast UI display
  for (const grp of exactGroups) {
    const keepFile = grp.files.find((f) => f.id === grp.keepFileId);
    if (!keepFile) continue;
    for (const f of grp.files) {
      if (f.id !== keepFile.id) {
        if (!f.width && keepFile.width) f.width = keepFile.width;
        if (!f.height && keepFile.height) f.height = keepFile.height;
        if (!f.durationSec && keepFile.durationSec) f.durationSec = keepFile.durationSec;
        if (!f.previewUrl && keepFile.previewUrl) f.previewUrl = keepFile.previewUrl;
      }
    }
  }

  options.onProgress?.({
    phase: 'matching',
    processed: uniqueForVisual.length,
    total: uniqueForVisual.length,
  });

  const resolutionGroups = groupVerifiedResolutionDuplicates(uniqueForVisual);

  const exactDuplicateFilesCount = exactGroups.reduce(
    (sum, g) => sum + Math.max(0, g.files.length - 1),
    0
  );
  const resolutionDuplicateFilesCount = resolutionGroups.reduce(
    (sum, g) => sum + Math.max(0, g.files.length - 1),
    0
  );
  const exactReclaimableBytes = exactGroups.reduce((sum, g) => sum + g.reclaimableBytes, 0);
  const resolutionReclaimableBytes = resolutionGroups.reduce(
    (sum, g) => sum + g.reclaimableBytes,
    0
  );

  options.onProgress?.({
    phase: 'done',
    processed: files.length,
    total: files.length,
  });

  return {
    folderName,
    totalFilesScanned: files.length,
    totalPhotos: files.filter((f) => f.kind === 'photo').length,
    totalVideos: files.filter((f) => f.kind === 'video').length,
    exactGroups,
    resolutionGroups,
    exactDuplicateFilesCount,
    resolutionDuplicateFilesCount,
    exactReclaimableBytes,
    resolutionReclaimableBytes,
    canDeleteDirectly: options.canDeleteDirectly,
    isSimulation: options.isSimulation,
    durationMs: Math.round(performance.now() - startedAt),
    skippedUnreadableCount,
  };
}

export async function scanDirectoryHandleForDuplicates(
  dirHandle: FileSystemDirectoryHandle,
  onProgress?: (info: ScanProgressInfo) => void
): Promise<DuplicateScanSummary> {
  onProgress?.({ phase: 'listing', processed: 0, total: 0 });
  const files = await collectDirectoryFilesRecursive(dirHandle, '', [], (count, currentPath) => {
    onProgress?.({ phase: 'listing', processed: count, total: count, currentPath });
  });
  return runVerifiedDuplicateScan(files, dirHandle.name, {
    canDeleteDirectly: true,
    isSimulation: false,
    onProgress,
  });
}

export async function scanFileListReadOnlyForDuplicates(
  fileList: FileList,
  onProgress?: (info: ScanProgressInfo) => void
): Promise<DuplicateScanSummary> {
  const files: ScannedMediaFile[] = [];
  let rootName = 'Rusty Squirrel';

  for (let i = 0; i < fileList.length; i++) {
    const f = fileList[i];
    const kind = classifyMediaKind(f.name, f.type);
    if (!kind) continue;
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    if (i === 0 && rel.includes('/')) {
      rootName = rel.split('/')[0];
    }
    const trimmedRel = rel.includes('/') ? rel.split('/').slice(1).join('/') : rel;
    files.push({
      id: `ro:${trimmedRel}:${f.size}:${f.lastModified}`,
      name: f.name,
      relativePath: trimmedRel,
      sizeBytes: f.size,
      lastModified: f.lastModified,
      kind,
      mimeType: f.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
      fileObj: f,
    });
  }

  return runVerifiedDuplicateScan(files, rootName, {
    canDeleteDirectly: false,
    isSimulation: false,
    onProgress,
  });
}

export async function deleteScannedFilesFromDisk(
  filesToDelete: ScannedMediaFile[]
): Promise<{ deletedIds: string[]; failed: Array<{ relativePath: string; error: string }> }> {
  const deletedIds: string[] = [];
  const failed: Array<{ relativePath: string; error: string }> = [];

  for (const file of filesToDelete) {
    try {
      if (file.parentDirHandle) {
        await file.parentDirHandle.removeEntry(file.name);
        deletedIds.push(file.id);
      } else {
        // In-memory simulation mode deletes cleanly from session state
        deletedIds.push(file.id);
      }
    } catch (err) {
      failed.push({
        relativePath: file.relativePath,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { deletedIds, failed };
}

export function revokeSummaryPreviewUrls(summary: DuplicateScanSummary | null): void {
  if (!summary) return;
  const seen = new Set<string>();
  const revokeGroupList = (groups: Array<{ files: ScannedMediaFile[] }>) => {
    for (const g of groups) {
      for (const f of g.files) {
        if (f.previewUrl && f.previewUrl.startsWith('blob:') && !seen.has(f.previewUrl)) {
          seen.add(f.previewUrl);
          URL.revokeObjectURL(f.previewUrl);
        }
      }
    }
  };
  revokeGroupList(summary.exactGroups);
  revokeGroupList(summary.resolutionGroups);
}

// ============================================================================
// Real In-Browser Synthetic Verification Dataset (Canvas -> Real PNG/JPG Blobs)
// Runs through the EXACT same SHA-256 + Byte-by-Byte + dHash + 32x32 RGB engine!
// ============================================================================

async function renderSceneBlob(
  scene: 'ubud_villa' | 'kyoto_street' | 'ceramic_studio' | 'coastal_sunset',
  width: number,
  height: number,
  mimeType: 'image/jpeg' | 'image/png',
  quality = 0.92
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  if (scene === 'ubud_villa') {
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(0.5, '#475569');
    bg.addColorStop(1, '#d97706');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(width * 0.1, height * 0.42, width * 0.8, height * 0.48);

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(width * 0.2, height * 0.52, width * 0.26, height * 0.28);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(width * 0.54, height * 0.5, width * 0.26, height * 0.3);

    ctx.fillStyle = '#14b8a6';
    ctx.fillRect(0, height * 0.84, width, height * 0.16);
  } else if (scene === 'kyoto_street') {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#312e81');
    sky.addColorStop(0.6, '#be185d');
    sky.addColorStop(1, '#fb923c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, height * 0.35);
    ctx.lineTo(width * 0.38, height * 0.58);
    ctx.lineTo(width * 0.38, height);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(width, height);
    ctx.lineTo(width, height * 0.28);
    ctx.lineTo(width * 0.62, height * 0.58);
    ctx.lineTo(width * 0.62, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.44, width * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else if (scene === 'ceramic_studio') {
    ctx.fillStyle = '#f5f0e6';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, height * 0.68, width, height * 0.32);

    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.ellipse(width * 0.35, height * 0.6, width * 0.16, height * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.ellipse(width * 0.68, height * 0.56, width * 0.12, height * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sea = ctx.createLinearGradient(0, 0, width, height);
    sea.addColorStop(0, '#0284c7');
    sea.addColorStop(0.55, '#38bdf8');
    sea.addColorStop(1, '#0f172a');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(width * 0.72, height * 0.28, width * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
      mimeType,
      quality
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function runSimulatedVerificationScan(
  onProgress?: (info: ScanProgressInfo) => void
): Promise<DuplicateScanSummary> {
  onProgress?.({ phase: 'listing', processed: 1, total: 6 });

  const exactBytes = await renderSceneBlob('ubud_villa', 1080, 1350, 'image/jpeg', 0.92);
  const exactCopyBytes = new Uint8Array(exactBytes);

  // Resolution variant pair: identical visual scene at 1200x900 HD vs 600x450 SD
  const kyotoHdBytes = await renderSceneBlob('kyoto_street', 1200, 900, 'image/jpeg', 0.94);
  const kyotoSdBytes = await renderSceneBlob('kyoto_street', 600, 450, 'image/jpeg', 0.85);

  // Distinct unique image (same dimensions as ubud_villa, completely different pixels — must NOT match!)
  const ceramicUniqueBytes = await renderSceneBlob('ceramic_studio', 1080, 1350, 'image/jpeg', 0.92);

  // Another distinct unique image (same dimensions as kyoto HD — must NOT match!)
  const coastalUniqueBytes = await renderSceneBlob('coastal_sunset', 1200, 900, 'image/jpeg', 0.94);

  const now = Date.now();
  const simFiles: ScannedMediaFile[] = [
    {
      id: 'sim-exact-1',
      name: 'rusty.acorns_2026-12-10_DD9xK2pL8mQ.jpg',
      relativePath: 'rusty.acorns/Posts/rusty.acorns_2026-12-10_DD9xK2pL8mQ.jpg',
      sizeBytes: exactBytes.byteLength,
      lastModified: now - 86400_000 * 3,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: exactBytes,
    },
    {
      id: 'sim-exact-2',
      name: 'rusty.acorns_2026-12-10_DD9xK2pL8mQ (1).jpg',
      relativePath: 'rusty.acorns/Posts/rusty.acorns_2026-12-10_DD9xK2pL8mQ (1).jpg',
      sizeBytes: exactCopyBytes.byteLength,
      lastModified: now - 86400_000,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: exactCopyBytes,
    },
    {
      id: 'sim-res-hd',
      name: 'oakhollow.vault_2026-12-09_AutumnOak92_1200x900.jpg',
      relativePath: 'oakhollow.vault/Posts/oakhollow.vault_2026-12-09_AutumnOak92_1200x900.jpg',
      sizeBytes: kyotoHdBytes.byteLength,
      lastModified: now - 86400_000 * 2,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: kyotoHdBytes,
    },
    {
      id: 'sim-res-sd',
      name: 'oakhollow_preview_600x450.jpg',
      relativePath: 'oakhollow.vault/Posts/oakhollow_preview_600x450.jpg',
      sizeBytes: kyotoSdBytes.byteLength,
      lastModified: now - 3600_000,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: kyotoSdBytes,
    },
    {
      id: 'sim-unique-1',
      name: 'rusty.acorns_2026-12-11_OakHarvest.jpg',
      relativePath: 'rusty.acorns/Posts/rusty.acorns_2026-12-11_OakHarvest.jpg',
      sizeBytes: ceramicUniqueBytes.byteLength,
      lastModified: now - 7200_000,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: ceramicUniqueBytes,
    },
    {
      id: 'sim-unique-2',
      name: 'oakhollow.vault_2026-12-12_HazelnutStash.jpg',
      relativePath: 'oakhollow.vault/Posts/oakhollow.vault_2026-12-12_HazelnutStash.jpg',
      sizeBytes: coastalUniqueBytes.byteLength,
      lastModified: now - 1800_000,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: coastalUniqueBytes,
    },
  ];

  return runVerifiedDuplicateScan(simFiles, 'RustySquirrel (Simulasi)', {
    canDeleteDirectly: true,
    isSimulation: true,
    onProgress,
  });
}
