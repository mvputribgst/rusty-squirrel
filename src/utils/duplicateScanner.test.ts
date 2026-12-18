import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areByteArraysIdentical,
  buildFrameVisualSignatureFromRgba,
  classifyDupLightboxKeyEvent,
  classifyMediaKind,
  computeSha256Hex,
  groupVerifiedExactDuplicates,
  groupVerifiedResolutionDuplicates,
  resolveNextLightboxGroupSig,
  sanitizeDeletionSelection,
  verifyVisualDuplicatePair,
  type ScannedMediaFile,
} from './duplicateScanner';

/**
 * Generates deterministic multi-region synthetic RGBA scene buffers so we can test
 * true resolution-variant matching (e.g. 120x90 vs 60x45) and non-match rejection
 * without requiring a browser Canvas in Node.
 */
function renderSyntheticSceneRgba(
  width: number,
  height: number,
  variant: 'sunset_hills' | 'emerald_grid' | 'sunset_shifted_frame2' | 'sunset_shifted_frame3'
): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const ny = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const nx = x / Math.max(1, width - 1);
      let r = 0;
      let g = 0;
      let b = 0;

      if (variant === 'sunset_hills' || variant === 'sunset_shifted_frame2' || variant === 'sunset_shifted_frame3') {
        const phase = variant === 'sunset_hills' ? 0 : variant === 'sunset_shifted_frame2' ? 0.35 : 0.7;
        // Sky gradient
        r = Math.round(240 - ny * 110);
        g = Math.round(135 - ny * 75 + nx * 35);
        b = Math.round(80 + ny * 120);

        // Bright sun disc
        const sx = nx - (0.72 - phase * 0.25);
        const sy = ny - (0.28 + phase * 0.08);
        if (sx * sx + sy * sy < 0.018) {
          r = 252;
          g = 236;
          b = 158;
        }

        // Foreground mountain silhouette
        const ridge = 0.62 + 0.12 * Math.sin(nx * 6.5 + phase) + 0.06 * Math.cos(nx * 14);
        if (ny > ridge) {
          r = Math.round(32 + nx * 30);
          g = Math.round(48 + ny * 25);
          b = Math.round(68 + (1 - nx) * 28);
        }
      } else {
        // Completely different composition: bright cyan/emerald checkerboard + dark center bar
        const tile = (Math.floor(nx * 4) + Math.floor(ny * 4)) % 2;
        if (tile === 0) {
          r = 24;
          g = 210;
          b = 180;
        } else {
          r = 18;
          g = 52;
          b = 94;
        }
        if (Math.abs(nx - 0.5) < 0.14) {
          r = 235;
          g = 62;
          b = 140;
        }
      }

      const idx = (y * width + x) * 4;
      rgba[idx] = Math.max(0, Math.min(255, r));
      rgba[idx + 1] = Math.max(0, Math.min(255, g));
      rgba[idx + 2] = Math.max(0, Math.min(255, b));
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

test('classifyMediaKind detects supported photo and video extensions and ignores non-media files', () => {
  assert.equal(classifyMediaKind('photo_01.jpg'), 'photo');
  assert.equal(classifyMediaKind('slide_02.WEBP'), 'photo');
  assert.equal(classifyMediaKind('reel_01.mp4'), 'video');
  assert.equal(classifyMediaKind('clip.MOV'), 'video');
  assert.equal(classifyMediaKind('notes.txt'), null);
  assert.equal(classifyMediaKind('manifest.json'), null);
  assert.equal(classifyMediaKind('archive.zip'), null);
});

