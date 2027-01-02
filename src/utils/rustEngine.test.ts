import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  DEFAULT_FOLDER_SETTINGS,
  DEFAULT_HOARD_LIMIT,
  DEFAULT_MAX_DIAG_LOGS,
  DEFAULT_SAVED_AUTO_UNSAVE,
  appendDiagLogLine,
  buildAutoSavePath,
  buildDownloadedShortcodeSet,
  buildZipBundleFilename,
  calculateSelectionStats,
  clampDockCoordinates,
  classifyProfileReviewKeyEvent,
  classifySavedReviewKeyEvent,
  computeDownloadStats,
  computeFileProgressPercent,
  computeFloatingDockPlacement,
  computePostButtonDomPatch,
  computePostButtonVisualState,
  decideCarouselWheelNavigation,
  decideSavedTileScrollAction,
  decideUnsaveConfirmAction,
  enqueuePostDownloadJob,
  extractDownloadsBaseDirFromPaths,
  extractHighlightIdFromUrl,
  extractInstagramHighlightReelItems,
  extractInstagramStoryReelItems,
  extractMatchingFolderCandidateFromDownloadPath,
  extractProfileTargetFromUrl,
  extractSavedPageTargetFromUrl,
  extractShortcodeFromUrl,
  extractStoryMediaIdFromUrl,
  extractStoryTargetFromUrl,
  filterMediaItems,
  formatBatchFailureSummaryLines,
  formatCompactByteSize,
  formatLiveFileProgressLabel,
  formatMainFolderLocationDisplay,
  formatSavedBatchSummary,
  getDockCapabilityFlags,
  groupMediaItemsByParentPost,
  hasSavedCollectionMembership,
  isProtectedDiagLogLine,
  isUnsaveApiResponseOk,
  isVideoOnlyPostGroup,
  joinOsPath,
  mergeDownloadHistory,
  normalizeLocalOsPath,
  normalizeRelativeFolderParts,
  normalizeShortcodeKey,
  osPathToFileUrl,
  parseInstagramMaybeNdjson,
  parseInstagramStoryOrHighlightUrl,
  partitionVideoOnlyPostGroups,
  pickCarouselSlideButtonIndex,
  pickModalNextPostButtonIndex,
  pickModalNextSlideButtonIndex,
  pickMostVisibleMediaIndex,
  pickUnsaveConfirmButtonIndex,
  reduceHoardLiveSummary,
  reduceLiveSlideProgress,
  resolveActiveSlideIndexFromRatios,
  resolveCategoryFolder,
  resolveDirectFolderDisplayState,
  resolveDockInitialCollapsed,
  resolveDupScannerFolderSyncState,
  resolveExactMediaPk,
  resolvePostContainerShortcode,
  sanitizePathSegment,
  selectHighestResolution,
  shortcodeToMediaId,
  shouldCleanupModalOverlay,
  shouldPreserveFloatingDock,
  shouldShowPopupAutoUnsave,
  validateFolderSettings,
  type DownloadHistoryEntry,
  type InstagramMediaItem,
  type MediaCandidate,
} from './rustEngine';
import { crc32, createZipArchive } from './zipBuilder';
import { buildExtensionZipEntries, generateExtensionFiles } from './extensionGenerator';
import {
  EXTENSION_BASE_VERSION,
  bumpSemverVersion,
  extractChangelogSection,
  getActiveExtensionVersion,
  isValidSemverVersion,
  normalizeSemverTriplet,
  promoteUnreleasedChangelog,
  resolveNextUnusedSemver,
} from './extensionVersion';
import { generateExtensionPngIcon } from './pngGenerator';
import {
  DUP_CACHE_SCHEMA_VERSION,
  DUP_RGB32_BYTE_LENGTH,
  buildCanonicalPathPairKey,
  buildDismissedPairsForFileInGroup,
  buildDismissedPairsForGroup,
  canReuseCachedSha256,
  canReuseCachedVisual,
  collectVisibleRedundantFileIds,
  computeDupFolderScopeKey,
  computeIncrementalVisualPairMatches,
  filterVisualPairsByDismissed,
  hydrateFilesFromDupCache,
  isDupCacheMetadataFresh,
  pruneDeletedPathsFromFolderSnapshot,
  pruneDismissedPairsForDeletedPaths,
  rebuildResolutionGroupsFromVisualPairs,
  selectVisibleDupGroupsForDisplay,
  type DupCachedFileEntry,
  type DupFolderCacheSnapshot,
  type DupScannedFileMeta,
  type DupCachedVisualPair,
} from './dupScanCache';

test('shortcodeToMediaId decodes 11-char public and 39-char private shortcodes identically', () => {
  const shortId = shortcodeToMediaId('B7LaD4mh67T');
  const privateLongId = shortcodeToMediaId('B7LaD4mh67T-L6pTEaP7s7Dsl-PfulSxnza_iQ0');
  assert.equal(shortId, privateLongId);
  assert.equal(shortId, '2218981857553788627');
  assert.equal(shortcodeToMediaId(''), '');
});

test('URL extractors parse public/private posts, reels, highlights, and stories', () => {
  assert.equal(
    extractShortcodeFromUrl('https://www.instagram.com/user_privat/p/B7LaD4mh67T-L6pTEaP7s7Dsl-PfulSxnza_iQ0/?img_index=1'),
    'B7LaD4mh67T-L6pTEaP7s7Dsl-PfulSxnza_iQ0'
  );
  assert.equal(
    extractShortcodeFromUrl('https://www.instagram.com/reel/C9xKp2Ab123/'),
    'C9xKp2Ab123'
  );
  assert.equal(
    extractHighlightIdFromUrl('https://www.instagram.com/stories/highlights/17992837465123456/'),
    '17992837465123456'
  );
  assert.equal(
    extractStoryMediaIdFromUrl('https://www.instagram.com/stories/nadia.arsitektur/3491028419283746512/'),
    '3491028419283746512'
  );
  assert.deepEqual(
    extractStoryTargetFromUrl('https://www.instagram.com/stories/nadia.arsitektur/'),
    { username: 'nadia.arsitektur', mediaId: null }
  );
  assert.deepEqual(
    extractStoryTargetFromUrl('https://www.instagram.com/stories/nadia.arsitektur/3491028419283746512/'),
    { username: 'nadia.arsitektur', mediaId: '3491028419283746512' }
  );
  assert.equal(
    extractStoryTargetFromUrl('https://www.instagram.com/stories/highlights/17992837465123456/'),
    null
  );
  assert.deepEqual(
    extractSavedPageTargetFromUrl('https://www.instagram.com/rusty_user/saved/all-posts/'),
    { username: 'rusty_user', collectionId: null, isAllPosts: true }
  );
  assert.deepEqual(
    extractSavedPageTargetFromUrl('https://www.instagram.com/rusty_user/saved/arsitektur/17992837465123456/'),
    { username: 'rusty_user', collectionId: '17992837465123456', isAllPosts: false }
  );
  assert.equal(extractSavedPageTargetFromUrl('https://www.instagram.com/rusty_user/'), null);
});

test('resolveActiveSlideIndexFromRatios identifies active Story/Highlight slide accurately', () => {
  assert.equal(resolveActiveSlideIndexFromRatios([]), -1);
  assert.equal(resolveActiveSlideIndexFromRatios([0, 0, 0]), 0);
  assert.equal(resolveActiveSlideIndexFromRatios([0.35, 0, 0]), 0);
  assert.equal(resolveActiveSlideIndexFromRatios([1, 0.42, 0]), 1);
  assert.equal(resolveActiveSlideIndexFromRatios([1, 0.99, 0]), 1);
  assert.equal(resolveActiveSlideIndexFromRatios([1, 1, 0]), 2);
  assert.equal(resolveActiveSlideIndexFromRatios([1, 1, 1]), 2);
});

test('pickMostVisibleMediaIndex picks centered and playing fullscreen Reel card', () => {
  assert.equal(pickMostVisibleMediaIndex([], 900), -1);
  assert.equal(
    pickMostVisibleMediaIndex(
      [
        { top: -850, bottom: -50, playing: false },
        { top: 40, bottom: 860, playing: true },
        { top: 920, bottom: 1740, playing: false },
      ],
      900
    ),
    1
  );
  // Two cards partially visible; prefer the one playing & more centered
  assert.equal(
    pickMostVisibleMediaIndex(
      [
        { top: -400, bottom: 320, playing: false },
        { top: 340, bottom: 1060, playing: true },
      ],
      900
    ),
    1
  );
});

test('selectHighestResolution picks maximum pixel area then bitrate', () => {
  const candidates: MediaCandidate[] = [
    {
      id: 'low',
      label: 'SD',
      width: 640,
      height: 1138,
      bitrateKbps: 1500,
      codec: 'MP4 (H.264)',
      sizeBytes: 3_000_000,
      url: '/sd.mp4',
    },
    {
      id: 'hd-low-br',
      label: '1080p Standard',
      width: 1080,
      height: 1920,
      bitrateKbps: 3800,
      codec: 'MP4 (H.264)',
      sizeBytes: 9_000_000,
      url: '/hd-std.mp4',
    },
    {
      id: 'hd-high-br',
      label: '1080p High Bitrate',
      width: 1080,
      height: 1920,
      bitrateKbps: 7400,
      codec: 'MP4 (HEVC)',
      sizeBytes: 18_000_000,
      url: '/hd-max.mp4',
    },
  ];

  const best = selectHighestResolution(candidates);
  assert.equal(best?.id, 'hd-high-br');
});

test('sanitizePathSegment blocks path traversal and forbidden OS chars', () => {
  assert.equal(sanitizePathSegment('../../etc/passwd'), 'etc_passwd');
  assert.equal(sanitizePathSegment('Material & Keramik: Q4*'), 'Material_&_Keramik_Q4');
  assert.equal(sanitizePathSegment('   ...nama_akun...  '), 'nama_akun');
});

test('validateFolderSettings rejects empty or traversal base folders in ID and EN', () => {
  const emptyId = validateFolderSettings({ ...DEFAULT_FOLDER_SETTINGS, baseFolder: '' }, 'id');
  assert.equal(emptyId.valid, false);
  assert.ok(emptyId.error?.includes('wajib diisi'));

  const emptyEn = validateFolderSettings({ ...DEFAULT_FOLDER_SETTINGS, baseFolder: '' }, 'en');
  assert.equal(emptyEn.valid, false);
  assert.ok(emptyEn.error?.includes('required'));

  const travEn = validateFolderSettings({ ...DEFAULT_FOLDER_SETTINGS, baseFolder: '../Rahasia', language: 'en' });
  assert.equal(travEn.valid, false);
  assert.ok(travEn.error?.includes('relative path'));

  assert.equal(validateFolderSettings({ ...DEFAULT_FOLDER_SETTINGS, baseFolder: '/abs/path' }).valid, false);
  assert.equal(validateFolderSettings({ ...DEFAULT_FOLDER_SETTINGS, baseFolder: 'Arsip/IG_HD' }).valid, true);
});

test('resolveCategoryFolder and buildAutoSavePath use RustySquirrel + Posts/Reels/Stories/Highlights and route saved items to true category', () => {
  assert.equal(DEFAULT_FOLDER_SETTINGS.baseFolder, 'RustySquirrel');
  assert.equal(DEFAULT_HOARD_LIMIT, 30);
  assert.equal(DEFAULT_SAVED_AUTO_UNSAVE, true);

  assert.equal(resolveCategoryFolder('post', 'photo'), 'Posts');
  assert.equal(resolveCategoryFolder('reel', 'video'), 'Reels');
  assert.equal(resolveCategoryFolder('story', 'photo'), 'Stories');
  assert.equal(resolveCategoryFolder('highlight', 'photo'), 'Highlights');
  // Saved items route automatically into Posts (photo) or Reels (video), never a separate saved/tersimpan folder
  assert.equal(resolveCategoryFolder('saved', 'photo'), 'Posts');
  assert.equal(resolveCategoryFolder('saved', 'video'), 'Reels');

  const sample: InstagramMediaItem = {
    id: 'hl-1',
    shortcode: 'HL_OakVault01',
    username: 'rusty.acorns',
    profileType: 'public',
    category: 'highlight',
    highlightName: 'Oak Harvest',
    format: 'photo',
    caption: 'Biji ek',
    takenAt: '2026-11-28',
    aspectRatio: '3:4',
    thumbnailUrl: '/assets/samples/squirrel_highlight_acorn.jpg',
    candidates: [
      {
        id: 'orig',
        label: 'Original',
        width: 1440,
        height: 1920,
        codec: 'JPEG',
        sizeBytes: 2_310_000,
        url: '/assets/samples/squirrel_highlight_acorn.jpg',
      },
    ],
  };

  const fullPath = buildAutoSavePath(sample, DEFAULT_FOLDER_SETTINGS);
  assert.equal(
    fullPath,
    'RustySquirrel/rusty.acorns/Highlights/Oak_Harvest/rusty.acorns_2026-11-28_HL_OakVault01.jpg'
  );

  const savedPhotoPath = buildAutoSavePath(
    { ...sample, id: 'sv-1', category: 'saved', highlightName: undefined, format: 'photo', shortcode: 'SV_Post01' },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(
    savedPhotoPath,
    'RustySquirrel/rusty.acorns/Posts/rusty.acorns_2026-11-28_SV_Post01.jpg'
  );

  const savedVideoPath = buildAutoSavePath(
    {
      ...sample,
      id: 'sv-2',
      category: 'saved',
      highlightName: undefined,
      format: 'video',
      shortcode: 'SV_Reel01',
      candidates: [{ id: 'vid', label: '1080p MP4', width: 1080, height: 1920, codec: 'MP4 (H.264)', sizeBytes: 5_000_000, url: '/v.mp4' }],
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(
    savedVideoPath,
    'RustySquirrel/rusty.acorns/Reels/rusty.acorns_2026-11-28_SV_Reel01.mp4'
  );

  const flatPath = buildAutoSavePath(sample, {
    ...DEFAULT_FOLDER_SETTINGS,
    baseFolder: 'Koleksi',
    groupByUsername: false,
    groupByCategory: false,
    groupHighlightSubfolder: false,
    filenameTemplate: 'shortcode_only',
  });
  assert.equal(flatPath, 'Koleksi/HL_OakVault01_1440x1920.jpg');
});

test('filterMediaItems and calculateSelectionStats handle categories and queries accurately', () => {
  const items: InstagramMediaItem[] = [
    {
      id: '1',
      shortcode: 'POST1',
      username: 'studio',
      profileType: 'private',
      category: 'post',
      format: 'photo',
      caption: 'Maket kayu',
      takenAt: '2026-12-10',
      aspectRatio: '4:3',
      thumbnailUrl: '/a.jpg',
      candidates: [{ id: 'c1', label: 'HD', width: 2000, height: 1500, codec: 'JPEG', sizeBytes: 1000, url: '/a.jpg' }],
    },
    {
      id: '2',
      shortcode: 'REEL1',
      username: 'studio',
      profileType: 'private',
      category: 'reel',
      format: 'video',
      caption: 'Survei tebing',
      takenAt: '2026-12-11',
      aspectRatio: '9:16',
      thumbnailUrl: '/b.jpg',
      candidates: [{ id: 'c2', label: 'HD', width: 1080, height: 1920, codec: 'MP4 (H.264)', sizeBytes: 5000, url: '/b.jpg' }],
    },
  ];

  assert.equal(filterMediaItems(items, 'reel', '').length, 1);
  assert.equal(filterMediaItems(items, 'all', 'maket').length, 1);
  assert.equal(filterMediaItems(items, 'story', '').length, 0);

  const stats = calculateSelectionStats(items, new Set(['1', '2']));
  assert.deepEqual(stats, { count: 2, totalBytes: 6000, photos: 1, videos: 1 });
});

test('generateExtensionPngIcon emits valid PNG signature and IHDR dimensions', () => {
  const png48 = generateExtensionPngIcon(48);
  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  assert.deepEqual(Array.from(png48.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(png48.buffer);
  assert.equal(view.getUint32(16, false), 48);
  assert.equal(view.getUint32(20, false), 48);
});

test('ZIP builder packages valid Manifest V3 with binary PNG icons, Rust shortcode crate, and zero external hosts', () => {
  const sampleBytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(sampleBytes), 0xcbf43926);

  const entries = buildExtensionZipEntries(DEFAULT_FOLDER_SETTINGS);
  const archive = createZipArchive(entries);
  const view = new DataView(archive.buffer);

  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(archive.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(archive.length - 12, true), entries.length);

  // Confirm all 3 binary PNG icons exist in ZIP under rusty-squirrel-extension/
  assert.ok(entries.some((e) => e.path === 'rusty-squirrel-extension/icons/icon16.png' && e.content instanceof Uint8Array));
  assert.ok(entries.some((e) => e.path === 'rusty-squirrel-extension/icons/icon48.png' && e.content instanceof Uint8Array));
  assert.ok(entries.some((e) => e.path === 'rusty-squirrel-extension/icons/icon128.png' && e.content instanceof Uint8Array));

  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const manifestFile = files.find((f) => f.path === 'manifest.json');
  assert.ok(manifestFile);

  const manifest = JSON.parse(manifestFile.content);
  assert.equal(manifest.manifest_version, 3);
  assert.ok(String(manifest.name).includes('Rusty Squirrel'));
  assert.equal(manifest.icons['128'], 'icons/icon128.png');
  assert.equal(manifest.options_ui?.page, 'options.html');
  assert.equal(manifest.options_ui?.open_in_tab, true);
  for (const host of manifest.host_permissions as string[]) {
    const allowed =
      host.includes('instagram.com') ||
      host.includes('cdninstagram.com') ||
      host.includes('fbcdn.net');
    assert.equal(allowed, true, `Unexpected external host permission: ${host}`);
  }

  assert.ok(files.some((f) => f.path === 'rust-core/src/shortcode.rs'));
  assert.ok(files.some((f) => f.path === 'options.html'));
  assert.ok(files.some((f) => f.path === 'options.css'));
  const optionsJs = files.find((f) => f.path === 'options.js');
  assert.ok(optionsJs);
  assert.ok(optionsJs.content.includes('rustySquirrelConfig'));

  const popupHtml = files.find((f) => f.path === 'popup.html');
  const popupJs = files.find((f) => f.path === 'popup.js');
  assert.ok(popupHtml?.content.includes('openOptionsBtn'));
  assert.ok(popupJs?.content.includes('openOptionsPage'));

  const contentScript = files.find((f) => f.path === 'content.js');
  assert.ok(contentScript);
  assert.ok(contentScript.content.includes('/api/v1/users/web_profile_info/'));
  assert.ok(contentScript.content.includes('/api/v1/feed/reels_media/?reel_ids='));
  assert.ok(contentScript.content.includes('/api/v1/feed/saved/posts/'));
  assert.ok(contentScript.content.includes('/api/v1/web/save/'));
  assert.ok(contentScript.content.includes('findPostButtonSlot'));
  assert.ok(contentScript.content.includes('syncFloatingMediaDock'));
  assert.ok(contentScript.content.includes('detectActiveSlideIndexFromDom'));
  assert.ok(contentScript.content.includes('captureVisibleStoryDomFallback'));
  assert.ok(contentScript.content.includes('extractCdnFilenameToken'));
  assert.ok(contentScript.content.includes('findActiveReelShortcode'));
  assert.ok(contentScript.content.includes('fetchActiveReelItems'));

  const bgScript = files.find((f) => f.path === 'background.js');
  assert.ok(bgScript);
  assert.ok(bgScript.content.includes('waitForDownloadComplete'));
  assert.ok(bgScript.content.includes('completedParentIds'));

  // Validate JavaScript syntax of every generated MV3 script so no template escape bugs ship
  for (const jsFile of files.filter((f) => f.language === 'javascript')) {
    assert.doesNotThrow(
      () => new vm.Script(jsFile.content, { filename: jsFile.path }),
      `Generated JS syntax error in ${jsFile.path}`
    );
  }
});

test('groupMediaItemsByParentPost, isUnsaveApiResponseOk, and computeFloatingDockPlacement behave accurately', () => {
  const groups = groupMediaItemsByParentPost([
    { id: '1_1', parentMediaId: '3001', fullMediaId: '3001_99', shortcode: 'AAA111' },
    { id: '1_2', parentMediaId: '3001', fullMediaId: '3001_99', shortcode: 'AAA111' },
    { id: '2_1', parentMediaId: '3002', fullMediaId: '3002_88', shortcode: 'BBB222' },
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].items.length, 2);
  assert.equal(groups[0].shortcode, 'AAA111');
  assert.equal(groups[1].fullMediaId, '3002_88');

  // Strict unsave response verification rejects HTML login pages & JSON status: fail
  assert.equal(isUnsaveApiResponseOk(200, 'application/json', '{"status":"ok"}'), true);
  assert.equal(isUnsaveApiResponseOk(200, 'application/json', '{"status":"fail","message":"rate_limit"}'), false);
  assert.equal(isUnsaveApiResponseOk(200, 'text/html; charset=utf-8', '<!doctype html><html>Login</html>'), false);
  assert.equal(isUnsaveApiResponseOk(400, 'application/json', '{"status":"fail"}'), false);
  assert.equal(isUnsaveApiResponseOk(200, 'application/json', '{"data":{"unsave":true}}'), true);

  // Saved page anchors cleanly at top-center on desktop; Profile & Reels anchor top-right
  assert.deepEqual(computeFloatingDockPlacement('saved', 1440), {
    anchor: 'top-center',
    top: '14px',
    left: '50%',
    transform: 'translateX(-50%)',
  });
  assert.deepEqual(computeFloatingDockPlacement('reel', 1440), {
    anchor: 'top-right',
    top: '16px',
    right: '20px',
  });
  // Story overlay has top-right Close X and no Messages widget -> stays bottom-right
  assert.deepEqual(computeFloatingDockPlacement('story', 1440), {
    anchor: 'bottom-right',
    bottom: '20px',
    right: '20px',
  });
  // Mobile narrow viewport sits cleanly above bottom nav bar
  assert.deepEqual(computeFloatingDockPlacement('saved', 390), {
    anchor: 'bottom-bar',
    bottom: '68px',
    left: '12px',
    right: '12px',
  });

  // Uniform capability flags: all 4 modes support Acorn collapse (collapsed by default) and collapsible options
  assert.deepEqual(getDockCapabilityFlags('saved', 'browser'), {
    hasAdvancedOptions: true,
    canCollapseToAcorn: true,
    defaultCollapsed: true,
    defaultAdvancedOpen: false,
  });
  assert.deepEqual(getDockCapabilityFlags('profile', 'browser'), {
    hasAdvancedOptions: true,
    canCollapseToAcorn: true,
    defaultCollapsed: true,
    defaultAdvancedOpen: false,
  });
  assert.deepEqual(getDockCapabilityFlags('story', 'browser'), {
    hasAdvancedOptions: false,
    canCollapseToAcorn: true,
    defaultCollapsed: true,
    defaultAdvancedOpen: false,
  });
  assert.deepEqual(getDockCapabilityFlags('story', 'direct_folder'), {
    hasAdvancedOptions: true,
    canCollapseToAcorn: true,
    defaultCollapsed: true,
    defaultAdvancedOpen: false,
  });
  assert.deepEqual(getDockCapabilityFlags('reel', 'direct_folder'), {
    hasAdvancedOptions: true,
    canCollapseToAcorn: true,
    defaultCollapsed: true,
    defaultAdvancedOpen: false,
  });

  // Initial collapsed preference defaults to true unless user explicitly stored '0'
  assert.equal(resolveDockInitialCollapsed(null), true);
  assert.equal(resolveDockInitialCollapsed(undefined), true);
  assert.equal(resolveDockInitialCollapsed(''), true);
  assert.equal(resolveDockInitialCollapsed('1'), true);
  assert.equal(resolveDockInitialCollapsed('0'), false);

  // Viewport clamping keeps both expanded docks and collapsed 38x38 Acorn icons on-screen
  assert.deepEqual(clampDockCoordinates(-40, -10, 280, 44, 1440, 900), { left: 8, top: 8 });
  assert.deepEqual(clampDockCoordinates(1420, 880, 280, 44, 1440, 900), { left: 1152, top: 848 });
  assert.deepEqual(clampDockCoordinates(1420, 880, 38, 38, 1440, 900), { left: 1394, top: 854 });
});

test('formatSavedBatchSummary renders Indonesian and English progress metrics accurately', () => {
  const idWithUnsave = formatSavedBatchSummary(
    {
      targetPosts: 10,
      targetFiles: 14,
      downloadedPosts: 4,
      downloadedFiles: 6,
      unsavedPosts: 3,
      autoUnsave: true,
    },
    'id'
  );
  assert.equal(
    idWithUnsave,
    'Akan diunduh: 10 post (14 file) · Terunduh: 6/14 file (4/10 post) · Ter-unsave: 3/10 post'
  );

  const idNoUnsave = formatSavedBatchSummary(
    {
      targetPosts: 5,
      targetFiles: 5,
      downloadedPosts: 5,
      downloadedFiles: 5,
      unsavedPosts: 0,
      autoUnsave: false,
    },
    'id'
  );
  assert.equal(idNoUnsave, 'Akan diunduh: 5 post (5 file) · Terunduh: 5/5 file (5/5 post)');

  const enWithUnsave = formatSavedBatchSummary(
    {
      targetPosts: 8,
      targetFiles: 12,
      downloadedPosts: 2,
      downloadedFiles: 3,
      unsavedPosts: 2,
      autoUnsave: true,
    },
    'en'
  );
  assert.equal(
    enWithUnsave,
    'Queued: 8 posts (12 files) · Downloaded: 3/12 files (2/8 posts) · Unsaved: 2/8 posts'
  );

  const enNoUnsave = formatSavedBatchSummary(
    {
      targetPosts: 3,
      targetFiles: 4,
      downloadedPosts: 0,
      downloadedFiles: 0,
      unsavedPosts: 0,
      autoUnsave: false,
    },
    'en'
  );
  assert.equal(enNoUnsave, 'Queued: 3 posts (4 files) · Downloaded: 0/4 files (0/3 posts)');
});

test('shouldPreserveFloatingDock prevents Saved dock reset during post modal open/close & active batch', () => {
  // Active batch navigating to /p/<sc>/ or /reel/<sc>/ modal -> MUST preserve Saved dock
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'saved',
      nextMode: null,
      savedBatchRunning: true,
      hasOpenPostDialog: true,
      pathname: '/p/DD9xK2pL8mQ/',
    }),
    true
  );
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'saved',
      nextMode: 'reel',
      savedBatchRunning: true,
      hasOpenPostDialog: true,
      pathname: '/reel/RL_Kyoto92/',
    }),
    true
  );
  // Idle user viewing a post modal over /saved/ -> preserve Saved dock
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'saved',
      nextMode: null,
      savedBatchRunning: false,
      hasOpenPostDialog: true,
      pathname: '/p/DD9xK2pL8mQ/',
    }),
    true
  );
  // Idle user navigating away to Home / profile (no post modal) -> allow removal
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'saved',
      nextMode: null,
      savedBatchRunning: false,
      hasOpenPostDialog: false,
      pathname: '/nadia.arsitektur/',
    }),
    false
  );
  // Non-saved docks follow normal routing
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'reel',
      nextMode: null,
      savedBatchRunning: false,
      hasOpenPostDialog: true,
      pathname: '/p/DD9xK2pL8mQ/',
    }),
    false
  );
});

