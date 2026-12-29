export type AppLanguage = 'id' | 'en';
export type MediaCategory = 'post' | 'story' | 'highlight' | 'reel' | 'saved';
export type MediaFormat = 'photo' | 'video';
export type FilenameTemplate =
  | 'username_date_shortcode'
  | 'date_shortcode'
  | 'username_shortcode'
  | 'shortcode_only';
export type ConflictAction = 'uniquify' | 'overwrite';
export type DownloadMode = 'browser' | 'direct_folder' | 'zip_bundle';

export interface MediaCandidate {
  id: string;
  label: string;
  width: number;
  height: number;
  bitrateKbps?: number;
  codec: 'JPEG' | 'WEBP' | 'MP4 (H.264)' | 'MP4 (HEVC)';
  sizeBytes: number;
  url: string;
}

export interface InstagramMediaItem {
  id: string;
  shortcode: string;
  username: string;
  profileType: 'public' | 'private';
  category: MediaCategory;
  highlightName?: string;
  format: MediaFormat;
  caption: string;
  takenAt: string; // YYYY-MM-DD
  durationSeconds?: number;
  aspectRatio: '4:3' | '3:4' | '9:16';
  thumbnailUrl: string;
  candidates: MediaCandidate[];
}

export interface FolderSettings {
  baseFolder: string;
  groupByUsername: boolean;
  groupByCategory: boolean;
  groupHighlightSubfolder: boolean;
  filenameTemplate: FilenameTemplate;
  conflictAction: ConflictAction;
  downloadMode: DownloadMode;
  alwaysSelectHighestHd: boolean;
  skipVideoOnlyPosts: boolean;
  skipCollectionUnsave: boolean;
  wheelSlideNavigation?: boolean;
  defaultDarkMode: boolean;
  language: AppLanguage;
}

export const DEFAULT_HOARD_LIMIT = 30;
export const DEFAULT_SAVED_AUTO_UNSAVE = true;

export const DEFAULT_FOLDER_SETTINGS: FolderSettings = {
  baseFolder: 'RustySquirrel',
  groupByUsername: true,
  groupByCategory: true,
  groupHighlightSubfolder: true,
  filenameTemplate: 'username_date_shortcode',
  conflictAction: 'uniquify',
  downloadMode: 'browser',
  alwaysSelectHighestHd: true,
  skipVideoOnlyPosts: false,
  skipCollectionUnsave: false,
  wheelSlideNavigation: true,
  defaultDarkMode: true,
  language: 'id',
};

export interface FolderValidationResult {
  valid: boolean;
  error?: string;
}

const IG_BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * Mirrors rust-core/src/shortcode.rs::shortcode_to_media_id.
 * Decodes Instagram shortcodes into numeric media_id strings.
 * Private Instagram posts use 38-39 character shortcodes where only the first
 * 11 characters encode the numeric media_id, so we always slice to 11 chars.
 */
export function shortcodeToMediaId(shortcode: string): string {
  const clean = shortcode.trim().slice(0, 11);
  if (!clean) {
    return '';
  }

  let id = 0n;
  for (const ch of clean) {
    const idx = IG_BASE64_ALPHABET.indexOf(ch);
    if (idx === -1) {
      return '';
    }
    id = id * 64n + BigInt(idx);
  }
  return id.toString();
}