test('groupVerifiedExactDuplicates NEVER triggers on matching filename or size alone; requires SHA-256 + byte-for-byte identity', async () => {
  const bytesA = new Uint8Array(4096);
  const bytesSameSizeDifferentContent = new Uint8Array(4096);
  for (let i = 0; i < 4096; i++) {
    bytesA[i] = (i * 31 + 7) & 0xff;
    bytesSameSizeDifferentContent[i] = (i * 31 + 7) & 0xff;
  }
  // Flip just 1 single byte in the middle
  bytesSameSizeDifferentContent[2048] ^= 0x01;

  assert.equal(areByteArraysIdentical(bytesA, bytesSameSizeDifferentContent), false);
  assert.notEqual(
    await computeSha256Hex(bytesA),
    await computeSha256Hex(bytesSameSizeDifferentContent)
  );

  // Case 1: Identical filename & exact same byte length, but 1 differing byte -> 0 duplicates
  const falseCandidateFiles: ScannedMediaFile[] = [
    {
      id: 'f1',
      name: '2026-03-01_creator_POST1.jpg',
      relativePath: 'creator/2026-03-01_creator_POST1.jpg',
      sizeBytes: bytesA.byteLength,
      lastModified: 1000,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: bytesA,
    },
    {
      id: 'f2',
      name: '2026-03-01_creator_POST1.jpg',
      relativePath: 'saved/2026-03-01_creator_POST1.jpg',
      sizeBytes: bytesSameSizeDifferentContent.byteLength,
      lastModified: 2000,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: bytesSameSizeDifferentContent,
    },
  ];

  const noExact = await groupVerifiedExactDuplicates(
    falseCandidateFiles,
    async (f) => f.rawBytes!
  );
  assert.equal(noExact.length, 0);

  // Case 2: Different filenames & subfolders, exact same bytes -> 1 verified group
  const bytesACopy = new Uint8Array(bytesA);
  assert.equal(areByteArraysIdentical(bytesA, bytesACopy), true);

  const mixedFiles: ScannedMediaFile[] = [
    {
      id: 'dup-copy',
      name: '2026-03-01_creator_POST1 (1).jpg',
      relativePath: 'saved/collection/2026-03-01_creator_POST1 (1).jpg',
      sizeBytes: bytesACopy.byteLength,
      lastModified: 3000,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: bytesACopy,
    },
    {
      id: 'orig',
      name: '2026-03-01_creator_POST1.jpg',
      relativePath: 'creator/2026-03-01_creator_POST1.jpg',
      sizeBytes: bytesA.byteLength,
      lastModified: 1000,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: bytesA,
    },
    {
      id: 'decoy',
      name: '2026-03-01_creator_POST1 (2).jpg',
      relativePath: 'saved/2026-03-01_creator_POST1 (2).jpg',
      sizeBytes: bytesSameSizeDifferentContent.byteLength,
      lastModified: 4000,
      kind: 'photo',
      mimeType: 'image/jpeg',
      rawBytes: bytesSameSizeDifferentContent,
    },
  ];

  const exactGroups = await groupVerifiedExactDuplicates(mixedFiles, async (f) => f.rawBytes!);
  assert.equal(exactGroups.length, 1);
  assert.equal(exactGroups[0].byteVerified, true);
  assert.equal(exactGroups[0].sha256.length, 64);
  assert.equal(exactGroups[0].files.length, 2);
  // Prefers clean original filename over " (1)" copy
  assert.equal(exactGroups[0].keepFileId, 'orig');
  assert.equal(exactGroups[0].files[0].id, 'orig');
  assert.equal(exactGroups[0].files[1].id, 'dup-copy');
  assert.equal(exactGroups[0].reclaimableBytes, bytesA.byteLength);
});