test('mergeDownloadHistory and computeDownloadStats deduplicate, cap, and aggregate local stats accurately', () => {
  const e1: DownloadHistoryEntry = {
    id: 'dl-1',
    timestamp: '2026-12-12T04:00:00.000Z',
    username: 'nadia.arsitektur',
    category: 'saved',
    shortcode: 'AAA111',
    parentMediaId: '1001',
    format: 'photo',
    filename: 'Rusty Squirrel/nadia.arsitektur/tersimpan/a.jpg',
    source: 'saved',
    unsaved: true,
  };
  const e2: DownloadHistoryEntry = {
    id: 'dl-2',
    timestamp: '2026-12-12T04:05:00.000Z',
    username: 'nadia.arsitektur',
    category: 'reel',
    shortcode: 'BBB222',
    parentMediaId: '1002',
    format: 'video',
    filename: 'Rusty Squirrel/nadia.arsitektur/reels/b.mp4',
    source: 'reel',
    unsaved: false,
  };

  const merged = mergeDownloadHistory([e1], [e2, e1], 2);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'dl-2');
  assert.equal(merged[1].id, 'dl-1');

  const stats = computeDownloadStats([e1, e2]);
  assert.equal(stats.totalFiles, 2);
  assert.equal(stats.totalPhotos, 1);
  assert.equal(stats.totalVideos, 1);
  assert.equal(stats.totalUnsaved, 1);
  assert.equal(stats.byCategory.saved, 1);
  assert.equal(stats.byCategory.reel, 1);
  assert.equal(stats.byUsername['nadia.arsitektur'], 2);
  assert.equal(stats.lastDownloadAt, '2026-12-12T04:05:00.000Z');
});

test('resolveExactMediaPk prevents IEEE-754 float64 precision loss on 19-digit Instagram PKs', () => {
  // Real 2026 Instagram 19-digit media IDs where JSON.parse rounds item.pk
  assert.equal(
    resolveExactMediaPk({
      id: '4049877399729914252_50510990423',
      pk: 4049877399729914400,
      shortcode: 'Dg0DgmyyMGM',
    }),
    '4049877399729914252'
  );
  assert.equal(
    resolveExactMediaPk({
      id: '4047421745909050440_1523812643',
      pk: 4047421745909050400,
      shortcode: 'DgrVKI9GaxI',
    }),
    '4047421745909050440'
  );
  // Even without item.id string, BigInt shortcode decoding recovers the exact 19-digit PK
  assert.equal(
    resolveExactMediaPk({
      pk: 4049877399729914400,
      shortcode: 'Dg0DgmyyMGM',
    }),
    '4049877399729914252'
  );
});

test('optional download mode defaults, zip bundle naming, and relative folder normalization work accurately', () => {
  // Default downloadMode MUST stay standard browser so existing workflow is unchanged unless user opts in
  assert.equal(DEFAULT_FOLDER_SETTINGS.downloadMode, 'browser');

  assert.equal(
    buildZipBundleFilename('saved', 'nadia.arsitektur', 5, '2026-12-11'),
    'rusty_squirrel_saved_nadia.arsitektur_2026-12-11_5files.zip'
  );
  assert.equal(
    buildZipBundleFilename('popup', 'studio.kriya', 24, '2026-12-11', 2, 3),
    'rusty_squirrel_popup_studio.kriya_2026-12-11_24files_part2.zip'
  );
  assert.equal(
    buildZipBundleFilename('post', 'user/bad:name', 1, '2026-12-11'),
    'rusty_squirrel_post_user_bad_name_2026-12-11_1files.zip'
  );

  // When chosen local folder matches baseFolder, avoid duplicate nested folder segment
  assert.deepEqual(
    normalizeRelativeFolderParts(
      'Rusty Squirrel/nadia.arsitektur/postingan/photo.jpg',
      'Rusty Squirrel'
    ),
    { dirs: ['nadia.arsitektur', 'postingan'], filename: 'photo.jpg' }
  );
  assert.deepEqual(
    normalizeRelativeFolderParts(
      'Rusty Squirrel/nadia.arsitektur/postingan/photo.jpg',
      'Instagram Backup'
    ),
    { dirs: ['Rusty Squirrel', 'nadia.arsitektur', 'postingan'], filename: 'photo.jpg' }
  );
  // Path traversal segments are stripped safely
  assert.deepEqual(
    normalizeRelativeFolderParts('../secret/Rusty Squirrel/a.jpg', 'Rusty Squirrel'),
    { dirs: ['secret', 'Rusty Squirrel'], filename: 'a.jpg' }
  );
});

test('pickUnsaveConfirmButtonIndex picks full-unsave Remove/Hapus over Remove from collection and ignores Cancel', () => {
  // Exact 3-button English Instagram Collection modal: ["Remove from collection", "Remove", "Cancel"]
  assert.equal(
    pickUnsaveConfirmButtonIndex(['Remove from collection', 'Remove', 'Cancel']),
    1
  );
  // Exact 3-button Indonesian Instagram Collection modal
  assert.equal(
    pickUnsaveConfirmButtonIndex(['Hapus dari koleksi', 'Hapus', 'Batal']),
    1
  );
  // 2-button modal ("Remove from saved" / "Cancel")
  assert.equal(
    pickUnsaveConfirmButtonIndex(['Remove from saved', 'Cancel']),
    0
  );
  // Collection-only modal fallback when full-unsave button does not exist
  assert.equal(
    pickUnsaveConfirmButtonIndex(['Remove from collection', 'Cancel']),
    0
  );
  // Never clicks Cancel or unrelated dialog buttons
  assert.equal(pickUnsaveConfirmButtonIndex(['Cancel', 'Learn more']), -1);
  assert.equal(pickUnsaveConfirmButtonIndex(['Batal', 'Tutup']), -1);
});

test('extractProfileTargetFromUrl matches profile tabs and excludes non-profile/saved/reserved Instagram routes', () => {
  assert.deepEqual(extractProfileTargetFromUrl('https://www.instagram.com/nadia.arsitektur/'), {
    username: 'nadia.arsitektur',
    tab: 'posts',
  });
  assert.deepEqual(extractProfileTargetFromUrl('https://www.instagram.com/wtf.post.id/reels/'), {
    username: 'wtf.post.id',
    tab: 'reels',
  });
  assert.deepEqual(extractProfileTargetFromUrl('https://www.instagram.com/studio_kriya/tagged/'), {
    username: 'studio_kriya',
    tab: 'tagged',
  });

  // Must exclude home, explore, fullscreen reels, posts, stories, saved, direct, accounts
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/explore/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/reels/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/reels/DgPk1kVE6KP/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/p/DgPk1kVE6KP/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/nadia.arsitektur/p/DgPk1kVE6KP/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/nadia.arsitektur/reel/DgPk1kVE6KP/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/wtf.post.id/saved/all-posts/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/wtf.post.id/saved/be/17881028545071642/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/stories/nadia.arsitektur/12345/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/direct/inbox/'), null);
  assert.equal(extractProfileTargetFromUrl('https://www.instagram.com/accounts/edit/'), null);
  assert.equal(extractProfileTargetFromUrl('https://example.com/nadia.arsitektur/'), null);
});

test('shouldShowPopupAutoUnsave is strictly true only on Saved Posts and Collection pages', () => {
  assert.equal(shouldShowPopupAutoUnsave('https://www.instagram.com/wtf.post.id/saved/all-posts/'), true);
  assert.equal(shouldShowPopupAutoUnsave('https://www.instagram.com/wtf.post.id/saved/be/17881028545071642/'), true);
  assert.equal(shouldShowPopupAutoUnsave('https://www.instagram.com/wtf.post.id/saved/'), true);

  assert.equal(shouldShowPopupAutoUnsave('https://www.instagram.com/wtf.post.id/'), false);
  assert.equal(shouldShowPopupAutoUnsave('https://www.instagram.com/wtf.post.id/reels/'), false);
  assert.equal(shouldShowPopupAutoUnsave('https://www.instagram.com/p/DgPk1kVE6KP/'), false);
  assert.equal(shouldShowPopupAutoUnsave('https://www.instagram.com/reels/DgPk1kVE6KP/'), false);
  assert.equal(shouldShowPopupAutoUnsave('https://www.instagram.com/stories/wtf.post.id/123/'), false);
  assert.equal(shouldShowPopupAutoUnsave('https://www.instagram.com/'), false);
});

test('computeFloatingDockPlacement and shouldPreserveFloatingDock support profile mode cleanly', () => {
  assert.deepEqual(computeFloatingDockPlacement('profile', 1440), {
    anchor: 'top-right',
    top: '16px',
    right: '20px',
  });
  assert.deepEqual(computeFloatingDockPlacement('profile', 390), {
    anchor: 'bottom-bar',
    bottom: '68px',
    left: '12px',
    right: '12px',
  });
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'profile',
      nextMode: null,
      savedBatchRunning: false,
      profileBatchRunning: true,
      hasOpenPostDialog: false,
      pathname: '/nadia.arsitektur/',
    }),
    true
  );
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'profile',
      nextMode: null,
      savedBatchRunning: false,
      profileBatchRunning: false,
      hasOpenPostDialog: true,
      pathname: '/nadia.arsitektur/p/DgPk1kVE6KP/',
    }),
    true
  );
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'profile',
      nextMode: null,
      savedBatchRunning: false,
      profileBatchRunning: false,
      hasOpenPostDialog: false,
      pathname: '/explore/',
    }),
    false
  );
});

test('shouldCleanupModalOverlay catches stray overlays from Ad/Sponsored Reels and unfocused background tabs', () => {
  // Even when findActivePostDialog() is null (e.g. broken Ad Reel overlay), visible dialog or Close button MUST trigger cleanup
  assert.equal(
    shouldCleanupModalOverlay({
      hasPostDialog: false,
      anyVisibleDialogCount: 1,
      hasCloseButton: false,
      currentUrl: 'https://www.instagram.com/wtf.post.id/saved/all-posts/',
      startedUrl: 'https://www.instagram.com/wtf.post.id/saved/all-posts/',
    }),
    true
  );
  assert.equal(
    shouldCleanupModalOverlay({
      hasPostDialog: false,
      anyVisibleDialogCount: 0,
      hasCloseButton: true,
      currentUrl: 'https://www.instagram.com/wtf.post.id/saved/all-posts/',
      startedUrl: 'https://www.instagram.com/wtf.post.id/saved/all-posts/',
    }),
    true
  );
  // Route drift to /p/... or /reel/... triggers cleanup even if dialog already disappeared
  assert.equal(
    shouldCleanupModalOverlay({
      hasPostDialog: false,
      anyVisibleDialogCount: 0,
      hasCloseButton: false,
      currentUrl: 'https://www.instagram.com/reel/DRKX-OODDPh/',
      startedUrl: 'https://www.instagram.com/wtf.post.id/saved/all-posts/',
    }),
    true
  );
  // Clean Saved page -> no cleanup needed
  assert.equal(
    shouldCleanupModalOverlay({
      hasPostDialog: false,
      anyVisibleDialogCount: 0,
      hasCloseButton: false,
      currentUrl: 'https://www.instagram.com/wtf.post.id/saved/all-posts/',
      startedUrl: 'https://www.instagram.com/wtf.post.id/saved/all-posts/',
    }),
    false
  );
});

test('decideSavedTileScrollAction scrolls for tiles 31..100+ and aborts cleanly when stagnant or stopped', () => {
  assert.equal(
    decideSavedTileScrollAction({
      foundTile: true,
      step: 2,
      maxSteps: 14,
      stagnantSteps: 0,
      maxStagnantSteps: 3,
      stopRequested: false,
    }),
    'found'
  );
  assert.equal(
    decideSavedTileScrollAction({
      foundTile: false,
      step: 1,
      maxSteps: 14,
      stagnantSteps: 1,
      maxStagnantSteps: 3,
      stopRequested: false,
    }),
    'scroll'
  );
  assert.equal(
    decideSavedTileScrollAction({
      foundTile: false,
      step: 4,
      maxSteps: 14,
      stagnantSteps: 3,
      maxStagnantSteps: 3,
      stopRequested: false,
    }),
    'abort'
  );
  assert.equal(
    decideSavedTileScrollAction({
      foundTile: false,
      step: 1,
      maxSteps: 14,
      stagnantSteps: 0,
      maxStagnantSteps: 3,
      stopRequested: true,
    }),
    'abort'
  );
});

test('isVideoOnlyPostGroup & partitionVideoOnlyPostGroups skip pure-video posts while keeping mixed photo+video carousels', () => {
  assert.equal(isVideoOnlyPostGroup([]), false);
  assert.equal(isVideoOnlyPostGroup([{ format: 'video' }]), true);
  assert.equal(isVideoOnlyPostGroup([{ format: 'video' }, { format: 'video' }]), true);
  assert.equal(isVideoOnlyPostGroup([{ format: 'photo' }]), false);
  assert.equal(isVideoOnlyPostGroup([{ format: 'photo' }, { format: 'photo' }]), false);
  assert.equal(isVideoOnlyPostGroup([{ format: 'photo' }, { format: 'video' }]), false);
  assert.equal(isVideoOnlyPostGroup([{ format: 'video' }, { format: 'photo' }]), false);

  const rawItems = [
    // Single video / Reel -> SKIP when enabled
    { id: 'v1', parentMediaId: 'post_reel', shortcode: 'REEL1', format: 'video' },
    // Video-only carousel (2 videos) -> SKIP when enabled
    { id: 'vc1', parentMediaId: 'post_vcar', shortcode: 'VCAR1', format: 'video' },
    { id: 'vc2', parentMediaId: 'post_vcar', shortcode: 'VCAR1', format: 'video' },
    // Single photo -> KEEP
    { id: 'p1', parentMediaId: 'post_photo', shortcode: 'PHOT1', format: 'photo' },
    // Photo carousel -> KEEP
    { id: 'pc1', parentMediaId: 'post_pcar', shortcode: 'PCAR1', format: 'photo' },
    { id: 'pc2', parentMediaId: 'post_pcar', shortcode: 'PCAR1', format: 'photo' },
    // Mixed photo + video carousel -> KEEP ALL slides!
    { id: 'mx1', parentMediaId: 'post_mixed', shortcode: 'MIXD1', format: 'photo' },
    { id: 'mx2', parentMediaId: 'post_mixed', shortcode: 'MIXD1', format: 'video' },
  ];

  const grouped = groupMediaItemsByParentPost(rawItems);
  assert.equal(grouped.length, 5);

  // Disabled (default): keep all 5 posts (8 files)
  const disabledRes = partitionVideoOnlyPostGroups(grouped, false);
  assert.equal(disabledRes.keptGroups.length, 5);
  assert.equal(disabledRes.keptItems.length, 8);
  assert.equal(disabledRes.skippedPostsCount, 0);
  assert.equal(disabledRes.skippedFilesCount, 0);

  // Enabled: skip only post_reel (1 file) and post_vcar (2 files); keep photo, photo carousel, and mixed carousel!
  const enabledRes = partitionVideoOnlyPostGroups(grouped, true);
  assert.deepEqual(
    enabledRes.keptGroups.map((g) => g.parentMediaId),
    ['post_photo', 'post_pcar', 'post_mixed']
  );
  assert.deepEqual(
    enabledRes.skippedGroups.map((g) => g.parentMediaId),
    ['post_reel', 'post_vcar']
  );
  assert.equal(enabledRes.keptItems.length, 5);
  assert.equal(enabledRes.skippedPostsCount, 2);
  assert.equal(enabledRes.skippedFilesCount, 3);
  assert.ok(enabledRes.keptItems.some((it) => it.id === 'mx2' && it.format === 'video'));
});