export function extractShortcodeFromUrl(url: string): string | null {
  const match = url.match(/\/(?:p|reel|reels)\/([^/?#]+)/);
  return match?.[1] ?? null;
}

export function extractHighlightIdFromUrl(url: string): string | null {
  const match = url.match(/\/stories\/highlights\/(\d+)/);
  return match?.[1] ?? null;
}

export function extractStoryMediaIdFromUrl(url: string): string | null {
  const match = url.match(/\/stories\/(?!highlights\/)[^/?#]+\/(\d+)/);
  return match?.[1] ?? null;
}

export interface StoryTarget {
  username: string;
  mediaId: string | null;
}

/**
 * Parses Instagram Story URLs both when the numeric media_id is present
 * (/stories/<username>/<media_id>/) and when newly opened without an ID
 * (/stories/<username>/). Ignores /stories/highlights/<id>/.
 */
export function extractStoryTargetFromUrl(url: string): StoryTarget | null {
  const match = url.match(/\/stories\/(?!highlights\/)([^/?#]+)(?:\/(\d+))?/);
  if (!match?.[1]) return null;
  return {
    username: match[1],
    mediaId: match[2] ?? null,
  };
}

export interface SavedPageTarget {
  username: string;
  collectionId: string | null;
  isAllPosts: boolean;
}

/**
 * Parses Instagram Saved Posts URLs:
 * - https://www.instagram.com/<username>/saved/all-posts/
 * - https://www.instagram.com/<username>/saved/<collection_slug>/<collection_id>/
 * - https://www.instagram.com/<username>/saved/
 */
export function extractSavedPageTargetFromUrl(url: string): SavedPageTarget | null {
  const collectionMatch = url.match(/instagram\.com\/([^/?#]+)\/saved\/(?!all-posts\/?$)[^/?#]+\/(\d+)/i);
  if (collectionMatch?.[1] && collectionMatch?.[2]) {
    return {
      username: collectionMatch[1],
      collectionId: collectionMatch[2],
      isAllPosts: false,
    };
  }
  const allSavedMatch = url.match(/instagram\.com\/([^/?#]+)\/saved(?:\/all-posts)?\/?(?:[?#]|$)/i);
  if (allSavedMatch?.[1]) {
    return {
      username: allSavedMatch[1],
      collectionId: null,
      isAllPosts: true,
    };
  }
  return null;
}

export interface ProfilePageTarget {
  username: string;
  tab: 'posts' | 'reels' | 'tagged';
}

const RESERVED_IG_TOP_ROUTES = new Set([
  '',
  'p',
  'reel',
  'reels',
  'stories',
  'explore',
  'direct',
  'accounts',
  'saved',
  'tv',
  'create',
  'about',
  'legal',
  'developer',
  'emails',
  'nametag',
  'session',
  'challenge',
  'your_activity',
  'archive',
  'notifications',
  'api',
  'graphql',
  'static',
  'web',
  'lite',
  'oauth',
  'privacy',
  'terms',
  'directory',
  'locations',
  'tags',
  'audio',
  'popular',
  'channels',
  'broadcast',
  'press',
  'blog',
]);

/**
 * Mirrors content.js::parseProfilePageUrl.
 * Matches Instagram profile pages (/<username>/, /<username>/reels/, /<username>/tagged/)
 * while strictly excluding reserved routes (/explore/, /reels/, /stories/, /direct/),
 * individual post/reel URLs (/p/..., /<user>/p/...), and Saved Posts pages (/<user>/saved/...).
 */
export function extractProfileTargetFromUrl(url: string): ProfilePageTarget | null {
  if (!url) return null;
  let pathname = '';
  try {
    const parsed = new URL(url);
    if (!/(^|\.)instagram\.com$/i.test(parsed.hostname)) return null;
    pathname = parsed.pathname;
  } catch {
    return null;
  }

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0 || segments.length > 2) return null;

  const username = segments[0];
  if (!/^[A-Za-z0-9._]{1,30}$/.test(username)) return null;
  if (RESERVED_IG_TOP_ROUTES.has(username.toLowerCase())) return null;

  if (segments.length === 1) {
    return { username, tab: 'posts' };
  }

  const sub = segments[1].toLowerCase();
  if (sub === 'reels') return { username, tab: 'reels' };
  if (sub === 'tagged') return { username, tab: 'tagged' };
  if (sub === 'channel') return { username, tab: 'posts' };
  return null;
}

/**
 * Mirrors popup.js::isSavedPageUrl.
 * Auto-unsave only makes sense on Instagram Saved Posts or Saved Collection pages.
 * Hiding and disabling it on profile/post/reel/story pages prevents accidental confusion.
 */
export function shouldShowPopupAutoUnsave(url: string): boolean {
  return extractSavedPageTargetFromUrl(url) !== null;
}

/**
 * Determines the active Story/Highlight slide index (0-based) from normalized
 * progress-bar fill ratios (each in [0, 1]), supporting translateX, scaleX,
 * and width-based Instagram Web progress animations.
 */
export function resolveActiveSlideIndexFromRatios(ratios: number[]): number {
  if (!Array.isArray(ratios) || ratios.length === 0) return -1;

  for (let i = 0; i < ratios.length; i++) {
    const r = ratios[i];
    if (r > 0.01 && r < 0.995) {
      return i;
    }
  }

  let completed = 0;
  for (let i = 0; i < ratios.length; i++) {
    if (ratios[i] >= 0.995) completed++;
    else break;
  }

  return Math.min(completed, ratios.length - 1);
}

export interface ViewportMediaBox {
  top: number;
  bottom: number;
  playing?: boolean;
}

/**
 * Picks the index of the media card/video most centered and visible in the viewport,
 * giving a tie-break preference to actively playing videos in fullscreen Reels feeds.
 */
export function pickMostVisibleMediaIndex(
  boxes: ViewportMediaBox[],
  viewportHeight: number
): number {
  if (!Array.isArray(boxes) || boxes.length === 0 || viewportHeight <= 0) return -1;

  const viewportCenter = viewportHeight / 2;
  let bestIndex = -1;
  let bestScore = -Infinity;

  for (let i = 0; i < boxes.length; i++) {
    const { top, bottom, playing } = boxes[i];
    const height = bottom - top;
    if (height <= 0) continue;

    const visibleTop = Math.max(0, top);
    const visibleBottom = Math.min(viewportHeight, bottom);
    const visibleHeight = visibleBottom - visibleTop;
    if (visibleHeight <= 0) continue;

    const visibleRatio = visibleHeight / Math.min(height, viewportHeight);
    const center = (top + bottom) / 2;
    const centerCloseness = 1 - Math.min(1, Math.abs(center - viewportCenter) / viewportHeight);
    const score = visibleRatio * 2 + centerCloseness + (playing ? 0.65 : 0);

    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestIndex;
}

/**
 * Mirrors rust-core/src/media_ranker.rs::select_highest_resolution.
 * Scores candidates by pixel area, then bitrate, then file size to guarantee
 * original / highest HD resolution without downloading compressed thumbnails.
 */
export function selectHighestResolution(candidates: MediaCandidate[]): MediaCandidate | null {
  if (candidates.length === 0) {
    return null;
  }

  return candidates.reduce((best, current) => {
    const bestPixels = best.width * best.height;
    const currentPixels = current.width * current.height;

    if (currentPixels !== bestPixels) {
      return currentPixels > bestPixels ? current : best;
    }

    const bestBitrate = best.bitrateKbps ?? 0;
    const currentBitrate = current.bitrateKbps ?? 0;
    if (currentBitrate !== bestBitrate) {
      return currentBitrate > bestBitrate ? current : best;
    }

    return current.sizeBytes > best.sizeBytes ? current : best;
  });
}

/**
 * Mirrors rust-core/src/path_builder.rs::sanitize_segment.
 * Strips path traversal tokens, OS-forbidden characters, and redundant slashes
 * so Chrome/Brave chrome.downloads API never rejects relative download paths.
 */
export function sanitizePathSegment(input: string): string {
  const cleaned = input
    .replace(/\.\./g, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '');

  return cleaned.slice(0, 64);
}

export function sanitizeFolderSegment(input: string): string {
  const cleaned = input
    .replace(/\.\./g, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');

  return cleaned.slice(0, 64);
}

export function validateFolderSettings(
  settings: FolderSettings,
  lang: AppLanguage = settings.language ?? 'id'
): FolderValidationResult {
  const isEn = lang === 'en';
  const raw = settings.baseFolder.trim();
  if (!raw) {
    return {
      valid: false,
      error: isEn ? 'Base folder name is required.' : 'Nama folder utama wajib diisi.',
    };
  }
  if (raw.includes('..') || raw.startsWith('/') || raw.startsWith('\\')) {
    return {
      valid: false,
      error: isEn
        ? 'Use a relative path inside your browser Downloads folder (no ".." or leading "/").'
        : 'Gunakan path relatif di dalam folder Unduhan browser (tanpa ".." atau "/" di awal).',
    };
  }
  const segments = raw
    .split(/[\\/]/)
    .map((s) => sanitizeFolderSegment(s))
    .filter(Boolean);

  if (segments.length === 0) {
    return {
      valid: false,
      error: isEn
        ? 'Folder name may only contain letters, numbers, spaces, hyphens, or underscores.'
        : 'Nama folder hanya boleh menggunakan huruf, angka, spasi, tanda hubung, atau garis bawah.',
    };
  }
  return { valid: true };
}

export type InstagramCategoryFolder = 'Posts' | 'Reels' | 'Stories' | 'Highlights';

/**
 * Resolves the official Instagram English category folder name.
 * Items from Saved Pages do NOT get a separate 'saved' folder—they route
 * cleanly into their real Instagram media type ('Reels' or 'Posts').
 */
export function resolveCategoryFolder(
  category: MediaCategory | string,
  format?: MediaFormat | string
): InstagramCategoryFolder {
  switch (String(category || '').toLowerCase()) {
    case 'reel':
    case 'reels':
      return 'Reels';
    case 'story':
    case 'stories':
      return 'Stories';
    case 'highlight':
    case 'highlights':
      return 'Highlights';
    case 'saved':
      return String(format || '').toLowerCase() === 'video' ? 'Reels' : 'Posts';
    case 'post':
    case 'posts':
    default:
      return 'Posts';
  }
}

/**
 * Mirrors rust-core/src/path_builder.rs::build_relative_path.
 */
export function buildAutoSavePath(
  item: InstagramMediaItem,
  settings: FolderSettings,
  selectedCandidate?: MediaCandidate
): string {
  const candidate = selectedCandidate ?? selectHighestResolution(item.candidates);
  const ext = item.format === 'video' ? 'mp4' : 'jpg';
  const resolutionTag = candidate ? `${candidate.width}x${candidate.height}` : 'HD';

  const baseSegments = settings.baseFolder
    .split(/[\\/]/)
    .map((segment) => sanitizeFolderSegment(segment))
    .filter(Boolean);

  const folders: string[] = baseSegments.length > 0 ? [...baseSegments] : ['RustySquirrel'];

  if (settings.groupByUsername) {
    folders.push(sanitizePathSegment(item.username) || 'instagram_user');
  }

  if (settings.groupByCategory) {
    folders.push(resolveCategoryFolder(item.category, item.format));
  }

  if (item.category === 'highlight' && settings.groupHighlightSubfolder && item.highlightName) {
    const cleanHighlight = sanitizePathSegment(item.highlightName);
    if (cleanHighlight) {
      folders.push(cleanHighlight);
    }
  }

  const safeShortcode = sanitizePathSegment(item.shortcode) || item.id;
  const safeUser = sanitizePathSegment(item.username) || 'user';
  const safeDate = sanitizePathSegment(item.takenAt) || '2026-12-11';

  let filename = '';
  switch (settings.filenameTemplate) {
    case 'date_shortcode':
      filename = `${safeDate}_${safeShortcode}_${resolutionTag}.${ext}`;
      break;
    case 'username_shortcode':
      filename = `${safeUser}_${safeShortcode}_${resolutionTag}.${ext}`;
      break;
    case 'shortcode_only':
      filename = `${safeShortcode}_${resolutionTag}.${ext}`;
      break;
    case 'username_date_shortcode':
    default:
      filename = `${safeUser}_${safeDate}_${safeShortcode}.${ext}`;
      break;
  }

  return `${folders.join('/')}/${filename}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function filterMediaItems(
  items: InstagramMediaItem[],
  category: MediaCategory | 'all',
  searchQuery: string,
  highlightGroup?: string
): InstagramMediaItem[] {
  const query = searchQuery.trim().toLowerCase();

  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) {
      return false;
    }
    if (category === 'highlight' && highlightGroup && highlightGroup !== 'all') {
      if (item.highlightName !== highlightGroup) {
        return false;
      }
    }
    if (!query) {
      return true;
    }
    return (
      item.caption.toLowerCase().includes(query) ||
      item.shortcode.toLowerCase().includes(query) ||
      item.username.toLowerCase().includes(query) ||
      (item.highlightName?.toLowerCase().includes(query) ?? false)
    );
  });
}

export function calculateSelectionStats(
  items: InstagramMediaItem[],
  selectedIds: Set<string>
): { count: number; totalBytes: number; photos: number; videos: number } {
  let count = 0;
  let totalBytes = 0;
  let photos = 0;
  let videos = 0;

  for (const item of items) {
    if (!selectedIds.has(item.id)) continue;
    count += 1;
    const best = selectHighestResolution(item.candidates);
    totalBytes += best?.sizeBytes ?? 0;
    if (item.format === 'video') videos += 1;
    else photos += 1;
  }

  return { count, totalBytes, photos, videos };
}

export interface ParentPostBatchItem {
  id: string;
  parentMediaId?: string;
  fullMediaId?: string;
  pk?: string;
  shortcode?: string;
}

export interface ParentPostBatchGroup<T extends ParentPostBatchItem> {
  parentMediaId: string;
  fullMediaId: string;
  shortcode: string;
  items: T[];
}

/**
 * Mirrors content.js::groupItemsByParentPost.
 * Groups carousel slides under their parent Instagram post so MV3 downloads
 * and auto-unsave execute post-by-post without hitting Service Worker timeouts.
 */
export function groupMediaItemsByParentPost<T extends ParentPostBatchItem>(
  items: T[]
): ParentPostBatchGroup<T>[] {
  const groups = new Map<string, ParentPostBatchGroup<T>>();

  for (const item of items) {
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (!pid) continue;
    const existing = groups.get(pid);
    if (existing) {
      existing.items.push(item);
      if (!existing.shortcode && item.shortcode) existing.shortcode = item.shortcode;
      if (!existing.fullMediaId && item.fullMediaId) existing.fullMediaId = item.fullMediaId;
    } else {
      groups.set(pid, {
        parentMediaId: pid,
        fullMediaId: String(item.fullMediaId || pid),
        shortcode: String(item.shortcode || ''),
        items: [item],
      });
    }
  }

  return Array.from(groups.values());
}

/**
 * Mirrors content.js::isUnsaveApiResponseOk.
 * Ensures Instagram actually confirmed unsave (JSON status: "ok"), preventing
 * false positives when Instagram redirects to an HTML page or returns status: "fail".
 */
export function isUnsaveApiResponseOk(
  status: number,
  contentType: string,
  bodyText: string
): boolean {
  if (status < 200 || status >= 300) return false;
  const ct = contentType.toLowerCase();
  if (ct.includes('text/html')) return false;
  const trimmed = bodyText.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('<')) return false;
  try {
    const parsed = JSON.parse(trimmed) as { status?: string; errors?: unknown[]; data?: unknown };
    if (parsed.status === 'ok') return true;
    if (parsed.status === 'fail') return false;
    if (Array.isArray(parsed.errors) && parsed.errors.length > 0) return false;
    return Boolean(parsed.data);
  } catch {
    return false;
  }
}

export type FloatingDockMode = 'saved' | 'story' | 'reel' | 'profile';

export interface FloatingDockPlacement {
  anchor: 'top-center' | 'top-right' | 'bottom-right' | 'bottom-bar';
  top?: string;
  bottom?: string;
  right?: string;
  left?: string;
  transform?: string;
}

/**
 * Mirrors content.js::computeFloatingDockPlacement.
 * - Saved pages anchor cleanly at top-center (into Instagram's open Saved header space).
 * - Profile & Reels anchor top-right (avoiding Instagram's bottom-right Messages widget).
 * - Story & Highlight anchor bottom-right (avoiding the top-right Close X button).
 * - Mobile viewports (<768px) anchor as a bottom bar.
 */
export function computeFloatingDockPlacement(
  mode: FloatingDockMode,
  viewportWidth: number
): FloatingDockPlacement {
  if (viewportWidth < 768) {
    return { anchor: 'bottom-bar', bottom: '68px', left: '12px', right: '12px' };
  }
  if (mode === 'saved') {
    return { anchor: 'top-center', top: '14px', left: '50%', transform: 'translateX(-50%)' };
  }
  if (mode === 'story') {
    return { anchor: 'bottom-right', bottom: '20px', right: '20px' };
  }
  return { anchor: 'top-right', top: '16px', right: '20px' };
}

export interface DockCapabilityFlags {
  hasAdvancedOptions: boolean;
  canCollapseToAcorn: boolean;
  defaultCollapsed: boolean;
  defaultAdvancedOpen: boolean;
}

/**
 * Mirrors content.js::getDockCapabilityFlags.
 * Ensures uniform collapse-to-acorn (collapsed by default) and collapsible Advanced Options behavior across all 4 dock modes.
 */
export function getDockCapabilityFlags(
  mode: FloatingDockMode,
  downloadMode: DownloadMode = 'browser'
): DockCapabilityFlags {
  return {
    hasAdvancedOptions:
      mode === 'saved' || mode === 'profile' || downloadMode === 'direct_folder',
    canCollapseToAcorn: true,
    defaultCollapsed: true,
    defaultAdvancedOpen: false,
  };
}

/**
 * Mirrors dock initial collapsed state resolution across Instagram, WhatsApp Web, and Facebook docks.
 * Defaults to collapsed (acorn badge only) whenever no explicit user override ('0' or '1') is stored.
 */
export function resolveDockInitialCollapsed(
  storedPref: string | null | undefined,
  defaultCollapsed = true
): boolean {
  if (storedPref === '0') return false;
  if (storedPref === '1') return true;
  return Boolean(defaultCollapsed);
}

/**
 * Mirrors content.js::clampDockCoordinates.
 * Keeps both the expanded dock and the collapsed acorn icon safely inside the viewport.
 */
export function clampDockCoordinates(
  left: number,
  top: number,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 8
): { left: number; top: number } {
  const safeW = Math.max(36, Number.isFinite(width) ? width : 36);
  const safeH = Math.max(36, Number.isFinite(height) ? height : 36);
  const maxLeft = Math.max(margin, viewportWidth - safeW - margin);
  const maxTop = Math.max(margin, viewportHeight - safeH - margin);
  return {
    left: Math.round(Math.min(Math.max(margin, left), maxLeft)),
    top: Math.round(Math.min(Math.max(margin, top), maxTop)),
  };
}

export interface SavedBatchProgressMetrics {
  targetPosts: number;
  targetFiles: number;
  downloadedPosts: number;
  downloadedFiles: number;
  unsavedPosts: number;
  autoUnsave: boolean;
}

/**
 * Mirrors content.js::formatSavedBatchSummary.
 * Formats the persistent Saved Posts progress summary showing queued, downloaded,
 * and unsaved counts so users always see clear real-time progress.
 */
export function formatSavedBatchSummary(
  metrics: SavedBatchProgressMetrics,
  lang: AppLanguage = 'id'
): string {
  const isEn = lang === 'en';
  if (isEn) {
    const base = `Queued: ${metrics.targetPosts} posts (${metrics.targetFiles} files) · Downloaded: ${metrics.downloadedFiles}/${metrics.targetFiles} files (${metrics.downloadedPosts}/${metrics.targetPosts} posts)`;
    return metrics.autoUnsave
      ? `${base} · Unsaved: ${metrics.unsavedPosts}/${metrics.targetPosts} posts`
      : base;
  }
  const base = `Akan diunduh: ${metrics.targetPosts} post (${metrics.targetFiles} file) · Terunduh: ${metrics.downloadedFiles}/${metrics.targetFiles} file (${metrics.downloadedPosts}/${metrics.targetPosts} post)`;
  return metrics.autoUnsave
    ? `${base} · Ter-unsave: ${metrics.unsavedPosts}/${metrics.targetPosts} post`
    : base;
}

export interface DockPreservationParams {
  existingMode: FloatingDockMode | null;
  nextMode: FloatingDockMode | null;
  savedBatchRunning: boolean;
  savedReviewModeActive?: boolean;
  profileBatchRunning?: boolean;
  profileReviewModeActive?: boolean;
  hasOpenPostDialog: boolean;
  pathname: string;
}

/**
 * Mirrors content.js::shouldPreserveFloatingDock.
 * Prevents Instagram's SPA router (/saved/... or /<user>/ -> /p/<sc>/ modal -> back)
 * from tearing down and resetting the Saved or Profile dock while a batch or Review mode is active or a post modal is open.
 */
export function shouldPreserveFloatingDock(params: DockPreservationParams): boolean {
  if (params.existingMode === 'saved') {
    if (params.savedBatchRunning || params.savedReviewModeActive) return true;
    if (params.hasOpenPostDialog && /^\/(?:[^/]+\/)?(?:p|reel)\//.test(params.pathname || '')) {
      return true;
    }
    return false;
  }
  if (params.existingMode === 'profile') {
    if (params.profileBatchRunning || params.profileReviewModeActive) return true;
    if (params.hasOpenPostDialog && /^\/(?:[^/]+\/)?(?:p|reel)\//.test(params.pathname || '')) {
      return true;
    }
    return false;
  }
  return false;
}

export interface DownloadHistoryEntry {
  id: string;
  timestamp: string;
  username: string;
  category: string;
  shortcode: string;
  parentMediaId: string;
  format: 'photo' | 'video';
  filename: string;
  source: string;
  unsaved: boolean;
}

export interface CumulativeDownloadStats {
  totalFiles: number;
  totalPhotos: number;
  totalVideos: number;
  totalUnsaved: number;
  byCategory: Record<string, number>;
  byUsername: Record<string, number>;
  lastDownloadAt: string | null;
}

export function mergeDownloadHistory(
  existing: DownloadHistoryEntry[],
  additions: DownloadHistoryEntry[],
  maxEntries = 2000
): DownloadHistoryEntry[] {
  const seen = new Set<string>();
  const merged: DownloadHistoryEntry[] = [];
  for (const item of [...additions, ...existing]) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    if (merged.length >= maxEntries) break;
  }
  return merged;
}

export function computeDownloadStats(
  additions: DownloadHistoryEntry[],
  previous?: Partial<CumulativeDownloadStats>
): CumulativeDownloadStats {
  const stats: CumulativeDownloadStats = {
    totalFiles: previous?.totalFiles ?? 0,
    totalPhotos: previous?.totalPhotos ?? 0,
    totalVideos: previous?.totalVideos ?? 0,
    totalUnsaved: previous?.totalUnsaved ?? 0,
    byCategory: { ...(previous?.byCategory || {}) },
    byUsername: { ...(previous?.byUsername || {}) },
    lastDownloadAt: previous?.lastDownloadAt ?? null,
  };

  for (const entry of additions) {
    stats.totalFiles += 1;
    if (entry.format === 'video') stats.totalVideos += 1;
    else stats.totalPhotos += 1;
    if (entry.unsaved) stats.totalUnsaved += 1;
    const cat = entry.category || 'media';
    stats.byCategory[cat] = (stats.byCategory[cat] || 0) + 1;
    const user = entry.username || 'instagram';
    stats.byUsername[user] = (stats.byUsername[user] || 0) + 1;
    if (!stats.lastDownloadAt || entry.timestamp > stats.lastDownloadAt) {
      stats.lastDownloadAt = entry.timestamp;
    }
  }
  return stats;
}

export interface RawMediaPkInput {
  id?: string | number | null;
  pk_id?: string | number | null;
  pk?: string | number | null;
  shortcode?: string | null;
}

/**
 * Mirrors content.js::resolveExactMediaPk.
 * Instagram JSON often sends `pk` as a 19-digit JSON Number (> Number.MAX_SAFE_INTEGER),
 * which JS JSON.parse rounds (e.g. 4049877399729914252 -> 4049877399729914400) causing HTTP 404 on unsave.
 * Always prefer the exact string `id` prefix, `pk_id`, string `pk`, or BigInt-decoded `shortcode`.
 */
export function resolveExactMediaPk(input: RawMediaPkInput): string {
  if (typeof input.id === 'string') {
    const prefix = input.id.trim().split('_')[0];
    if (/^\d+$/.test(prefix)) return prefix;
  }
  if (typeof input.pk_id === 'string' && /^\d+$/.test(input.pk_id.trim())) {
    return input.pk_id.trim();
  }
  if (input.shortcode && !/^\d+$/.test(input.shortcode.trim())) {
    const decoded = shortcodeToMediaId(input.shortcode.trim());
    if (decoded) return decoded;
  }
  if (typeof input.pk === 'string' && /^\d+$/.test(input.pk.trim())) {
    return input.pk.trim();
  }
  if (typeof input.pk === 'number' && Number.isFinite(input.pk)) {
    return String(input.pk);
  }
  if (typeof input.id === 'number' && Number.isFinite(input.id)) {
    return String(input.id);
  }
  return '';
}

/**
 * Mirrors background.js::buildZipBundleFilename.
 * Generates a clean, OS-safe archive filename for single-.zip batch downloads.
 */
export function buildZipBundleFilename(
  source: string,
  username: string,
  itemCount: number,
  dateStr?: string,
  partIndex = 1,
  totalParts = 1
): string {
  const safeSource = sanitizePathSegment(source || 'batch') || 'batch';
  const safeUser = sanitizePathSegment(username || 'instagram') || 'instagram';
  const safeDate = sanitizePathSegment(dateStr || new Date().toISOString().slice(0, 10)) || '2026-12-12';
  const count = Math.max(1, Math.floor(itemCount || 1));
  const partSuffix = totalParts > 1 ? `_part${partIndex}` : '';
  return `rusty_squirrel_${safeSource}_${safeUser}_${safeDate}_${count}files${partSuffix}.zip`;
}

/**
 * Mirrors content.js::normalizeRelativeFolderParts.
 * Splits a relative auto-save path into nested directory segments and filename,
 * deduplicating the leading baseFolder segment if it already matches the picked folder name.
 */
export function normalizeRelativeFolderParts(
  fullRelativePath: string,
  chosenFolderName?: string
): { dirs: string[]; filename: string } {
  const parts = String(fullRelativePath || '')
    .split(/[\\/]/)
    .map((seg) => seg.trim())
    .filter((seg) => Boolean(seg) && seg !== '.' && seg !== '..');

  if (parts.length === 0) {
    return { dirs: [], filename: 'media.jpg' };
  }

  const filename = parts.pop()!;
  const dirs = [...parts];

  if (
    chosenFolderName &&
    dirs.length > 0 &&
    dirs[0].toLowerCase() === chosenFolderName.trim().toLowerCase()
  ) {
    dirs.shift();
  }

  return { dirs, filename };
}

/**
 * Mirrors content.js::pickUnsaveConfirmButtonIndex.
 * Selects the full-unsave action button (e.g. "Remove" / "Hapus") inside Instagram's
 * "Remove From Saved and Collections?" confirmation modal, ignoring "Cancel" and
 * preferring full unsave over "Remove from collection".
 */
export function pickUnsaveConfirmButtonIndex(labels: string[]): number {
  const normalized = labels.map((l) => String(l || '').trim().replace(/\s+/g, ' ').toLowerCase());

  const cancelRe = /^(cancel|batal|close|tutup|kembali|back)$/;
  const fullRemoveRe =
    /^(remove|hapus|unsave|remove from saved|remove from all|remove from saved and collections|hapus dari tersimpan|hapus dari yang disimpan|hapus dari semua)$/;
  const collectionOnlyRe = /^(remove from collection|hapus dari koleksi)$/;

  // Priority 1: Full unsave ("Remove" / "Hapus" / "Remove from saved")
  for (let i = 0; i < normalized.length; i++) {
    const txt = normalized[i];
    if (!txt || cancelRe.test(txt)) continue;
    if (fullRemoveRe.test(txt)) return i;
  }

  // Priority 2: Collection-only removal ONLY if no full-unsave button exists
  for (let i = 0; i < normalized.length; i++) {
    const txt = normalized[i];
    if (!txt || cancelRe.test(txt)) continue;
    if (collectionOnlyRe.test(txt)) return i;
  }

  return -1;
}

export interface OverlayCleanupState {
  hasPostDialog: boolean;
  anyVisibleDialogCount: number;
  hasCloseButton: boolean;
  currentUrl: string;
  startedUrl: string;
}

/**
 * Mirrors content.js::hasStrayModalOverlay.
 * Ensures stray overlays from Ad/Sponsored Reels or unfocused background tabs
 * are ALWAYS detected and dismissed (even when findActivePostDialog() returns null).
 */
export function shouldCleanupModalOverlay(state: OverlayCleanupState): boolean {
  if (state.hasPostDialog) return true;
  if (state.anyVisibleDialogCount > 0) return true;
  if (state.hasCloseButton) return true;
  if (state.startedUrl && state.currentUrl && state.currentUrl !== state.startedUrl) {
    return true;
  }
  return false;
}

export interface SavedTileScrollState {
  foundTile: boolean;
  step: number;
  maxSteps: number;
  stagnantSteps: number;
  maxStagnantSteps: number;
  stopRequested: boolean;
}

/**
 * Mirrors content.js::findOrScrollToSavedTile stop/continue decision.
 * Automatically scrolls the /saved/ infinite grid down when batching >30 posts
 * so tiles 31..100+ render into the DOM before clicking to unsave.
 */
export function decideSavedTileScrollAction(
  state: SavedTileScrollState
): 'found' | 'scroll' | 'abort' {
  if (state.foundTile) return 'found';
  if (state.stopRequested) return 'abort';
  if (state.step >= state.maxSteps) return 'abort';
  if (state.stagnantSteps >= state.maxStagnantSteps) return 'abort';
  return 'scroll';
}

/**
 * Mirrors content.js::isVideoOnlyPostGroup and popup.js::isVideoOnlyPostGroup.
 * Returns true ONLY when every slide in the parent post is a video (e.g., single
 * video post, Reel, or video-only carousel). Mixed photo + video carousels return
 * false so all slides of mixed posts are preserved.
 */
export function isVideoOnlyPostGroup<T extends { format?: string }>(items: T[]): boolean {
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.every((item) => String(item?.format || '').toLowerCase() === 'video');
}

export interface VideoOnlyPartitionResult<T extends ParentPostBatchItem & { format?: string }> {
  keptGroups: ParentPostBatchGroup<T>[];
  skippedGroups: ParentPostBatchGroup<T>[];
  keptItems: T[];
  skippedPostsCount: number;
  skippedFilesCount: number;
}

/**
 * Mirrors content.js::partitionVideoOnlyGroups.
 * Filters out pure-video parent posts when skipVideoOnly is enabled while keeping
 * single photos, photo carousels, and mixed photo+video carousels intact.
 */
export function partitionVideoOnlyPostGroups<
  T extends ParentPostBatchItem & { format?: string }
>(
  groups: ParentPostBatchGroup<T>[],
  skipVideoOnly: boolean
): VideoOnlyPartitionResult<T> {
  const safeGroups = Array.isArray(groups) ? groups : [];
  if (!skipVideoOnly) {
    return {
      keptGroups: [...safeGroups],
      skippedGroups: [],
      keptItems: safeGroups.flatMap((g) => g.items),
      skippedPostsCount: 0,
      skippedFilesCount: 0,
    };
  }

  const keptGroups: ParentPostBatchGroup<T>[] = [];
  const skippedGroups: ParentPostBatchGroup<T>[] = [];
  const keptItems: T[] = [];
  let skippedFilesCount = 0;

  for (const group of safeGroups) {
    if (isVideoOnlyPostGroup(group.items)) {
      skippedGroups.push(group);
      skippedFilesCount += group.items.length;
    } else {
      keptGroups.push(group);
      keptItems.push(...group.items);
    }
  }

  return {
    keptGroups,
    skippedGroups,
    keptItems,
    skippedPostsCount: skippedGroups.length,
    skippedFilesCount,
  };
}

export type PostDownloadVisualState =
  | 'idle'
  | 'queued'
  | 'downloading'
  | 'downloaded'
  | 'failed';

export interface PostDownloadQueueJob {
  shortcode: string;
  category: 'post' | 'reel';
}

export interface PostDownloadEnqueueResult {
  queue: PostDownloadQueueJob[];
  added: boolean;
  /** 1-based position in the waiting queue (0 if currently active or invalid) */
  position: number;
}

/**
 * Normalizes public (10-11 char) and private (38-39 char) Instagram shortcodes
 * to their canonical media key so history & queue checks match across reloads.
 */
export function normalizeShortcodeKey(shortcode: string | null | undefined): string {
  const clean = String(shortcode || '').trim();
  if (!clean) return '';
  return clean.length > 11 ? clean.slice(0, 11) : clean;
}

/**
 * Mirrors content.js::enqueuePostDownloadJob.
 * Enforces FIFO ordering and deduplicates clicks if the same shortcode is already
 * active or waiting in the queue.
 */
export function enqueuePostDownloadJob(
  queue: PostDownloadQueueJob[],
  activeShortcode: string | null,
  job: PostDownloadQueueJob
): PostDownloadEnqueueResult {
  const sc = String(job?.shortcode || '').trim();
  const key = normalizeShortcodeKey(sc);
  if (!key) {
    return { queue: [...queue], added: false, position: 0 };
  }
  if (activeShortcode && normalizeShortcodeKey(activeShortcode) === key) {
    return { queue: [...queue], added: false, position: 0 };
  }
  const existingIdx = queue.findIndex((entry) => normalizeShortcodeKey(entry.shortcode) === key);
  if (existingIdx !== -1) {
    return { queue: [...queue], added: false, position: existingIdx + 1 };
  }
  const nextQueue: PostDownloadQueueJob[] = [
    ...queue,
    { shortcode: sc, category: job.category === 'reel' ? 'reel' : 'post' },
  ];
  return { queue: nextQueue, added: true, position: nextQueue.length };
}

export interface ComputedPostButtonState {
  state: PostDownloadVisualState;
  /** 1-based position in waiting queue when state === 'queued' */
  queuePosition: number;
}

/**
 * Mirrors content.js::computePostButtonVisualState.
 * Precedence: downloading > queued > downloaded > failed > idle.
 */
export function computePostButtonVisualState(
  shortcode: string | null | undefined,
  activeShortcode: string | null,
  queue: Pick<PostDownloadQueueJob, 'shortcode'>[],
  downloadedShortcodes: ReadonlySet<string>,
  failedShortcodes: ReadonlySet<string>
): ComputedPostButtonState {
  const key = normalizeShortcodeKey(shortcode);
  if (!key) return { state: 'idle', queuePosition: 0 };
  if (activeShortcode && normalizeShortcodeKey(activeShortcode) === key) {
    return { state: 'downloading', queuePosition: 0 };
  }
  const qIdx = queue.findIndex((item) => normalizeShortcodeKey(item.shortcode) === key);
  if (qIdx !== -1) {
    return { state: 'queued', queuePosition: qIdx + 1 };
  }
  if (downloadedShortcodes.has(key)) {
    return { state: 'downloaded', queuePosition: 0 };
  }
  if (failedShortcodes.has(key)) {
    return { state: 'failed', queuePosition: 0 };
  }
  return { state: 'idle', queuePosition: 0 };
}

/**
 * Builds a normalized Set of downloaded Instagram shortcodes from persisted
 * chrome.storage.local download history so individual post buttons immediately
 * display persistent "Downloaded" badges across page reloads and scrolling.
 */
export function buildDownloadedShortcodeSet(
  historyEntries: Array<{ shortcode?: string | null }> | null | undefined
): Set<string> {
  const set = new Set<string>();
  if (!Array.isArray(historyEntries)) return set;
  for (const entry of historyEntries) {
    const key = normalizeShortcodeKey(entry?.shortcode);
    if (key) set.add(key);
  }
  return set;
}

export interface FileDownloadProgressEvent {
  fileIndex: number;
  totalFiles: number;
  filename: string;
  bytesReceived: number;
  totalBytes: number;
  phase?: 'downloading' | 'zip_fetch' | 'zip_pack' | 'writing' | 'complete' | 'error';
}

/**
 * Computes clamped 0..100 progress percentage when totalBytes > 0, or null when unknown.
 */
export function computeFileProgressPercent(
  bytesReceived: number,
  totalBytes: number
): number | null {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return null;
  const loaded = Number.isFinite(bytesReceived) ? Math.max(0, bytesReceived) : 0;
  return Math.min(100, Math.max(0, Math.round((loaded / totalBytes) * 100)));
}

export function formatCompactByteSize(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(safe >= 100 * 1024 ? 0 : 1)} KB`;
  if (safe < 1024 * 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Mirrors content.js::formatLiveFileProgressLabel so users see unmistakable
 * per-file progress (index, basename, transferred bytes, and percentage) in real time.
 */
export function formatLiveFileProgressLabel(
  event: FileDownloadProgressEvent,
  lang: 'id' | 'en' = 'id'
): string {
  const baseName = String(event.filename || '')
    .split(/[\\/]/)
    .pop() || 'media';
  const shortName = baseName.length > 28 ? `${baseName.slice(0, 15)}…${baseName.slice(-10)}` : baseName;
  const idx = Math.max(1, Math.floor(event.fileIndex || 1));
  const total = Math.max(idx, Math.floor(event.totalFiles || idx));
  const counter = `${idx}/${total}`;

  if (event.phase === 'zip_pack') {
    return lang === 'en'
      ? `Packing .zip (${total} files) · ${shortName}`
      : `Mengemas .zip (${total} file) · ${shortName}`;
  }

  const pct = computeFileProgressPercent(event.bytesReceived, event.totalBytes);
  const transfer =
    pct !== null
      ? `${formatCompactByteSize(event.bytesReceived)} / ${formatCompactByteSize(event.totalBytes)} (${pct}%)`
      : event.bytesReceived > 0
      ? formatCompactByteSize(event.bytesReceived)
      : lang === 'en'
      ? 'Starting...'
      : 'Memulai...';

  return `File ${counter} · ${shortName} · ${transfer}`;
}

export const DEFAULT_MAX_DIAG_LOGS = 1500;

/**
 * Mirrors content.js::isProtectedDiagLogLine.
 * Ensures critical error, failure, scan, and batch summary lines are never evicted
 * by routine per-file/per-post progress lines during large 100+ post Hoard runs.
 */
export function isProtectedDiagLogLine(line: string): boolean {
  const s = String(line || '');
  return (
    /\[(ERR|FAIL|SUMMARY|SCAN|PROFILE:SCAN|FILTER|BATCH|USER)\]/.test(s) ||
    /\b(ERR|FAILED)\b/.test(s) ||
    /\bok=false\b/.test(s)
  );
}

/**
 * Mirrors content.js::appendDiagLogLine.
 * Appends a log line while enforcing maxEntries, evicting the oldest non-critical
 * routine line first so errors/failures stay preserved even on very long runs.
 */
export function appendDiagLogLine(
  logs: string[],
  line: string,
  maxEntries: number = DEFAULT_MAX_DIAG_LOGS
): string[] {
  const limit = Math.max(1, Math.floor(maxEntries || DEFAULT_MAX_DIAG_LOGS));
  const next = [...logs, line];
  while (next.length > limit) {
    const evictIdx = next.findIndex((entry) => !isProtectedDiagLogLine(entry));
    if (evictIdx !== -1) {
      next.splice(evictIdx, 1);
    } else {
      next.shift();
    }
  }
  return next;
}

export interface BatchFailedDownloadRecord {
  postIndex: number;
  totalPosts: number;
  username?: string;
  shortcode?: string;
  parentMediaId?: string;
  filesOk: number;
  filesTotal: number;
  reason?: string;
}

export interface BatchFailedUnsaveRecord {
  postIndex: number;
  totalPosts: number;
  shortcode?: string;
  method?: string;
  status?: number;
}

export interface BatchSummaryInput {
  scope: 'saved' | 'profile';
  targetPosts: number;
  targetFiles: number;
  donePosts: number;
  doneFiles: number;
  autoUnsave?: boolean;
  unsavedPosts?: number;
  eligibleUnsavePosts?: number;
  stopped?: boolean;
  failedDownloads: BatchFailedDownloadRecord[];
  failedUnsaves?: BatchFailedUnsaveRecord[];
}

/**
 * Mirrors content.js::buildBatchSummaryLogEntries.
 * Produces a concise [SUMMARY] line plus one [FAIL] line per failed download/unsave
 * at the bottom of the diagnostic log so users never have to hunt through hundreds of lines.
 */
export function formatBatchFailureSummaryLines(
  input: BatchSummaryInput
): Array<{ tag: 'SUMMARY' | 'FAIL'; message: string }> {
  const scopeLabel = input.scope === 'profile' ? 'Profile Hoard' : 'Saved Hoard';
  const failedDl = input.failedDownloads || [];
  const failedUn = input.failedUnsaves || [];
  const unsavePart = input.autoUnsave
    ? ` · unsaved=${input.unsavedPosts ?? 0}/${input.eligibleUnsavePosts ?? input.targetPosts} · failedUnsave=${failedUn.length}`
    : '';
  const stoppedPart = input.stopped ? ' (stopped)' : '';

  const entries: Array<{ tag: 'SUMMARY' | 'FAIL'; message: string }> = [
    {
      tag: 'SUMMARY',
      message: `${scopeLabel} done${stoppedPart}: ${input.donePosts}/${input.targetPosts} posts (${input.doneFiles}/${input.targetFiles} files) · failedDownloads=${failedDl.length}${unsavePart}`,
    },
  ];

  for (const item of failedDl) {
    const userPart = item.username ? `@${item.username} ` : '';
    const sc = String(item.shortcode || '').trim();
    const scPart = sc ? `sc=${sc}` : `pk=${item.parentMediaId || 'unknown'}`;
    const urlPart = sc ? ` · https://www.instagram.com/p/${sc}/` : '';
    const reasonPart = item.reason ? ` — ${item.reason}` : '';
    entries.push({
      tag: 'FAIL',
      message: `Download #${item.postIndex}/${item.totalPosts} ${userPart}${scPart} (${item.filesOk}/${item.filesTotal} files)${reasonPart}${urlPart}`,
    });
  }

  for (const item of failedUn) {
    const sc = String(item.shortcode || '').trim();
    const scPart = sc ? `sc=${sc}` : 'sc=unknown';
    const urlPart = sc ? ` · https://www.instagram.com/p/${sc}/` : '';
    entries.push({
      tag: 'FAIL',
      message: `Unsave #${item.postIndex}/${item.totalPosts} ${scPart} — method=${item.method || 'none'} status=${item.status ?? 0}${urlPart}`,
    });
  }

  return entries;
}

export interface PostContainerShortcodeInput {
  isDialog: boolean;
  locationUrl: string;
  containerHrefs: string[];
}

/**
 * Mirrors content.js::extractPostInfoFromContainer.
 * Inside a post modal (e.g. opened from /saved/ or a profile grid), Instagram updates
 * window.location.href to /p/<sc>/ or /reel/<sc>/ while comments inside the modal may
 * contain links to other posts. Prefer locationUrl for dialogs and containerHrefs for feed articles.
 */
export function resolvePostContainerShortcode(
  input: PostContainerShortcodeInput
): { shortcode: string; category: 'post' | 'reel' } {
  const parseUrl = (raw: string): { shortcode: string; category: 'post' | 'reel' } | null => {
    const href = String(raw || '');
    const m = href.match(/\/(?:p|reel|reels)\/([^/?#]+)/);
    if (m?.[1]) {
      return { shortcode: m[1], category: href.includes('/reel') ? 'reel' : 'post' };
    }
    return null;
  };

  if (input.isDialog) {
    const fromLoc = parseUrl(input.locationUrl);
    if (fromLoc) return fromLoc;
    for (const href of input.containerHrefs || []) {
      const parsed = parseUrl(href);
      if (parsed) return parsed;
    }
    return { shortcode: '', category: 'post' };
  }

  for (const href of input.containerHrefs || []) {
    const parsed = parseUrl(href);
    if (parsed) return parsed;
  }
  const fromLoc = parseUrl(input.locationUrl);
  if (fromLoc) return fromLoc;
  return { shortcode: '', category: 'post' };
}

export interface DirectFolderDisplayInput {
  downloadMode: 'browser' | 'direct_folder' | 'zip_bundle';
  supportsFsApi: boolean;
  metaName?: string | null;
  metaSource?: 'extension' | 'instagram' | null;
  extGranted?: boolean;
}

export interface DirectFolderDisplayState {
  visible: boolean;
  canPick: boolean;
  folderName: string;
  status: 'unsupported' | 'unpicked' | 'ready' | 'reconfirm';
}

/**
 * Mirrors options.js::computeDirectFolderDisplayState.
 * Resolves visibility and readiness of the Direct Main Folder picker in Extension Settings.
 */
export function resolveDirectFolderDisplayState(
  input: DirectFolderDisplayInput
): DirectFolderDisplayState {
  if (input.downloadMode !== 'direct_folder') {
    return { visible: false, canPick: false, folderName: '', status: 'unpicked' };
  }
  if (!input.supportsFsApi) {
    return { visible: true, canPick: false, folderName: '', status: 'unsupported' };
  }
  const cleanName = String(input.metaName || '').trim();
  if (!cleanName) {
    return { visible: true, canPick: true, folderName: '', status: 'unpicked' };
  }
  if (input.metaSource === 'extension' && !input.extGranted) {
    return { visible: true, canPick: true, folderName: cleanName, status: 'reconfirm' };
  }
  return { visible: true, canPick: true, folderName: cleanName, status: 'ready' };
}

export interface UnsaveConfirmDecision {
  action: 'confirm' | 'cancel_keep_saved' | 'none';
  buttonIndex: number;
}

/**
 * Mirrors content.js::decideUnsaveConfirmAction.
 * When Instagram pops up the 2-click confirmation dialog ("Remove from collection / Remove / Cancel"),
 * `skipCollectionUnsave = true` cancels the dialog to keep the Collection post saved instead of unsaving it.
 */
export function decideUnsaveConfirmAction(
  buttonLabels: string[],
  skipCollectionUnsave: boolean
): UnsaveConfirmDecision {
  const normalized = (buttonLabels || []).map((l) =>
    String(l || '').trim().replace(/\s+/g, ' ').toLowerCase()
  );
  const cancelRe = /^(cancel|batal|close|tutup|kembali|back)$/;

  if (skipCollectionUnsave) {
    const cancelIdx = normalized.findIndex((txt) => cancelRe.test(txt));
    return { action: 'cancel_keep_saved', buttonIndex: cancelIdx };
  }

  const confirmIdx = pickUnsaveConfirmButtonIndex(buttonLabels);
  if (confirmIdx >= 0) {
    return { action: 'confirm', buttonIndex: confirmIdx };
  }
  return { action: 'none', buttonIndex: -1 };
}

/**
 * Mirrors content.js::hasSavedCollectionMembership.
 * Checks whether a Saved item belongs to one or more Instagram Collections based on API metadata
 * (`saved_collection_ids`) or the active collection URL context.
 */
export function hasSavedCollectionMembership(
  savedCollectionIds?: Array<string | number> | null,
  activeCollectionId?: string | null
): boolean {
  if (String(activeCollectionId || '').trim().length > 0) {
    return true;
  }
  if (!Array.isArray(savedCollectionIds)) return false;
  return savedCollectionIds.some((id) => String(id ?? '').trim().length > 0);
}

export interface SavedReviewKeyInput {
  key: string;
  reviewActive: boolean;
  busy: boolean;
  batchRunning: boolean;
  hasOpenPostDialog: boolean;
  isEditableTarget: boolean;
  hasModifier: boolean;
  isRepeat: boolean;
  reachedEnd?: boolean;
}

export type SavedReviewKeyAction =
  | 'stash_unsave_next'
  | 'skip_next'
  | 'next_slide'
  | 'end_reached'
  | 'exit'
  | 'ignore';

export type ProfileReviewKeyAction =
  | 'stash_next'
  | 'skip_next'
  | 'next_slide'
  | 'end_reached'
  | 'exit'
  | 'ignore';

/**
 * Mirrors content.js::classifySavedReviewKeyEvent.
 * Guarded keyboard dispatcher for Forage Mode on /saved/:
 * - `Y`: Stash -> Auto-unsave (if enabled) -> Next post (locked to `end_reached` after last post)
 * - `H`: View next slide inside the current carousel post (never advances to next post)
 * - `N`: Skip immediately -> Next post (locked to `end_reached` after last post)
 * - `Escape`: Exit Forage Mode cleanly
 */
export function classifySavedReviewKeyEvent(input: SavedReviewKeyInput): SavedReviewKeyAction {
  if (!input.reviewActive || input.batchRunning || input.hasModifier || input.isRepeat) {
    return 'ignore';
  }
  const normalizedKey = String(input.key || '').trim().toLowerCase();
  if (normalizedKey === 'escape') {
    return 'exit';
  }
  if (input.isEditableTarget || input.busy) {
    return 'ignore';
  }
  if (input.reachedEnd && (normalizedKey === 'y' || normalizedKey === 'n')) {
    return 'end_reached';
  }
  if (!input.hasOpenPostDialog) {
    return 'ignore';
  }
  if (normalizedKey === 'h') return 'next_slide';
  if (normalizedKey === 'y') return 'stash_unsave_next';
  if (normalizedKey === 'n') return 'skip_next';
  return 'ignore';
}

/**
 * Mirrors content.js::classifyProfileReviewKeyEvent.
 * Guarded keyboard dispatcher for Profile Forage Mode on /<username>/ (Posts, Reels, Tagged):
 * - `Y`: Stash -> Next post (never unsaves; locked to `end_reached` after last post)
 * - `H`: View next slide inside the current carousel post (never advances to next post)
 * - `N`: Skip immediately -> Next post (locked to `end_reached` after last post)
 * - `Escape`: Exit Profile Forage Mode cleanly
 */
export function classifyProfileReviewKeyEvent(input: SavedReviewKeyInput): ProfileReviewKeyAction {
  const action = classifySavedReviewKeyEvent(input);
  if (action === 'stash_unsave_next') return 'stash_next';
  return action;
}

export interface ModalNextButtonCandidate {
  label: string;
  centerX: number;
  centerY: number;
  isOutsidePostCard: boolean;
  insideMediaFrame: boolean;
}

/**
 * Mirrors content.js::pickModalNextPostButtonIndex.
 * Picks the outer Modal "Next post" navigation arrow while ignoring Carousel "Next slide" buttons
 * inside the media pane. Returns -1 when no modal Next Post button exists (e.g., on the last post).
 */
export function pickModalNextPostButtonIndex(
  candidates: ModalNextButtonCandidate[],
  dialogRect: { left: number; right: number; width: number },
  viewportWidth: number
): number {
  if (!Array.isArray(candidates) || candidates.length === 0) return -1;
  const nextLabelRe = /^(next|berikutnya|selanjutnya|next post|postingan berikutnya)$/i;
  const prevLabelRe = /(previous|prev|sebelumnya|go back|back|kembali)/i;

  let bestIdx = -1;
  let bestScore = -Infinity;
  const isWideSplitModal = dialogRect.width >= 680;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const cleanLabel = String(c.label || '').trim();
    if (!nextLabelRe.test(cleanLabel) || prevLabelRe.test(cleanLabel)) continue;
    if (c.insideMediaFrame) continue;

    // On wide two-column Instagram post modals, carousel slide arrows sit inside the left media half
    // well to the left of the comments sidebar; outer modal Next Post arrows sit near the far right edge.
    const nearViewportRight = c.centerX >= Math.max(dialogRect.right - 64, viewportWidth - 140);
    if (!c.isOutsidePostCard && isWideSplitModal && !nearViewportRight) {
      continue;
    }

    const score = (c.isOutsidePostCard ? 10000 : 0) + (nearViewportRight ? 5000 : 0) + c.centerX;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

/**
 * Mirrors content.js::pickModalNextSlideButtonIndex.
 * Picks ONLY the inner Carousel "Next slide" button inside the active post modal's media pane,
 * strictly ignoring outer Modal "Next post" arrows and "Previous / Go back" controls.
 * Returns -1 when the post is a single item or already on its final slide.
 */
export function pickModalNextSlideButtonIndex(
  candidates: ModalNextButtonCandidate[],
  dialogRect: { left: number; right: number; width: number },
  viewportWidth: number
): number {
  if (!Array.isArray(candidates) || candidates.length === 0) return -1;
  const nextSlideLabelRe =
    /^(next|berikutnya|selanjutnya|next slide|slide berikutnya|go forward|forward|maju)$/i;
  const prevOrPostRe =
    /(previous|prev|sebelumnya|go back|back|kembali|next post|postingan berikutnya)/i;

  let bestIdx = -1;
  let bestScore = -Infinity;
  const isWideSplitModal = dialogRect.width >= 680;
  const outerRightThreshold = Math.max(dialogRect.right - 64, viewportWidth - 140);

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const cleanLabel = String(c.label || '').trim();
    if (!nextSlideLabelRe.test(cleanLabel) || prevOrPostRe.test(cleanLabel)) continue;
    if (c.isOutsidePostCard) continue;

    const nearViewportRight = c.centerX >= outerRightThreshold;
    if (!c.insideMediaFrame) {
      if (nearViewportRight) continue;
      if (isWideSplitModal && c.centerX >= dialogRect.left + dialogRect.width * 0.78) {
        continue;
      }
    } else if (isWideSplitModal && nearViewportRight) {
      continue;
    }

    const score = (c.insideMediaFrame ? 10000 : 0) + c.centerX;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export interface DupScannerFolderSyncInput {
  mainFolderName: string | null | undefined;
  hasExtensionHandle: boolean;
  handleGranted: boolean;
  source?: 'extension' | 'dock' | '' | null;
}

export interface DupScannerFolderSyncState {
  hasSyncedMainFolder: boolean;
  folderName: string;
  scanStrategy: 'reuse_granted' | 'request_permission' | 'pick_and_link_main' | 'pick';
  showOtherFolderOption: boolean;
  shouldPersistPickedHandleAsMain: boolean;
}

/**
 * Mirrors options.js::resolveDupScannerFolderSyncState.
 * Keeps the Duplicate Scanner synced with the user's chosen Main Direct Folder:
 * - If an extension handle is already stored & granted, scan immediately with zero picker dialog.
 * - If stored handle needs permission re-confirmation, requestPermission() directly without re-browsing.
 * - If main folder was picked on the Instagram dock (cross-origin), prompt once and link handle to Settings.
 * - Always exposes "Scan Other Folder..." as an optional secondary action whenever a main folder is synced.
 */
export function resolveDupScannerFolderSyncState(
  input: DupScannerFolderSyncInput
): DupScannerFolderSyncState {
  const folderName = String(input.mainFolderName || '').trim();
  if (!folderName) {
    return {
      hasSyncedMainFolder: false,
      folderName: '',
      scanStrategy: 'pick',
      showOtherFolderOption: false,
      shouldPersistPickedHandleAsMain: false,
    };
  }

  if (input.hasExtensionHandle && input.handleGranted) {
    return {
      hasSyncedMainFolder: true,
      folderName,
      scanStrategy: 'reuse_granted',
      showOtherFolderOption: true,
      shouldPersistPickedHandleAsMain: false,
    };
  }

  if (input.hasExtensionHandle) {
    return {
      hasSyncedMainFolder: true,
      folderName,
      scanStrategy: 'request_permission',
      showOtherFolderOption: true,
      shouldPersistPickedHandleAsMain: false,
    };
  }

  return {
    hasSyncedMainFolder: true,
    folderName,
    scanStrategy: 'pick_and_link_main',
    showOtherFolderOption: true,
    shouldPersistPickedHandleAsMain: true,
  };
}

export type ParsedInstagramStoryTarget =
  | { kind: 'highlight'; highlightId: string; mediaId: string | null }
  | { kind: 'story'; username: string; mediaId: string | null };

/**
 * Mirrors content.js::parseStoryUrl.
 * Parses Instagram Story and Highlight URLs, preserving optional slide media_id on BOTH
 * `/stories/<username>/<mediaId>/` and `/stories/highlights/<highlightId>/<mediaId>/`.
 */
export function parseInstagramStoryOrHighlightUrl(
  href: string | null | undefined
): ParsedInstagramStoryTarget | null {
  const raw = String(href || '');
  const hlMatch = raw.match(/\/stories\/highlights\/(\d+)(?:\/(\d+))?/);
  if (hlMatch?.[1]) {
    return {
      kind: 'highlight',
      highlightId: hlMatch[1],
      mediaId: hlMatch[2] || null,
    };
  }
  const storyMatch = raw.match(/\/stories\/(?!highlights\/)([^/?#]+)(?:\/(\d+))?/);
  if (storyMatch?.[1]) {
    return {
      kind: 'story',
      username: storyMatch[1],
      mediaId: storyMatch[2] || null,
    };
  }
  return null;
}

export interface NormalizedHighlightSlide {
  id: string;
  pk: string;
  shortcode: string;
  username: string;
  highlightName: string;
  format: 'photo' | 'video';
  url: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  takenAt: string;
}

/**
 * Extracts normalized Highlight media slides from any Instagram Web Highlight API response:
 * 1. REST `/api/v1/feed/reels_media/?reel_ids=highlight:<id>` (`reels` map or `reels_media[]`)
 * 2. Legacy GraphQL `/graphql/query/` (`data.reels_media[0].items` with `video_resources` / `display_resources`)
 * 3. Modern Polaris GraphQL (`data.xdt_api__v1__feed__reels_media__connection.edges[].node`)
 */
export function extractInstagramHighlightReelItems(
  payload: unknown,
  highlightId: string,
  fallbackUsername = 'instagram_user'
): NormalizedHighlightSlide[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as Record<string, unknown>;
  const dataObj = (root.data && typeof root.data === 'object' ? root.data : root) as Record<
    string,
    unknown
  >;
  const targetId = String(highlightId || '').trim();
  const reelKey = `highlight:${targetId}`;

  const matchesHighlightId = (rawId: unknown): boolean => {
    const s = String(rawId || '').trim();
    if (!s) return false;
    const clean = s.replace(/^highlight:/i, '').split('_')[0].trim();
    return s === reelKey || s === targetId || clean === targetId;
  };

  const pickMatchingReelFromList = (list: unknown[]): Record<string, unknown> | null => {
    const objs = list.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));
    if (objs.length === 0) return null;
    const exact = objs.find(
      (r) => matchesHighlightId(r.id) || matchesHighlightId(r.highlight_reel_id)
    );
    if (exact) return exact;
    if (objs.length === 1) {
      const only = objs[0];
      const onlyId = String(only.id || only.highlight_reel_id || '').trim();
      if (!onlyId || matchesHighlightId(onlyId)) return only;
    }
    return null;
  };

  let reel: Record<string, unknown> | null = null;
  const reelsMap = dataObj.reels as Record<string, unknown> | undefined;
  if (reelsMap && typeof reelsMap === 'object') {
    const entries = Object.entries(reelsMap).filter(
      (e): e is [string, Record<string, unknown>] => Boolean(e[1] && typeof e[1] === 'object')
    );
    reel =
      (reelsMap[reelKey] as Record<string, unknown>) ||
      (reelsMap[targetId] as Record<string, unknown>) ||
      entries.find(([k, v]) => matchesHighlightId(k) || matchesHighlightId(v.id))?.[1] ||
      (entries.length === 1 && (!entries[0][1].id || matchesHighlightId(entries[0][1].id))
        ? entries[0][1]
        : null);
  }
  if (!reel && Array.isArray(dataObj.reels_media) && dataObj.reels_media.length > 0) {
    reel = pickMatchingReelFromList(dataObj.reels_media);
  }
  if (!reel) {
    const polarisDirect = dataObj.xdt_api__v1__feed__reels_media as
      | { reels_media?: unknown[] }
      | undefined;
    if (Array.isArray(polarisDirect?.reels_media)) {
      reel = pickMatchingReelFromList(polarisDirect.reels_media);
    }
  }
  if (!reel) {
    const conn = dataObj.xdt_api__v1__feed__reels_media__connection as
      | { edges?: Array<{ node?: Record<string, unknown> }> }
      | undefined;
    if (Array.isArray(conn?.edges)) {
      const nodes = conn.edges.map((e) => e?.node).filter(Boolean);
      reel = pickMatchingReelFromList(nodes);
    }
  }
  if (!reel) return [];

  const title = String(reel.title || '').trim() || `Highlight_${targetId}`;
  const reelUser = (reel.user || reel.owner) as Record<string, unknown> | undefined;
  const defaultUser = String(reelUser?.username || fallbackUsername || 'instagram_user');
  const rawItems = Array.isArray(reel.items) ? (reel.items as Array<Record<string, unknown>>) : [];

  const results: NormalizedHighlightSlide[] = [];
  for (let idx = 0; idx < rawItems.length; idx++) {
    const entry = rawItems[idx];
    if (!entry || typeof entry !== 'object') continue;
    const pkRaw = String(entry.pk_id || entry.pk || entry.id || `${targetId}_${idx + 1}`).split('_')[0];
    const shortcode = String(entry.code || entry.shortcode || pkRaw);
    const entryUser = (entry.user || entry.owner) as Record<string, unknown> | undefined;
    const username = String(entryUser?.username || defaultUser || 'instagram_user');
    const ts = Number(entry.taken_at || entry.taken_at_timestamp || 0);
    const takenAt = ts > 1_000_000_000 ? new Date(ts * 1000).toISOString().slice(0, 10) : '';

    // Pick best video URL (REST video_versions or GraphQL video_resources / video_url)
    const videoVersions = Array.isArray(entry.video_versions)
      ? (entry.video_versions as Array<Record<string, unknown>>)
      : [];
    const videoResources = Array.isArray(entry.video_resources)
      ? (entry.video_resources as Array<Record<string, unknown>>)
      : [];

    const bestRestVid = [...videoVersions]
      .filter((v) => typeof v?.url === 'string' && String(v.url).startsWith('https://'))
      .sort(
        (a, b) =>
          (Number(b.width) || 0) * (Number(b.height) || 0) -
          (Number(a.width) || 0) * (Number(a.height) || 0)
      )[0];
    const bestGqlVid = [...videoResources]
      .filter((v) => typeof v?.src === 'string' && String(v.src).startsWith('https://'))
      .sort(
        (a, b) =>
          (Number(b.config_width) || 0) * (Number(b.config_height) || 0) -
          (Number(a.config_width) || 0) * (Number(a.config_height) || 0)
      )[0];
    const directVidUrl =
      typeof entry.video_url === 'string' && entry.video_url.startsWith('https://')
        ? entry.video_url
        : '';

    // Pick best photo URL (REST image_versions2.candidates or GraphQL display_resources / display_url)
    const imgCandidates = Array.isArray(
      (entry.image_versions2 as Record<string, unknown> | undefined)?.candidates
    )
      ? (((entry.image_versions2 as Record<string, unknown>).candidates) as Array<
          Record<string, unknown>
        >)
      : [];
    const displayResources = Array.isArray(entry.display_resources)
      ? (entry.display_resources as Array<Record<string, unknown>>)
      : [];

    const bestRestImg = [...imgCandidates]
      .filter((c) => typeof c?.url === 'string' && String(c.url).startsWith('https://'))
      .sort(
        (a, b) =>
          (Number(b.width) || 0) * (Number(b.height) || 0) -
          (Number(a.width) || 0) * (Number(a.height) || 0)
      )[0];
    const bestGqlImg = [...displayResources]
      .filter((c) => typeof c?.src === 'string' && String(c.src).startsWith('https://'))
      .sort(
        (a, b) =>
          (Number(b.config_width) || 0) * (Number(b.config_height) || 0) -
          (Number(a.config_width) || 0) * (Number(a.config_height) || 0)
      )[0];
    const displayUrl =
      typeof entry.display_url === 'string' && entry.display_url.startsWith('https://')
        ? entry.display_url
        : '';

    const photoUrl = String(bestRestImg?.url || bestGqlImg?.src || displayUrl || '');
    const photoW = Number(bestRestImg?.width || bestGqlImg?.config_width || entry.original_width || 0);
    const photoH = Number(
      bestRestImg?.height || bestGqlImg?.config_height || entry.original_height || 0
    );

    const isVideo = Boolean(
      bestRestVid || bestGqlVid || directVidUrl || entry.media_type === 2 || entry.is_video === true
    );
    const videoUrl = String(bestRestVid?.url || bestGqlVid?.src || directVidUrl || '');
    const videoW = Number(bestRestVid?.width || bestGqlVid?.config_width || photoW || 0);
    const videoH = Number(bestRestVid?.height || bestGqlVid?.config_height || photoH || 0);

    const finalUrl = isVideo && videoUrl ? videoUrl : photoUrl;
    if (!finalUrl) continue;

    results.push({
      id: `${pkRaw}_hl_${idx}`,
      pk: pkRaw,
      shortcode,
      username,
      highlightName: title,
      format: isVideo && videoUrl ? 'video' : 'photo',
      url: finalUrl,
      thumbnailUrl: photoUrl || finalUrl,
      width: isVideo && videoUrl ? videoW : photoW,
      height: isVideo && videoUrl ? videoH : photoH,
      takenAt,
    });
  }

  return results;
}

export interface NormalizedStorySlide {
  id: string;
  pk: string;
  shortcode: string;
  username: string;
  userId?: string;
  format: 'photo' | 'video';
  url: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  takenAt: string;
}

export interface StoryReelExtractTarget {
  username?: string;
  userId?: string;
  mediaId?: string;
}

/**
 * Mirrors ig_hook.js::parseMaybeNdjsonPayloads.
 * Safely parses standard JSON responses as well as Relay @defer/@stream NDJSON
 * responses (newline-separated JSON chunks) returned by modern Instagram Web `/graphql/query`.
 */
export function parseInstagramMaybeNdjson(rawText: string): unknown[] {
  const cleaned = String(rawText || '').trim().replace(/^for\s*\(\s*;\s*;\s*\)\s*;\s*/, '');
  if (!cleaned) return [];
  try {
    return [JSON.parse(cleaned)];
  } catch {
    // Fall through to line-by-line NDJSON parsing
  }
  const out: unknown[] = [];
  const lines = cleaned.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) continue;
    try {
      out.push(JSON.parse(trimmed));
    } catch {
      // Ignore partial or non-JSON lines
    }
  }
  return out;
}

function normalizeStoryReelUserId(reel: Record<string, unknown>): string {
  const userObj = (reel.user || reel.owner) as Record<string, unknown> | undefined;
  const rawId = String(userObj?.pk || userObj?.id || reel.id || '').trim();
  if (!rawId || rawId.startsWith('highlight:')) return '';
  return rawId.split('_')[0];
}

function normalizeStoryReelUsername(reel: Record<string, unknown>): string {
  const userObj = (reel.user || reel.owner) as Record<string, unknown> | undefined;
  const direct = String(userObj?.username || '').trim();
  if (direct) return direct;
  const items = Array.isArray(reel.items) ? (reel.items as Array<Record<string, unknown>>) : [];
  for (const it of items) {
    const u = (it?.user || it?.owner) as Record<string, unknown> | undefined;
    const uname = String(u?.username || '').trim();
    if (uname) return uname;
  }
  return '';
}

function collectCandidateStoryReels(payload: unknown): Array<Record<string, unknown>> {
  const found: Array<Record<string, unknown>> = [];
  if (!payload || typeof payload !== 'object') return found;
  const stack: unknown[] = [payload];
  let visited = 0;
  const seen = new Set<unknown>();

  while (stack.length > 0 && visited < 4000) {
    const cur = stack.pop();
    visited++;
    if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
    seen.add(cur);

    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i--) {
        if (cur[i] && typeof cur[i] === 'object') stack.push(cur[i]);
      }
      continue;
    }

    const obj = cur as Record<string, unknown>;
    if (Array.isArray(obj.items) && obj.items.length > 0 && !String(obj.id || '').startsWith('highlight:')) {
      const firstItem = obj.items[0] as Record<string, unknown> | undefined;
      if (
        firstItem &&
        typeof firstItem === 'object' &&
        (firstItem.image_versions2 ||
          firstItem.video_versions ||
          firstItem.display_resources ||
          firstItem.video_resources ||
          firstItem.display_url ||
          firstItem.video_url)
      ) {
        found.push(obj);
      }
    }

    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') stack.push(val);
    }
  }
  return found;
}

/**
 * Mirrors content.js::extractStoryReelPayloadItems & ig_hook.js reel extraction.
 * Extracts normalized Story slides from REST (`reels`, `reels_media`, `reels_tray`,
 * `/feed/user/<id>/story/` `reel`), Legacy GraphQL, and Modern Polaris GraphQL
 * (`xdt_api__v1__feed__reels_media`, `xdt_api__v1__feed__reels_media__connection`,
 * `xdt_api__v1__feed__reels_tray`) payloads, filtering safely to the target user/mediaId.
 */
export function extractInstagramStoryReelItems(
  payload: unknown,
  target: StoryReelExtractTarget = {}
): NormalizedStorySlide[] {
  const targetUser = String(target.username || '').trim().toLowerCase();
  const targetUid = String(target.userId || '').trim();
  const targetMediaId = String(target.mediaId || '').trim();

  const reels = collectCandidateStoryReels(payload);
  if (reels.length === 0) return [];

  const matchesTarget = (reel: Record<string, unknown>): boolean => {
    if (!targetUser && !targetUid && !targetMediaId) return true;
    const rUser = normalizeStoryReelUsername(reel).toLowerCase();
    const rUid = normalizeStoryReelUserId(reel);
    if (targetUser && rUser && rUser === targetUser) return true;
    if (targetUid && rUid && rUid === targetUid) return true;
    if (targetMediaId && Array.isArray(reel.items)) {
      const hasMedia = (reel.items as Array<Record<string, unknown>>).some((it) => {
        const pk = String(it?.pk || it?.id || '').split('_')[0];
        return pk === targetMediaId;
      });
      if (hasMedia) return true;
    }
    return false;
  };

  const matchedReels = reels.filter(matchesTarget);
  const selectedReel =
    matchedReels.sort(
      (a, b) =>
        (Array.isArray(b.items) ? b.items.length : 0) -
        (Array.isArray(a.items) ? a.items.length : 0)
    )[0] ||
    (!targetUser && !targetUid && !targetMediaId ? reels[0] : null);

  if (!selectedReel || !Array.isArray(selectedReel.items)) return [];

  const reelUser = normalizeStoryReelUsername(selectedReel) || target.username || 'instagram_user';
  const reelUid = normalizeStoryReelUserId(selectedReel) || targetUid || undefined;
  const rawItems = selectedReel.items as Array<Record<string, unknown>>;

  const out: NormalizedStorySlide[] = [];
  const seenPk = new Set<string>();
  for (let idx = 0; idx < rawItems.length; idx++) {
    const entry = rawItems[idx];
    if (!entry || typeof entry !== 'object') continue;
    const pkRaw = String(entry.pk_id || entry.id || entry.pk || `story_${idx + 1}`).split('_')[0];
    if (pkRaw && seenPk.has(pkRaw)) continue;
    const shortcode = String(entry.code || entry.shortcode || pkRaw);
    const entryUserObj = (entry.user || entry.owner) as Record<string, unknown> | undefined;
    const username = String(entryUserObj?.username || reelUser || 'instagram_user');
    const ts = Number(entry.taken_at || entry.taken_at_timestamp || 0);
    const takenAt = ts > 1_000_000_000 ? new Date(ts * 1000).toISOString().slice(0, 10) : '';

    const videoVersions = Array.isArray(entry.video_versions)
      ? (entry.video_versions as Array<Record<string, unknown>>)
      : [];
    const videoResources = Array.isArray(entry.video_resources)
      ? (entry.video_resources as Array<Record<string, unknown>>)
      : [];
    const bestRestVid = [...videoVersions]
      .filter((v) => typeof v?.url === 'string' && String(v.url).startsWith('https://'))
      .sort(
        (a, b) =>
          (Number(b.width) || 0) * (Number(b.height) || 0) -
          (Number(a.width) || 0) * (Number(a.height) || 0)
      )[0];
    const bestGqlVid = [...videoResources]
      .filter((v) => typeof v?.src === 'string' && String(v.src).startsWith('https://'))
      .sort(
        (a, b) =>
          (Number(b.config_width) || 0) * (Number(b.config_height) || 0) -
          (Number(a.config_width) || 0) * (Number(a.config_height) || 0)
      )[0];
    const directVidUrl =
      typeof entry.video_url === 'string' && entry.video_url.startsWith('https://')
        ? entry.video_url
        : '';

    const imgCandidates = Array.isArray(
      (entry.image_versions2 as Record<string, unknown> | undefined)?.candidates
    )
      ? ((entry.image_versions2 as Record<string, unknown>).candidates as Array<
          Record<string, unknown>
        >)
      : [];
    const displayResources = Array.isArray(entry.display_resources)
      ? (entry.display_resources as Array<Record<string, unknown>>)
      : [];
    const bestRestImg = [...imgCandidates]
      .filter((c) => typeof c?.url === 'string' && String(c.url).startsWith('https://'))
      .sort(
        (a, b) =>
          (Number(b.width) || 0) * (Number(b.height) || 0) -
          (Number(a.width) || 0) * (Number(a.height) || 0)
      )[0];
    const bestGqlImg = [...displayResources]
      .filter((c) => typeof c?.src === 'string' && String(c.src).startsWith('https://'))
      .sort(
        (a, b) =>
          (Number(b.config_width) || 0) * (Number(b.config_height) || 0) -
          (Number(a.config_width) || 0) * (Number(a.config_height) || 0)
      )[0];
    const displayUrl =
      typeof entry.display_url === 'string' && entry.display_url.startsWith('https://')
        ? entry.display_url
        : '';

    const photoUrl = String(bestRestImg?.url || bestGqlImg?.src || displayUrl || '');
    const photoW = Number(bestRestImg?.width || bestGqlImg?.config_width || entry.original_width || 1080);
    const photoH = Number(bestRestImg?.height || bestGqlImg?.config_height || entry.original_height || 1920);
    const videoUrl = String(bestRestVid?.url || bestGqlVid?.src || directVidUrl || '');
    const isVideo = Boolean(
      bestRestVid || bestGqlVid || directVidUrl || entry.media_type === 2 || entry.is_video === true
    );
    const videoW = Number(bestRestVid?.width || bestGqlVid?.config_width || photoW || 1080);
    const videoH = Number(bestRestVid?.height || bestGqlVid?.config_height || photoH || 1920);
    const finalUrl = isVideo && videoUrl ? videoUrl : photoUrl;
    if (!finalUrl) continue;

    if (pkRaw) seenPk.add(pkRaw);
    out.push({
      id: `${pkRaw}_story_${idx + 1}`,
      pk: pkRaw,
      shortcode,
      username,
      userId: reelUid,
      format: isVideo && videoUrl ? 'video' : 'photo',
      url: finalUrl,
      thumbnailUrl: photoUrl || finalUrl,
      width: isVideo && videoUrl ? videoW : photoW,
      height: isVideo && videoUrl ? videoH : photoH,
      takenAt,
    });
  }
  return out;
}

export interface PostButtonRenderSnapshot {
  iconKey: string;
  labelText: string;
  titleText: string;
  styleKey: string;
}

/**
 * Mirrors content.js::applyPostButtonVisualState diff guard.
 * Ensures queue progress refreshes never rewrite innerHTML or detach child nodes
 * on buttons whose icon/label/style did not change, preventing swallowed clicks.
 */
export function computePostButtonDomPatch(
  prev: Partial<PostButtonRenderSnapshot> | null | undefined,
  next: PostButtonRenderSnapshot
): {
  updateIcon: boolean;
  updateLabel: boolean;
  updateTitle: boolean;
  updateStyle: boolean;
} {
  return {
    updateIcon: prev?.iconKey !== next.iconKey,
    updateLabel: prev?.labelText !== next.labelText,
    updateTitle: prev?.titleText !== next.titleText,
    updateStyle: prev?.styleKey !== next.styleKey,
  };
}

export interface LiveSlideProgress {
  done: number;
  total: number;
}

export interface FileProgressEventLike {
  source?: string;
  phase?: string;
  fileIndex?: number;
  totalFiles?: number;
  completedCount?: number;
  processedCount?: number;
  completedParentsCount?: number;
  parentCompleted?: boolean;
}

/**
 * Mirrors content.js::reduceLiveSlideProgress.
 * Advances per-slide / per-file `{ done, total }` monotonically from live
 * RUSTY_SQUIRREL_FILE_PROGRESS events across Direct Folder, Browser, and ZIP modes
 * so queued post buttons and queue bars never freeze at `0/X`.
 */
export function reduceLiveSlideProgress(
  prev: LiveSlideProgress | null | undefined,
  event: FileProgressEventLike | null | undefined
): LiveSlideProgress | null {
  if (!event) return prev ? { ...prev } : null;
  const prevTotal = Math.max(0, Math.floor(prev?.total || 0));
  const evTotal = Math.max(0, Math.floor(event.totalFiles || 0));
  const total = Math.max(prevTotal, evTotal);
  if (total <= 0) return prev ? { ...prev } : null;

  const prevDone = Math.min(total, Math.max(0, Math.floor(prev?.done || 0)));
  const phase = String(event.phase || '');
  const evFileIdx = Math.max(0, Math.floor(event.fileIndex || 0));
  const hasProcessed =
    typeof event.processedCount === 'number' && Number.isFinite(event.processedCount);
  const hasCompleted =
    typeof event.completedCount === 'number' && Number.isFinite(event.completedCount);
  const evProcessed = hasProcessed ? Math.max(0, Math.floor(event.processedCount!)) : 0;
  const evCompleted = hasCompleted ? Math.max(0, Math.floor(event.completedCount!)) : 0;

  let nextDone = prevDone;
  if (phase === 'complete' || phase === 'error') {
    const inferred = Math.max(
      evProcessed,
      evCompleted,
      evFileIdx > 0 ? evFileIdx : prevDone + 1
    );
    nextDone = Math.max(prevDone, inferred);
  } else if (phase === 'zip_pack') {
    nextDone = Math.max(prevDone, evCompleted || evProcessed || total);
  } else if (phase === 'downloading' || phase === 'zip_fetch') {
    // Self-heal if an earlier completion event was missed when moving to file 2+
    const completedBeforeCurrent = Math.max(
      evProcessed,
      evCompleted,
      evFileIdx > 1 ? evFileIdx - 1 : 0
    );
    nextDone = Math.max(prevDone, completedBeforeCurrent);
  }

  return {
    done: Math.min(total, Math.max(0, nextDone)),
    total,
  };
}

export interface HoardLiveSummaryState {
  targetPosts: number;
  targetFiles: number;
  baseDoneFiles: number;
  baseDonePosts: number;
  doneFiles: number;
  donePosts: number;
}

/**
 * Mirrors content.js::reduceHoardLiveSummary.
 * Computes live `{ doneFiles, donePosts }` for Saved & Profile Hoarding summary bars
 * without double-counting across Direct Folder, Browser, and ZIP Bundle batches.
 */
export function reduceHoardLiveSummary(
  state: HoardLiveSummaryState,
  event: FileProgressEventLike | null | undefined
): { doneFiles: number; donePosts: number } {
  const targetFiles = Math.max(0, Math.floor(state.targetFiles || 0));
  const targetPosts = Math.max(0, Math.floor(state.targetPosts || 0));
  const baseDoneFiles = Math.max(0, Math.floor(state.baseDoneFiles || 0));
  const baseDonePosts = Math.max(0, Math.floor(state.baseDonePosts || 0));
  const currentDoneFiles = Math.min(targetFiles, Math.max(baseDoneFiles, Math.floor(state.doneFiles || 0)));
  const currentDonePosts = Math.min(targetPosts, Math.max(baseDonePosts, Math.floor(state.donePosts || 0)));

  if (!event) {
    return { doneFiles: currentDoneFiles, donePosts: currentDonePosts };
  }

  const phase = String(event.phase || '');
  const hasCompletedCount =
    typeof event.completedCount === 'number' && Number.isFinite(event.completedCount);
  const hasCompletedParents =
    typeof event.completedParentsCount === 'number' &&
    Number.isFinite(event.completedParentsCount);

  let nextDoneFiles = currentDoneFiles;
  let nextDonePosts = currentDonePosts;

  if (phase === 'complete') {
    if (hasCompletedCount) {
      nextDoneFiles = Math.max(currentDoneFiles, baseDoneFiles + Math.max(0, Math.floor(event.completedCount!)));
    } else {
      nextDoneFiles = currentDoneFiles + 1;
    }
    if (hasCompletedParents) {
      nextDonePosts = Math.max(
        currentDonePosts,
        baseDonePosts + Math.max(0, Math.floor(event.completedParentsCount!))
      );
    } else if (event.parentCompleted) {
      nextDonePosts = currentDonePosts + 1;
    }
  } else if (phase === 'downloading' || phase === 'zip_fetch' || phase === 'zip_pack') {
    if (hasCompletedCount) {
      nextDoneFiles = Math.max(currentDoneFiles, baseDoneFiles + Math.max(0, Math.floor(event.completedCount!)));
    }
    if (hasCompletedParents) {
      nextDonePosts = Math.max(
        currentDonePosts,
        baseDonePosts + Math.max(0, Math.floor(event.completedParentsCount!))
      );
    }
  }

  return {
    doneFiles: Math.min(targetFiles, Math.max(0, nextDoneFiles)),
    donePosts: Math.min(targetPosts, Math.max(0, nextDonePosts)),
  };
}

// ============================================================================
// Main Folder Full URL & Empirical Location Verification Helpers
// ============================================================================

export interface DirectFolderLocationMeta {
  name?: string;
  source?: string;
  updatedAt?: string;
  verifiedOsPath?: string;
  verifiedFileUrl?: string;
  verifiedDownloadId?: number | null;
  manualFullPath?: string;
  sampleEntries?: string[];
  subfolderCount?: number;
  fileCount?: number;
}

/**
 * Normalizes a local OS path or `file://` URL pasted by a user or returned by `chrome.downloads`.
 * Strips surrounding quotes (e.g. from Windows "Copy as path") and trailing slashes (except root).
 */
export function normalizeLocalOsPath(rawInput: string | null | undefined): string {
  let s = String(rawInput || '').trim();
  if (!s) return '';
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  if (!s) return '';

  if (/^file:\/\//i.test(s)) {
    try {
      const parsed = new URL(s);
      let pathname = decodeURIComponent(parsed.pathname || '');
      if (parsed.hostname && parsed.hostname.toLowerCase() !== 'localhost') {
        const uncRest = pathname.replace(/\//g, '\\');
        s = `\\\\${parsed.hostname}${uncRest}`;
      } else if (/^\/[a-zA-Z]:\//.test(pathname)) {
        s = pathname.slice(1).replace(/\//g, '\\');
      } else {
        s = pathname;
      }
    } catch {
      return '';
    }
  }

  // Strip trailing separators except bare Windows drive root (C:\) or POSIX root (/)
  if (/^[a-zA-Z]:[\\/]+$/.test(s)) {
    return `${s[0].toUpperCase()}:\\`;
  }
  if (s === '/') return '/';
  if (/^[a-zA-Z]:[\\/]/.test(s)) {
    return `${s[0].toUpperCase()}:${s.slice(2).replace(/[\\/]+$/, '').replace(/\//g, '\\')}`;
  }
  if (s.startsWith('\\\\')) {
    return `\\\\${s.slice(2).replace(/[\\/]+$/, '').replace(/\//g, '\\')}`;
  }
  if (s.startsWith('/')) {
    return s.replace(/\/+$/, '') || '/';
  }
  return s.replace(/[\\/]+$/, '');
}

/**
 * Converts an absolute local OS path (Windows drive, UNC, or POSIX) into a canonical `file://` URL.
 * Returns `''` for non-absolute or empty inputs so relative names are never misrepresented as URLs.
 */
export function osPathToFileUrl(rawPath: string | null | undefined): string {
  const normalized = normalizeLocalOsPath(rawPath);
  if (!normalized) return '';

  const encodeSeg = (seg: string) =>
    encodeURIComponent(seg).replace(/%3A/gi, ':');

  // Windows drive path: C:\Users\Name\RustySquirrel
  if (/^[a-zA-Z]:\\/.test(normalized)) {
    const drive = normalized.slice(0, 2); // C:
    const rest = normalized
      .slice(3)
      .split('\\')
      .filter(Boolean)
      .map(encodeSeg)
      .join('/');
    return rest ? `file:///${drive}/${rest}` : `file:///${drive}/`;
  }

  // Windows UNC path: \\server\share\folder
  if (normalized.startsWith('\\\\')) {
    const parts = normalized.slice(2).split('\\').filter(Boolean);
    if (parts.length < 2) return '';
    const host = parts[0];
    const rest = parts.slice(1).map(encodeSeg).join('/');
    return `file://${host}/${rest}`;
  }

  // POSIX absolute path: /Users/name/Downloads/RustySquirrel
  if (normalized.startsWith('/')) {
    const parts = normalized.slice(1).split('/').filter(Boolean).map(encodeSeg);
    return `file:///${parts.join('/')}`;
  }

  return '';
}

/**
 * Joins an absolute OS base directory (e.g. from `chrome.downloads`) with relative subfolder parts,
 * preserving Windows `\` vs POSIX `/` separators.
 */
export function joinOsPath(baseOsDir: string, relativeParts: ReadonlyArray<string>): string {
  const base = normalizeLocalOsPath(baseOsDir);
  if (!base) return '';
  const isWin = /^[a-zA-Z]:\\/.test(base) || base.startsWith('\\\\');
  const sep = isWin ? '\\' : '/';
  const cleanParts = (relativeParts || [])
    .flatMap((p) => String(p || '').split(/[\\/]/))
    .map((seg) => seg.trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..');
  if (cleanParts.length === 0) return base;
  const trimmedBase = base.endsWith(sep) ? base.slice(0, -1) : base;
  return `${trimmedBase}${sep}${cleanParts.join(sep)}`;
}

/**
 * Given a real `chrome.downloads.DownloadItem.filename` and a `FileSystemDirectoryHandle.name`,
 * finds a matching directory segment inside the download path so the caller can empirically verify
 * whether `relativeFilePath` exists inside the granted `dirHandle` (with matching byte size).
 */
export function extractMatchingFolderCandidateFromDownloadPath(
  downloadFilename: string | null | undefined,
  targetFolderName: string | null | undefined
): { rootOsPath: string; relativeFilePath: string } | null {
  const normalized = normalizeLocalOsPath(downloadFilename);
  const target = String(targetFolderName || '').trim();
  if (!normalized || !target) return null;

  const isWinDrive = /^[a-zA-Z]:\\/.test(normalized);
  const isWinUnc = normalized.startsWith('\\\\');
  const isPosix = normalized.startsWith('/');
  if (!isWinDrive && !isWinUnc && !isPosix) return null;

  const sep = isWinDrive || isWinUnc ? '\\' : '/';
  let prefix = '';
  let body = '';
  if (isWinDrive) {
    prefix = `${normalized.slice(0, 2)}\\`;
    body = normalized.slice(3);
  } else if (isWinUnc) {
    prefix = '\\\\';
    body = normalized.slice(2);
  } else {
    prefix = '/';
    body = normalized.slice(1);
  }

  const segments = body.split(sep).filter(Boolean);
  // Must have at least one folder segment before the final filename
  if (segments.length < 2) return null;

  const dirSegments = segments.slice(0, -1);
  let matchIdx = -1;
  for (let i = dirSegments.length - 1; i >= 0; i--) {
    if (dirSegments[i] === target) {
      matchIdx = i;
      break;
    }
  }
  if (matchIdx === -1) {
    const targetLower = target.toLowerCase();
    for (let i = dirSegments.length - 1; i >= 0; i--) {
      if (dirSegments[i].toLowerCase() === targetLower) {
        matchIdx = i;
        break;
      }
    }
  }
  if (matchIdx === -1) return null;

  // For UNC paths, index 0 is host and index 1 is share; folder must be at least share or deeper
  if (isWinUnc && matchIdx < 1) return null;

  const rootOsPath = `${prefix}${segments.slice(0, matchIdx + 1).join(sep)}`;
  const relativeFilePath = segments.slice(matchIdx + 1).join('/');
  if (!relativeFilePath) return null;
  return { rootOsPath, relativeFilePath };
}

/**
 * Infers the browser's real OS Downloads directory from a list of recent `chrome.downloads`
 * absolute file paths (prefers a directory containing a standard `Downloads` / `Unduhan` segment,
 * falling back to the most frequent parent directory).
 */
export function extractDownloadsBaseDirFromPaths(
  downloadFilenames: ReadonlyArray<string>
): string {
  const counts = new Map<string, number>();
  for (const raw of downloadFilenames || []) {
    const normalized = normalizeLocalOsPath(raw);
    if (!normalized) continue;
    const isWin = /^[a-zA-Z]:\\/.test(normalized) || normalized.startsWith('\\\\');
    const isPosix = normalized.startsWith('/');
    if (!isWin && !isPosix) continue;
    const sep = isWin ? '\\' : '/';
    const lastSep = normalized.lastIndexOf(sep);
    if (lastSep <= 0) continue;
    const dir = normalized.slice(0, lastSep);

    // Prefer exact Downloads / Unduhan root when files were placed in a subfolder inside Downloads
    const parts = dir.split(sep).filter(Boolean);
    let dlIdx = -1;
    for (let i = parts.length - 1; i >= 0; i--) {
      if (/^(downloads|unduhan)$/i.test(parts[i])) {
        dlIdx = i;
        break;
      }
    }
    let candidateDir = dir;
    if (dlIdx >= 0) {
      if (/^[a-zA-Z]:\\/.test(dir)) {
        candidateDir = parts.slice(0, dlIdx + 1).join('\\');
      } else if (dir.startsWith('\\\\')) {
        candidateDir = `\\\\${parts.slice(0, dlIdx + 1).join('\\')}`;
      } else {
        candidateDir = `/${parts.slice(0, dlIdx + 1).join('/')}`;
      }
    }
    counts.set(candidateDir, (counts.get(candidateDir) || 0) + 1);
  }

  let bestDir = '';
  let bestCount = 0;
  for (const [dir, cnt] of counts.entries()) {
    if (cnt > bestCount) {
      bestCount = cnt;
      bestDir = dir;
    }
  }
  return bestDir;
}

/**
 * Builds a concise, human-readable location summary for the main folder across Settings and
 * Duplicate Scanner — prioritizing empirically verified full OS paths, then user-recorded paths,
 * then browser Downloads roots, and always including a live folder-contents fingerprint when known.
 */
export function formatMainFolderLocationDisplay(
  meta: DirectFolderLocationMeta | null | undefined,
  opts: {
    lang?: 'id' | 'en';
    downloadMode?: 'browser' | 'direct_folder' | 'zip_bundle' | string;
    baseFolder?: string;
    browserDownloadsRoot?: string;
  } = {}
): {
  fullUrl: string;
  osPath: string;
  source: 'verified_handle' | 'manual_note' | 'browser_downloads' | 'handle_redacted' | 'none';
  contentsSummary: string;
  verifiedDownloadId: number | null;
} {
  const isEn = opts.lang === 'en';
  const entries = Array.isArray(meta?.sampleEntries) ? meta!.sampleEntries.filter(Boolean) : [];
  const subCnt = Math.max(0, Number(meta?.subfolderCount) || 0);
  const fileCnt = Math.max(0, Number(meta?.fileCount) || 0);
  let contentsSummary = '';
  if (entries.length > 0 || subCnt > 0 || fileCnt > 0) {
    const sampleText = entries.slice(0, 4).join(', ');
    const countParts: string[] = [];
    if (subCnt > 0) countParts.push(isEn ? `${subCnt} folder${subCnt === 1 ? '' : 's'}` : `${subCnt} subfolder`);
    if (fileCnt > 0) countParts.push(isEn ? `${fileCnt} file${fileCnt === 1 ? '' : 's'}` : `${fileCnt} file`);
    const countsText = countParts.join(', ');
    contentsSummary = sampleText && countsText
      ? `${sampleText} (${countsText})`
      : sampleText || countsText;
  }

  const verifiedOs = normalizeLocalOsPath(meta?.verifiedOsPath);
  const verifiedUrl = osPathToFileUrl(verifiedOs || meta?.verifiedFileUrl);
  if (verifiedUrl && verifiedOs) {
    return {
      fullUrl: verifiedUrl,
      osPath: verifiedOs,
      source: 'verified_handle',
      contentsSummary,
      verifiedDownloadId: typeof meta?.verifiedDownloadId === 'number' ? meta.verifiedDownloadId : null,
    };
  }

  const manualOs = normalizeLocalOsPath(meta?.manualFullPath);
  const manualUrl = osPathToFileUrl(manualOs);
  if (manualUrl && manualOs) {
    return {
      fullUrl: manualUrl,
      osPath: manualOs,
      source: 'manual_note',
      contentsSummary,
      verifiedDownloadId: null,
    };
  }

  if (opts.downloadMode !== 'direct_folder' && opts.browserDownloadsRoot) {
    const baseParts = String(opts.baseFolder || 'RustySquirrel')
      .split(/[\\/]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const fullBrowserOs = joinOsPath(opts.browserDownloadsRoot, baseParts.length ? baseParts : ['RustySquirrel']);
    const fullBrowserUrl = osPathToFileUrl(fullBrowserOs);
    if (fullBrowserUrl) {
      return {
        fullUrl: fullBrowserUrl,
        osPath: fullBrowserOs,
        source: 'browser_downloads',
        contentsSummary,
        verifiedDownloadId: null,
      };
    }
  }

  if (meta?.name) {
    return {
      fullUrl: '',
      osPath: meta.name,
      source: 'handle_redacted',
      contentsSummary,
      verifiedDownloadId: null,
    };
  }

  return {
    fullUrl: '',
    osPath: '',
    source: 'none',
    contentsSummary: '',
    verifiedDownloadId: null,
  };
}

export type CarouselWheelDirection = 'next' | 'prev';
export type CarouselWheelAxis = 'x' | 'y';

export interface CarouselWheelDecisionInput {
  enabled: boolean;
  deltaY: number;
  deltaX: number;
  horizontalDeltaSum?: number;
  hasModifier: boolean;
  insideMediaStage: boolean;
  insideScrollableOverlay: boolean;
  hasNextButton: boolean;
  hasPrevButton: boolean;
  nowMs: number;
  lastStepAtMs: number;
  lastDirection: CarouselWheelDirection | null;
  cooldownMs?: number;
  horizontalCooldownMs?: number;
}

export interface CarouselWheelDecision {
  action: 'next' | 'prev' | 'absorb_cooldown' | 'passthrough';
  preventDefault: boolean;
  axis?: CarouselWheelAxis | null;
}

/**
 * Mirrors content.js::decideCarouselWheelNavigation.
 * Pure decision gate for mouse-wheel & two-finger touchpad swipe carousel navigation:
 * - Vertical scroll: down (deltaY > 0) -> next slide; up (deltaY < 0) -> previous slide.
 * - Two-finger horizontal touchpad swipe: left (deltaX > 0) -> next slide; right (deltaX < 0) -> previous slide.
 * - Passes through cleanly at carousel boundaries so feed scrolling & browser back are never trapped,
 *   while absorbing trailing trackpad momentum to prevent double-flips or accidental browser Back.
 */
export function decideCarouselWheelNavigation(
  input: CarouselWheelDecisionInput
): CarouselWheelDecision {
  if (
    !input.enabled ||
    input.hasModifier ||
    !input.insideMediaStage ||
    input.insideScrollableOverlay
  ) {
    return { action: 'passthrough', preventDefault: false, axis: null };
  }
  if (!input.hasNextButton && !input.hasPrevButton) {
    return { action: 'passthrough', preventDefault: false, axis: null };
  }

  const rawY = Number(input.deltaY) || 0;
  const rawX = Number(input.deltaX) || 0;
  const absY = Math.abs(rawY);
  const absX = Math.abs(rawX);
  const isHorizontal = absX > absY;

  if (isHorizontal) {
    if (absX < 2) {
      return { action: 'passthrough', preventDefault: false, axis: 'x' };
    }
    const rawSum = Number(input.horizontalDeltaSum);
    const effectiveDelta = Number.isFinite(rawSum) && rawSum !== 0 ? rawSum : rawX;
    const effectiveMag = Math.max(absX, Math.abs(effectiveDelta));
    const direction: CarouselWheelDirection = effectiveDelta > 0 ? 'next' : 'prev';
    const canMove = direction === 'next' ? input.hasNextButton : input.hasPrevButton;
    const horizCooldownMs = Math.max(160, Number(input.horizontalCooldownMs) || 380);
    const elapsed = input.nowMs - input.lastStepAtMs;

    if (elapsed >= 0 && elapsed < horizCooldownMs) {
      // Absorb trackpad horizontal inertia right after flipping a slide (and shield 300ms at boundary
      // so swiping back from slide 2 -> slide 1 never accidentally triggers browser Back navigation).
      if (input.lastDirection === direction && (canMove || elapsed < 300)) {
        return { action: 'absorb_cooldown', preventDefault: true, axis: 'x' };
      }
      if (!canMove) {
        return { action: 'passthrough', preventDefault: false, axis: 'x' };
      }
      return { action: 'absorb_cooldown', preventDefault: true, axis: 'x' };
    }

    if (!canMove) {
      return { action: 'passthrough', preventDefault: false, axis: 'x' };
    }

    if (effectiveMag < 16) {
      // Gesture is still building up in a valid slide direction: prevent browser back/forward rubberband.
      return { action: 'absorb_cooldown', preventDefault: true, axis: 'x' };
    }

    return { action: direction, preventDefault: true, axis: 'x' };
  }

  if (absY < 6) {
    return { action: 'passthrough', preventDefault: false, axis: 'y' };
  }

  const direction: CarouselWheelDirection = rawY > 0 ? 'next' : 'prev';
  const canMove = direction === 'next' ? input.hasNextButton : input.hasPrevButton;
  const cooldownMs = Math.max(80, Number(input.cooldownMs) || 240);
  const elapsed = input.nowMs - input.lastStepAtMs;

  if (elapsed >= 0 && elapsed < cooldownMs) {
    if (input.lastDirection === direction && (canMove || elapsed < 140)) {
      return { action: 'absorb_cooldown', preventDefault: true, axis: 'y' };
    }
    if (!canMove) {
      return { action: 'passthrough', preventDefault: false, axis: 'y' };
    }
    return { action: 'absorb_cooldown', preventDefault: true, axis: 'y' };
  }

  if (!canMove) {
    return { action: 'passthrough', preventDefault: false, axis: 'y' };
  }

  return { action: direction, preventDefault: true, axis: 'y' };
}

export interface CarouselSlideButtonCandidate extends ModalNextButtonCandidate {
  isChevronHint?: boolean;
}

/**
 * Mirrors content.js::pickCarouselSlideButtonIndex.
 * Selects the inner carousel Next or Previous slide button inside a post card / modal media pane,
 * strictly ignoring outer modal Next/Previous Post arrows.
 */
export function pickCarouselSlideButtonIndex(
  candidates: CarouselSlideButtonCandidate[],
  direction: CarouselWheelDirection,
  containerRect: { left: number; right: number; width: number },
  viewportWidth: number
): number {
  if (!Array.isArray(candidates) || candidates.length === 0) return -1;

  const nextLabelRe =
    /^(next|berikutnya|selanjutnya|next slide|slide berikutnya|go forward|forward|maju|right)$/i;
  const prevLabelRe =
    /^(go back|previous|prev|back|kembali|sebelumnya|previous slide|slide sebelumnya|mundur|left)$/i;
  const outerPostRe =
    /(next post|postingan berikutnya|previous post|postingan sebelumnya|close|tutup)/i;

  const isWideSplit = containerRect.width >= 680;
  const outerRightThreshold = Math.max(containerRect.right - 64, viewportWidth - 140);
  const outerLeftThreshold = Math.min(containerRect.left + 64, 140);

  let bestIdx = -1;
  let bestScore = -Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c.isOutsidePostCard) continue;

    const cleanLabel = String(c.label || '').trim();
    if (cleanLabel && outerPostRe.test(cleanLabel)) continue;

    const matchesDir =
      direction === 'next'
        ? nextLabelRe.test(cleanLabel) && !prevLabelRe.test(cleanLabel)
        : prevLabelRe.test(cleanLabel) && !nextLabelRe.test(cleanLabel);

    if (!matchesDir && !c.isChevronHint) continue;
    if (!matchesDir && c.isChevronHint) {
      // Positional sanity check for unlabeled chevron fallbacks
      const midX = containerRect.left + containerRect.width * 0.5;
      if (direction === 'next' && c.centerX < midX) continue;
      if (direction === 'prev' && c.centerX > midX) continue;
    }

    if (direction === 'next') {
      const nearViewportRight = c.centerX >= outerRightThreshold;
      if (!c.insideMediaFrame) {
        if (nearViewportRight) continue;
        if (isWideSplit && c.centerX >= containerRect.left + containerRect.width * 0.78) {
          continue;
        }
      } else if (isWideSplit && nearViewportRight) {
        continue;
      }
      const score = (c.insideMediaFrame ? 10000 : 0) + (matchesDir ? 2000 : 0) + c.centerX;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    } else {
      const nearViewportLeft = c.centerX <= outerLeftThreshold;
      if (!c.insideMediaFrame && nearViewportLeft && isWideSplit) continue;
      if (isWideSplit && c.centerX >= containerRect.left + containerRect.width * 0.72) {
        continue;
      }
      const score = (c.insideMediaFrame ? 10000 : 0) + (matchesDir ? 2000 : 0) - c.centerX;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
  }

  return bestIdx;
}