test('groupVerifiedResolutionDuplicates separates true different-resolution photo duplicates, keeps highest resolution, and rejects unrelated scenes', () => {
  const highResSig = buildFrameVisualSignatureFromRgba(
    renderSyntheticSceneRgba(120, 90, 'sunset_hills'),
    120,
    90
  );
  const lowResSig = buildFrameVisualSignatureFromRgba(
    renderSyntheticSceneRgba(60, 45, 'sunset_hills'),
    60,
    45
  );
  const differentSceneSig = buildFrameVisualSignatureFromRgba(
    renderSyntheticSceneRgba(120, 90, 'emerald_grid'),
    120,
    90
  );
  const portraitAspectSig = buildFrameVisualSignatureFromRgba(
    renderSyntheticSceneRgba(90, 120, 'sunset_hills'),
    90,
    120
  );

  const highResPhoto: ScannedMediaFile = {
    id: 'photo-hd',
    name: 'sunset_hd.jpg',
    relativePath: 'creator/sunset_hd.jpg',
    sizeBytes: 420_000,
    lastModified: 1000,
    kind: 'photo',
    mimeType: 'image/jpeg',
    width: 1200,
    height: 900,
    frames: [highResSig],
  };

  const lowResPhoto: ScannedMediaFile = {
    id: 'photo-sd',
    name: 'sunset_thumb.jpg',
    relativePath: 'saved/sunset_thumb.jpg',
    sizeBytes: 95_000,
    lastModified: 2000,
    kind: 'photo',
    mimeType: 'image/jpeg',
    width: 600,
    height: 450,
    frames: [lowResSig],
  };

  const unrelatedPhoto: ScannedMediaFile = {
    id: 'photo-other',
    name: 'sunset_hd_copy.jpg', // Deliberately similar filename!
    relativePath: 'saved/sunset_hd_copy.jpg',
    sizeBytes: 420_000,
    lastModified: 3000,
    kind: 'photo',
    mimeType: 'image/jpeg',
    width: 1200,
    height: 900,
    frames: [differentSceneSig],
  };

  const differentAspectPhoto: ScannedMediaFile = {
    id: 'photo-portrait',
    name: 'sunset_portrait.jpg',
    relativePath: 'saved/sunset_portrait.jpg',
    sizeBytes: 300_000,
    lastModified: 4000,
    kind: 'photo',
    mimeType: 'image/jpeg',
    width: 900,
    height: 1200,
    frames: [portraitAspectSig],
  };

  // Pairwise visual verification checks
  const matchRes = verifyVisualDuplicatePair(highResPhoto, lowResPhoto);
  assert.equal(matchRes.matched, true);
  assert.ok(matchRes.similarityPct >= 94);
  assert.ok(matchRes.maxHammingDist <= 6);
  assert.ok(matchRes.minCorrelation >= 0.96);

  assert.equal(verifyVisualDuplicatePair(highResPhoto, unrelatedPhoto).matched, false);
  assert.equal(verifyVisualDuplicatePair(highResPhoto, differentAspectPhoto).matched, false);

  // Cluster grouping keeps only the verified different-resolution pair and ranks HD first
  const resGroups = groupVerifiedResolutionDuplicates([
    lowResPhoto,
    unrelatedPhoto,
    differentAspectPhoto,
    highResPhoto,
  ]);
  assert.equal(resGroups.length, 1);
  assert.equal(resGroups[0].hasDifferentResolutions, true);
  assert.equal(resGroups[0].keepFileId, 'photo-hd');
  assert.equal(resGroups[0].highestResolutionLabel, '1200×900');
  assert.deepEqual(
    resGroups[0].files.map((f) => f.id),
    ['photo-hd', 'photo-sd']
  );
  assert.equal(resGroups[0].reclaimableBytes, 95_000);
});

test('verifyVisualDuplicatePair enforces multi-frame visual match AND duration gate for videos', () => {
  const framesHD = [
    buildFrameVisualSignatureFromRgba(renderSyntheticSceneRgba(96, 128, 'sunset_hills'), 96, 128),
    buildFrameVisualSignatureFromRgba(
      renderSyntheticSceneRgba(96, 128, 'sunset_shifted_frame2'),
      96,
      128
    ),
    buildFrameVisualSignatureFromRgba(
      renderSyntheticSceneRgba(96, 128, 'sunset_shifted_frame3'),
      96,
      128
    ),
  ];
  const framesSD = [
    buildFrameVisualSignatureFromRgba(renderSyntheticSceneRgba(48, 64, 'sunset_hills'), 48, 64),
    buildFrameVisualSignatureFromRgba(
      renderSyntheticSceneRgba(48, 64, 'sunset_shifted_frame2'),
      48,
      64
    ),
    buildFrameVisualSignatureFromRgba(
      renderSyntheticSceneRgba(48, 64, 'sunset_shifted_frame3'),
      48,
      64
    ),
  ];

  const videoHD: ScannedMediaFile = {
    id: 'vid-hd',
    name: 'reel_1080p.mp4',
    relativePath: 'reels/reel_1080p.mp4',
    sizeBytes: 8_400_000,
    lastModified: 1000,
    kind: 'video',
    mimeType: 'video/mp4',
    width: 1080,
    height: 1440,
    durationSec: 12.4,
    frames: framesHD,
  };

  const videoSDMatchingDuration: ScannedMediaFile = {
    id: 'vid-sd',
    name: 'reel_540p.mp4',
    relativePath: 'saved/reel_540p.mp4',
    sizeBytes: 2_600_000,
    lastModified: 2000,
    kind: 'video',
    mimeType: 'video/mp4',
    width: 540,
    height: 720,
    durationSec: 12.55,
    frames: framesSD,
  };

  const videoSDWrongDuration: ScannedMediaFile = {
    ...videoSDMatchingDuration,
    id: 'vid-wrong-dur',
    durationSec: 25.0,
  };

  assert.equal(verifyVisualDuplicatePair(videoHD, videoSDMatchingDuration).matched, true);
  assert.equal(verifyVisualDuplicatePair(videoHD, videoSDWrongDuration).matched, false);
});