test('enqueuePostDownloadJob, computePostButtonVisualState & buildDownloadedShortcodeSet enforce FIFO order, deduplication, private shortcode normalization, and persistent downloaded state', () => {
  const private39 = 'DD9xK2pL8mQ1234567890abcdefghijklmnopqr';
  assert.equal(normalizeShortcodeKey(private39), 'DD9xK2pL8mQ');
  assert.equal(normalizeShortcodeKey('B9J9JZ-hpw8'), 'B9J9JZ-hpw8');

  // Build persistent downloaded set from history (including 11-char API code)
  const downloaded = buildDownloadedShortcodeSet([
    { shortcode: 'DD9xK2pL8mQ' },
    { shortcode: '' },
    { shortcode: null },
  ]);
  const failed = new Set<string>(['FAIL_POST01']);

  // Private 39-char URL matches 11-char history entry immediately -> 'downloaded'
  assert.deepEqual(
    computePostButtonVisualState(private39, null, [], downloaded, failed),
    { state: 'downloaded', queuePosition: 0 }
  );
  assert.deepEqual(
    computePostButtonVisualState('FAIL_POST01', null, [], downloaded, failed),
    { state: 'failed', queuePosition: 0 }
  );
  assert.deepEqual(
    computePostButtonVisualState('NEW_POST_01', null, [], downloaded, failed),
    { state: 'idle', queuePosition: 0 }
  );

  // Enqueue multiple posts in FIFO order while ACTIVE_001 is downloading
  let queue: { shortcode: string; category: 'post' | 'reel' }[] = [];
  const active = 'ACTIVE_0001';

  // Duplicate click on currently active post is ignored
  const dupActive = enqueuePostDownloadJob(queue, active, { shortcode: active, category: 'post' });
  assert.equal(dupActive.added, false);
  assert.equal(dupActive.queue.length, 0);

  // Add Post A, then Post B (private 39-char), then try duplicate of Post B via 11-char
  const r1 = enqueuePostDownloadJob(queue, active, { shortcode: 'POST_AAAAA1', category: 'post' });
  assert.equal(r1.added, true);
  assert.equal(r1.position, 1);
  queue = r1.queue;

  const r2 = enqueuePostDownloadJob(queue, active, { shortcode: private39, category: 'reel' });
  assert.equal(r2.added, true);
  assert.equal(r2.position, 2);
  queue = r2.queue;

  const r2Dup = enqueuePostDownloadJob(queue, active, { shortcode: 'DD9xK2pL8mQ', category: 'reel' });
  assert.equal(r2Dup.added, false);
  assert.equal(r2Dup.position, 2);
  assert.equal(r2Dup.queue.length, 2);

  // State precedence: downloading > queued > downloaded > failed > idle
  assert.deepEqual(
    computePostButtonVisualState(active, active, queue, downloaded, failed),
    { state: 'downloading', queuePosition: 0 }
  );
  assert.deepEqual(
    computePostButtonVisualState('POST_AAAAA1', active, queue, downloaded, failed),
    { state: 'queued', queuePosition: 1 }
  );
  // Even though DD9xK2pL8mQ is already in `downloaded`, re-enqueueing shows `queued #2`
  assert.deepEqual(
    computePostButtonVisualState('DD9xK2pL8mQ', active, queue, downloaded, failed),
    { state: 'queued', queuePosition: 2 }
  );
});

test('computeFileProgressPercent, formatCompactByteSize & formatLiveFileProgressLabel format live per-file telemetry cleanly', () => {
  assert.equal(computeFileProgressPercent(0, 0), null);
  assert.equal(computeFileProgressPercent(1024, -1), null);
  assert.equal(computeFileProgressPercent(0, 1000), 0);
  assert.equal(computeFileProgressPercent(500, 1000), 50);
  assert.equal(computeFileProgressPercent(1500, 1000), 100);

  assert.equal(formatCompactByteSize(0), '0 B');
  assert.equal(formatCompactByteSize(512), '512 B');
  assert.equal(formatCompactByteSize(46 * 1024), '46.0 KB');
  assert.equal(formatCompactByteSize(512 * 1024), '512 KB');
  assert.equal(formatCompactByteSize(4.2 * 1024 * 1024), '4.2 MB');
  assert.equal(formatCompactByteSize(1.25 * 1024 * 1024 * 1024), '1.25 GB');

  // Known totalBytes -> shows File N/Total · name · MB / MB (%)
  assert.equal(
    formatLiveFileProgressLabel(
      {
        fileIndex: 4,
        totalFiles: 18,
        filename: 'Rusty Squirrel/nadia/reels/reel_abc.mp4',
        bytesReceived: Math.round(4.2 * 1024 * 1024),
        totalBytes: Math.round(11.8 * 1024 * 1024),
        phase: 'downloading',
      },
      'id'
    ),
    'File 4/18 · reel_abc.mp4 · 4.2 MB / 11.8 MB (36%)'
  );

  // Unknown totalBytes -> shows transferred bytes without NaN
  assert.equal(
    formatLiveFileProgressLabel(
      {
        fileIndex: 2,
        totalFiles: 5,
        filename: 'photo_01.jpg',
        bytesReceived: 512 * 1024,
        totalBytes: 0,
        phase: 'downloading',
      },
      'en'
    ),
    'File 2/5 · photo_01.jpg · 512 KB'
  );

  // Zero bytes & unknown total -> localized Starting/Memulai
  assert.equal(
    formatLiveFileProgressLabel(
      {
        fileIndex: 1,
        totalFiles: 3,
        filename: 'clip.mp4',
        bytesReceived: 0,
        totalBytes: 0,
        phase: 'downloading',
      },
      'id'
    ),
    'File 1/3 · clip.mp4 · Memulai...'
  );

  // Zip packing phase -> localized label
  assert.equal(
    formatLiveFileProgressLabel(
      {
        fileIndex: 10,
        totalFiles: 10,
        filename: 'bundle.zip',
        bytesReceived: 0,
        totalBytes: 0,
        phase: 'zip_pack',
      },
      'id'
    ),
    'Mengemas .zip (10 file) · bundle.zip'
  );
  assert.equal(
    formatLiveFileProgressLabel(
      {
        fileIndex: 10,
        totalFiles: 10,
        filename: 'bundle.zip',
        bytesReceived: 0,
        totalBytes: 0,
        phase: 'zip_pack',
      },
      'en'
    ),
    'Packing .zip (10 files) · bundle.zip'
  );

  // Very long filename is truncated cleanly preserving extension
  const longLabel = formatLiveFileProgressLabel(
    {
      fileIndex: 1,
      totalFiles: 1,
      filename: 'very_long_username_2026_12_13_ABCDEFGHIJK_slide1_extra_suffix.mp4',
      bytesReceived: 1024 * 1024,
      totalBytes: 2 * 1024 * 1024,
      phase: 'complete',
    },
    'en'
  );
  assert.ok(longLabel.includes('…'));
  assert.ok(longLabel.includes('.mp4'));
  assert.ok(longLabel.includes('50%'));
});

test('priority-preserving diagnostic log buffer never drops early error/fail lines during large batches', () => {
  assert.equal(DEFAULT_MAX_DIAG_LOGS, 1500);
  assert.equal(isProtectedDiagLogLine('[05:57:06.494] [FILE] 12/180 OK foo.jpg (200 KB)'), false);
  assert.equal(isProtectedDiagLogLine('[05:57:06.494] [FILE] 12/180 ERR foo.jpg · HTTP 403'), true);
  assert.equal(isProtectedDiagLogLine('[05:57:06.495] [DIRECT] Post 12/100 sc=ABC -> ok=false filesOk=0'), true);
  assert.equal(isProtectedDiagLogLine('[05:59:10.831] [SUMMARY] Saved Hoard done: 97/100 posts'), true);
  assert.equal(isProtectedDiagLogLine('[05:59:10.832] [FAIL] Download #12/100 @u sc=ABC (0/1 files)'), true);

  // Simulate small buffer limit=5 with early error followed by many routine OK lines
  let logs: string[] = [];
  logs = appendDiagLogLine(logs, '[05:00:01] [SCAN] Found 100 posts (180 HD files)', 5);
  logs = appendDiagLogLine(logs, '[05:00:02] [FILE] 1/180 OK first.jpg (100 KB)', 5);
  logs = appendDiagLogLine(logs, '[05:00:03] [FILE] 2/180 ERR broken.mp4 · HTTP 403', 5);
  logs = appendDiagLogLine(logs, '[05:00:04] [FILE] 3/180 OK third.jpg (110 KB)', 5);
  logs = appendDiagLogLine(logs, '[05:00:05] [FILE] 4/180 OK fourth.jpg (120 KB)', 5);
  logs = appendDiagLogLine(logs, '[05:00:06] [FILE] 5/180 OK fifth.jpg (130 KB)', 5);
  logs = appendDiagLogLine(logs, '[05:00:07] [FILE] 6/180 OK sixth.jpg (140 KB)', 5);

  assert.equal(logs.length, 5);
  assert.ok(logs.some((l) => l.includes('[SCAN] Found 100 posts')), 'SCAN line must survive');
  assert.ok(logs.some((l) => l.includes('ERR broken.mp4')), 'ERR line must survive routine OK churn');
  assert.ok(!logs.some((l) => l.includes('first.jpg')), 'Oldest routine OK line should be evicted first');
  assert.ok(!logs.some((l) => l.includes('third.jpg')), 'Second routine OK line should be evicted next');
});

test('formatBatchFailureSummaryLines emits clear [SUMMARY] and actionable [FAIL] entries with URLs', () => {
  const lines = formatBatchFailureSummaryLines({
    scope: 'saved',
    targetPosts: 100,
    targetFiles: 180,
    donePosts: 97,
    doneFiles: 175,
    autoUnsave: true,
    unsavedPosts: 96,
    eligibleUnsavePosts: 97,
    failedDownloads: [
      {
        postIndex: 12,
        totalPosts: 100,
        username: 'rusty.acorns',
        shortcode: 'CxFailPost1',
        filesOk: 0,
        filesTotal: 2,
        reason: 'HTTP 403',
      },
      {
        postIndex: 44,
        totalPosts: 100,
        username: 'oakhollow.vault',
        shortcode: 'CxFailPost2',
        filesOk: 1,
        filesTotal: 3,
        reason: 'partial slides failed',
      },
    ],
    failedUnsaves: [
      {
        postIndex: 61,
        totalPosts: 100,
        shortcode: 'CxUnsaveErr',
        method: 'dom',
        status: 0,
      },
    ],
  });

  assert.equal(lines.length, 4);
  assert.equal(lines[0].tag, 'SUMMARY');
  assert.ok(lines[0].message.includes('97/100 posts (175/180 files)'));
  assert.ok(lines[0].message.includes('failedDownloads=2'));
  assert.ok(lines[0].message.includes('unsaved=96/97'));
  assert.ok(lines[0].message.includes('failedUnsave=1'));

  assert.equal(lines[1].tag, 'FAIL');
  assert.ok(lines[1].message.includes('Download #12/100 @rusty.acorns sc=CxFailPost1 (0/2 files)'));
  assert.ok(lines[1].message.includes('HTTP 403'));
  assert.ok(lines[1].message.includes('https://www.instagram.com/p/CxFailPost1/'));

  assert.equal(lines[2].tag, 'FAIL');
  assert.ok(lines[2].message.includes('Download #44/100 @oakhollow.vault sc=CxFailPost2 (1/3 files)'));

  assert.equal(lines[3].tag, 'FAIL');
  assert.ok(lines[3].message.includes('Unsave #61/100 sc=CxUnsaveErr'));
  assert.ok(lines[3].message.includes('https://www.instagram.com/p/CxUnsaveErr/'));
});

test('resolvePostContainerShortcode prefers modal URL on Saved/Profile dialogs and container links on feed articles', () => {
  // Saved modal dialog: URL holds active post shortcode, even if comments contain other /p/ links
  assert.deepEqual(
    resolvePostContainerShortcode({
      isDialog: true,
      locationUrl: 'https://www.instagram.com/p/DD9xK2pL8mQ/?img_index=1',
      containerHrefs: [
        'https://www.instagram.com/p/COMMENT_LINK/',
        'https://www.instagram.com/p/DD9xK2pL8mQ/',
      ],
    }),
    { shortcode: 'DD9xK2pL8mQ', category: 'post' }
  );

  // Reel modal opened from Saved grid detects reel category from locationUrl
  assert.deepEqual(
    resolvePostContainerShortcode({
      isDialog: true,
      locationUrl: 'https://www.instagram.com/reel/RL_AutumnOak92/',
      containerHrefs: [],
    }),
    { shortcode: 'RL_AutumnOak92', category: 'reel' }
  );

  // Modal without /p/ or /reel/ URL falls back to first valid container link
  assert.deepEqual(
    resolvePostContainerShortcode({
      isDialog: true,
      locationUrl: 'https://www.instagram.com/oakhollow.vault/saved/all-posts/',
      containerHrefs: ['https://www.instagram.com/p/FALLBACK_SC1/'],
    }),
    { shortcode: 'FALLBACK_SC1', category: 'post' }
  );

  // Feed <article> prefers its own container href over page URL
  assert.deepEqual(
    resolvePostContainerShortcode({
      isDialog: false,
      locationUrl: 'https://www.instagram.com/',
      containerHrefs: ['https://www.instagram.com/rusty.acorns/p/FEED_POST_1/'],
    }),
    { shortcode: 'FEED_POST_1', category: 'post' }
  );
});

test('resolveDirectFolderDisplayState computes visibility and ready/reconfirm/unpicked states accurately', () => {
  assert.deepEqual(
    resolveDirectFolderDisplayState({
      downloadMode: 'browser',
      supportsFsApi: true,
      metaName: 'RustySquirrel',
      metaSource: 'extension',
      extGranted: true,
    }),
    { visible: false, canPick: false, folderName: '', status: 'unpicked' }
  );

  assert.deepEqual(
    resolveDirectFolderDisplayState({
      downloadMode: 'direct_folder',
      supportsFsApi: false,
      metaName: '',
      metaSource: null,
      extGranted: false,
    }),
    { visible: true, canPick: false, folderName: '', status: 'unsupported' }
  );

  assert.deepEqual(
    resolveDirectFolderDisplayState({
      downloadMode: 'direct_folder',
      supportsFsApi: true,
      metaName: 'RustySquirrel',
      metaSource: 'extension',
      extGranted: true,
    }),
    { visible: true, canPick: true, folderName: 'RustySquirrel', status: 'ready' }
  );

  assert.deepEqual(
    resolveDirectFolderDisplayState({
      downloadMode: 'direct_folder',
      supportsFsApi: true,
      metaName: 'RustySquirrel',
      metaSource: 'extension',
      extGranted: false,
    }),
    { visible: true, canPick: true, folderName: 'RustySquirrel', status: 'reconfirm' }
  );

  assert.deepEqual(
    resolveDirectFolderDisplayState({
      downloadMode: 'direct_folder',
      supportsFsApi: true,
      metaName: 'IG Archive',
      metaSource: 'instagram',
      extGranted: false,
    }),
    { visible: true, canPick: true, folderName: 'IG Archive', status: 'ready' }
  );

  assert.deepEqual(
    resolveDirectFolderDisplayState({
      downloadMode: 'direct_folder',
      supportsFsApi: true,
      metaName: '',
      metaSource: null,
      extGranted: false,
    }),
    { visible: true, canPick: true, folderName: '', status: 'unpicked' }
  );
});

test('decideUnsaveConfirmAction confirms normally and cancels 2-click collection prompt when skipCollectionUnsave is ON', () => {
  assert.deepEqual(decideUnsaveConfirmAction(['Remove from collection', 'Cancel'], false), {
    action: 'confirm',
    buttonIndex: 0,
  });
  assert.deepEqual(decideUnsaveConfirmAction(['Remove from collection', 'Cancel'], true), {
    action: 'cancel_keep_saved',
    buttonIndex: 1,
  });
  assert.deepEqual(decideUnsaveConfirmAction(['Hapus dari koleksi', 'Batal'], true), {
    action: 'cancel_keep_saved',
    buttonIndex: 1,
  });
  // If a dialog has confirm but no Cancel button text, still returns cancel_keep_saved (-1) so Escape fallback triggers
  assert.deepEqual(decideUnsaveConfirmAction(['Remove'], true), {
    action: 'cancel_keep_saved',
    buttonIndex: -1,
  });
  assert.deepEqual(decideUnsaveConfirmAction(['OK', 'Details'], false), {
    action: 'none',
    buttonIndex: -1,
  });
});

test('hasSavedCollectionMembership detects collection items from API metadata or active collection URL', () => {
  assert.equal(hasSavedCollectionMembership(['180123456789'], null), true);
  assert.equal(hasSavedCollectionMembership([], '180123456789'), true);
  assert.equal(hasSavedCollectionMembership([], null), false);
  assert.equal(hasSavedCollectionMembership(undefined, null), false);
});

test('classifySavedReviewKeyEvent handles Y, N, Escape and ignores unsafe/busy/editable contexts', () => {
  const base = {
    key: 'y',
    hasModifier: false,
    isRepeat: false,
    isEditableTarget: false,
    reviewActive: true,
    busy: false,
    batchRunning: false,
    hasOpenPostDialog: true,
  };
  assert.equal(classifySavedReviewKeyEvent(base), 'stash_unsave_next');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'Y' }), 'stash_unsave_next');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'n' }), 'skip_next');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'N' }), 'skip_next');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'Escape' }), 'exit');
  // Escape still exits even when modal is closed or busy
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'Escape', hasOpenPostDialog: false, busy: true }), 'exit');
  // Guardrails: ignore modifiers, repeats, inputs, closed modal, busy, batchRunning, inactive
  assert.equal(classifySavedReviewKeyEvent({ ...base, hasModifier: true }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, isRepeat: true }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, isEditableTarget: true }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, busy: true }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, batchRunning: true }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, hasOpenPostDialog: false }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, reviewActive: false }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'a' }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'h' }), 'next_slide');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'H' }), 'next_slide');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'h', hasOpenPostDialog: false }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'h', isEditableTarget: true }), 'ignore');
  assert.equal(classifySavedReviewKeyEvent({ ...base, key: 'h', busy: true }), 'ignore');
  // Last-post lock: Y/N must NEVER re-stash or skip once reachedEnd is true, while H still views slides and Escape still exits
  assert.equal(classifySavedReviewKeyEvent({ ...base, reachedEnd: true, key: 'y' }), 'end_reached');
  assert.equal(classifySavedReviewKeyEvent({ ...base, reachedEnd: true, key: 'N' }), 'end_reached');
  assert.equal(classifySavedReviewKeyEvent({ ...base, reachedEnd: true, key: 'h' }), 'next_slide');
  assert.equal(classifySavedReviewKeyEvent({ ...base, reachedEnd: true, hasOpenPostDialog: false, key: 'y' }), 'end_reached');
  assert.equal(classifySavedReviewKeyEvent({ ...base, reachedEnd: true, key: 'Escape' }), 'exit');
});

test('pickModalNextPostButtonIndex selects outer modal Next Post button and ignores Carousel Next Slide & Previous', () => {
  const dialogRect = { left: 220, right: 1220, top: 60, bottom: 840, width: 1000, height: 780 };
  const viewportWidth = 1440;
  // Carousel slide "Next" inside media frame (x=760) vs outer modal Next Post button (x=1390)
  assert.equal(
    pickModalNextPostButtonIndex(
      [
        { label: 'Go back', centerX: 50, centerY: 450, isOutsidePostCard: true, insideMediaFrame: false },
        { label: 'Next', centerX: 760, centerY: 450, isOutsidePostCard: false, insideMediaFrame: true },
        { label: 'Berikutnya', centerX: 1390, centerY: 450, isOutsidePostCard: true, insideMediaFrame: false },
      ],
      dialogRect,
      viewportWidth
    ),
    2
  );
  // Last post: only Carousel Next Slide exists -> must return -1 (do NOT click carousel arrow as next post!)
  assert.equal(
    pickModalNextPostButtonIndex(
      [{ label: 'Next', centerX: 760, centerY: 450, isOutsidePostCard: false, insideMediaFrame: true }],
      dialogRect,
      viewportWidth
    ),
    -1
  );
});

test('pickModalNextSlideButtonIndex picks inner Carousel Next Slide and never clicks outer Modal Next Post', () => {
  const wideDialog = { left: 220, right: 1220, width: 1000 };
  const viewportWidth = 1440;
  // Wide split modal with both outer Next Post (x=1390) and inner Carousel Next Slide (x=760)
  assert.equal(
    pickModalNextSlideButtonIndex(
      [
        { label: 'Go back', centerX: 250, centerY: 450, isOutsidePostCard: false, insideMediaFrame: true },
        { label: 'Next', centerX: 760, centerY: 450, isOutsidePostCard: false, insideMediaFrame: true },
        { label: 'Next', centerX: 1390, centerY: 450, isOutsidePostCard: true, insideMediaFrame: false },
      ],
      wideDialog,
      viewportWidth
    ),
    1
  );
  // Final slide of carousel or single post (only outer Next Post + Carousel Previous remain) -> must return -1
  assert.equal(
    pickModalNextSlideButtonIndex(
      [
        { label: 'Kembali', centerX: 250, centerY: 450, isOutsidePostCard: false, insideMediaFrame: true },
        { label: 'Berikutnya', centerX: 1390, centerY: 450, isOutsidePostCard: true, insideMediaFrame: false },
        { label: 'Next', centerX: 1200, centerY: 450, isOutsidePostCard: false, insideMediaFrame: false },
      ],
      wideDialog,
      viewportWidth
    ),
    -1
  );
  // Indonesian label inside narrow single-column modal
  const narrowDialog = { left: 470, right: 970, width: 500 };
  assert.equal(
    pickModalNextSlideButtonIndex(
      [
        { label: 'Berikutnya', centerX: 945, centerY: 450, isOutsidePostCard: false, insideMediaFrame: true },
        { label: 'Berikutnya', centerX: 1020, centerY: 450, isOutsidePostCard: true, insideMediaFrame: false },
      ],
      narrowDialog,
      viewportWidth
    ),
    0
  );
});

test('classifyProfileReviewKeyEvent maps Y to stash_next (no unsave), H to next_slide, N to skip_next, Escape to exit, and enforces guardrails', () => {
  const base = {
    key: 'y',
    hasModifier: false,
    isRepeat: false,
    isEditableTarget: false,
    reviewActive: true,
    busy: false,
    batchRunning: false,
    hasOpenPostDialog: true,
  };
  assert.equal(classifyProfileReviewKeyEvent(base), 'stash_next');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, key: 'Y' }), 'stash_next');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, key: 'h' }), 'next_slide');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, key: 'H' }), 'next_slide');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, key: 'n' }), 'skip_next');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, key: 'N' }), 'skip_next');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, key: 'Escape' }), 'exit');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, key: 'Escape', hasOpenPostDialog: false, busy: true }), 'exit');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, hasModifier: true }), 'ignore');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, isRepeat: true }), 'ignore');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, isEditableTarget: true }), 'ignore');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, busy: true }), 'ignore');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, batchRunning: true }), 'ignore');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, hasOpenPostDialog: false }), 'ignore');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, reviewActive: false }), 'ignore');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, key: 'x' }), 'ignore');
  // Last-post lock on Profile Forage Mode
  assert.equal(classifyProfileReviewKeyEvent({ ...base, reachedEnd: true, key: 'y' }), 'end_reached');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, reachedEnd: true, key: 'n' }), 'end_reached');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, reachedEnd: true, key: 'h' }), 'next_slide');
  assert.equal(classifyProfileReviewKeyEvent({ ...base, reachedEnd: true, key: 'Escape' }), 'exit');
});

test('shouldPreserveFloatingDock keeps Saved and Profile docks alive while Review Mode is active', () => {
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'saved',
      nextMode: null,
      savedBatchRunning: false,
      profileBatchRunning: false,
      savedReviewModeActive: true,
      hasOpenPostDialog: false,
      pathname: '/p/DD9xK2pL8mQ/',
    }),
    true
  );
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'profile',
      nextMode: null,
      savedBatchRunning: false,
      profileBatchRunning: false,
      profileReviewModeActive: true,
      hasOpenPostDialog: false,
      pathname: '/rusty.acorns/reel/DgPk1kVE6KP/',
    }),
    true
  );
  assert.equal(
    shouldPreserveFloatingDock({
      existingMode: 'profile',
      nextMode: null,
      savedBatchRunning: false,
      profileBatchRunning: false,
      profileReviewModeActive: false,
      hasOpenPostDialog: false,
      pathname: '/explore/',
    }),
    false
  );
});