test('sanitizeDeletionSelection always preserves at least one file in every duplicate group', () => {
  const groups = [
    {
      keepFileId: 'g1-keep',
      files: [{ id: 'g1-keep' }, { id: 'g1-dup1' }, { id: 'g1-dup2' }],
    },
    {
      keepFileId: 'g2-hd',
      files: [{ id: 'g2-hd' }, { id: 'g2-sd' }],
    },
  ];

  // Selecting ALL files in group 1 must automatically unprotect g1-keep
  const unsafeSelection = new Set(['g1-keep', 'g1-dup1', 'g1-dup2', 'g2-sd']);
  const safe = sanitizeDeletionSelection(unsafeSelection, groups);

  assert.equal(safe.has('g1-keep'), false);
  assert.equal(safe.has('g1-dup1'), true);
  assert.equal(safe.has('g1-dup2'), true);
  assert.equal(safe.has('g2-sd'), true);
  assert.equal(safe.has('g2-hd'), false);
});

test('classifyDupLightboxKeyEvent maps Forage-style shortcuts safely inside the comparison lightbox', () => {
  const base = {
    key: 'y',
    lightboxOpen: true,
    confirmOpen: false,
    hasModifier: false,
    isRepeat: false,
    isEditableTarget: false,
    busy: false,
    canSelect: true,
    isVisualGroup: true,
    hasMultipleFiles: true,
    hasMultipleGroups: true,
  };

  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'y' }), 'toggle_select');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'Y' }), 'toggle_select');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'y', canSelect: false }), 'ignore');

  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'n' }), 'not_dup_next');
  assert.equal(
    classifyDupLightboxKeyEvent({ ...base, key: 'N', isVisualGroup: false, hasMultipleGroups: true }),
    'next_group'
  );
  assert.equal(
    classifyDupLightboxKeyEvent({ ...base, key: 'n', isVisualGroup: false, hasMultipleGroups: false }),
    'ignore'
  );

  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'h' }), 'next_file');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'ArrowRight' }), 'next_file');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'ArrowLeft' }), 'prev_file');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'h', hasMultipleFiles: false }), 'ignore');

  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'Escape' }), 'close');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'Escape', confirmOpen: true }), 'ignore');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'y', confirmOpen: true }), 'ignore');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'y', isEditableTarget: true }), 'ignore');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'n', busy: true }), 'ignore');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'y', hasModifier: true }), 'ignore');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'h', isRepeat: true }), 'ignore');
  assert.equal(classifyDupLightboxKeyEvent({ ...base, key: 'y', lightboxOpen: false }), 'ignore');
});

test('resolveNextLightboxGroupSig advances cleanly in order, wraps around, and returns null when empty', () => {
  const prev = ['gA', 'gB', 'gC'];

  // Dismissing middle group advances to next group (gC)
  assert.equal(resolveNextLightboxGroupSig(prev, 'gB', ['gA', 'gC']), 'gC');

  // Dismissing last group wraps back to first surviving group (gA)
  assert.equal(resolveNextLightboxGroupSig(prev, 'gC', ['gA', 'gB']), 'gA');

  // Dismissing only remaining group returns null so lightbox closes cleanly
  assert.equal(resolveNextLightboxGroupSig(['gA'], 'gA', []), null);

  // Skips any group no longer available after rebuild
  assert.equal(resolveNextLightboxGroupSig(prev, 'gA', ['gC']), 'gC');

  // Falls back safely when current group wasn't in prevOrderedSigs
  assert.equal(resolveNextLightboxGroupSig(prev, 'gX', ['gB', 'gC']), 'gB');
});