test('extension generator emits Controlled Cleanup Mode (Y/N), Profile Review Mode, Keep Collections guard, Direct Folder picker, dynamic version, and valid JS', () => {
  const enFiles = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'en' });
  const manifest = JSON.parse(enFiles.find((f) => f.path === 'manifest.json')!.content);
  assert.equal(manifest.version, getActiveExtensionVersion());
  assert.equal(EXTENSION_BASE_VERSION, '1.22.0');
  assert.ok(String(manifest.name).includes('Rusty Squirrel'));
  assert.ok(
    Array.isArray(manifest.web_accessible_resources) &&
      manifest.web_accessible_resources.some(
        (entry: { resources?: string[]; matches?: string[] }) =>
          Array.isArray(entry.resources) &&
          entry.resources.includes('icons/*.png') &&
          Array.isArray(entry.matches) &&
          entry.matches.includes('https://www.instagram.com/*')
      ),
    'manifest.json must declare icons/*.png in web_accessible_resources for instagram.com'
  );

  const pathBuilderRs = enFiles.find((f) => f.path === 'rust-core/src/path_builder.rs')!.content;
  assert.ok(pathBuilderRs.includes('"RustySquirrel"'));
  assert.ok(pathBuilderRs.includes('"Posts"'));
  assert.ok(pathBuilderRs.includes('"Reels"'));
  assert.ok(pathBuilderRs.includes('"Stories"'));
  assert.ok(pathBuilderRs.includes('"Highlights"'));
  assert.ok(!pathBuilderRs.includes('"tersimpan"'));

  const optionsHtml = enFiles.find((f) => f.path === 'options.html')!.content;
  assert.ok(optionsHtml.includes('placeholder="RustySquirrel"'));
  assert.ok(optionsHtml.includes('value="30"'));
  assert.ok(optionsHtml.includes('class="brand-glossary"'));
  assert.ok(optionsHtml.includes('rusty.acorns/Posts/'));
  assert.ok(optionsHtml.includes('id="language"'));
  assert.ok(optionsHtml.includes('id="downloadMode"'));
  assert.ok(optionsHtml.includes('id="directFolderPickerBox"'));
  assert.ok(optionsHtml.includes('id="pickDirectFolderBtn"'));
  assert.ok(optionsHtml.includes('id="resetDirectFolderBtn"'));
  assert.ok(optionsHtml.includes('id="directFolderBadge"'));
  assert.ok(optionsHtml.includes('id="directFolderPathText"'));
  assert.ok(optionsHtml.includes('id="directFolderNotice"'));
  assert.ok(optionsHtml.includes('id="skipCollectionUnsave"'));
  assert.ok(optionsHtml.includes('id="skipVideoOnlyPosts"'));
  assert.ok(!optionsHtml.includes('inline-toggle'), 'Settings HTML must not use ragged side-by-side inline-toggle layout');
  assert.ok(!optionsHtml.includes('class="toggle-list"'), 'Settings HTML must use consistent toggle-grid layout');
  assert.ok(optionsHtml.includes('value="direct_folder"'));
  assert.ok(optionsHtml.includes('value="zip_bundle"'));
  assert.ok(optionsHtml.includes('<option value="en">English</option>'));
  assert.ok(optionsHtml.includes('id="dupScannerCard"'));
  assert.ok(optionsHtml.includes('id="openDupScannerPageBtn"'));
  assert.ok(optionsHtml.includes('id="diagLogOutput"'));
  assert.ok(optionsHtml.includes('id="historyList"'));
  assert.ok(optionsHtml.includes('id="statTotalFiles"'));

  const enScannerHtml = enFiles.find((f) => f.path === 'scanner.html')!.content;
  const enScannerJs = enFiles.find((f) => f.path === 'scanner.js')!.content;
  assert.ok(enScannerHtml.includes('id="dupScanBtn"'));
  assert.ok(enScannerHtml.includes('id="dupTabExact"'));
  assert.ok(enScannerHtml.includes('id="dupTabRes"'));
  assert.ok(enScannerHtml.includes('id="dupConfirmBox"'));
  assert.ok(enScannerJs.includes('areByteArraysIdentical'));
  assert.ok(enScannerJs.includes('verifyVisualDuplicatePair'));
  assert.ok(enScannerJs.includes('hasDifferentResolutions'));
  assert.ok(enScannerJs.includes('renderDupResults'));
  assert.ok(enScannerJs.includes('dupScanBtn'));

  const optionsJs = enFiles.find((f) => f.path === 'options.js')!.content;
  assert.ok(optionsJs.includes('OPTIONS_I18N'));
  assert.ok(optionsJs.includes('"baseFolder": "RustySquirrel"'));
  assert.ok(optionsJs.includes('"defaultSavedLimit": 30'));
  assert.ok(optionsJs.includes('"defaultAutoUnsave": true'));
  assert.ok(optionsJs.includes('"language": "en"'));
  assert.ok(optionsJs.includes('"downloadMode": "browser"'));
  assert.ok(optionsJs.includes('"skipVideoOnlyPosts": false'));
  assert.ok(optionsJs.includes('"skipCollectionUnsave": false'));
  assert.ok(optionsJs.includes('brandGlossary'));
  assert.ok(optionsJs.includes('rusty.acorns'));
  assert.ok(optionsJs.includes('skipCollectionUnsaveInput'));
  assert.ok(optionsJs.includes('skipVideoOnlyPostsInput'));
  assert.ok(optionsJs.includes('downloadModeSelect'));
  assert.ok(optionsJs.includes('directFolderNotice'));
  assert.ok(optionsJs.includes('directNoticeBraveOff'));
  assert.ok(optionsJs.includes('openDuplicateScannerTab'));
  assert.ok(optionsJs.includes('rustySquirrelDownloadHistory'));
  assert.ok(optionsJs.includes('rustySquirrelDiagLogs'));
  assert.ok(optionsJs.includes('rustySquirrelDirectFolderMeta'));
  assert.ok(optionsJs.includes('rusty_squirrel_ext_fs_v1'));
  assert.ok(optionsJs.includes('pickDirectFolderBtn'));
  assert.ok(optionsJs.includes('resetDirectFolderBtn'));
  assert.ok(optionsJs.includes('loadLocalRecords'));

  const bgJs = enFiles.find((f) => f.path === 'background.js')!.content;
  assert.ok(bgJs.includes('resolveCategoryFolder'));
  assert.ok(bgJs.includes("return 'Posts';"));
  assert.ok(bgJs.includes("return 'Reels';"));
  assert.ok(bgJs.includes("return 'Stories';"));
  assert.ok(bgJs.includes("return 'Highlights';"));
  assert.ok(bgJs.includes('recordDownloadHistoryAndStats'));
  assert.ok(bgJs.includes('recordUnsaveInHistory'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_RECORD_UNSAVE'));
  assert.ok(bgJs.includes('downloadMediaAsZipBundle'));
  assert.ok(bgJs.includes('buildZipArchiveBytes'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_FETCH_MEDIA_BASE64'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_RECORD_LOCAL_DOWNLOAD'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_CHECK_EXT_DIR_HANDLE'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH'));
  assert.ok(bgJs.includes('writeItemsToExtensionDirHandle'));
  assert.ok(bgJs.includes('emitFileProgress'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_FILE_PROGRESS'));

  const popupHtml = enFiles.find((f) => f.path === 'popup.html')!.content;
  assert.ok(popupHtml.includes('id="brandHint"'));
  assert.ok(popupHtml.includes('value="30"'));
  assert.ok(popupHtml.includes('Hoard (0)'));
  assert.ok(popupHtml.includes('Scan This Page'));
  assert.ok(popupHtml.includes('Auto-Scroll Profile'));
  assert.ok(popupHtml.includes('id="unsaveWrap"'));
  assert.ok(popupHtml.includes('id="skipVideoToggle"'));

  const popupJs = enFiles.find((f) => f.path === 'popup.js')!.content;
  assert.ok(popupJs.includes('POPUP_I18N'));
  assert.ok(popupJs.includes("downloadCount: 'Hoard ({count})'"));
  assert.ok(popupJs.includes('let configuredDefaultAutoUnsave = true;'));
  assert.ok(popupJs.includes("let activeLang = 'en'"));
  assert.ok(popupJs.includes("let activeDownloadMode = 'browser'"));
  assert.ok(popupJs.includes('isSavedPageUrl'));
  assert.ok(popupJs.includes('syncPopupPageContext'));
  assert.ok(popupJs.includes('isOnSavedPage && Boolean(unsaveToggle?.checked)'));
  assert.ok(popupJs.includes('isVideoOnlyPostGroup'));
  assert.ok(popupJs.includes('skipVideoToggle'));
  assert.ok(popupJs.includes('RUSTY_SQUIRREL_DIRECT_WRITE_IF_GRANTED'));
  assert.ok(popupJs.includes('RUSTY_SQUIRREL_UNSAVE_MEDIA'));

  const contentJs = enFiles.find((f) => f.path === 'content.js')!.content;
  assert.ok(contentJs.includes('EXT_I18N'));
  // Clean single-word Stash & Hoard buttons (zero redundant "HD" or media-type suffixes)
  assert.ok(contentJs.includes("stashBtn: 'Stash'"));
  assert.ok(contentJs.includes("hoardBtn: 'Hoard'"));
  assert.ok(contentJs.includes("postDownloaded: 'Stashed'"));
  // Natural Indonesian verb mapping
  assert.ok(contentJs.includes('memungut'));
  assert.ok(contentJs.includes('mengumpulkan'));
  // Unified 4-mode compact dock header, embedded Rusty logo, collapsible options & Acorn collapse
  assert.ok(contentJs.includes("const RUSTY_ICON_DATA_URL = 'data:image/png;base64,"));
  assert.ok(contentJs.includes('iconImg.src = RUSTY_ICON_DATA_URL;'));
  assert.ok(contentJs.includes('createAcornSvg'));
  assert.ok(contentJs.includes('createOptionsSvg'));
  assert.ok(contentJs.includes('createCollapseSvg'));
  assert.ok(contentJs.includes("acornBtn.dataset.rustyDockAcorn = '1'"));
  assert.ok(contentJs.includes("optionsDrawer.dataset.rustyDockOptions = '1'"));
  assert.ok(contentJs.includes("collapseBtn.dataset.rustyDockCollapse = '1'"));
  assert.ok(contentJs.includes("anchor: 'top-center'"));
  assert.ok(contentJs.includes("transform: 'translateX(-50%)'"));
  assert.ok(contentJs.includes('clampDockCoordinates'));
  assert.ok(contentJs.includes('getDockCapabilityFlags'));
  assert.ok(contentJs.includes("dockBrand.dataset.rustyDockHeader = '1'"));
  assert.ok(contentJs.includes('dockModeSaved'));
  assert.ok(contentJs.includes('dockModeProfile'));
  assert.ok(contentJs.includes('dockModeStory'));
  assert.ok(contentJs.includes('dockModeReel'));
  assert.ok(contentJs.includes('createDirectFolderDockBtn'));
  assert.ok(contentJs.includes('createCompactFileProgress'));
  assert.ok(contentJs.includes('resolveLocalCategoryFolder'));
  assert.ok(contentJs.includes('RUSTY_SQUIRREL_FILE_PROGRESS'));
  assert.ok(contentJs.includes('handleIncomingFileProgress'));
  assert.ok(contentJs.includes('formatLiveFileProgressLabel'));
  assert.ok(contentJs.includes('profileFileProgressWrap'));
  assert.ok(contentJs.includes('PROFILE:SCAN'));
  assert.ok(contentJs.includes('downloadedShortcodes'));
  assert.ok(contentJs.includes('normalizeShortcodeKey'));
  assert.ok(contentJs.includes('computePostButtonVisualState'));
  assert.ok(contentJs.includes('applyPostButtonVisualState'));
  assert.ok(contentJs.includes('enqueuePostDownloadJob'));
  assert.ok(contentJs.includes('processPostDownloadQueue'));
  assert.ok(contentJs.includes('syncPostQueueBar'));
  assert.ok(contentJs.includes('QUEUE_BAR_ID'));
  assert.ok(contentJs.includes('isVideoOnlyPostGroup'));
  assert.ok(contentJs.includes('partitionVideoOnlyGroups'));
  assert.ok(contentJs.includes('skipVideoOnlyPosts'));
  assert.ok(contentJs.includes('allSkippedVideoOnly'));
  assert.ok(contentJs.includes('parseProfilePageUrl'));
  assert.ok(contentJs.includes('profileBatchRunning'));
  assert.ok(contentJs.includes('findOrScrollToSavedTile'));
  assert.ok(contentJs.includes('hasStrayModalOverlay'));
  assert.ok(contentJs.includes('findVisibleCloseButton'));
  assert.ok(contentJs.includes('countVisibleDialogs'));
  assert.ok(contentJs.includes('/api/v1/media/'));
  assert.ok(contentJs.includes('x-ig-www-claim'));
  assert.ok(contentJs.includes('resolveExactMediaPk'));
  assert.ok(contentJs.includes('sortInnermostControls'));
  assert.ok(contentJs.includes('triggerSingleReactClick'));
  assert.ok(contentJs.includes('unsaveViaNativePostModal'));
  assert.ok(contentJs.includes('pickUnsaveConfirmButtonIndex'));
  assert.ok(contentJs.includes('findUnsaveConfirmDialog'));
  assert.ok(contentJs.includes('sessionRestUnsaveDead'));
  assert.ok(contentJs.includes('cachedDirHandle'));
  assert.ok(contentJs.includes('isBraveBrowser'));
  assert.ok(contentJs.includes('describeDirectFolderFailure'));
  assert.ok(contentJs.includes('fsUnsupportedBrave'));
  assert.ok(contentJs.includes('ensureDirectFolderHandle'));
  assert.ok(contentJs.includes('writeItemsToDirectFolder'));
  assert.ok(contentJs.includes('RUSTY_SQUIRREL_DIRECT_WRITE_IF_GRANTED'));
  assert.ok(contentJs.includes('isUnsaveApiResponseOk'));
  assert.ok(contentJs.includes('computeFloatingDockPlacement'));
  assert.ok(contentJs.includes('shouldPreserveFloatingDock'));
  assert.ok(contentJs.includes('persistDiagLogs'));
  assert.ok(contentJs.includes('hydratePersistedSavedState'));
  assert.ok(contentJs.includes('rustySquirrelLastSavedBatch'));
  assert.ok(contentJs.includes('createDragHandle'));
  assert.ok(contentJs.includes('groupItemsByParentPost'));
  assert.ok(contentJs.includes('addDiagLog'));
  assert.ok(contentJs.includes('const MAX_DIAG_LOGS = 1500;'));
  assert.ok(contentJs.includes('isProtectedDiagLogLine'));
  assert.ok(contentJs.includes('emitBatchSummaryLogs'));
  assert.ok(contentJs.includes('failedDownloadSuffix'));
  assert.ok(contentJs.includes('collectPostButtonContainers'));
  assert.ok(contentJs.includes('acquireDirectTarget'));
  assert.ok(contentJs.includes('writeDirectTargetItems'));
  assert.ok(contentJs.includes('RUSTY_SQUIRREL_CHECK_EXT_DIR_HANDLE'));
  assert.ok(contentJs.includes('RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH'));
  assert.ok(contentJs.includes('directFolderLabelUpdaters'));
  assert.ok(contentJs.includes('isBookmarkSvgGeometry'));
  assert.ok(contentJs.includes('findActivePostDialog'));
  assert.ok(contentJs.includes('summaryWithUnsave'));
  assert.ok(contentJs.includes('copyLog'));
  // v1.8.0 Controlled Cleanup Mode (Y/N/Esc) + Keep Collection items guard
  assert.ok(contentJs.includes('skipCollectionUnsave'));
  assert.ok(contentJs.includes('decideUnsaveConfirmAction'));
  assert.ok(contentJs.includes('dismissUnsaveConfirmDialog'));
  assert.ok(contentJs.includes('hasSavedCollectionMembership'));
  assert.ok(contentJs.includes('unsaveActivePostModalInPlace'));
  assert.ok(contentJs.includes('classifySavedReviewKeyEvent'));
  assert.ok(contentJs.includes('pickModalNextPostButtonIndex'));
  assert.ok(contentJs.includes('findModalNextPostButton'));
  assert.ok(contentJs.includes('advanceToNextPostModal'));
  assert.ok(contentJs.includes('savedReviewModeActive'));
  assert.ok(contentJs.includes("reviewBanner.dataset.rustyReviewBanner = '1'"));
  assert.ok(contentJs.includes('keptCollectionSuffix'));
  // v1.9.0+ Profile & Saved Forage Mode (Y = Stash + Next, N = Skip, Esc = Exit)
  assert.ok(contentJs.includes('profileReviewModeActive'));
  assert.ok(contentJs.includes('classifyProfileReviewKeyEvent'));
  assert.ok(contentJs.includes("profileReviewBanner.dataset.rustyProfileReviewBanner = '1'"));
  assert.ok(contentJs.includes("reviewBtn: 'Forage'"));
  assert.ok(contentJs.includes("reviewStopBtn: 'Stop Forage'"));
  assert.ok(contentJs.includes('reviewProfileHint'));
  assert.ok(contentJs.includes('reviewProfileStatsLine'));
  assert.ok(contentJs.includes('reviewProfileOpeningFirst'));
  assert.ok(contentJs.includes('reviewProfileExited'));
  // v1.9.2 Last-post Stash lock + high-visibility amber warning banner & bottom-center toast
  assert.ok(contentJs.includes('showForageEndToast'));
  assert.ok(contentJs.includes('removeForageEndToast'));
  assert.ok(contentJs.includes('reviewLastPostWarning'));
  assert.ok(contentJs.includes('reviewLastPostToast'));
  assert.ok(contentJs.includes('markSavedReviewEndReached'));
  assert.ok(contentJs.includes('markProfileReviewEndReached'));
  assert.ok(contentJs.includes("action === 'end_reached'"));
  // v1.10.0 H shortcut for Carousel Next Slide in Saved & Profile Forage Mode
  assert.ok(contentJs.includes('pickModalNextSlideButtonIndex'));
  assert.ok(contentJs.includes('findModalNextSlideButton'));
  assert.ok(contentJs.includes('advanceToNextSlideInModal'));
  assert.ok(contentJs.includes('isInsideCarouselMediaFrame'));
  assert.ok(contentJs.includes("reviewKeyHBtn: 'H · Slide'"));
  assert.ok(contentJs.includes("action === 'next_slide'"));
  assert.ok(contentJs.includes('handleReviewKeyH'));
  assert.ok(contentJs.includes('handleProfileReviewKeyH'));

  for (const jsFile of enFiles.filter((f) => f.language === 'javascript')) {
    assert.doesNotThrow(
      () => new vm.Script(jsFile.content, { filename: `en/${jsFile.path}` }),
      `Generated EN JS syntax error in ${jsFile.path}`
    );
  }

  // Also validate generated JS when initialized with direct_folder, skipVideoOnlyPosts & skipCollectionUnsave defaults
  const directIdFiles = generateExtensionFiles({
    ...DEFAULT_FOLDER_SETTINGS,
    language: 'id',
    downloadMode: 'direct_folder',
    skipVideoOnlyPosts: true,
    skipCollectionUnsave: true,
  });
  const directOptionsJs = directIdFiles.find((f) => f.path === 'options.js')!.content;
  assert.ok(directOptionsJs.includes('"downloadMode": "direct_folder"'));
  assert.ok(directOptionsJs.includes('"skipVideoOnlyPosts": true'));
  assert.ok(directOptionsJs.includes('"skipCollectionUnsave": true'));
  // Verify manifest uses concise "Rusty Squirrel" name & short English description in both ID and EN builds
  const enManifest = JSON.parse(enFiles.find((f) => f.path === 'manifest.json')!.content);
  const directManifest = JSON.parse(directIdFiles.find((f) => f.path === 'manifest.json')!.content);
  for (const m of [enManifest, directManifest]) {
    assert.equal(m.name, 'Rusty Squirrel');
    assert.equal(m.short_name, 'Rusty Squirrel');
    assert.equal(m.action.default_title, 'Rusty Squirrel');
    assert.ok(m.description.length <= 120, `Manifest description too long: ${m.description.length}`);
    assert.ok(m.description.includes('Stash & Hoard Instagram'));
    assert.ok(!m.description.includes('kumpulkan'), 'Manifest description must stay concise English');
  }

  // Verify dedicated Duplicate Scanner extension page + Popup & Settings shortcuts
  const dupOptionsHtml = enFiles.find((f) => f.path === 'options.html')!.content;
  const dupOptionsCss = enFiles.find((f) => f.path === 'options.css')!.content;
  const dupOptionsJs = enFiles.find((f) => f.path === 'options.js')!.content;
  const dupPopupHtml = enFiles.find((f) => f.path === 'popup.html')!.content;
  const dupPopupCss = enFiles.find((f) => f.path === 'popup.css')!.content;
  const dupPopupJs = enFiles.find((f) => f.path === 'popup.js')!.content;
  const scannerHtml = enFiles.find((f) => f.path === 'scanner.html')!.content;
  const scannerCss = enFiles.find((f) => f.path === 'scanner.css')!.content;
  const scannerJs = enFiles.find((f) => f.path === 'scanner.js')!.content;

  assert.ok(dupOptionsCss.includes('.hidden, [hidden] { display: none !important; }'));
  assert.ok(dupPopupCss.includes('.hidden, [hidden] { display: none !important; }'));
  assert.ok(scannerCss.includes('.hidden, [hidden] { display: none !important; }'));
  assert.ok(scannerCss.includes('grid-template-columns: minmax(0, 1fr);'));
  assert.ok(scannerCss.includes('flex-shrink: 0;'));
  assert.ok(dupPopupHtml.includes('id="openScannerBtn"'));
  assert.ok(dupPopupJs.includes("chrome.runtime.getURL('scanner.html')"));
  assert.ok(dupOptionsHtml.includes('id="openDupScannerPageBtn"'));
  assert.ok(dupOptionsHtml.includes('id="dupSyncedFolderBar"'));
  assert.ok(dupOptionsHtml.includes('id="dupCacheBar"'));
  assert.ok(dupOptionsJs.includes('openDuplicateScannerTab'));
  assert.ok(dupOptionsJs.includes('syncDupScannerFolderButtons'));
  assert.ok(dupOptionsJs.includes('loadExtDirHandle'));
  assert.ok(scannerHtml.includes('id="dupFilterInput"'));
  assert.ok(scannerHtml.includes('id="dupSortSelect"'));
  assert.ok(scannerHtml.includes('id="dupLoadMoreBtn"'));
  assert.ok(scannerHtml.includes('id="dupShowAllBtn"'));
  assert.ok(scannerHtml.includes('id="dupScanOtherBtn"'));
  assert.ok(scannerHtml.includes('id="dupSyncedFolderBar"'));
  assert.ok(scannerHtml.includes('id="dupLightbox"'));
  assert.ok(scannerJs.includes('const DUP_PAGE_SIZE = 30;'));
  assert.ok(scannerJs.includes('getDupFolderPath'));
  assert.ok(scannerJs.includes('syncDupScannerFolderButtons'));
  assert.ok(scannerJs.includes('runDuplicateScanForHandle'));
  assert.ok(scannerJs.includes('loadExtDirHandle'));
  assert.ok(scannerJs.includes('openFileLightbox'));

  for (const jsFile of directIdFiles.filter((f) => f.language === 'javascript')) {
    assert.doesNotThrow(
      () => new vm.Script(jsFile.content, { filename: `direct/${jsFile.path}` }),
      `Generated direct_folder JS syntax error in ${jsFile.path}`
    );
  }
});

test('resolveDupScannerFolderSyncState syncs Duplicate Scanner with selected Main Direct Folder across all handle states', () => {
  assert.deepEqual(
    resolveDupScannerFolderSyncState({
      mainFolderName: '',
      hasExtensionHandle: false,
      handleGranted: false,
    }),
    {
      hasSyncedMainFolder: false,
      folderName: '',
      scanStrategy: 'pick',
      showOtherFolderOption: false,
      shouldPersistPickedHandleAsMain: false,
    }
  );

  // Extension handle already granted -> instant 1-click scan + optional Other Folder button
  assert.deepEqual(
    resolveDupScannerFolderSyncState({
      mainFolderName: 'RustySquirrel',
      hasExtensionHandle: true,
      handleGranted: true,
      source: 'extension',
    }),
    {
      hasSyncedMainFolder: true,
      folderName: 'RustySquirrel',
      scanStrategy: 'reuse_granted',
      showOtherFolderOption: true,
      shouldPersistPickedHandleAsMain: false,
    }
  );

  // Stored handle needs permission re-confirmation after browser restart
  assert.deepEqual(
    resolveDupScannerFolderSyncState({
      mainFolderName: 'RustySquirrel',
      hasExtensionHandle: true,
      handleGranted: false,
      source: 'extension',
    }),
    {
      hasSyncedMainFolder: true,
      folderName: 'RustySquirrel',
      scanStrategy: 'request_permission',
      showOtherFolderOption: true,
      shouldPersistPickedHandleAsMain: false,
    }
  );

  // Main folder picked on Instagram dock -> confirm once and persist handle to extension Settings
  assert.deepEqual(
    resolveDupScannerFolderSyncState({
      mainFolderName: 'RustySquirrel',
      hasExtensionHandle: false,
      handleGranted: false,
      source: 'dock',
    }),
    {
      hasSyncedMainFolder: true,
      folderName: 'RustySquirrel',
      scanStrategy: 'pick_and_link_main',
      showOtherFolderOption: true,
      shouldPersistPickedHandleAsMain: true,
    }
  );
});

test('extensionVersion enforces strict 3-segment SemVer and auto-bumps PATCH against existing CI git tags', () => {
  assert.equal(normalizeSemverTriplet('1.22.0'), '1.22.0');
  assert.equal(normalizeSemverTriplet('v1.22.0'), '1.22.0');
  assert.equal(normalizeSemverTriplet('0.0.0'), '1.22.0');
  assert.equal(normalizeSemverTriplet('invalid'), '1.22.0');

  assert.equal(bumpSemverVersion('1.8.1', 'patch'), '1.8.2');
  assert.equal(bumpSemverVersion('1.8.1', 'minor'), '1.9.0');
  assert.equal(bumpSemverVersion('1.8.1', 'major'), '2.0.0');

  assert.equal(isValidSemverVersion('1.8.1'), true);
  assert.equal(isValidSemverVersion('2.0.0'), true);
  assert.equal(isValidSemverVersion('1.8.1.30'), false);
  assert.equal(isValidSemverVersion('1.8.1-beta.1'), false);
  assert.equal(isValidSemverVersion('1.8.70000'), false);
  assert.equal(isValidSemverVersion('01.8.1'), false);

  assert.equal(resolveNextUnusedSemver('1.8.1', []), '1.8.1');
  assert.equal(resolveNextUnusedSemver('1.8.1', ['v1.8.0', 'v1.8.0-build.29-abc']), '1.8.1');
  assert.equal(resolveNextUnusedSemver('1.8.1', ['v1.8.1']), '1.8.2');
  assert.equal(resolveNextUnusedSemver('1.8.1', ['v1.8.1', 'v1.8.2', '1.8.3']), '1.8.4');
  assert.equal(resolveNextUnusedSemver('1.9.0', ['v1.8.1', 'v1.8.2']), '1.9.0');

  assert.equal(getActiveExtensionVersion({}), EXTENSION_BASE_VERSION);
  // GITHUB_RUN_NUMBER must never create a 4-segment version
  assert.equal(getActiveExtensionVersion({ GITHUB_RUN_NUMBER: '30' }), EXTENSION_BASE_VERSION);
  assert.equal(getActiveExtensionVersion({ EXTENSION_VERSION: '1.8.2' }), '1.8.2');
  assert.equal(getActiveExtensionVersion({ EXTENSION_VERSION: 'v2.0.5' }), '2.0.5');
  assert.equal(getActiveExtensionVersion({ EXTENSION_VERSION: '1.8.1.30' }), EXTENSION_BASE_VERSION);

  // Verify generator propagates 3-segment CI version to manifest.json, content.js diagnostic logs, and README.md
  const ciVersion = getActiveExtensionVersion({ EXTENSION_VERSION: '1.8.2' });
  const ciFiles = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS, ciVersion);
  const ciManifest = JSON.parse(ciFiles.find((f) => f.path === 'manifest.json')!.content);
  const ciContentJs = ciFiles.find((f) => f.path === 'content.js')!.content;
  const ciReadme = ciFiles.find((f) => f.path === 'README.md')!.content;
  assert.equal(ciManifest.version, '1.8.2');
  assert.ok(ciContentJs.includes('v1.8.2 mode='));
  assert.ok(ciReadme.includes('v1.8.2'));
});

test('Keep a Changelog helpers promote Unreleased entries, extract SemVer sections, and match CHANGELOG.md', () => {
  const sample = [
    '# Changelog',
    '',
    '## [Unreleased]',
    '',
    '### Added',
    '- New keyboard shortcut for Review mode.',
    '',
    '## [1.8.1] - 2026-12-15',
    '',
    '### Fixed',
    '- Duplicate scanner layout.',
    '',
  ].join('\n');

  const promoted = promoteUnreleasedChangelog(sample, '1.9.0', '2026-12-20');
  assert.ok(promoted.includes('## [Unreleased]\n\n## [1.9.0] - 2026-12-20\n\n### Added\n- New keyboard shortcut for Review mode.'));
  assert.ok(promoted.includes('## [1.8.1] - 2026-12-15'));

  const emptySample = '# Changelog\n\n## [Unreleased]\n\n## [1.8.1] - 2026-12-15\n\n### Fixed\n- Bug.\n';
  const promotedEmpty = promoteUnreleasedChangelog(emptySample, '1.8.2', '2026-12-21');
  assert.ok(promotedEmpty.includes('## [1.8.2] - 2026-12-21\n\n### Changed\n- Bump version to `1.8.2`.'));

  // Extracts exact 3-segment SemVer section, and falls back to [Unreleased] for auto-bumped CI patches
  assert.equal(extractChangelogSection(promoted, '1.9.0'), '### Added\n- New keyboard shortcut for Review mode.');
  assert.equal(extractChangelogSection(promoted, '1.8.1'), '### Fixed\n- Duplicate scanner layout.');
  assert.equal(extractChangelogSection(sample, '1.8.9'), '### Added\n- New keyboard shortcut for Review mode.');

  // Verify repository CHANGELOG.md exists, follows Keep a Changelog, and documents current EXTENSION_BASE_VERSION
  const repoChangelog = fs.readFileSync(path.resolve(process.cwd(), 'CHANGELOG.md'), 'utf8');
  assert.ok(repoChangelog.includes('Keep a Changelog'));
  assert.ok(repoChangelog.includes('Semantic Versioning'));
  assert.ok(repoChangelog.includes('## [Unreleased]'));
  const activeNotes = extractChangelogSection(repoChangelog, EXTENSION_BASE_VERSION);
  assert.ok(activeNotes.length > 0, `CHANGELOG.md must contain a section for ${EXTENSION_BASE_VERSION}`);
});

test('parseInstagramStoryOrHighlightUrl captures optional slide mediaId on both Highlights and Stories', () => {
  assert.deepEqual(
    parseInstagramStoryOrHighlightUrl('https://www.instagram.com/stories/highlights/17992837465123456/3412345678901234567/'),
    {
      kind: 'highlight',
      highlightId: '17992837465123456',
      mediaId: '3412345678901234567',
    }
  );
  assert.deepEqual(
    parseInstagramStoryOrHighlightUrl('https://www.instagram.com/stories/highlights/17992837465123456/'),
    {
      kind: 'highlight',
      highlightId: '17992837465123456',
      mediaId: null,
    }
  );
  assert.deepEqual(
    parseInstagramStoryOrHighlightUrl('https://www.instagram.com/stories/rusty_squirrel/3412345678901234567/'),
    {
      kind: 'story',
      username: 'rusty_squirrel',
      mediaId: '3412345678901234567',
    }
  );
  assert.equal(parseInstagramStoryOrHighlightUrl('https://www.instagram.com/p/C9xKp2Ab123/'), null);
});

test('extractInstagramHighlightReelItems normalizes REST, Legacy GraphQL, and Modern Polaris GraphQL highlight payloads', () => {
  const restPayload = {
    reels: {
      'highlight:17992837465123456': {
        user: { username: 'creator_rest' },
        items: [
          {
            pk: '3001',
            taken_at: 1700000000,
            image_versions2: {
              candidates: [
                { url: 'https://cdn.example/small.jpg', width: 480, height: 854 },
                { url: 'https://cdn.example/full.jpg', width: 1080, height: 1920 },
              ],
            },
          },
        ],
      },
    },
  };
  const restItems = extractInstagramHighlightReelItems(restPayload, '17992837465123456');
  assert.equal(restItems.length, 1);
  assert.equal(restItems[0].username, 'creator_rest');
  assert.equal(restItems[0].url, 'https://cdn.example/full.jpg');
  assert.equal(restItems[0].format, 'photo');

  const graphqlPayload = {
    data: {
      reels_media: [
        {
          id: 'highlight:17992837465123456',
          owner: { username: 'creator_gql' },
          items: [
            {
              id: '3002',
              is_video: true,
              taken_at_timestamp: 1700000100,
              video_resources: [
                { src: 'https://cdn.example/vid_sd.mp4', config_width: 480, config_height: 854 },
                { src: 'https://cdn.example/vid_hd.mp4', config_width: 1080, config_height: 1920 },
              ],
            },
          ],
        },
      ],
    },
  };
  const gqlItems = extractInstagramHighlightReelItems(graphqlPayload, '17992837465123456');
  assert.equal(gqlItems.length, 1);
  assert.equal(gqlItems[0].username, 'creator_gql');
  assert.equal(gqlItems[0].url, 'https://cdn.example/vid_hd.mp4');
  assert.equal(gqlItems[0].format, 'video');

  const polarisPayload = {
    data: {
      xdt_api__v1__feed__reels_media__connection: {
        edges: [
          {
            node: {
              id: 'highlight:17992837465123456',
              user: { username: 'creator_polaris' },
              items: [
                {
                  pk: '3003',
                  code: 'HL_CODE_3',
                  video_versions: [
                    { url: 'https://cdn.example/polaris_1080.mp4', width: 1080, height: 1920 },
                  ],
                },
              ],
            },
          },
        ],
      },
    },
  };
  const polarisItems = extractInstagramHighlightReelItems(polarisPayload, '17992837465123456');
  assert.equal(polarisItems.length, 1);
  assert.equal(polarisItems[0].username, 'creator_polaris');
  assert.equal(polarisItems[0].url, 'https://cdn.example/polaris_1080.mp4');
  assert.equal(polarisItems[0].format, 'video');
});

test('generated Instagram content.js includes 5-tier Highlight resolver and compact diagnostic Log drawer for Story/Highlight and Reels docks', () => {
  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const contentJs = files.find((f) => f.path === 'content.js')!.content;
  assert.ok(contentJs.includes('createCompactDockLogPanel'));
  assert.ok(contentJs.includes('extractHighlightReelPayloadItems'));
  assert.ok(contentJs.includes('scanInlineScriptsForHighlight'));
  assert.ok(contentJs.includes('findVisibleStoryVideo'));
  assert.ok(contentJs.includes('const storyLogPanel = createCompactDockLogPanel();'));
  assert.ok(contentJs.includes('const reelLogPanel = createCompactDockLogPanel();'));
  assert.ok(contentJs.includes('isMoreOptionsIconBtn'));
  assert.ok(contentJs.includes('mountPostButtonIntoTarget'));
  assert.ok(contentJs.includes("existingBtn.dataset.rustySlotMode === 'header-before-more'"));
  assert.doesNotThrow(() => new vm.Script(contentJs, { filename: 'content.js' }));
});

test('reduceLiveSlideProgress advances queued slide counters monotonically across Direct Folder, Browser, and ZIP events (never stuck at 0/X)', () => {
  let prog = { done: 0, total: 4 };

  prog = reduceLiveSlideProgress(prog, {
    source: 'post',
    phase: 'downloading',
    fileIndex: 1,
    totalFiles: 4,
    completedCount: 0,
    processedCount: 0,
  })!;
  assert.deepEqual(prog, { done: 0, total: 4 });

  prog = reduceLiveSlideProgress(prog, {
    source: 'post',
    phase: 'complete',
    fileIndex: 1,
    totalFiles: 4,
    completedCount: 1,
    processedCount: 1,
  })!;
  assert.deepEqual(prog, { done: 1, total: 4 });

  prog = reduceLiveSlideProgress(prog, {
    source: 'post',
    phase: 'downloading',
    fileIndex: 3,
    totalFiles: 4,
  })!;
  assert.deepEqual(prog, { done: 2, total: 4 });

  prog = reduceLiveSlideProgress(prog, {
    source: 'post',
    phase: 'error',
    fileIndex: 3,
    totalFiles: 4,
    completedCount: 2,
    processedCount: 3,
  })!;
  assert.deepEqual(prog, { done: 3, total: 4 });

  prog = reduceLiveSlideProgress(prog, {
    source: 'post',
    phase: 'complete',
    fileIndex: 4,
    totalFiles: 4,
    completedCount: 3,
    processedCount: 4,
  })!;
  assert.deepEqual(prog, { done: 4, total: 4 });

  const zipProg = reduceLiveSlideProgress({ done: 0, total: 3 }, {
    source: 'post',
    phase: 'zip_pack',
    fileIndex: 3,
    totalFiles: 3,
    completedCount: 3,
    processedCount: 3,
  });
  assert.deepEqual(zipProg, { done: 3, total: 3 });
});

test('reduceHoardLiveSummary counts files and posts live across Direct Folder, Browser, and ZIP Hoarding without double-counting', () => {
  const directState = {
    targetPosts: 2,
    targetFiles: 5,
    baseDoneFiles: 0,
    baseDonePosts: 0,
    doneFiles: 0,
    donePosts: 0,
  };

  let next = reduceHoardLiveSummary(directState, {
    phase: 'complete',
    completedCount: 1,
    completedParentsCount: 0,
    parentCompleted: false,
  });
  assert.deepEqual(next, { doneFiles: 1, donePosts: 0 });
  Object.assign(directState, next);

  next = reduceHoardLiveSummary(directState, {
    phase: 'error',
    completedCount: 1,
    completedParentsCount: 0,
    parentCompleted: false,
  });
  assert.deepEqual(next, { doneFiles: 1, donePosts: 0 });
  Object.assign(directState, next);

  next = reduceHoardLiveSummary(directState, {
    phase: 'complete',
    completedCount: 2,
    completedParentsCount: 0,
    parentCompleted: false,
  });
  assert.deepEqual(next, { doneFiles: 2, donePosts: 0 });

  directState.baseDoneFiles = 2;
  directState.baseDonePosts = 1;
  directState.doneFiles = 2;
  directState.donePosts = 1;

  next = reduceHoardLiveSummary(directState, {
    phase: 'complete',
    completedCount: 1,
    completedParentsCount: 0,
    parentCompleted: false,
  });
  assert.deepEqual(next, { doneFiles: 3, donePosts: 1 });
  Object.assign(directState, next);

  next = reduceHoardLiveSummary(directState, {
    phase: 'complete',
    completedCount: 2,
    completedParentsCount: 1,
    parentCompleted: true,
  });
  assert.deepEqual(next, { doneFiles: 4, donePosts: 2 });

  const zipState = {
    targetPosts: 2,
    targetFiles: 5,
    baseDoneFiles: 0,
    baseDonePosts: 0,
    doneFiles: 0,
    donePosts: 0,
  };
  next = reduceHoardLiveSummary(zipState, {
    phase: 'complete',
    completedCount: 3,
    completedParentsCount: 1,
    parentCompleted: true,
  });
  assert.deepEqual(next, { doneFiles: 3, donePosts: 1 });
});

test('generated background.js, content.js, and popup.js wire live completed/processed/parent progress events and parse cleanly', () => {
  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const bgJs = files.find((f) => f.path === 'background.js')!.content;
  const contentJs = files.find((f) => f.path === 'content.js')!.content;
  const popupJs = files.find((f) => f.path === 'popup.js')!.content;

  assert.ok(bgJs.includes('completedParentsCount: liveCompletedParents.size'));
  assert.ok(bgJs.includes('completedParentsCount: completedParentSet.size'));
  assert.ok(bgJs.includes("payload?.source === 'popup'"));

  assert.ok(contentJs.includes('function reduceLiveSlideProgress('));
  assert.ok(contentJs.includes('function reduceHoardLiveSummary('));
  assert.ok(contentJs.includes('activeDirectSlideProgressListener'));
  assert.ok(contentJs.includes('activeHoardLiveContext'));
  assert.ok(contentJs.includes('syncSavedLiveBaseline('));
  assert.ok(contentJs.includes('syncProfileLiveBaseline('));

  assert.ok(popupJs.includes("msg?.type === 'RUSTY_SQUIRREL_FILE_PROGRESS' && msg.source === 'popup'"));

  assert.doesNotThrow(() => new vm.Script(bgJs, { filename: 'background.js' }));
  assert.doesNotThrow(() => new vm.Script(contentJs, { filename: 'content.js' }));
  assert.doesNotThrow(() => new vm.Script(popupJs, { filename: 'popup.js' }));
});

test('dupScanCache validates metadata freshness, SHA-256 & visual frame integrity, and folder scope isolation', () => {
  assert.equal(computeDupFolderScopeKey('RustySquirrel', true), 'main::rustysquirrel');
  assert.equal(computeDupFolderScopeKey('  RustySquirrel  ', false), 'folder::rustysquirrel');
  assert.equal(computeDupFolderScopeKey('', true), '');

  const validRgb = new Uint8Array(DUP_RGB32_BYTE_LENGTH);
  const validSha = 'a'.repeat(64);
  const photoMeta: DupScannedFileMeta = {
    id: 'opt:alice/a.jpg:1024:1700000000000',
    name: 'a.jpg',
    relativePath: 'alice/a.jpg',
    sizeBytes: 1024,
    lastModified: 1700000000000,
    kind: 'photo',
  };
  const validEntry: DupCachedFileEntry = {
    cacheKey: 'main::rustysquirrel::alice/a.jpg',
    folderKey: 'main::rustysquirrel',
    relativePath: 'alice/a.jpg',
    name: 'a.jpg',
    kind: 'photo',
    sizeBytes: 1024,
    lastModified: 1700000000000,
    schemaVersion: DUP_CACHE_SCHEMA_VERSION,
    sha256: validSha,
    width: 1080,
    height: 1350,
    frames: [{ dHashHex: '0123456789abcdef', aHashHex: 'fedcba9876543210', rgb32: validRgb }],
    updatedAt: 1700000001000,
  };

  assert.equal(isDupCacheMetadataFresh(validEntry, photoMeta), true);
  assert.equal(canReuseCachedSha256(validEntry, photoMeta), true);
  assert.equal(canReuseCachedVisual(validEntry, photoMeta), true);

  // Any change to size, lastModified, kind, or schema invalidates cache strictly
  assert.equal(isDupCacheMetadataFresh(validEntry, { ...photoMeta, sizeBytes: 1025 }), false);
  assert.equal(isDupCacheMetadataFresh(validEntry, { ...photoMeta, lastModified: 1700000000001 }), false);
  assert.equal(isDupCacheMetadataFresh({ ...validEntry, schemaVersion: 999 }, photoMeta), false);
  assert.equal(canReuseCachedSha256({ ...validEntry, sha256: 'short' }, photoMeta), false);

  // Truncated rgb32 or wrong video frame count invalidates cached visual signature
  assert.equal(
    canReuseCachedVisual(
      { ...validEntry, frames: [{ dHashHex: '0123456789abcdef', aHashHex: 'fedcba9876543210', rgb32: new Uint8Array(10) }] },
      photoMeta
    ),
    false
  );
  const videoMeta: DupScannedFileMeta = { ...photoMeta, name: 'v.mp4', relativePath: 'alice/v.mp4', kind: 'video' };
  const videoEntryOneFrame: DupCachedFileEntry = {
    ...validEntry,
    relativePath: 'alice/v.mp4',
    name: 'v.mp4',
    kind: 'video',
    durationSec: 12.5,
  };
  assert.equal(canReuseCachedVisual(videoEntryOneFrame, videoMeta), false);
  assert.equal(
    canReuseCachedVisual(
      {
        ...videoEntryOneFrame,
        frames: [
          { dHashHex: '0123456789abcdef', aHashHex: 'fedcba9876543210', rgb32: validRgb },
          { dHashHex: '0123456789abcdef', aHashHex: 'fedcba9876543210', rgb32: validRgb },
          { dHashHex: '0123456789abcdef', aHashHex: 'fedcba9876543210', rgb32: validRgb },
        ],
      },
      videoMeta
    ),
    true
  );
});

test('hydrateFilesFromDupCache partitions unchanged, modified/new, and deleted paths cleanly and supports forceFullRescan', () => {
  const rgb = new Uint8Array(DUP_RGB32_BYTE_LENGTH);
  const makeEntry = (rel: string, size: number, mtime: number, sha: string): DupCachedFileEntry => ({
    cacheKey: `main::rs::${rel}`,
    folderKey: 'main::rs',
    relativePath: rel,
    name: rel.split('/').pop()!,
    kind: 'photo',
    sizeBytes: size,
    lastModified: mtime,
    schemaVersion: DUP_CACHE_SCHEMA_VERSION,
    sha256: sha,
    width: 1080,
    height: 1080,
    frames: [{ dHashHex: 'aaaaaaaaaaaaaaaa', aHashHex: 'bbbbbbbbbbbbbbbb', rgb32: rgb }],
    updatedAt: 100,
  });

  const cachedByPath = new Map<string, DupCachedFileEntry>([
    ['u/unchanged.jpg', makeEntry('u/unchanged.jpg', 500, 10, '1'.repeat(64))],
    ['u/modified.jpg', makeEntry('u/modified.jpg', 600, 20, '2'.repeat(64))],
    ['u/deleted_on_disk.jpg', makeEntry('u/deleted_on_disk.jpg', 700, 30, '3'.repeat(64))],
  ]);

  const liveFiles: DupScannedFileMeta[] = [
    { id: '1', name: 'unchanged.jpg', relativePath: 'u/unchanged.jpg', sizeBytes: 500, lastModified: 10, kind: 'photo' },
    { id: '2', name: 'modified.jpg', relativePath: 'u/modified.jpg', sizeBytes: 601, lastModified: 21, kind: 'photo' },
    { id: '3', name: 'brand_new.jpg', relativePath: 'u/brand_new.jpg', sizeBytes: 800, lastModified: 40, kind: 'photo' },
  ];

  const res = hydrateFilesFromDupCache(liveFiles, cachedByPath, false);
  assert.deepEqual(Array.from(res.unchangedPaths), ['u/unchanged.jpg']);
  assert.deepEqual(Array.from(res.changedOrNewPaths).sort(), ['u/brand_new.jpg', 'u/modified.jpg']);
  assert.deepEqual(res.removedPaths, ['u/deleted_on_disk.jpg']);
  assert.equal(res.shaHitCount, 1);
  assert.equal(res.visualHitCount, 1);
  assert.equal(liveFiles[0].sha256, '1'.repeat(64));
  assert.equal(liveFiles[0].width, 1080);
  assert.equal(liveFiles[1].sha256, undefined);
  assert.equal(liveFiles[2].width, undefined);

  // forceFullRescan ignores all cached fingerprints while still reporting deleted paths to prune
  const freshLive: DupScannedFileMeta[] = [
    { id: '1', name: 'unchanged.jpg', relativePath: 'u/unchanged.jpg', sizeBytes: 500, lastModified: 10, kind: 'photo' },
  ];
  const fullRes = hydrateFilesFromDupCache(freshLive, cachedByPath, true);
  assert.equal(fullRes.unchangedPaths.size, 0);
  assert.deepEqual(Array.from(fullRes.changedOrNewPaths), ['u/unchanged.jpg']);
  assert.equal(freshLive[0].sha256, undefined);
  assert.deepEqual(fullRes.removedPaths.sort(), ['u/deleted_on_disk.jpg', 'u/modified.jpg']);
});

test('computeIncrementalVisualPairMatches stays 100% equivalent to full O(N^2) scan across additions, edits, deletions, and exact-copy promotion', () => {
  type TaggedFile = DupScannedFileMeta & { visualGroup: string };
  const mk = (pathStr: string, visualGroup: string, width = 1080, sha = ''): TaggedFile => ({
    id: `id:${pathStr}`,
    name: pathStr.split('/').pop()!,
    relativePath: pathStr,
    sizeBytes: width * 10,
    lastModified: 1000,
    kind: 'photo',
    width,
    height: width,
    sha256: sha || null,
    visualGroup,
  });

  const verify = (a: TaggedFile, b: TaggedFile) =>
    a.visualGroup === b.visualGroup ? { similarityPct: 99.2, maxHammingDist: 1 } : null;

  const normalizePairs = (pairs: { pathA: string; pathB: string }[]) =>
    pairs.map((p) => `${p.pathA}::${p.pathB}`).sort();

  // Scan 1 (full baseline): a_hd + a_sd match visually; c_unique is solo;
  // suppose a_hd_copy was an exact copy of a_hd so it was excluded from visualCands on scan 1!
  const scan1Cands = [mk('a_hd.jpg', 'G1', 1080, 'shaA'), mk('a_sd.jpg', 'G1', 640, 'shaB'), mk('c.jpg', 'G2', 1080, 'shaC')];
  const scan1Res = computeIncrementalVisualPairMatches(scan1Cands, new Set(scan1Cands.map((f) => f.relativePath)), null, verify, false);
  assert.equal(scan1Res.usedIncrementalMode, false);
  assert.deepEqual(normalizePairs(scan1Res.matchedPairs), ['a_hd.jpg::a_sd.jpg']);

  const snap1 = {
    schemaVersion: DUP_CACHE_SCHEMA_VERSION,
    visualCandidatePaths: scan1Cands.map((f) => f.relativePath),
    visualPairs: scan1Res.matchedPairs,
  };

  // Scan 2 (no changes): 0 comparisons run, 1 pair reused
  const scan2Res = computeIncrementalVisualPairMatches(scan1Cands, new Set(), snap1, verify, false);
  assert.equal(scan2Res.usedIncrementalMode, true);
  assert.equal(scan2Res.comparisonsRun, 0);
  assert.equal(scan2Res.reusedPairCount, 1);
  assert.deepEqual(normalizePairs(scan2Res.matchedPairs), ['a_hd.jpg::a_sd.jpg']);

  // Scan 3 (new low-res variant of c.jpg added): compares ONLY new file against existing N files
  const scan3Cands = [...scan1Cands, mk('c_sd.jpg', 'G2', 480, 'shaC2')];
  const scan3Inc = computeIncrementalVisualPairMatches(scan3Cands, new Set(['c_sd.jpg']), snap1, verify, false);
  const scan3Full = computeIncrementalVisualPairMatches(scan3Cands, new Set(), null, verify, true);
  assert.equal(scan3Inc.comparisonsRun, 3); // K=1 * (N-1=3) instead of N*(N-1)/2 = 6
  assert.deepEqual(normalizePairs(scan3Inc.matchedPairs), normalizePairs(scan3Full.matchedPairs));

  // Scan 4 (modified file: a_sd.jpg replaced with content matching G2 instead of G1)
  const scan4ModCands = [mk('a_hd.jpg', 'G1', 1080, 'shaA'), mk('a_sd.jpg', 'G2', 640, 'shaB_new'), mk('c.jpg', 'G2', 1080, 'shaC')];
  const scan4ModInc = computeIncrementalVisualPairMatches(scan4ModCands, new Set(['a_sd.jpg']), snap1, verify, false);
  const scan4ModFull = computeIncrementalVisualPairMatches(scan4ModCands, new Set(), null, verify, true);
  assert.deepEqual(normalizePairs(scan4ModInc.matchedPairs), ['a_sd.jpg::c.jpg']);
  assert.deepEqual(normalizePairs(scan4ModInc.matchedPairs), normalizePairs(scan4ModFull.matchedPairs));

  // Scan 5 (CRITICAL RELIABILITY EDGE CASE: exact-copy promotion):
  // a_hd.jpg is deleted on disk, so its previously-excluded exact twin a_hd_copy.jpg (unchanged metadata!)
  // now enters visualCands. Because a_hd_copy.jpg was NOT in snap1.visualCandidatePaths, incremental mode
  // MUST mark it dirty and match it against a_sd.jpg!
  const scan5Cands = [
    mk('a_hd_copy.jpg', 'G1', 1080, 'shaA'),
    mk('a_sd.jpg', 'G1', 640, 'shaB'),
    mk('c.jpg', 'G2', 1080, 'shaC'),
  ];
  const scan5Inc = computeIncrementalVisualPairMatches(scan5Cands, new Set(), snap1, verify, false);
  const scan5Full = computeIncrementalVisualPairMatches(scan5Cands, new Set(), null, verify, true);
  assert.deepEqual(normalizePairs(scan5Inc.matchedPairs), ['a_hd_copy.jpg::a_sd.jpg']);
  assert.deepEqual(normalizePairs(scan5Inc.matchedPairs), normalizePairs(scan5Full.matchedPairs));
});

test('pruneDeletedPathsFromFolderSnapshot syncs deleted duplicates across groups, keepFileId failover, and visual pair baselines', () => {
  const snap: DupFolderCacheSnapshot = {
    folderKey: 'main::rustysquirrel',
    folderName: 'RustySquirrel',
    schemaVersion: DUP_CACHE_SCHEMA_VERSION,
    scannedAt: '2026-12-17T00:00:00.000Z',
    totalFilesScanned: 5,
    cachedHitCount: 3,
    freshlyProcessedCount: 2,
    prunedCount: 0,
    visualCandidatePaths: ['a/1.jpg', 'a/1_sd.jpg', 'b/2.jpg', 'b/2_sd.jpg', 'b/2_xs.jpg'],
    visualPairs: [
      { pathA: 'a/1.jpg', pathB: 'a/1_sd.jpg', similarityPct: 99, maxHammingDist: 1 },
      { pathA: 'b/2.jpg', pathB: 'b/2_sd.jpg', similarityPct: 98, maxHammingDist: 2 },
      { pathA: 'b/2_sd.jpg', pathB: 'b/2_xs.jpg', similarityPct: 97, maxHammingDist: 2 },
    ],
    exactGroups: [
      {
        sha256: 'f'.repeat(64),
        sizeBytes: 1000,
        keepFileId: 'e1',
        files: [
          { id: 'e1', name: 'x.jpg', relativePath: 'e/x.jpg', sizeBytes: 1000, lastModified: 1, kind: 'photo' },
          { id: 'e2', name: 'x (1).jpg', relativePath: 'e/x (1).jpg', sizeBytes: 1000, lastModified: 2, kind: 'photo' },
        ],
      },
    ],
    resolutionGroups: [
      {
        keepFileId: 'r1',
        hasDifferentResolutions: true,
        highestRes: '1080×1080',
        matchSimilarityPct: 98,
        maxHammingDist: 2,
        files: [
          { id: 'r1', name: '2.jpg', relativePath: 'b/2.jpg', sizeBytes: 900, lastModified: 1, kind: 'photo' },
          { id: 'r2', name: '2_sd.jpg', relativePath: 'b/2_sd.jpg', sizeBytes: 500, lastModified: 2, kind: 'photo' },
          { id: 'r3', name: '2_xs.jpg', relativePath: 'b/2_xs.jpg', sizeBytes: 200, lastModified: 3, kind: 'photo' },
        ],
      },
    ],
  };

  // Delete e/x (1).jpg (dissolves 2-file exact group) and b/2.jpg (was keepFileId in 3-file res group -> fails over to r2)
  const pruned = pruneDeletedPathsFromFolderSnapshot(snap, ['e/x (1).jpg', 'b/2.jpg']);
  assert.equal(pruned.totalFilesScanned, 3);
  assert.equal(pruned.exactGroups.length, 0);
  assert.equal(pruned.resolutionGroups.length, 1);
  assert.equal(pruned.resolutionGroups[0].keepFileId, 'r2');
  assert.deepEqual(pruned.resolutionGroups[0].files.map((f) => f.relativePath), ['b/2_sd.jpg', 'b/2_xs.jpg']);
  assert.deepEqual(pruned.visualCandidatePaths, ['a/1.jpg', 'a/1_sd.jpg', 'b/2_sd.jpg', 'b/2_xs.jpg']);
  assert.equal(pruned.visualPairs.length, 2);
  assert.equal(pruned.visualPairs.some((p) => p.pathA === 'b/2.jpg' || p.pathB === 'b/2.jpg'), false);
});

test('generated scanner.html, scanner.css, scanner.js and launchers include incremental IndexedDB cache, lazy thumbnails, sort & lightbox, and parse cleanly', () => {
  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const scannerHtml = files.find((f) => f.path === 'scanner.html')!.content;
  const scannerCss = files.find((f) => f.path === 'scanner.css')!.content;
  const scannerJs = files.find((f) => f.path === 'scanner.js')!.content;
  const optionsHtml = files.find((f) => f.path === 'options.html')!.content;
  const optionsJs = files.find((f) => f.path === 'options.js')!.content;
  const popupHtml = files.find((f) => f.path === 'popup.html')!.content;
  const popupJs = files.find((f) => f.path === 'popup.js')!.content;

  assert.ok(scannerHtml.includes('id="dupFullRescanBtn"'));
  assert.ok(scannerHtml.includes('id="dupCacheBar"'));
  assert.ok(scannerHtml.includes('id="dupClearCacheBtn"'));
  assert.ok(scannerHtml.includes('id="dupSortSelect"'));
  assert.ok(scannerHtml.includes('id="dupLightbox"'));
  assert.ok(scannerHtml.includes('id="dupTabDismissed"'));
  assert.ok(scannerHtml.includes('id="dupRestoreAllBtn"'));
  assert.ok(scannerHtml.includes('id="dupUndoDismissBtn"'));
  assert.ok(scannerHtml.includes('id="dupLightboxPrevBtn"'));
  assert.ok(scannerHtml.includes('id="dupLightboxNextBtn"'));
  assert.ok(scannerHtml.includes('id="dupLightboxFlagBtn"'));
  assert.ok(scannerHtml.includes('id="dupLightboxSelectBtn"'));
  assert.ok(scannerHtml.includes('id="dupLightboxKeepBtn"'));
  assert.ok(scannerHtml.includes('id="dupLightboxFooter"'));
  assert.ok(scannerHtml.includes('id="dupSelectionFab"'));
  assert.ok(scannerHtml.includes('id="dupFabDeleteBtn"'));
  assert.ok(scannerHtml.includes('class="confirm-overlay hidden"'));
  assert.ok(scannerHtml.includes('aria-modal="true"'));
  assert.ok(scannerCss.includes('.sticky-toolbar'));
  assert.ok(scannerCss.includes('.confirm-overlay'));
  assert.ok(scannerCss.includes('.selection-fab'));
  assert.ok(scannerCss.includes('.lightbox'));
  assert.ok(scannerCss.includes('.lightbox-select-btn'));
  assert.ok(scannerCss.includes('.lightbox-footer'));
  assert.ok(scannerCss.includes('.lightbox-sub-row'));
  assert.ok(scannerCss.includes('height: min(86vh, 820px);'));
  assert.ok(!scannerCss.includes('.lightbox-media.is-selected'));
  assert.ok(!scannerCss.includes('.lightbox-media.is-keep'));
  assert.ok(scannerCss.includes('.dup-flag-btn'));
  assert.ok(scannerCss.includes('.dup-split-btn'));
  assert.ok(scannerCss.includes('.dismissed-pair-files'));

  assert.ok(scannerJs.includes("DUP_CACHE_DB_NAME = 'rusty_squirrel_dup_cache_v1'"));
  assert.ok(scannerJs.includes('DUP_CACHE_DB_VERSION = 2'));
  assert.ok(scannerJs.includes("DUP_CACHE_DISMISSED_STORE = 'false_positives'"));
  assert.ok(scannerJs.includes('function hydrateFilesFromDupCache('));
  assert.ok(scannerJs.includes('function computeIncrementalVisualPairMatches('));
  assert.ok(scannerJs.includes('function pruneDeletedPathsFromFolderSnapshot('));
  assert.ok(scannerJs.includes('function buildDismissedPairsForGroup('));
  assert.ok(scannerJs.includes('function buildDismissedPairsForFileInGroup('));
  assert.ok(scannerJs.includes('function rebuildResolutionGroupsFromVisualPairs('));
  assert.ok(scannerJs.includes('function pruneDismissedPairsForDeletedPaths('));
  assert.ok(scannerJs.includes('async function flagVisualGroupAsFalsePositive('));
  assert.ok(scannerJs.includes('async function splitFileFromVisualGroup('));
  assert.ok(scannerJs.includes('async function generateLazyDupThumb('));
  assert.ok(scannerJs.includes('async function deleteDupCachePathsAndUpdateSnapshot('));
  assert.ok(scannerJs.includes('async function restoreLastDupSnapshotForMainFolder('));
  assert.ok(scannerJs.includes('function openFileLightbox('));
  assert.ok(scannerJs.includes('function classifyDupLightboxKeyEvent('));
  assert.ok(scannerJs.includes('function resolveNextLightboxGroupSig('));
  assert.ok(scannerJs.includes('function toggleSelectFromLightbox('));
  assert.ok(scannerJs.includes("lightboxMarkedNextMsg"));
  assert.ok(!scannerJs.includes("classList.toggle('is-selected', canInteractGroup"));
  assert.ok(!scannerJs.includes("classList.toggle('is-keep', canInteractGroup"));
  assert.ok(scannerJs.includes('function keepCurrentFromLightbox('));
  assert.ok(scannerJs.includes('async function flagCurrentVisualGroupAndAdvance('));
  assert.ok(scannerJs.includes('function openDeleteConfirmOverlay('));
  assert.ok(scannerJs.includes('function getFilteredAndVisibleDupGroups('));
  assert.ok(scannerJs.includes('Pilih Duplikat Terlihat'));
  assert.ok(scannerJs.includes('Select Visible Lower-Res'));
  assert.ok(scannerJs.includes('revokeDupPreviewUrls()'));

  assert.ok(popupHtml.includes('id="openScannerBtn"'));
  assert.ok(popupJs.includes("chrome.runtime.getURL('scanner.html')"));
  assert.ok(optionsHtml.includes('id="openDupScannerPageBtn"'));
  assert.ok(optionsJs.includes("chrome.runtime.getURL('scanner.html')"));
  assert.ok(optionsJs.includes('DUP_CACHE_DB_VERSION = 2'));
  assert.ok(optionsJs.includes("DUP_CACHE_FOLDERS_STORE = 'folders'"));
  assert.ok(optionsJs.includes("DUP_CACHE_DISMISSED_STORE = 'false_positives'"));

  assert.doesNotThrow(() => new vm.Script(scannerJs, { filename: 'scanner.js' }));
  assert.doesNotThrow(() => new vm.Script(optionsJs, { filename: 'options.js' }));
  assert.doesNotThrow(() => new vm.Script(popupJs, { filename: 'popup.js' }));
});

test('false-positive visual flagging dismisses groups, splits 1 file from 3+-file groups, restores cleanly, and prunes on deletion', () => {
  const folderKey = 'main::rustysquirrel';
  const fA = { id: 'fA', name: 'pose1_hd.jpg', relativePath: 'u/pose1_hd.jpg', sizeBytes: 1200, lastModified: 1, kind: 'photo' as const, width: 1080, height: 1350 };
  const fB = { id: 'fB', name: 'pose1_sd.jpg', relativePath: 'u/pose1_sd.jpg', sizeBytes: 600, lastModified: 2, kind: 'photo' as const, width: 720, height: 900 };
  const fC = { id: 'fC', name: 'pose2_subtle.jpg', relativePath: 'u/pose2_subtle.jpg', sizeBytes: 1100, lastModified: 3, kind: 'photo' as const, width: 1080, height: 1350 };
  const filesByPath = new Map([
    [fA.relativePath, fA],
    [fB.relativePath, fB],
    [fC.relativePath, fC],
  ]);
  const rawVisualPairs: DupCachedVisualPair[] = [
    { pathA: fA.relativePath, pathB: fB.relativePath, similarityPct: 99.1, maxHammingDist: 1 },
    { pathA: fA.relativePath, pathB: fC.relativePath, similarityPct: 95.8, maxHammingDist: 4 },
    { pathA: fB.relativePath, pathB: fC.relativePath, similarityPct: 95.4, maxHammingDist: 5 },
  ];

  // Before any flags: all 3 cluster into 1 visual group
  const initialGroups = rebuildResolutionGroupsFromVisualPairs(filesByPath, rawVisualPairs, new Set());
  assert.equal(initialGroups.length, 1);
  assert.equal(initialGroups[0].files.length, 3);
  assert.equal(initialGroups[0].keepFileId, 'fA');

  // Split ONLY fC (subtle pose difference) -> fA & fB remain grouped as true different-resolution duplicates!
  const splitRecords = buildDismissedPairsForFileInGroup(folderKey, fC, [fA, fB, fC], 1700000001000);
  assert.equal(splitRecords.length, 2);
  const splitCanonSet = new Set(splitRecords.map((r) => r.canonPair));
  assert.equal(filterVisualPairsByDismissed(rawVisualPairs, splitCanonSet).length, 1);

  const afterSplitGroups = rebuildResolutionGroupsFromVisualPairs(filesByPath, rawVisualPairs, splitCanonSet);
  assert.equal(afterSplitGroups.length, 1);
  assert.deepEqual(afterSplitGroups[0].files.map((f) => f.id), ['fA', 'fB']);
  assert.equal(afterSplitGroups[0].hasDifferentResolutions, true);

  // Flag entire 2-file group (fA, fB) as false positive -> 0 visual groups remain
  const groupRecords = buildDismissedPairsForGroup(folderKey, [fA, fB], 1700000002000);
  assert.equal(groupRecords.length, 1);
  assert.equal(groupRecords[0].canonPair, buildCanonicalPathPairKey(fA.relativePath, fB.relativePath));
  const allDismissed = [...splitRecords, ...groupRecords];
  const allCanonSet = new Set(allDismissed.map((r) => r.canonPair));
  assert.equal(rebuildResolutionGroupsFromVisualPairs(filesByPath, rawVisualPairs, allCanonSet).length, 0);

  // Undo / Restore the (fA, fB) pair -> group reappears immediately without rescanning
  const afterUndo = allDismissed.filter((r) => r.pairKey !== groupRecords[0].pairKey);
  const afterUndoGroups = rebuildResolutionGroupsFromVisualPairs(
    filesByPath,
    rawVisualPairs,
    new Set(afterUndo.map((r) => r.canonPair))
  );
  assert.equal(afterUndoGroups.length, 1);
  assert.deepEqual(afterUndoGroups[0].files.map((f) => f.id), ['fA', 'fB']);

  // Deleting fC prunes both dismissed pairs referencing fC while keeping unrelated dismissed pair (fA, fB)
  const pruned = pruneDismissedPairsForDeletedPaths(allDismissed, [fC.relativePath]);
  assert.equal(pruned.removedPairKeys.length, 2);
  assert.equal(pruned.remaining.length, 1);
  assert.equal(pruned.remaining[0].pairKey, groupRecords[0].pairKey);
});

test('paginated & filtered bulk selection in Duplicate Scanner selects ONLY currently visible redundant copies', () => {
  const groups = Array.from({ length: 45 }, (_, i) => ({
    sha256: `hash_${i}`,
    keepFileId: `keep_${i}`,
    files: [
      { id: `keep_${i}`, name: `photo_${String(i).padStart(2, '0')}.jpg`, relativePath: `acct_${i % 3}/photo_${i}.jpg`, sizeBytes: (i + 1) * 1000 },
      { id: `dup_${i}`, name: `photo_${String(i).padStart(2, '0')} (1).jpg`, relativePath: `acct_${i % 3}/photo_${i} (1).jpg`, sizeBytes: (i + 1) * 1000 },
    ],
  }));

  // Page 1 (30 of 45 groups visible, sorted by largest savings -> indices 44 down to 15)
  const page1 = selectVisibleDupGroupsForDisplay(groups, { sortBy: 'savings', visibleLimit: 30, pageSize: 30 });
  assert.equal(page1.filteredGroups.length, 45);
  assert.equal(page1.visibleGroups.length, 30);
  assert.equal(page1.visibleRedundantCount, 30);
  assert.equal(page1.isSubset, true);

  const sel1 = collectVisibleRedundantFileIds(page1.visibleGroups);
  assert.equal(sel1.toSelect.length, 30);
  assert.ok(sel1.toSelect.includes('dup_44'));
  assert.ok(sel1.toSelect.includes('dup_15'));
  // Off-page groups (0..14) MUST NOT be selected
  assert.equal(sel1.toSelect.includes('dup_14'), false);
  assert.equal(sel1.toSelect.includes('dup_0'), false);
  // Kept files MUST NEVER be selected
  assert.equal(sel1.toSelect.includes('keep_44'), false);

  // Search filter + pagination: only matching visible groups are selected
  const filtered = selectVisibleDupGroupsForDisplay(groups, { filterQuery: 'acct_0', sortBy: 'name', visibleLimit: 30, pageSize: 30 });
  assert.equal(filtered.visibleGroups.length, 15);
  assert.equal(filtered.isSubset, true);
  const selFiltered = collectVisibleRedundantFileIds(filtered.visibleGroups);
  assert.equal(selFiltered.toSelect.length, 15);
  assert.ok(selFiltered.toSelect.every((id) => Number(id.replace('dup_', '')) % 3 === 0));

  // After "Show all" (all 45 visible, no filter): isSubset becomes false
  const allShown = selectVisibleDupGroupsForDisplay(groups, { sortBy: 'savings', visibleLimit: 100000, pageSize: 30 });
  assert.equal(allShown.visibleGroups.length, 45);
  assert.equal(allShown.isSubset, false);
  assert.equal(collectVisibleRedundantFileIds(allShown.visibleGroups).toSelect.length, 45);
});

test('path-to-URL helpers normalize Windows, quoted Explorer Copy-as-path, UNC, POSIX, and file:// URLs reliably', () => {
  // Windows path & Explorer "Copy as path" surrounding quotes
  assert.equal(normalizeLocalOsPath('"d:\\Media Archive\\RustySquirrel\\"'), 'D:\\Media Archive\\RustySquirrel');
  assert.equal(
    osPathToFileUrl('"d:\\Media Archive\\RustySquirrel\\"'),
    'file:///D:/Media%20Archive/RustySquirrel'
  );
  // Round-trip from file:/// URL back to OS path
  assert.equal(
    normalizeLocalOsPath('file:///C:/Users/Alice%20Smith/Downloads/RustySquirrel'),
    'C:\\Users\\Alice Smith\\Downloads\\RustySquirrel'
  );
  // POSIX path (macOS / Linux)
  assert.equal(normalizeLocalOsPath('/Users/alice/Downloads/RustySquirrel/'), '/Users/alice/Downloads/RustySquirrel');
  assert.equal(
    osPathToFileUrl('/Users/alice/Pictures/My Archive #1'),
    'file:///Users/alice/Pictures/My%20Archive%20%231'
  );
  // Windows UNC path
  assert.equal(normalizeLocalOsPath('\\\\nas-box\\Media\\RustySquirrel\\'), '\\\\nas-box\\Media\\RustySquirrel');
  assert.equal(
    osPathToFileUrl('\\\\nas-box\\Media\\RustySquirrel'),
    'file://nas-box/Media/RustySquirrel'
  );
  // Relative or bare folder names MUST NOT produce fake file:/// URLs
  assert.equal(osPathToFileUrl('RustySquirrel'), '');
  assert.equal(osPathToFileUrl('relative/path'), '');

  // joinOsPath respects Windows vs POSIX separators and ignores traversal segments
  assert.equal(joinOsPath('C:\\Users\\Alice\\Downloads', ['RustySquirrel', '..', 'instagram']), 'C:\\Users\\Alice\\Downloads\\RustySquirrel\\instagram');
  assert.equal(joinOsPath('/Users/alice/Downloads', ['RustySquirrel/instagram']), '/Users/alice/Downloads/RustySquirrel/instagram');
});

test('download path candidate matching & Downloads root inference support empirical folder verification', () => {
  // Windows match
  assert.deepEqual(
    extractMatchingFolderCandidateFromDownloadPath(
      'C:\\Users\\Alice\\Downloads\\RustySquirrel\\instagram\\alice\\posts\\photo_1.jpg',
      'RustySquirrel'
    ),
    {
      rootOsPath: 'C:\\Users\\Alice\\Downloads\\RustySquirrel',
      relativeFilePath: 'instagram/alice/posts/photo_1.jpg',
    }
  );
  // POSIX case-insensitive fallback
  assert.deepEqual(
    extractMatchingFolderCandidateFromDownloadPath(
      '/home/alice/media/rustysquirrel/x/pic.png',
      'RustySquirrel'
    ),
    {
      rootOsPath: '/home/alice/media/rustysquirrel',
      relativeFilePath: 'x/pic.png',
    }
  );
  // Reject non-matching or filename-only match
  assert.equal(
    extractMatchingFolderCandidateFromDownloadPath('/Users/alice/Downloads/RustySquirrel.zip', 'RustySquirrel'),
    null
  );
  assert.equal(
    extractMatchingFolderCandidateFromDownloadPath('C:\\Users\\Alice\\Downloads\\Other\\a.jpg', 'RustySquirrel'),
    null
  );

  // Browser Downloads root inference prefers Downloads / Unduhan segment even for nested saves
  assert.equal(
    extractDownloadsBaseDirFromPaths([
      'C:\\Users\\Alice\\Downloads\\RustySquirrel\\instagram\\a.jpg',
      'C:\\Users\\Alice\\Downloads\\RustySquirrel\\x\\b.png',
      'C:\\Users\\Alice\\Downloads\\invoice.pdf',
    ]),
    'C:\\Users\\Alice\\Downloads'
  );
  assert.equal(
    extractDownloadsBaseDirFromPaths([
      '/Users/alice/Downloads/RustySquirrel/a.jpg',
      '/Users/alice/Downloads/b.zip',
    ]),
    '/Users/alice/Downloads'
  );
});

test('formatMainFolderLocationDisplay prioritizes verified handle > manual path > browser Downloads > honest redacted fallback', () => {
  // 1. Empirically verified handle wins over manual path & browser Downloads
  const verified = formatMainFolderLocationDisplay(
    {
      name: 'RustySquirrel',
      verifiedOsPath: 'D:\\Archive\\RustySquirrel',
      verifiedDownloadId: 42,
      manualFullPath: 'C:\\Old\\RustySquirrel',
      sampleEntries: ['instagram/', 'facebook/', 'readme.txt'],
      subfolderCount: 2,
      fileCount: 1,
    },
    { lang: 'id', downloadMode: 'direct_folder', browserDownloadsRoot: 'C:\\Users\\Alice\\Downloads' }
  );
  assert.equal(verified.source, 'verified_handle');
  assert.equal(verified.fullUrl, 'file:///D:/Archive/RustySquirrel');
  assert.equal(verified.verifiedDownloadId, 42);
  assert.equal(verified.contentsSummary, 'instagram/, facebook/, readme.txt (2 subfolder, 1 file)');

  // 2. Manual full path fallback when Chrome hides parent dir and no download matched
  const manual = formatMainFolderLocationDisplay(
    {
      name: 'RustySquirrel',
      manualFullPath: '"/Users/alice/External Drive/RustySquirrel"',
      sampleEntries: ['instagram/'],
      subfolderCount: 1,
      fileCount: 0,
    },
    { lang: 'en', downloadMode: 'direct_folder' }
  );
  assert.equal(manual.source, 'manual_note');
  assert.equal(manual.fullUrl, 'file:///Users/alice/External%20Drive/RustySquirrel');
  assert.equal(manual.contentsSummary, 'instagram/ (1 folder)');

  // 3. Browser / ZIP mode uses real Downloads root + baseFolder
  const browserLoc = formatMainFolderLocationDisplay(null, {
    lang: 'id',
    downloadMode: 'browser',
    baseFolder: 'RustySquirrel/IG',
    browserDownloadsRoot: 'C:\\Users\\Alice\\Downloads',
  });
  assert.equal(browserLoc.source, 'browser_downloads');
  assert.equal(browserLoc.fullUrl, 'file:///C:/Users/Alice/Downloads/RustySquirrel/IG');

  // 4. Direct Folder without verified or manual path stays honest (never fabricates file:///)
  const redacted = formatMainFolderLocationDisplay(
    {
      name: 'RustySquirrel',
      sampleEntries: ['instagram/', 'x/'],
      subfolderCount: 2,
      fileCount: 0,
    },
    { lang: 'id', downloadMode: 'direct_folder', browserDownloadsRoot: 'C:\\Users\\Alice\\Downloads' }
  );
  assert.equal(redacted.source, 'handle_redacted');
  assert.equal(redacted.fullUrl, '');
  assert.equal(redacted.contentsSummary, 'instagram/, x/ (2 subfolder)');
});

test('generated options and scanner assets expose full main folder URL controls and compile cleanly as valid JS', () => {
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const optionsHtml = files.find((f) => f.path === 'options.html')!.content;
  const optionsJs = files.find((f) => f.path === 'options.js')!.content;
  const scannerHtml = files.find((f) => f.path === 'scanner.html')!.content;
  const scannerJs = files.find((f) => f.path === 'scanner.js')!.content;

  // Settings UI & JS checks
  assert.ok(optionsHtml.includes('id="directFolderUrlCode"'));
  assert.ok(optionsHtml.includes('id="copyDirectFolderUrlBtn"'));
  assert.ok(optionsHtml.includes('id="revealDirectFolderBtn"'));
  assert.ok(optionsHtml.includes('id="editDirectFolderPathBtn"'));
  assert.ok(optionsHtml.includes('id="mainFolderUrlPreview"'));
  assert.ok(optionsHtml.includes('id="dupSyncedFolderUrl"'));
  assert.ok(optionsJs.includes('inspectAndVerifyDirectFolderHandle'));
  assert.ok(optionsJs.includes('osPathToFileUrl'));
  assert.ok(optionsJs.includes('chrome.downloads.show'));

  // Dedicated Duplicate Scanner UI & JS checks
  assert.ok(scannerHtml.includes('id="dupFolderLocationBar"'));
  assert.ok(scannerHtml.includes('id="dupFolderUrlCode"'));
  assert.ok(scannerHtml.includes('id="dupCopyFolderUrlBtn"'));
  assert.ok(scannerHtml.includes('id="dupRevealFolderBtn"'));
  assert.ok(scannerHtml.includes('id="dupFolderContentsText"'));
  assert.ok(scannerJs.includes('inspectAndVerifyDirectFolderHandle'));
  assert.ok(scannerJs.includes('osPathToFileUrl'));
  assert.ok(scannerJs.includes('chrome.downloads.show'));

  // Zero new permissions required (downloads is already declared)
  const manifest = JSON.parse(files.find((f) => f.path === 'manifest.json')!.content);
  assert.ok(Array.isArray(manifest.permissions) && manifest.permissions.includes('downloads'));

  // Syntax verification via vm.Script
  assert.doesNotThrow(() => new vm.Script(optionsJs, { filename: 'options.js' }));
  assert.doesNotThrow(() => new vm.Script(scannerJs, { filename: 'scanner.js' }));
});

test('parseInstagramMaybeNdjson parses standard JSON, for(;;); prefixed JSON, and Relay NDJSON chunks', () => {
  assert.deepEqual(parseInstagramMaybeNdjson('for (;;); {"data":{"ok":true}}'), [
    { data: { ok: true } },
  ]);
  const ndjson = [
    '{"data":{"xdt_api__v1__feed__reels_tray":{"tray":[]}}}',
    'not-json-noise',
    '{"data":{"xdt_api__v1__feed__reels_media":{"reels_media":[{"id":"123","items":[]}]}}}',
  ].join('\n');
  const parsed = parseInstagramMaybeNdjson(ndjson);
  assert.equal(parsed.length, 2);
  assert.ok((parsed[1] as { data?: { xdt_api__v1__feed__reels_media?: unknown } }).data?.xdt_api__v1__feed__reels_media);
  assert.deepEqual(parseInstagramMaybeNdjson(''), []);
});

test('extractInstagramStoryReelItems handles Polaris GraphQL, reels_tray, REST /feed/user/story, and target matching', () => {
  // 1. Modern Polaris GraphQL reels_media with multiple users -> picks target username only
  const polarisPayload = {
    data: {
      xdt_api__v1__feed__reels_media: {
        reels_media: [
          {
            id: '1001',
            user: { pk: '1001', username: 'other_user' },
            items: [
              {
                pk: '999001',
                media_type: 1,
                image_versions2: {
                  candidates: [{ url: 'https://cdn.example.com/other.jpg', width: 720, height: 1280 }],
                },
              },
            ],
          },
          {
            id: '2002',
            user: { pk: '2002', username: 'melita.ps' },
            items: [
              {
                pk: '405500001_2002',
                code: 'STORY_VID_1',
                media_type: 2,
                taken_at: 1734500000,
                video_versions: [
                  { url: 'https://cdn.example.com/melita_sd.mp4', width: 480, height: 854 },
                  { url: 'https://cdn.example.com/melita_hd.mp4', width: 1080, height: 1920 },
                ],
                image_versions2: {
                  candidates: [{ url: 'https://cdn.example.com/melita_thumb.jpg', width: 1080, height: 1920 }],
                },
              },
              {
                pk: '405500002',
                media_type: 1,
                image_versions2: {
                  candidates: [
                    { url: 'https://cdn.example.com/melita_p_lo.jpg', width: 640, height: 1136 },
                    { url: 'https://cdn.example.com/melita_p_hi.jpg', width: 1080, height: 1920 },
                  ],
                },
              },
            ],
          },
        ],
      },
    },
  };

  const melitaSlides = extractInstagramStoryReelItems(polarisPayload, { username: 'melita.ps' });
  assert.equal(melitaSlides.length, 2);
  assert.equal(melitaSlides[0].format, 'video');
  assert.equal(melitaSlides[0].pk, '405500001');
  assert.equal(melitaSlides[0].url, 'https://cdn.example.com/melita_hd.mp4');
  assert.equal(melitaSlides[0].thumbnailUrl, 'https://cdn.example.com/melita_thumb.jpg');
  assert.equal(melitaSlides[0].userId, '2002');
  assert.equal(melitaSlides[1].format, 'photo');
  assert.equal(melitaSlides[1].url, 'https://cdn.example.com/melita_p_hi.jpg');

  // 2. Does not return another user's slides when target username doesn't match
  assert.deepEqual(extractInstagramStoryReelItems(polarisPayload, { username: 'nobody_here' }), []);

  // 3. Matches by mediaId even when username isn't supplied, and ignores highlight reels
  const mixedPayload = {
    data: {
      reels: {
        'highlight:180001': {
          id: 'highlight:180001',
          user: { pk: '2002', username: 'melita.ps' },
          items: [
            {
              pk: '405500001',
              image_versions2: { candidates: [{ url: 'https://cdn.example.com/hl.jpg', width: 1080, height: 1920 }] },
            },
          ],
        },
        '3003': {
          id: '3003',
          user: { pk: '3003', username: 'ethevnrtm' },
          items: [
            {
              pk: '4055426123747187728',
              display_resources: [
                { src: 'https://cdn.example.com/ethev_hi.jpg', config_width: 1080, config_height: 1920 },
              ],
            },
          ],
        },
      },
    },
  };
  const byMedia = extractInstagramStoryReelItems(mixedPayload, { mediaId: '4055426123747187728' });
  assert.equal(byMedia.length, 1);
  assert.equal(byMedia[0].username, 'ethevnrtm');
  assert.equal(byMedia[0].url, 'https://cdn.example.com/ethev_hi.jpg');
});

test('computePostButtonDomPatch prevents redundant DOM rewrites when post button snapshot is unchanged', () => {
  const idle = {
    iconKey: 'idle',
    labelText: 'Stash',
    titleText: 'Stash post',
    styleKey: 'idle|0',
  };
  assert.deepEqual(computePostButtonDomPatch(idle, idle), {
    updateIcon: false,
    updateLabel: false,
    updateTitle: false,
    updateStyle: false,
  });
  assert.deepEqual(
    computePostButtonDomPatch(idle, { ...idle, labelText: 'Queued #2', styleKey: 'queued|0' }),
    {
      updateIcon: false,
      updateLabel: true,
      updateTitle: false,
      updateStyle: true,
    }
  );
  assert.deepEqual(computePostButtonDomPatch(null, idle), {
    updateIcon: true,
    updateLabel: true,
    updateTitle: true,
    updateStyle: true,
  });
});

test('generated manifest, ig_hook.js, and content.js register MAIN-world Story hook, non-destructive button slots, and valid JS syntax', () => {
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const manifest = JSON.parse(files.find((f) => f.path === 'manifest.json')!.content);
  const igHookJs = files.find((f) => f.path === 'ig_hook.js')?.content || '';
  const contentJs = files.find((f) => f.path === 'content.js')?.content || '';

  assert.ok(igHookJs.length > 500, 'ig_hook.js must be generated');
  const igHookEntry = (manifest.content_scripts || []).find(
    (cs: { js?: string[]; world?: string; run_at?: string; matches?: string[] }) =>
      Array.isArray(cs.js) && cs.js.includes('ig_hook.js')
  );
  assert.ok(igHookEntry, 'manifest.json must register ig_hook.js');
  assert.equal(igHookEntry.world, 'MAIN');
  assert.equal(igHookEntry.run_at, 'document_start');
  assert.ok(igHookEntry.matches.includes('https://www.instagram.com/*'));

  // ig_hook.js passive network sniffer + React Fiber inspector markers
  assert.ok(igHookJs.includes('RUSTY_IG_STORY_HOOK_UPDATE'));
  assert.ok(igHookJs.includes('RUSTY_IG_INSPECT_STORY_REQ'));
  assert.ok(igHookJs.includes('RUSTY_IG_INSPECT_STORY_RES'));
  assert.ok(igHookJs.includes('__reactFiber$'));

  // content.js non-destructive button slots, synchronous direct folder fast-path, and 6-tier Story resolver
  assert.ok(contentJs.includes('ensurePostButtonSlots'));
  assert.ok(contentJs.includes('pointer-events:none'));
  assert.ok(contentJs.includes('rsClicking'));
  assert.ok(contentJs.includes('extDirectFolderGranted'));
  assert.ok(contentJs.includes('inspectActiveStoryViaHook'));
  assert.ok(contentJs.includes('scanInlineScriptsForStory'));
  assert.ok(contentJs.includes('fetchReelsTrayAndMatch'));
  assert.ok(contentJs.includes('lastHookDiscoveredStoryMediaId'));

  // Both generated scripts must compile cleanly as valid JS
  assert.doesNotThrow(() => new vm.Script(igHookJs, { filename: 'ig_hook.js' }));
  assert.doesNotThrow(() => new vm.Script(contentJs, { filename: 'content.js' }));
});

test('all floating docks default to collapsed badge and enforce strict overflow/box-sizing containment', () => {
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const igContent = files.find((f) => f.path === 'content.js')!.content;
  const waContent = files.find((f) => f.path === 'wa_content.js')!.content;
  const fbContent = files.find((f) => f.path === 'fb_content.js')!.content;

  // Instagram dock defaults collapsed (v2 key) + scoped box-sizing reset + wrapped mainBar + overflow containment
  assert.ok(igContent.includes("const DOCK_COLLAPSED_PREFIX = 'rusty_squirrel_dock_collapsed_v2_'"));
  assert.ok(igContent.includes('defaultCollapsed: true'));
  assert.ok(igContent.includes("if (stored === '0') return false;"));
  assert.ok(igContent.includes('ensureDockResetStyle'));
  assert.ok(igContent.includes('max-height:calc(100vh - 20px);overflow:hidden;box-sizing:border-box;'));
  assert.ok(
    igContent.includes(
      "mainBar.style.cssText =\n      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;width:100%;min-width:0;max-width:100%;box-sizing:border-box;'"
    )
  );
  assert.ok(
    !igContent.includes(
      "'width:100%;font-size:11px;font-weight:600;color:#e2e8f0;line-height:1.45;display:none;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);font-variant-numeric:tabular-nums;'"
    ),
    'summaryBar must include box-sizing:border-box so it cannot overflow by 18px'
  );

  // WhatsApp Web dock defaults collapsed (v2 key) + scoped box-sizing reset + expandedWrap containment
  assert.ok(waContent.includes("const DOCK_COLLAPSED_KEY = 'rusty_squirrel_wa_dock_collapsed_v2'"));
  assert.ok(waContent.includes("const isCollapsedInit = storedCollapsed === '0' ? false : true;"));
  assert.ok(waContent.includes('ensureWaDockResetStyle'));
  assert.ok(waContent.includes("expandedWrap.dataset.rustyWaExpanded = '1'"));
  assert.ok(waContent.includes('max-height:calc(100vh - 24px);overflow:hidden;box-sizing:border-box;'));

  // Facebook dock defaults collapsed (v2 key) + scoped box-sizing reset + expandedWrap + collapsed contextLine guard
  assert.ok(fbContent.includes("const DOCK_COLLAPSED_PREFIX = 'rusty_squirrel_fb_dock_collapsed_v2_'"));
  assert.ok(fbContent.includes("const isCollapsedInit = storedCollapsed === '0' ? false : true;"));
  assert.ok(fbContent.includes('ensureFbDockResetStyle'));
  assert.ok(fbContent.includes("expandedWrap.dataset.rustyFbExpanded = '1'"));
  assert.ok(fbContent.includes("const dockCollapsed = dockEl?.dataset?.collapsed === '1';"));
  assert.ok(fbContent.includes('max-height:calc(100vh - 24px);overflow:hidden;box-sizing:border-box;'));

  assert.doesNotThrow(() => new vm.Script(igContent, { filename: 'content.js' }));
  assert.doesNotThrow(() => new vm.Script(waContent, { filename: 'wa_content.js' }));
  assert.doesNotThrow(() => new vm.Script(fbContent, { filename: 'fb_content.js' }));
});

test('extractInstagramHighlightReelItems handles Polaris xdt_api__v1__feed__reels_media and never returns wrong highlight from multi-reel batches', () => {
  const polarisBatch = {
    data: {
      xdt_api__v1__feed__reels_media: {
        reels_media: [
          {
            id: 'highlight:17900000000000001',
            title: 'Other Trip',
            user: { username: 'alice' },
            items: [
              {
                pk_id: '55001',
                image_versions2: {
                  candidates: [{ url: 'https://cdn.example/wrong_hl.jpg', width: 1080, height: 1920 }],
                },
              },
            ],
          },
          {
            id: '17900000000000002',
            reel_type: 'highlight_reel',
            title: 'Tokyo 2026',
            user: { username: 'alice' },
            items: [
              {
                pk_id: '55002',
                video_versions: [{ url: 'https://cdn.example/tokyo_hd.mp4', width: 1080, height: 1920 }],
                image_versions2: {
                  candidates: [{ url: 'https://cdn.example/tokyo_poster.jpg', width: 1080, height: 1920 }],
                },
              },
            ],
          },
        ],
      },
    },
  };

  const matched = extractInstagramHighlightReelItems(polarisBatch, '17900000000000002');
  assert.equal(matched.length, 1);
  assert.equal(matched[0].pk, '55002');
  assert.equal(matched[0].highlightName, 'Tokyo 2026');
  assert.equal(matched[0].format, 'video');
  assert.equal(matched[0].url, 'https://cdn.example/tokyo_hd.mp4');

  // Requesting a highlight ID absent from a multi-reel batch must return [] instead of silently falling back to [0]
  const missing = extractInstagramHighlightReelItems(polarisBatch, '17900000000009999');
  assert.equal(missing.length, 0);
});

test('ig_hook.js strictly isolates Highlight cache from regular Stories, sniffs /api/graphql highlights, and content.js gates Tier0 short-circuit', async () => {
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const igHookJs = files.find((f) => f.path === 'ig_hook.js')!.content;
  const contentJs = files.find((f) => f.path === 'content.js')!.content;

  // Content.js markers for Tier-0 gating, Polaris SSR support, Fiber mediaId Tier 4, and Highlight dock submode sync
  assert.ok(contentJs.includes('function canShortCircuitStoryHook('));
  assert.ok(contentJs.includes('xdt_api__v1__feed__reels_media'));
  assert.ok(contentJs.includes('fetchHighlightById(target.highlightId, target.mediaId, {'));
  assert.ok(contentJs.includes('expectedSlideCount: clickSnapshot.barCount'));
  assert.ok(contentJs.includes('existing.dataset.storySubmode !== nextStorySubmode'));

  // Execute ig_hook.js inside a lightweight VM sandbox to verify runtime Highlight isolation & sniffing
  const listeners: Array<(ev: { source: unknown; data: Record<string, unknown> }) => void> = [];
  const postedMessages: Array<Record<string, unknown>> = [];
  const mockXhrProto: Record<string, unknown> = {
    open() {},
    send() {},
  };
  let fetchResponder: (url: string) => { ok: boolean; headers: { get: (k: string) => string }; clone: () => { text: () => Promise<string> } } =
    () => ({
      ok: true,
      headers: { get: () => 'application/json' },
      clone: () => ({ text: async () => '{}' }),
    });

  const sandboxWindow: Record<string, unknown> = {
    location: { origin: 'https://www.instagram.com' },
    innerWidth: 1280,
    innerHeight: 900,
    fetch: (url: string) => Promise.resolve(fetchResponder(url)),
    addEventListener: (type: string, fn: (ev: { source: unknown; data: Record<string, unknown> }) => void) => {
      if (type === 'message') listeners.push(fn);
    },
    postMessage: (msg: Record<string, unknown>) => {
      postedMessages.push(msg);
    },
  };
  const sandbox: Record<string, unknown> = {
    window: sandboxWindow,
    document: { querySelectorAll: () => [] },
    XMLHttpRequest: { prototype: mockXhrProto },
    TextDecoder,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Date,
    Math,
    JSON,
    RegExp,
    Promise,
  };

  vm.runInNewContext(igHookJs, sandbox, { filename: 'ig_hook.js' });
  const hookedFetch = sandboxWindow.fetch as (url: string) => Promise<unknown>;

  // 1. Sniff a regular Story for @alice via /api/v1/feed/reels_media
  fetchResponder = () => ({
    ok: true,
    headers: { get: () => 'application/json' },
    clone: () => ({
      text: async () =>
        JSON.stringify({
          reels_media: [
            {
              id: '12345678',
              user: { pk: '12345678', username: 'alice' },
              items: [
                {
                  pk: '999000111222333444',
                  image_versions2: {
                    candidates: [{ url: 'https://cdn.example/regular_story.jpg', width: 1080, height: 1920 }],
                  },
                },
              ],
            },
          ],
        }),
    }),
  });
  await hookedFetch('https://www.instagram.com/api/v1/feed/reels_media/?reel_ids=12345678');
  await new Promise((r) => setTimeout(r, 10));

  // 2. Ask ig_hook.js for Highlight 17988888888888888 (NOT yet cached) while passing username='alice'
  //    MUST return items=[] (NEVER leak @alice's regular Story into Highlight!)
  postedMessages.length = 0;
  for (const fn of listeners) {
    fn({
      source: sandboxWindow,
      data: {
        type: 'RUSTY_IG_INSPECT_STORY_REQ',
        reqId: 1,
        username: 'alice',
        highlightId: '17988888888888888',
        mediaId: '',
      },
    });
  }
  const missRes = postedMessages.find((m) => m.type === 'RUSTY_IG_INSPECT_STORY_RES' && m.reqId === 1) as
    | { items: unknown[]; source: string }
    | undefined;
  assert.ok(missRes, 'ig_hook.js must answer RUSTY_IG_INSPECT_STORY_REQ');
  assert.equal(missRes.items.length, 0, 'Uncached Highlight must NEVER receive regular Story cache');
  assert.equal(missRes.source, 'none');

  // 3. Sniff a Polaris /api/graphql Highlight reel with numeric id + reel_type='highlight_reel'
  fetchResponder = () => ({
    ok: true,
    headers: { get: () => 'application/json' },
    clone: () => ({
      text: async () =>
        JSON.stringify({
          data: {
            xdt_api__v1__feed__reels_media: {
              reels_media: [
                {
                  id: '17988888888888888',
                  reel_type: 'highlight_reel',
                  title: 'Summer',
                  user: { pk: '12345678', username: 'alice' },
                  items: [
                    {
                      pk: '888000111222333444',
                      video_versions: [{ url: 'https://cdn.example/hl_summer.mp4', width: 1080, height: 1920 }],
                      image_versions2: {
                        candidates: [{ url: 'https://cdn.example/hl_summer.jpg', width: 1080, height: 1920 }],
                      },
                    },
                  ],
                },
              ],
            },
          },
        }),
    }),
  });
  await hookedFetch('https://www.instagram.com/api/graphql');
  await new Promise((r) => setTimeout(r, 10));

  postedMessages.length = 0;
  for (const fn of listeners) {
    fn({
      source: sandboxWindow,
      data: {
        type: 'RUSTY_IG_INSPECT_STORY_REQ',
        reqId: 2,
        username: 'alice',
        highlightId: '17988888888888888',
        mediaId: '',
      },
    });
  }
  const hitRes = postedMessages.find((m) => m.type === 'RUSTY_IG_INSPECT_STORY_RES' && m.reqId === 2) as
    | { items: Array<{ category: string; highlightName: string; url: string; format: string }>; source: string }
    | undefined;
  assert.ok(hitRes, 'ig_hook.js must answer cached Highlight request');
  assert.equal(hitRes.source, 'hook_highlight_cache');
  assert.equal(hitRes.items.length, 1);
  assert.equal(hitRes.items[0].category, 'highlight');
  assert.equal(hitRes.items[0].highlightName, 'Summer');
  assert.equal(hitRes.items[0].format, 'video');
  assert.equal(hitRes.items[0].url, 'https://cdn.example/hl_summer.mp4');
});

test('decideCarouselWheelNavigation flips slides cleanly on vertical scroll and two-finger horizontal touchpad swipe, with boundary & inertia guards', () => {
  const base = {
    enabled: true,
    deltaY: 100,
    deltaX: 0,
    hasModifier: false,
    insideMediaStage: true,
    insideScrollableOverlay: false,
    hasNextButton: true,
    hasPrevButton: true,
    nowMs: 1000,
    lastStepAtMs: 0,
    lastDirection: null as 'next' | 'prev' | null,
    cooldownMs: 240,
    horizontalCooldownMs: 380,
  };

  // Vertical scroll: down -> next, up -> prev
  assert.deepEqual(decideCarouselWheelNavigation(base), {
    action: 'next',
    preventDefault: true,
    axis: 'y',
  });
  assert.deepEqual(decideCarouselWheelNavigation({ ...base, deltaY: -100 }), {
    action: 'prev',
    preventDefault: true,
    axis: 'y',
  });

  // Disabled setting or modifier key or outside media stage or inside comments sidebar -> passthrough
  assert.deepEqual(decideCarouselWheelNavigation({ ...base, enabled: false }), {
    action: 'passthrough',
    preventDefault: false,
    axis: null,
  });
  assert.deepEqual(decideCarouselWheelNavigation({ ...base, hasModifier: true }), {
    action: 'passthrough',
    preventDefault: false,
    axis: null,
  });
  assert.deepEqual(decideCarouselWheelNavigation({ ...base, insideMediaStage: false }), {
    action: 'passthrough',
    preventDefault: false,
    axis: null,
  });
  assert.deepEqual(decideCarouselWheelNavigation({ ...base, insideScrollableOverlay: true }), {
    action: 'passthrough',
    preventDefault: false,
    axis: null,
  });

  // Single-slide post (neither button) -> passthrough
  assert.deepEqual(
    decideCarouselWheelNavigation({ ...base, hasNextButton: false, hasPrevButton: false }),
    { action: 'passthrough', preventDefault: false, axis: null }
  );

  // Micro-jitter -> passthrough
  assert.deepEqual(decideCarouselWheelNavigation({ ...base, deltaY: 3 }), {
    action: 'passthrough',
    preventDefault: false,
    axis: 'y',
  });

  // Two-finger horizontal touchpad swipe: left (deltaX > 0) -> next, right (deltaX < 0) -> prev
  assert.deepEqual(decideCarouselWheelNavigation({ ...base, deltaY: 4, deltaX: 28 }), {
    action: 'next',
    preventDefault: true,
    axis: 'x',
  });
  assert.deepEqual(decideCarouselWheelNavigation({ ...base, deltaY: 2, deltaX: -24 }), {
    action: 'prev',
    preventDefault: true,
    axis: 'x',
  });

  // Gentle horizontal swipe building up (< 16px) prevents browser back rubberband, then triggers once sum >= 16
  assert.deepEqual(
    decideCarouselWheelNavigation({ ...base, deltaY: 0, deltaX: 6, horizontalDeltaSum: 10 }),
    { action: 'absorb_cooldown', preventDefault: true, axis: 'x' }
  );
  assert.deepEqual(
    decideCarouselWheelNavigation({ ...base, deltaY: 0, deltaX: 8, horizontalDeltaSum: 18 }),
    { action: 'next', preventDefault: true, axis: 'x' }
  );

  // Horizontal inertia after flipping from slide 2 -> slide 1 shields 300ms against accidental Browser Back
  assert.deepEqual(
    decideCarouselWheelNavigation({
      ...base,
      deltaY: 0,
      deltaX: -20,
      hasPrevButton: false,
      nowMs: 1220,
      lastStepAtMs: 1000,
      lastDirection: 'prev',
    }),
    { action: 'absorb_cooldown', preventDefault: true, axis: 'x' }
  );
  // After 300ms at boundary on slide 1, horizontal swipe right passes through cleanly
  assert.deepEqual(
    decideCarouselWheelNavigation({
      ...base,
      deltaY: 0,
      deltaX: -20,
      hasPrevButton: false,
      nowMs: 1350,
      lastStepAtMs: 1000,
      lastDirection: 'prev',
    }),
    { action: 'passthrough', preventDefault: false, axis: 'x' }
  );

  // Vertical boundary pass-through: last slide scrolling down / first slide scrolling up never traps feed scroll
  assert.deepEqual(
    decideCarouselWheelNavigation({ ...base, deltaY: 100, hasNextButton: false, hasPrevButton: true }),
    { action: 'passthrough', preventDefault: false, axis: 'y' }
  );
  assert.deepEqual(
    decideCarouselWheelNavigation({ ...base, deltaY: -100, hasNextButton: true, hasPrevButton: false }),
    { action: 'passthrough', preventDefault: false, axis: 'y' }
  );

  // Vertical cooldown absorbs residual momentum right after flipping a slide
  assert.deepEqual(
    decideCarouselWheelNavigation({
      ...base,
      nowMs: 1120,
      lastStepAtMs: 1000,
      lastDirection: 'next',
    }),
    { action: 'absorb_cooldown', preventDefault: true, axis: 'y' }
  );
  // After 140ms at vertical boundary, releases smoothly so feed scrolls without feeling sticky
  assert.deepEqual(
    decideCarouselWheelNavigation({
      ...base,
      hasNextButton: false,
      nowMs: 1160,
      lastStepAtMs: 1000,
      lastDirection: 'next',
    }),
    { action: 'passthrough', preventDefault: false, axis: 'y' }
  );
});

test('pickCarouselSlideButtonIndex selects inner Next/Prev slide buttons while ignoring outer modal arrows, and generated scripts wire wheel navigation', () => {
  const modalRect = { left: 120, right: 1160, width: 1040 };
  const candidates = [
    // Outer modal prev/next post arrows (must be ignored)
    { label: 'Previous', centerX: 40, centerY: 450, isOutsidePostCard: true, insideMediaFrame: false },
    { label: 'Next', centerX: 1240, centerY: 450, isOutsidePostCard: true, insideMediaFrame: false },
    // Inner carousel Go back / Next slide arrows inside left media pane
    { label: 'Go back', centerX: 155, centerY: 450, isOutsidePostCard: false, insideMediaFrame: true },
    { label: 'Next', centerX: 690, centerY: 450, isOutsidePostCard: false, insideMediaFrame: true },
  ];

  assert.equal(pickCarouselSlideButtonIndex(candidates, 'prev', modalRect, 1280), 2);
  assert.equal(pickCarouselSlideButtonIndex(candidates, 'next', modalRect, 1280), 3);

  // Generated extension files include wheelSlideNavigation setting + listeners and compile cleanly
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, wheelSlideNavigation: true });
  const contentJs = files.find((f) => f.path === 'content.js')?.content || '';
  const thContentJs = files.find((f) => f.path === 'th_content.js')?.content || '';
  const ttContentJs = files.find((f) => f.path === 'tt_content.js')?.content || '';
  const optionsHtml = files.find((f) => f.path === 'options.html')?.content || '';
  const optionsJs = files.find((f) => f.path === 'options.js')?.content || '';

  assert.ok(contentJs.includes('installCarouselWheelNavigator'));
  assert.ok(contentJs.includes('decideCarouselWheelNavigation'));
  assert.ok(contentJs.includes('pickCarouselSlideButtonIndex'));
  assert.ok(thContentJs.includes('__rustyThCarouselWheelInstalled'));
  assert.ok(ttContentJs.includes('__rustyTtPhotoWheelInstalled'));
  assert.ok(optionsHtml.includes('id="wheelSlideNavigation"'));
  assert.ok(optionsJs.includes('wheelSlideNavigation'));
  assert.doesNotThrow(() => new vm.Script(contentJs, { filename: 'content.js' }));
  assert.doesNotThrow(() => new vm.Script(thContentJs, { filename: 'th_content.js' }));
  assert.doesNotThrow(() => new vm.Script(ttContentJs, { filename: 'tt_content.js' }));
  assert.doesNotThrow(() => new vm.Script(optionsJs, { filename: 'options.js' }));
});


