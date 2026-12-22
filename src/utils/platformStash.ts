import { sanitizeFolderSegment, sanitizePathSegment, type FolderSettings } from './rustEngine';

export type SupportedPlatform = 'instagram' | 'whatsapp' | 'facebook' | 'threads' | 'x' | 'tiktok';

export const WA_HOST_ORIGINS = ['https://web.whatsapp.com/*'] as const;
export const FB_HOST_ORIGINS = ['https://*.facebook.com/*'] as const;
export const THREADS_HOST_ORIGINS = ['https://*.threads.com/*', 'https://*.threads.net/*'] as const;
export const X_PAGE_ORIGINS = ['https://*.x.com/*', 'https://*.twitter.com/*'] as const;
export const X_HOST_ORIGINS = [
  'https://*.x.com/*',
  'https://*.twitter.com/*',
  'https://*.twimg.com/*',
] as const;
export const TIKTOK_PAGE_ORIGINS = ['https://*.tiktok.com/*'] as const;
export const TIKTOK_HOST_ORIGINS = [
  'https://*.tiktok.com/*',
  'https://*.tiktokcdn.com/*',
  'https://*.tiktokcdn-us.com/*',
  'https://*.tiktokcdn-eu.com/*',
  'https://*.tiktokv.com/*',
  'https://*.tiktokv.us/*',
] as const;

export interface PlatformMediaPathInput {
  platform?: SupportedPlatform;
  username: string;
  category: string;
  format: 'photo' | 'video';
  shortcode?: string;
  id?: string;
  takenAt?: string;
  slideIndex?: number;
  highlightName?: string;
  width?: number;
  height?: number;
  ext?: string;
}

export interface WaStatusMediaCandidate {
  tag: 'video' | 'img' | 'canvas';
  src: string;
  width: number;
  height: number;
  naturalWidth?: number;
  naturalHeight?: number;
  centerX: number;
  centerY: number;
  playing?: boolean;
  insideStatusOverlay?: boolean;
  isBlurredBackdrop?: boolean;
  isHiddenOrDecorative?: boolean;
}

export type WaViewerMode = 'status' | 'profile_photo' | null;

export interface WaStatusViewerSignals {
  hasExplicitViewerAttr?: boolean;
  hasExplicitChatMediaViewer?: boolean;
  hasChatMediaToolbar?: boolean;
  hasMediaThumbStrip?: boolean;
  hasFullscreenOverlay?: boolean;
  hasProgressElement?: boolean;
  topThinTrackCount?: number;
  topRightActionCount?: number;
  hasCloseOrBackControl?: boolean;
  hasPlaybackOrAudioControl?: boolean;
  hasReplyComposer?: boolean;
  hasStatusNavControl?: boolean;
  hasLargeViewerMedia?: boolean;
  hasLargeVideoMedia?: boolean;
  hasLargeProfilePhotoCandidate?: boolean;
}

export interface FacebookRouteTarget {
  mode: 'story' | 'reel';
  bucketId: string;
  storyId: string;
  reelId: string;
}

export interface FacebookExtractedMediaRecord {
  id: string;
  kind: 'video' | 'photo';
  url: string;
  hdUrl: string;
  sdUrl: string;
  quality: 'hd' | 'sd' | 'original';
  author: string;
  width: number;
  height: number;
  takenAt: string;
  hasDashOnly?: boolean;
  bucketId?: string;
  slideIndex?: number;
}

/**
 * Converts a MIME type string (e.g., "image/webp", "video/mp4; codecs=...")
 * into a clean file extension without leading dot.
 */
export function mimeTypeToExtension(
  mimeType: string | null | undefined,
  fallbackFormat: 'photo' | 'video' = 'photo'
): string {
  const clean = String(mimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (clean === 'video/mp4') return 'mp4';
  if (clean === 'video/webm') return 'webm';
  if (clean === 'video/quicktime') return 'mov';
  if (clean === 'image/jpeg' || clean === 'image/jpg') return 'jpg';
  if (clean === 'image/png') return 'png';
  if (clean === 'image/webp') return 'webp';
  if (clean === 'image/gif') return 'gif';
  return fallbackFormat === 'video' ? 'mp4' : 'jpg';
}

/**
 * Cleans a WhatsApp contact name or Facebook author label extracted from the DOM
 * so it becomes a safe, readable folder & filename prefix.
 */
export function sanitizePlatformContactName(
  raw: string | null | undefined,
  fallback = 'contact'
): string {
  const firstLine = String(raw || '')
    .split(/[\r\n]+/)
    .map((s) => s.trim())
    .find((s) => s.length > 0);
  if (!firstLine) return fallback;
  const withoutStatusMeta = firstLine
    .replace(/\b(?:today|yesterday|hari ini|kemarin)\s+(?:at|pukul)?\s*\d{1,2}[:.]\d{2}.*$/i, '')
    .replace(/\b\d+\s*(?:m|h|d|min|mins|hr|hrs|menit|jam|detik)\s*(?:ago|lalu)?\b.*$/i, '')
    .replace(/[\s·•\-–—|,]+$/g, '')
    .replace(/^@+/, '')
    .trim();
  const clean = sanitizePathSegment(withoutStatusMeta || firstLine);
  return clean || fallback;
}

/**
 * Mirrors background.js::buildPath for Instagram (unchanged), WhatsApp Web Status,
 * and Facebook Stories & Reels.
 */
export function buildMultiPlatformSavePath(
  item: PlatformMediaPathInput,
  config: FolderSettings
): string {
  const folders = String(config.baseFolder || 'RustySquirrel')
    .split(/[\\/]/)
    .map(sanitizeFolderSegment)
    .filter(Boolean);

  if (folders.length === 0) folders.push('RustySquirrel');

  const platform: SupportedPlatform = item.platform || 'instagram';
  if (platform === 'whatsapp') {
    folders.push('WhatsApp');
  } else if (platform === 'facebook') {
    folders.push('Facebook');
  } else if (platform === 'threads') {
    folders.push('Threads');
  } else if (platform === 'x') {
    folders.push('X');
  } else if (platform === 'tiktok') {
    folders.push('TikTok');
  }

  const defaultUser =
    platform === 'whatsapp'
      ? 'whatsapp_contact'
      : platform === 'facebook'
        ? 'facebook_user'
        : platform === 'threads'
          ? 'threads_user'
          : platform === 'x'
            ? 'x_user'
            : platform === 'tiktok'
              ? 'tiktok_user'
              : 'instagram_user';
  const cleanUser = sanitizePathSegment(item.username) || defaultUser;

  if (config.groupByUsername) {
    folders.push(cleanUser);
  }

  if (config.groupByCategory) {
    const cat = String(item.category || '').toLowerCase();
    if (cat === 'profile_photo' || cat === 'profile') {
      folders.push('ProfilePhotos');
    } else if (cat === 'status' || platform === 'whatsapp') {
      folders.push('Status');
    } else if (cat === 'reel' || cat === 'reels') {
      folders.push('Reels');
    } else if (cat === 'story' || cat === 'stories') {
      folders.push('Stories');
    } else if (cat === 'highlight' || cat === 'highlights') {
      folders.push('Highlights');
    } else if (cat === 'saved') {
      folders.push(item.format === 'video' ? 'Reels' : 'Posts');
    } else {
      folders.push('Posts');
    }
  }

  if (
    platform === 'instagram' &&
    item.category === 'highlight' &&
    config.groupHighlightSubfolder &&
    item.highlightName
  ) {
    const cleanHl = sanitizePathSegment(item.highlightName);
    if (cleanHl) folders.push(cleanHl);
  }

  const safeExt = sanitizePathSegment(item.ext || '').toLowerCase();
  const ext = safeExt || (item.format === 'video' ? 'mp4' : 'jpg');
  const date = sanitizePathSegment(item.takenAt || new Date().toISOString().slice(0, 10));
  const code = sanitizePathSegment(item.shortcode || item.id || 'media');
  const slideSuffix = item.slideIndex ? `_${String(item.slideIndex).padStart(2, '0')}` : '';
  const res = item.width && item.height ? `${item.width}x${item.height}` : 'HD';

  let filename = `${cleanUser}_${date}_${code}${slideSuffix}.${ext}`;
  if (config.filenameTemplate === 'date_shortcode') {
    filename = `${date}_${code}${slideSuffix}_${res}.${ext}`;
  } else if (config.filenameTemplate === 'username_shortcode') {
    filename = `${cleanUser}_${code}${slideSuffix}_${res}.${ext}`;
  } else if (config.filenameTemplate === 'shortcode_only') {
    filename = `${code}${slideSuffix}_${res}.${ext}`;
  }

  return `${folders.join('/')}/${filename}`;
}

/**
 * Mirrors wa_content.js::classifyWaViewerMode.
 * Classifies the active WhatsApp Web fullscreen overlay into:
 * - 'status': WhatsApp Status Viewer (legacy or modern StyleX)
 * - 'profile_photo': Fullscreen Contact / Group / Self Profile Photo Viewer
 * - null: Normal chat view OR Chat Media Viewer (photo/video opened inside a chat)
 */
export function classifyWaViewerMode(
  signals: WaStatusViewerSignals | null | undefined
): WaViewerMode {
  if (!signals) return null;
  if (signals.hasExplicitViewerAttr) return 'status';

  // Strictly reject Chat Media Viewer (opened when clicking a photo/video in chat)
  if (
    signals.hasExplicitChatMediaViewer ||
    signals.hasChatMediaToolbar ||
    signals.hasMediaThumbStrip
  ) {
    return null;
  }

  const hasProgress =
    Boolean(signals.hasProgressElement) || Number(signals.topThinTrackCount || 0) >= 1;
  const hasStatusChrome =
    hasProgress || Boolean(signals.hasPlaybackOrAudioControl) || Boolean(signals.hasReplyComposer);

  if (signals.hasFullscreenOverlay) {
    if (hasStatusChrome) return 'status';
    if (
      signals.hasCloseOrBackControl &&
      signals.hasStatusNavControl &&
      signals.hasLargeViewerMedia
    ) {
      return 'status';
    }
    // Profile Photo Viewer: clean fullscreen modal with Close button + large centered photo,
    // no video, no status progress/reply/nav, no chat toolbar, and at most 2 top-right controls.
    const topRightCount = Number(signals.topRightActionCount || 0);
    if (
      signals.hasCloseOrBackControl &&
      !signals.hasLargeVideoMedia &&
      !signals.hasStatusNavControl &&
      topRightCount <= 2 &&
      (signals.hasLargeProfilePhotoCandidate || signals.hasLargeViewerMedia)
    ) {
      return 'profile_photo';
    }
    return null;
  }

  // Inline / non-modal Status Viewer fallback (when WhatsApp renders directly inside #app without role="dialog")
  if (
    signals.hasCloseOrBackControl &&
    hasStatusChrome &&
    (signals.hasLargeViewerMedia || signals.hasReplyComposer || hasProgress)
  ) {
    return 'status';
  }

  return null;
}

/**
 * Mirrors wa_content.js::evaluateWaStatusViewerSignals.
 * Returns true whenever a supported WhatsApp Web viewer ('status' or 'profile_photo') is active.
 */
export function evaluateWaStatusViewerSignals(
  signals: WaStatusViewerSignals | null | undefined
): boolean {
  return classifyWaViewerMode(signals) !== null;
}

export interface ParsedContentRange {
  start: number;
  end: number;
  total: number | null;
}

/**
 * Mirrors wa_hook.js::parseContentRangeHeader.
 * Parses HTTP Content-Range headers (e.g. "bytes 0-524287/3145728") returned by
 * WhatsApp Web's Service Worker streaming endpoints so 206 chunks can be reassembled.
 */
export function parseContentRangeHeader(rawHeader: string | null | undefined): ParsedContentRange | null {
  const m = String(rawHeader || '')
    .trim()
    .match(/^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i);
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  const total = m[3] === '*' ? null : Number(m[3]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  if (total !== null && (!Number.isFinite(total) || total <= end)) return null;
  return { start, end, total };
}

/**
 * Mirrors wa_content.js::shouldPreferMainWorldFetchForWaUrl.
 * In Chrome MV3, ISOLATED-world content script fetch() bypasses the page's Service Worker,
 * causing HTTP 404 on WhatsApp Web's virtual SW media URLs (e.g. https://web.whatsapp.com/stream/...).
 * Routing same-origin http(s) URLs through MAIN-world wa_hook.js lets them hit the SW cleanly.
 */
export function shouldPreferMainWorldFetchForWaUrl(
  rawUrl: string | null | undefined,
  pageOrigin = 'https://web.whatsapp.com'
): boolean {
  const str = String(rawUrl || '').trim();
  if (!str || !/^https?:\/\//i.test(str)) return false;
  try {
    const parsed = new URL(str);
    const origin = new URL(pageOrigin).origin;
    return parsed.origin === origin;
  } catch {
    return false;
  }
}

/**
 * Mirrors wa_content.js::pickActiveWaStatusMediaCandidate.
 * Picks the primary visible media element inside the WhatsApp Web Status Viewer
 * while rejecting small avatars (<120px), tiny UI icons, blurred full-bleed backdrop
 * images, and off-center previews.
 */
export function pickActiveWaStatusMediaCandidate(
  candidates: WaStatusMediaCandidate[],
  viewport: { width: number; height: number },
  options?: { allowProfileAvatarCdn?: boolean }
): number {
  if (!Array.isArray(candidates) || candidates.length === 0) return -1;
  const allowProfileAvatarCdn = Boolean(options?.allowProfileAvatarCdn);
  const vpW = Math.max(320, viewport.width || 1280);
  const vpH = Math.max(320, viewport.height || 800);
  const vpCx = vpW / 2;
  const vpCy = vpH / 2;

  let bestIdx = -1;
  let bestScore = -Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c.width < 120 || c.height < 120) continue;
    const src = String(c.src || '').trim();
    if (c.tag !== 'canvas' && !src) continue;
    if (c.tag === 'img' && /^(?:https?:\/\/.*static\.whatsapp\.net)/i.test(src)) {
      continue;
    }
    if (c.tag === 'img' && /^(?:https?:\/\/.*pps\.whatsapp\.net)/i.test(src)) {
      // Reject small/normal avatars in Status mode; allow large centered profile photo in Profile Photo Viewer mode
      if (!allowProfileAvatarCdn || c.width < 200 || c.height < 200) {
        continue;
      }
    }

    const displayArea = c.width * c.height;
    const naturalArea =
      Number(c.naturalWidth) > 0 && Number(c.naturalHeight) > 0
        ? Number(c.naturalWidth) * Number(c.naturalHeight)
        : displayArea;
    const areaScore = Math.min(Math.max(displayArea, naturalArea), 1_500_000) * 0.25;
    const dist = Math.hypot(c.centerX - vpCx, c.centerY - vpCy);
    const maxDist = Math.hypot(vpCx, vpCy) || 1;
    const centerBonus = (1 - Math.min(1, dist / maxDist)) * 200000;
    const overlayBonus = c.insideStatusOverlay ? 300000 : 0;
    const tagBonus =
      c.tag === 'video' ? (c.playing ? 500000 : 350000) : c.tag === 'img' ? 180000 : 60000;
    const blobBonus = src.startsWith('blob:') ? 120000 : src.startsWith('data:image/') ? 80000 : 0;
    const blurPenalty = c.isBlurredBackdrop ? -2_000_000 : 0;
    const decorativePenalty = c.isHiddenOrDecorative ? -900_000 : 0;

    const score =
      overlayBonus +
      tagBonus +
      blobBonus +
      centerBonus +
      areaScore +
      blurPenalty +
      decorativePenalty;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

/**
 * Mirrors fb_content.js::parseFacebookMediaUrl.
 * Matches Facebook Story and Reel routes across facebook.com and all subdomains
 * (www.facebook.com, web.facebook.com, m.facebook.com, regional subdomains).
 */
export function parseFacebookMediaUrl(rawUrl: string): FacebookRouteTarget | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'facebook.com' && !host.endsWith('.facebook.com')) {
    return null;
  }

  const pathname = parsed.pathname.replace(/\/+$/, '');
  const parts = pathname.split('/').filter(Boolean);
  const first = (parts[0] || '').toLowerCase();

  // /stories/<bucketId>/<storyId>, /stories/<bucketId>, /stories/?bucket_id=..., or /stories.php
  if (first === 'stories' || first === 'stories.php') {
    const bucketId = decodeURIComponent(parts[1] || parsed.searchParams.get('bucket_id') || '');
    const storyId = decodeURIComponent(parts[2] || parsed.searchParams.get('story_fbid') || '');
    if (parts.length >= 2 || bucketId || storyId) {
      return {
        mode: 'story',
        bucketId,
        storyId,
        reelId: '',
      };
    }
  }

  // /reel/<reelId>
  if (first === 'reel' && parts[1]) {
    const id = decodeURIComponent(parts[1]);
    if (/^[A-Za-z0-9_-]{4,}$/.test(id)) {
      return { mode: 'reel', bucketId: '', storyId: '', reelId: id };
    }
  }

  // /reels/<reelId> or /reels (feed)
  if (first === 'reels') {
    const second = parts[1] ? decodeURIComponent(parts[1]) : '';
    if (second && ['create', 'audio', 'saved'].includes(second.toLowerCase())) {
      return null;
    }
    return { mode: 'reel', bucketId: '', storyId: '', reelId: second };
  }

  // /share/r/<id> (Facebook shared Reel shortlink)
  if (first === 'share' && parts[1]?.toLowerCase() === 'r' && parts[2]) {
    const id = decodeURIComponent(parts[2]);
    if (/^[A-Za-z0-9_-]{4,}$/.test(id)) {
      return { mode: 'reel', bucketId: '', storyId: '', reelId: id };
    }
  }

  // /watch/reels or /watch/reels/<id>
  if (first === 'watch' && parts[1]?.toLowerCase() === 'reels') {
    const id = parts[2] ? decodeURIComponent(parts[2]) : '';
    return { mode: 'reel', bucketId: '', storyId: '', reelId: id };
  }

  return null;
}

function normalizeFbUrl(raw: unknown): string {
  const str = String(raw || '').trim();
  if (!str) return '';
  if (!/^https:\/\//i.test(str)) return '';
  return str.replace(/\\u0026/g, '&').replace(/\\\//g, '/');
}

function extractProgressiveUrls(node: Record<string, unknown>): { hdUrl: string; sdUrl: string } {
  let hdUrl = '';
  let sdUrl = '';

  const inspectList = (arr: unknown) => {
    if (!Array.isArray(arr)) return;
    for (const entry of arr) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const url = normalizeFbUrl(e.progressive_url || e.url || e.playable_url);
      if (!url) continue;
      const meta = (e.metadata && typeof e.metadata === 'object' ? e.metadata : {}) as Record<
        string,
        unknown
      >;
      const quality = String(meta.quality || e.quality || '').toLowerCase();
      if (quality === 'hd' && !hdUrl) {
        hdUrl = url;
      } else if (quality === 'sd' && !sdUrl) {
        sdUrl = url;
      } else if (!hdUrl && /hd|720|1080/i.test(quality)) {
        hdUrl = url;
      } else if (!sdUrl) {
        sdUrl = url;
      }
    }
  };

  // Modern Meta GraphQL shape: videoDeliveryResponseFragment.videoDeliveryResponseResult.progressive_urls
  const frag = node.videoDeliveryResponseFragment as Record<string, unknown> | undefined;
  const fragRes = frag?.videoDeliveryResponseResult as Record<string, unknown> | undefined;
  inspectList(fragRes?.progressive_urls);

  const directRes = node.videoDeliveryResponseResult as Record<string, unknown> | undefined;
  inspectList(directRes?.progressive_urls);
  inspectList(node.progressive_urls);

  // Classic Meta GraphQL fields
  const legacyHd = normalizeFbUrl(
    node.browser_native_hd_url || node.playable_url_quality_hd || node.hd_src || node.hd_src_no_ratelimit
  );
  const legacySd = normalizeFbUrl(
    node.browser_native_sd_url || node.playable_url || node.sd_src || node.sd_src_no_ratelimit
  );
  if (!hdUrl && legacyHd) hdUrl = legacyHd;
  if (!sdUrl && legacySd) sdUrl = legacySd;

  return { hdUrl, sdUrl };
}

function extractAuthorNameFromNode(node: Record<string, unknown>, inheritedAuthor: string): string {
  const owner = node.owner as Record<string, unknown> | undefined;
  const actor = Array.isArray(node.actors)
    ? (node.actors[0] as Record<string, unknown> | undefined)
    : undefined;
  const candidate =
    owner?.name ||
    owner?.username ||
    actor?.name ||
    (node.story_bucket_owner as Record<string, unknown> | undefined)?.name ||
    (node.author as Record<string, unknown> | undefined)?.name ||
    '';
  const clean = String(candidate || '').trim();
  return clean || inheritedAuthor;
}

/**
 * Mirrors fb_hook.js::extractFacebookMediaRecordsFromPayload.
 * Recursively traverses parsed Facebook GraphQL or SSR <script type="application/json"> objects
 * to collect downloadable progressive MP4 videos and high-res Story images without hardcoded doc_ids.
 */
export function extractFacebookMediaRecordsFromPayload(
  payload: unknown,
  maxNodes = 4000
): FacebookExtractedMediaRecord[] {
  const results: FacebookExtractedMediaRecord[] = [];
  const seen = new Map<string, FacebookExtractedMediaRecord>();
  const stack: Array<{
    value: unknown;
    author: string;
    storyId: string;
    bucketId: string;
    slideIndex: number;
  }> = [{ value: payload, author: '', storyId: '', bucketId: '', slideIndex: -1 }];
  let visited = 0;

  while (stack.length > 0 && visited < maxNodes) {
    const current = stack.pop();
    if (!current || !current.value || typeof current.value !== 'object') continue;
    visited++;

    if (Array.isArray(current.value)) {
      const looksLikeSlideList =
        current.value.length > 0 &&
        current.value.some((el) => {
          if (!el || typeof el !== 'object') return false;
          const o = el as Record<string, unknown>;
          const inner = (o.node && typeof o.node === 'object' ? o.node : o) as Record<string, unknown>;
          return Boolean(
            inner.__typename === 'Story' ||
              inner.story_card_info ||
              inner.attachments ||
              inner.videoDeliveryResponseFragment
          );
        });
      for (let i = current.value.length - 1; i >= 0; i--) {
        stack.push({
          value: current.value[i],
          author: current.author,
          storyId: current.storyId,
          bucketId: current.bucketId,
          slideIndex: looksLikeSlideList ? i : current.slideIndex,
        });
      }
      continue;
    }

    const obj = current.value as Record<string, unknown>;
    const author = extractAuthorNameFromNode(obj, current.author);
    const nodeId = String(obj.id || obj.video_id || obj.story_id || obj.legacy_id || '').trim();
    const looksLikeBucket = Boolean(
      obj.story_bucket_owner ||
        obj.unified_stories ||
        obj.__typename === 'StoryBucket' ||
        obj.__typename === 'DirectMessageStoryBucket'
    );
    const activeBucketId = looksLikeBucket && nodeId ? nodeId : current.bucketId;
    const activeStoryId =
      obj.__typename === 'Story' || obj.story_card_info
        ? nodeId || current.storyId
        : current.storyId;

    // 1. Video detection (progressive_urls + legacy browser_native_* fields)
    const { hdUrl, sdUrl } = extractProgressiveUrls(obj);
    const dashManifests =
      (obj.videoDeliveryResponseFragment as Record<string, unknown> | undefined)
        ?.videoDeliveryResponseResult &&
      ((obj.videoDeliveryResponseFragment as Record<string, unknown>)
        .videoDeliveryResponseResult as Record<string, unknown>).dash_manifests;
    const hasDash = Boolean(
      obj.dash_manifest ||
        obj.dash_manifest_xml_string ||
        (Array.isArray(dashManifests) && dashManifests.length > 0)
    );

    if (hdUrl || sdUrl || (hasDash && nodeId)) {
      const id = nodeId || activeStoryId || `fb_vid_${results.length + 1}`;
      const bestUrl = hdUrl || sdUrl;
      const quality: 'hd' | 'sd' = hdUrl ? 'hd' : 'sd';
      const width = Number(obj.width || obj.original_width || 0) || 0;
      const height = Number(obj.height || obj.original_height || 0) || 0;
      const ts = Number(obj.publish_time || obj.creation_time || 0);
      const takenAt =
        ts > 1_000_000_000 ? new Date(ts * 1000).toISOString().slice(0, 10) : '';

      const record: FacebookExtractedMediaRecord = {
        id,
        kind: 'video',
        url: bestUrl,
        hdUrl,
        sdUrl,
        quality,
        author,
        width,
        height,
        takenAt,
        hasDashOnly: !bestUrl && hasDash,
        bucketId: activeBucketId || undefined,
        slideIndex: current.slideIndex >= 0 ? current.slideIndex : undefined,
      };
      const prev = seen.get(`video:${id}`);
      if (
        !prev ||
        (!prev.hdUrl && record.hdUrl) ||
        (!prev.url && record.url) ||
        (!prev.author && record.author) ||
        (!prev.bucketId && record.bucketId) ||
        (prev.slideIndex === undefined && record.slideIndex !== undefined)
      ) {
        seen.set(`video:${id}`, {
          ...(prev || record),
          ...record,
          author: record.author || prev?.author || '',
          hdUrl: record.hdUrl || prev?.hdUrl || '',
          sdUrl: record.sdUrl || prev?.sdUrl || '',
          url: record.hdUrl || prev?.hdUrl || record.sdUrl || prev?.sdUrl || '',
          quality: record.hdUrl || prev?.hdUrl ? 'hd' : 'sd',
          bucketId: record.bucketId || prev?.bucketId,
          slideIndex: record.slideIndex !== undefined ? record.slideIndex : prev?.slideIndex,
          hasDashOnly: Boolean(
            !(record.hdUrl || prev?.hdUrl || record.sdUrl || prev?.sdUrl) &&
              (record.hasDashOnly || prev?.hasDashOnly)
          ),
        });
      }
      // Also index under storyId if distinct so /stories/<bucket>/<storyId> lookup hits immediately
      if (activeStoryId && activeStoryId !== id && bestUrl) {
        seen.set(`video:${activeStoryId}`, {
          ...seen.get(`video:${id}`)!,
          id: activeStoryId,
        });
      }
    }

    // 2. Story Photo detection (Photo / GenericAttachmentMedia with image.uri)
    const typename = String(obj.__typename || '');
    const imgObj = (obj.full_width_image || obj.photo_image || obj.image) as
      | Record<string, unknown>
      | undefined;
    const imgUri = normalizeFbUrl(imgObj?.uri);
    const imgW = Number(imgObj?.width || obj.width || 0) || 0;
    const imgH = Number(imgObj?.height || obj.height || 0) || 0;
    const looksLikeMediaPhoto =
      Boolean(imgUri) &&
      !hdUrl &&
      !sdUrl &&
      (typename === 'Photo' ||
        typename === 'StoryPhoto' ||
        Boolean(obj.is_playable === false) ||
        (imgW >= 400 && imgH >= 400)) &&
      /fbcdn\.net/i.test(imgUri);

    if (looksLikeMediaPhoto) {
      const id = nodeId || activeStoryId || `fb_img_${results.length + 1}`;
      const record: FacebookExtractedMediaRecord = {
        id,
        kind: 'photo',
        url: imgUri,
        hdUrl: imgUri,
        sdUrl: '',
        quality: 'original',
        author,
        width: imgW,
        height: imgH,
        takenAt: '',
        bucketId: activeBucketId || undefined,
        slideIndex: current.slideIndex >= 0 ? current.slideIndex : undefined,
      };
      const prev = seen.get(`photo:${id}`);
      const prevArea = prev ? prev.width * prev.height : 0;
      if (!prev || imgW * imgH >= prevArea) {
        seen.set(`photo:${id}`, {
          ...record,
          author: record.author || prev?.author || '',
          bucketId: record.bucketId || prev?.bucketId,
          slideIndex: record.slideIndex !== undefined ? record.slideIndex : prev?.slideIndex,
        });
      }
      if (activeStoryId && activeStoryId !== id) {
        seen.set(`photo:${activeStoryId}`, { ...seen.get(`photo:${id}`)!, id: activeStoryId });
      }
    }

    // Push child objects
    const keys = Object.keys(obj);
    for (let i = keys.length - 1; i >= 0; i--) {
      const k = keys[i];
      const v = obj[k];
      if (v && typeof v === 'object') {
        stack.push({
          value: v,
          author,
          storyId: activeStoryId,
          bucketId: activeBucketId,
          slideIndex: current.slideIndex,
        });
      }
    }
  }

  for (const rec of seen.values()) {
    results.push(rec);
  }
  return results;
}

/**
 * Picks the best matching Facebook media record for the active Story or Reel ID.
 */
export function pickBestFacebookMediaRecord(
  records: FacebookExtractedMediaRecord[],
  targetId: string,
  preferredKind?: 'video' | 'photo'
): FacebookExtractedMediaRecord | null {
  if (!Array.isArray(records) || records.length === 0) return null;
  const cleanTarget = String(targetId || '').trim();

  const scoreRecord = (r: FacebookExtractedMediaRecord): number => {
    let score = 0;
    if (cleanTarget && r.id === cleanTarget) score += 100_000;
    if (r.url) score += 50_000;
    if (preferredKind && r.kind === preferredKind) score += 20_000;
    if (r.quality === 'hd') score += 5_000;
    if (r.quality === 'original') score += 4_000;
    score += Math.min(r.width * r.height, 4_000_000) / 1000;
    return score;
  };

  let best: FacebookExtractedMediaRecord | null = null;
  let bestScore = -Infinity;

  for (const r of records) {
    if (cleanTarget && r.id !== cleanTarget && records.some((x) => x.id === cleanTarget && x.url)) {
      continue;
    }
    const s = scoreRecord(r);
    if (s > bestScore) {
      bestScore = s;
      best = r;
    }
  }

  return best;
}

/**
 * Extracts raw + base64-decoded candidate IDs from a Facebook Story URL token
 * (e.g. "UzpfSVNDOjE5ODc2NTQzMjE=" -> ["UzpfSVNDOjE5ODc2NTQzMjE=", "1987654321"]).
 */
export function decodeFacebookStoryTokenIds(rawToken: string | null | undefined): string[] {
  const token = String(rawToken || '').trim();
  if (!token) return [];
  const ids = new Set<string>([token]);

  const rawNums = token.match(/\d{7,}/g) || [];
  for (const n of rawNums) ids.add(n);

  if (/^[A-Za-z0-9+/=_-]{8,}$/.test(token)) {
    try {
      const normalized = token.replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
      const decoded =
        typeof atob === 'function'
          ? atob(padded)
          : Buffer.from(padded, 'base64').toString('utf8');
      if (decoded && /^[\x20-\x7e]+$/.test(decoded)) {
        const decodedNums = decoded.match(/\d{7,}/g) || [];
        for (const n of decodedNums) ids.add(n);
        for (const seg of decoded.split(/[:|/_]+/)) {
          const clean = seg.trim();
          if (clean.length >= 6 && /^[A-Za-z0-9_-]+$/.test(clean)) {
            ids.add(clean);
          }
        }
      }
    } catch {
      // Non-base64 token; ignore cleanly
    }
  }

  return Array.from(ids);
}

/**
 * Computes a stable canonical fingerprint for a Facebook Story/Reel media item,
 * stripping volatile CDN query parameters (?oe=, ?oh=, ?ccb=) so the exact same
 * slide/video produces the exact same key for 10-second duplicate cooldown checks.
 */
export function extractFacebookAssetFingerprint(
  url: string | null | undefined,
  fallbackId = '',
  kind: 'video' | 'photo' = 'video'
): string {
  const raw = String(url || '').trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      const segs = parsed.pathname.split('/').filter(Boolean);
      const lastSeg = segs[segs.length - 1] || '';
      // Facebook CDN asset filenames look like "472189345_123456789_987654321_n.jpg" or "...mp4"
      const fbAssetMatch = lastSeg.match(/(\d{6,}_\d{6,}(?:_\d{6,})?)/);
      if (fbAssetMatch?.[1]) {
        return `fb:${kind}:asset:${fbAssetMatch[1]}`;
      }
      if (lastSeg && lastSeg.length >= 6) {
        return `fb:${kind}:file:${lastSeg.toLowerCase()}`;
      }
      if (parsed.pathname && parsed.pathname !== '/') {
        return `fb:${kind}:path:${parsed.pathname.toLowerCase()}`;
      }
    } catch {
      // Fall through to fallbackId
    }
  }
  const cleanId = String(fallbackId || '').trim();
  return cleanId ? `fb:${kind}:id:${cleanId}` : '';
}

export interface ActiveFacebookStoryContext {
  preferredKind?: 'video' | 'photo';
  fiberIds?: string[];
  urlStoryId?: string;
  urlBucketId?: string;
  activeAuthor?: string;
  activeSlideIndex?: number;
  visibleAssetUrl?: string;
}

export interface FacebookProgressBarSample {
  ariaNow?: number | null;
  ariaMax?: number | null;
  /** Visible intersection fill ratio 0..1 (handles width%, scaleX, and translateX(-100%..0%)) */
  fillRatio: number;
  /** True when the track is visibly bright/completed even without an animated inner bar */
  isFilledStyle?: boolean;
}

/**
 * Mirrors fb_content.js::resolveFacebookProgressBarIndex.
 * Determines the 0-based active slide index from a left-to-right ordered list of Facebook Story
 * progress bar tracks (handling aria-valuenow, width%, scaleX, translateX, and bright/dim styles).
 */
export function resolveFacebookProgressBarIndex(
  bars: FacebookProgressBarSample[]
): { activeIndex: number; totalSlides: number } {
  if (!Array.isArray(bars) || bars.length === 0) {
    return { activeIndex: -1, totalSlides: 0 };
  }

  // 1. Check explicit aria-valuenow if present on any bar
  const hasAria = bars.some((b) => typeof b.ariaNow === 'number' && Number.isFinite(b.ariaNow));
  if (hasAria) {
    let lastPositive = -1;
    for (let i = 0; i < bars.length; i++) {
      const val = Number(bars[i].ariaNow);
      const max = Number(bars[i].ariaMax) || 100;
      if (Number.isFinite(val) && val > 0 && val < max * 0.995) {
        return { activeIndex: i, totalSlides: bars.length };
      }
      if (Number.isFinite(val) && val > 0) {
        lastPositive = i;
      }
    }
    if (lastPositive >= 0) {
      const nextIdx = lastPositive + 1 < bars.length ? lastPositive + 1 : lastPositive;
      return { activeIndex: nextIdx, totalSlides: bars.length };
    }
  }

  // 2. Geometry-based visible fill ratio (0..1): partial bar is definitely active
  let lastFull = -1;
  for (let i = 0; i < bars.length; i++) {
    const r = Number.isFinite(bars[i].fillRatio) ? Math.max(0, Math.min(1, bars[i].fillRatio)) : 0;
    if (r > 0.015 && r < 0.97) {
      return { activeIndex: i, totalSlides: bars.length };
    }
    if (r >= 0.97) {
      lastFull = i;
    }
  }
  if (lastFull >= 0) {
    // If all bars appear full (e.g. static non-clipped tracks), fall through to style check unless not all are full
    if (lastFull < bars.length - 1) {
      return { activeIndex: lastFull + 1, totalSlides: bars.length };
    }
    // Check if there's an unfilled bar after any bar or if all bars are 100% (paused at end of last slide)
    const anyEmpty = bars.some((b) => (Number.isFinite(b.fillRatio) ? b.fillRatio : 0) <= 0.015);
    if (!anyEmpty && bars.length > 1) {
      // Fall through to style brightness check if available, else last slide
      const lastBright = bars.reduce((acc, b, idx) => (b.isFilledStyle ? idx : acc), -1);
      if (lastBright >= 0) return { activeIndex: lastBright, totalSlides: bars.length };
      return { activeIndex: bars.length - 1, totalSlides: bars.length };
    }
    return { activeIndex: lastFull, totalSlides: bars.length };
  }

  // 3. Fallback: bright/completed style check (e.g. completed slides use full white background)
  const lastBright = bars.reduce((acc, b, idx) => (b.isFilledStyle ? idx : acc), -1);
  if (lastBright >= 0) {
    return { activeIndex: lastBright, totalSlides: bars.length };
  }

  return { activeIndex: 0, totalSlides: bars.length };
}

/**
 * Strictly resolves the active Facebook Story slide from indexed records using:
 * 1. Exact React Fiber IDs (from the live centered <video>/<img> element)
 * 2. Ordered (bucketId, slideIndex) or (activeAuthor, slideIndex) match
 * 3. Exact URL Story token / base64-decoded IDs (ONLY when on slide 0 / unknown slide and no Fiber IDs,
 *    because Facebook keeps Slide 1's URL unchanged when advancing to Slide 2, Slide 3, ...)
 * 4. Visible CDN asset token match (for photo upgrade)
 * Rejects stale records from a different person/bucket/slide instead of silently returning the wrong Story.
 */
export function pickActiveFacebookStorySlide(
  records: FacebookExtractedMediaRecord[],
  ctx: ActiveFacebookStoryContext
): FacebookExtractedMediaRecord | null {
  if (!Array.isArray(records) || records.length === 0) return null;

  const fiberIdSet = new Set(
    (ctx.fiberIds || []).map((x) => String(x || '').trim()).filter(Boolean)
  );
  const urlIdSet = new Set([
    ...decodeFacebookStoryTokenIds(ctx.urlStoryId),
  ]);
  const cleanBucket = String(ctx.urlBucketId || '').trim();
  const cleanAuthor = sanitizePlatformContactName(ctx.activeAuthor || '', '').toLowerCase();
  const slideIdx =
    typeof ctx.activeSlideIndex === 'number' && ctx.activeSlideIndex >= 0
      ? ctx.activeSlideIndex
      : -1;
  const visibleFp = ctx.visibleAssetUrl
    ? extractFacebookAssetFingerprint(ctx.visibleAssetUrl, '', ctx.preferredKind || 'photo')
    : '';

  // Facebook Web does NOT update the URL story token when navigating Slide 1 -> Slide 2 -> Slide 3
  // inside the same person's bucket. Therefore urlStoryId must NEVER override slideIndex > 0 or Fiber IDs.
  const canTrustUrlStoryId = slideIdx <= 0 && fiberIdSet.size === 0;

  const normalizeRecAuthor = (a: string) => sanitizePlatformContactName(a || '', '').toLowerCase();

  let best: FacebookExtractedMediaRecord | null = null;
  let bestScore = -Infinity;

  for (const r of records) {
    if (ctx.preferredKind && r.kind !== ctx.preferredKind) continue;

    const recIds = decodeFacebookStoryTokenIds(r.id);
    const matchesFiberId = recIds.some((id) => fiberIdSet.has(id));
    const matchesUrlId = canTrustUrlStoryId && recIds.some((id) => urlIdSet.has(id));
    const recFp = r.url ? extractFacebookAssetFingerprint(r.url, r.id, r.kind) : '';
    const matchesVisibleAsset = Boolean(visibleFp && recFp && visibleFp === recFp);

    const recBucket = String(r.bucketId || '').trim();
    const recAuthor = normalizeRecAuthor(r.author);
    const bucketMatches = Boolean(cleanBucket && recBucket && recBucket === cleanBucket);
    const bucketConflicts = Boolean(cleanBucket && recBucket && recBucket !== cleanBucket);
    const authorMatches = Boolean(
      cleanAuthor &&
        recAuthor &&
        (recAuthor === cleanAuthor || recAuthor.includes(cleanAuthor) || cleanAuthor.includes(recAuthor))
    );
    const authorConflicts = Boolean(
      cleanAuthor &&
        recAuthor &&
        !authorMatches &&
        cleanAuthor !== 'facebook_user'
    );
    const slideMatches =
      slideIdx >= 0 && typeof r.slideIndex === 'number' && r.slideIndex === slideIdx;
    const slideConflicts =
      slideIdx >= 0 && typeof r.slideIndex === 'number' && r.slideIndex !== slideIdx;

    // Strict anti-stale & wrong-person/wrong-slide guard:
    // Never accept a record that belongs to a different person, bucket, or slide unless an exact fiber/visible match overrides.
    if (!matchesFiberId && !matchesVisibleAsset) {
      if (bucketConflicts || authorConflicts) continue;
      if (slideConflicts) continue;
    }

    let score = 0;
    if (matchesFiberId) score += 500_000;
    if (matchesVisibleAsset) score += 450_000;
    if (bucketMatches && slideMatches) score += 320_000;
    else if (authorMatches && slideMatches) score += 300_000;
    if (matchesUrlId) score += 260_000;
    if (!slideMatches) {
      if (bucketMatches) score += 80_000;
      else if (authorMatches) score += 60_000;
    } else if (!bucketMatches && !authorMatches) {
      score += 40_000;
    }

    // Must have at least ONE positive identity signal when multiple slides/people exist
    if (score === 0 && (cleanAuthor || cleanBucket || slideIdx >= 0 || urlIdSet.size > 0 || fiberIdSet.size > 0)) {
      continue;
    }

    if (r.url) score += 25_000;
    if (r.quality === 'hd') score += 5_000;
    if (r.quality === 'original') score += 4_000;
    score += Math.min((r.width || 0) * (r.height || 0), 4_000_000) / 1000;

    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }

  return best;
}

export interface StashCooldownResult {
  blocked: boolean;
  remainingSeconds: number;
  elapsedMs: number;
}

/**
 * Rejects duplicate Stash attempts for the exact same media fingerprint within `cooldownMs` (default 10s).
 */
export function checkRecentStashCooldown(
  recentMap: Map<string, number>,
  fingerprint: string,
  nowMs: number,
  cooldownMs = 10_000
): StashCooldownResult {
  const key = String(fingerprint || '').trim();
  if (!key) return { blocked: false, remainingSeconds: 0, elapsedMs: Infinity };
  const lastMs = recentMap.get(key);
  if (typeof lastMs !== 'number' || !Number.isFinite(lastMs)) {
    return { blocked: false, remainingSeconds: 0, elapsedMs: Infinity };
  }
  const elapsedMs = Math.max(0, nowMs - lastMs);
  if (elapsedMs < cooldownMs) {
    return {
      blocked: true,
      remainingSeconds: Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000)),
      elapsedMs,
    };
  }
  return { blocked: false, remainingSeconds: 0, elapsedMs };
}

export type PlatformStashErrorCode =
  | 'context_invalidated'
  | 'timeout'
  | 'wa_no_media'
  | 'wa_video_buffering'
  | 'wa_blob_revoked'
  | 'wa_tainted_canvas'
  | 'wa_oversized_direct'
  | 'fb_dash_only'
  | 'fb_not_indexed'
  | 'fb_slide_not_synced'
  | 'fb_duplicate_cooldown'
  | 'cdn_expired'
  | 'rate_limited'
  | 'network_error'
  | 'disk_or_download_error'
  | 'permission_denied'
  | 'unknown';

export interface PlatformStashErrorReport {
  code: PlatformStashErrorCode;
  retryable: boolean;
  needsReload: boolean;
  message: string;
}

/**
 * Classifies raw runtime/network/DOM errors from WhatsApp Web or Facebook Stash
 * into structured codes and actionable bilingual (ID/EN) messages.
 */
export function classifyPlatformStashError(
  rawError: unknown,
  platform: 'whatsapp' | 'facebook',
  lang: 'id' | 'en' = 'id'
): PlatformStashErrorReport {
  const raw =
    typeof rawError === 'string'
      ? rawError
      : rawError && typeof rawError === 'object' && 'message' in rawError
        ? String((rawError as { message?: unknown }).message || '')
        : String(rawError || '');
  const lower = raw.trim().toLowerCase();
  const isEn = lang === 'en';

  if (
    lower.includes('extension context invalidated') ||
    lower.includes('context_invalidated') ||
    lower.includes('receiving end does not exist')
  ) {
    return {
      code: 'context_invalidated',
      retryable: false,
      needsReload: true,
      message: isEn
        ? 'Extension was reloaded — refresh this tab (F5) and click Stash again.'
        : 'Ekstensi baru dimuat ulang — refresh tab ini (F5) lalu klik Stash lagi.',
    };
  }

  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('abort')) {
    return {
      code: 'timeout',
      retryable: true,
      needsReload: false,
      message: isEn
        ? 'Request timed out while preparing media — wait a moment and try Stash again.'
        : 'Waktu habis saat mengambil media — tunggu sebentar lalu klik Stash lagi.',
    };
  }

  if (platform === 'whatsapp') {
    if (lower.includes('wa_no_media') || lower.includes('no_media')) {
      return {
        code: 'wa_no_media',
        retryable: false,
        needsReload: false,
        message: isEn
          ? 'This Status is text-only or media has not finished loading.'
          : 'Status ini berupa teks atau media belum termuat penuh.',
      };
    }
    if (lower.includes('wa_video_buffering') || lower.includes('video_not_ready')) {
      return {
        code: 'wa_video_buffering',
        retryable: true,
        needsReload: false,
        message: isEn
          ? 'Status video is still buffering — let it play 1–2 seconds, then click Stash.'
          : 'Video Status masih buffering — biarkan berputar 1–2 detik lalu klik Stash lagi.',
      };
    }
    if (lower.includes('wa_blob_revoked') || lower.includes('not_cached')) {
      return {
        code: 'wa_blob_revoked',
        retryable: false,
        needsReload: true,
        message: isEn
          ? 'WhatsApp already cleared this temporary media buffer — reload web.whatsapp.com once, then reopen the Status.'
          : 'Buffer media sementara sudah dihapus WhatsApp — refresh web.whatsapp.com sekali lalu buka ulang Status-nya.',
      };
    }
    if (lower.includes('wa_tainted_canvas') || lower.includes('securityerror') || lower.includes('tainted')) {
      return {
        code: 'wa_tainted_canvas',
        retryable: false,
        needsReload: true,
        message: isEn
          ? 'Browser blocked reading this Status image — reload web.whatsapp.com and try again.'
          : 'Browser memblokir pembacaan gambar Status ini — muat ulang web.whatsapp.com lalu coba lagi.',
      };
    }
    if (lower.includes('wa_oversized_direct')) {
      return {
        code: 'wa_oversized_direct',
        retryable: false,
        needsReload: false,
        message: isEn
          ? 'Large Status video saved directly via browser download.'
          : 'Video Status berukuran besar disimpan langsung lewat unduhan browser.',
      };
    }
  }

  if (platform === 'facebook') {
    if (lower.includes('dash_only') || lower.includes('fb_dash_only')) {
      return {
        code: 'fb_dash_only',
        retryable: false,
        needsReload: false,
        message: isEn
          ? 'This video only exposes a split DASH stream (no single progressive MP4 available).'
          : 'Video ini hanya menyediakan stream DASH terpisah (belum ada MP4 progresif tunggal).',
      };
    }
    if (lower.includes('fb_duplicate_cooldown') || lower.includes('duplicate_cooldown')) {
      return {
        code: 'fb_duplicate_cooldown',
        retryable: true,
        needsReload: false,
        message: isEn
          ? 'This exact Story was just stashed — wait 10 seconds or move to the next slide/person.'
          : 'Story yang sama baru saja di-Stash — tunggu 10 detik atau pastikan sudah berpindah slide/orang.',
      };
    }
    if (lower.includes('fb_slide_not_synced') || lower.includes('slide_not_synced')) {
      return {
        code: 'fb_slide_not_synced',
        retryable: true,
        needsReload: false,
        message: isEn
          ? 'The newly opened Story slide is still syncing — wait 1 second and click Stash again.'
          : 'Slide Story terbaru belum selesai sinkron — tunggu 1 detik lalu klik Stash lagi.',
      };
    }
    if (lower.includes('not_found') || lower.includes('fb_not_indexed')) {
      return {
        code: 'fb_not_indexed',
        retryable: true,
        needsReload: true,
        message: isEn
          ? 'Media URL not captured yet — let it play briefly or refresh this tab, then click Stash.'
          : 'URL media belum tertangkap — putar sebentar atau muat ulang halaman lalu klik Stash lagi.',
      };
    }
  }

  if (/\b(403|410|forbidden|expired|url signature)\b/i.test(lower)) {
    return {
      code: 'cdn_expired',
      retryable: false,
      needsReload: true,
      message: isEn
        ? 'Media link expired or rejected by CDN (HTTP 403/410) — refresh this page and try again.'
        : 'Tautan media kedaluwarsa atau ditolak CDN (HTTP 403/410) — muat ulang halaman lalu coba lagi.',
    };
  }

  if (/\b(429|too many requests|rate.?limit)\b/i.test(lower)) {
    return {
      code: 'rate_limited',
      retryable: true,
      needsReload: false,
      message: isEn
        ? 'Temporarily rate-limited (HTTP 429) — wait a few seconds before trying Stash again.'
        : 'Sementara dibatasi server (HTTP 429) — tunggu beberapa detik lalu coba Stash lagi.',
    };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('err_network') ||
    lower.includes('offline')
  ) {
    return {
      code: 'network_error',
      retryable: true,
      needsReload: false,
      message: isEn
        ? 'Network connection interrupted — check your internet and click Stash again.'
        : 'Koneksi internet terganggu — periksa jaringan Anda lalu klik Stash lagi.',
    };
  }

  if (
    lower.includes('permission') ||
    lower.includes('notallowederror') ||
    lower.includes('denied')
  ) {
    return {
      code: 'permission_denied',
      retryable: false,
      needsReload: false,
      message: isEn
        ? 'Site or folder permission was denied — check Rusty Squirrel Settings.'
        : 'Izin situs atau folder ditolak — periksa halaman Pengaturan Rusty Squirrel.',
    };
  }

  if (
    lower.includes('download_failed') ||
    lower.includes('interrupted') ||
    lower.includes('disk') ||
    lower.includes('quota') ||
    lower.includes('write error') ||
    lower.includes('invalid media data')
  ) {
    return {
      code: 'disk_or_download_error',
      retryable: true,
      needsReload: false,
      message: isEn
        ? 'Could not write file to disk — check browser download permissions or free disk space.'
        : 'Gagal menyimpan file ke disk — periksa izin unduhan browser atau ruang penyimpanan.',
    };
  }

  const snippet = raw.replace(/\s+/g, ' ').trim().slice(0, 80);
  return {
    code: 'unknown',
    retryable: true,
    needsReload: false,
    message: isEn
      ? `Stash failed${snippet ? ` (${snippet})` : ''}. Try again or check Diagnostic Log in Settings.`
      : `Gagal melakukan Stash${snippet ? ` (${snippet})` : ''}. Coba lagi atau cek Log Diagnostik di Pengaturan.`,
  };
}

// ============================================================================
// Threads (`threads.com` / `threads.net`) Pure Parsers & Extractors
// ============================================================================

export interface ThreadsPostTarget {
  username: string;
  code: string;
}

export interface ThreadsMediaItem {
  id: string;
  format: 'photo' | 'video';
  url: string;
  width: number;
  height: number;
  ext: string;
}

export interface ThreadsExtractedPost {
  code: string;
  pk: string;
  username: string;
  takenAt: string;
  media: ThreadsMediaItem[];
}

/**
 * Parses a Threads post URL across both threads.com and threads.net:
 * - https://www.threads.com/@alice/post/DH3kLm9pQ2x
 * - https://www.threads.net/@alice/post/DH3kLm9pQ2x/media
 * - https://www.threads.net/t/DH3kLm9pQ2x
 */
export function parseThreadsPostUrl(rawUrl: string | null | undefined): ThreadsPostTarget | null {
  try {
    const parsed = new URL(String(rawUrl || ''), 'https://www.threads.com');
    const host = parsed.hostname.toLowerCase();
    if (
      host !== 'threads.com' &&
      !host.endsWith('.threads.com') &&
      host !== 'threads.net' &&
      !host.endsWith('.threads.net')
    ) {
      return null;
    }
    const path = parsed.pathname;
    const userPostMatch = path.match(/^\/@([^/?#]+)\/post\/([A-Za-z0-9_-]{4,64})(?:\/|$)/);
    if (userPostMatch) {
      return {
        username: sanitizePathSegment(userPostMatch[1]) || 'threads_user',
        code: userPostMatch[2],
      };
    }
    const shortMatch = path.match(/^\/t\/([A-Za-z0-9_-]{4,64})(?:\/|$)/);
    if (shortMatch) {
      return {
        username: '',
        code: shortMatch[1],
      };
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeHttpMediaUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\\u0026/gi, '&').replace(/\\\//g, '/');
  if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://')) return '';
  return trimmed;
}

function pickBestMetaVideo(versions: unknown): { url: string; width: number; height: number } | null {
  if (!Array.isArray(versions) || versions.length === 0) return null;
  let best: { url: string; width: number; height: number; score: number } | null = null;
  for (const v of versions) {
    if (!v || typeof v !== 'object') continue;
    const rec = v as Record<string, unknown>;
    const url = normalizeHttpMediaUrl(rec.url);
    if (!url || url.startsWith('blob:')) continue;
    const width = Number(rec.width) || 0;
    const height = Number(rec.height) || 0;
    const score = width * height + (url.includes('.mp4') ? 500 : 0);
    if (!best || score > best.score) {
      best = { url, width, height, score };
    }
  }
  return best ? { url: best.url, width: best.width, height: best.height } : null;
}

function pickBestMetaImage(imgObj: unknown): { url: string; width: number; height: number } | null {
  if (!imgObj || typeof imgObj !== 'object') return null;
  const candidates = (imgObj as Record<string, unknown>).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  let best: { url: string; width: number; height: number; score: number } | null = null;
  for (const c of candidates) {
    if (!c || typeof c !== 'object') continue;
    const rec = c as Record<string, unknown>;
    const url = normalizeHttpMediaUrl(rec.url);
    if (!url || url.startsWith('blob:')) continue;
    const width = Number(rec.width) || 0;
    const height = Number(rec.height) || 0;
    const score = width * height;
    if (!best || score > best.score) {
      best = { url, width, height, score };
    }
  }
  return best ? { url: best.url, width: best.width, height: best.height } : null;
}

function inferExtFromUrl(url: string, format: 'photo' | 'video'): string {
  try {
    const parsed = new URL(url);
    const fmtParam = parsed.searchParams.get('format');
    if (fmtParam && /^[a-z0-9]{2,5}$/i.test(fmtParam)) {
      const low = fmtParam.toLowerCase();
      return low === 'jpeg' ? 'jpg' : low;
    }
    const extMatch = parsed.pathname.match(/\.([a-z0-9]{2,5})(?:$|:)/i);
    if (extMatch) {
      const low = extMatch[1].toLowerCase();
      if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'webm', 'mov'].includes(low)) {
        return low === 'jpeg' ? 'jpg' : low;
      }
    }
  } catch {
    // Fallback below
  }
  return format === 'video' ? 'mp4' : 'jpg';
}

function extractSingleThreadsMediaNode(
  node: Record<string, unknown>,
  fallbackId: string
): ThreadsMediaItem | null {
  const bestVid = pickBestMetaVideo(node.video_versions);
  if (bestVid) {
    return {
      id: String(node.pk || node.id || fallbackId),
      format: 'video',
      url: bestVid.url,
      width: bestVid.width || Number(node.original_width) || 0,
      height: bestVid.height || Number(node.original_height) || 0,
      ext: 'mp4',
    };
  }
  const bestImg = pickBestMetaImage(node.image_versions2);
  if (bestImg) {
    return {
      id: String(node.pk || node.id || fallbackId),
      format: 'photo',
      url: bestImg.url,
      width: bestImg.width || Number(node.original_width) || 0,
      height: bestImg.height || Number(node.original_height) || 0,
      ext: inferExtFromUrl(bestImg.url, 'photo'),
    };
  }
  return null;
}

function parseMaybeRelayNdjson(payload: unknown): unknown[] {
  if (payload == null) return [];
  if (typeof payload !== 'string') return [payload];
  const cleaned = payload.trim().replace(/^for\s*\(\s*;\s*;\s*\)\s*;\s*/, '');
  if (!cleaned) return [];
  try {
    return [JSON.parse(cleaned)];
  } catch {
    const out: unknown[] = [];
    for (const line of cleaned.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) continue;
      try {
        out.push(JSON.parse(trimmed));
      } catch {
        // Skip malformed chunk
      }
    }
    return out;
  }
}

/**
 * Mirrors th_hook.js::extractThreadsPostsFromPayload.
 * Passively extracts Threads posts (single photo, single video, and mixed carousels)
 * from GraphQL JSON, Relay NDJSON chunks, or SSR script payloads.
 */
export function extractThreadsPostsFromPayload(payload: unknown): ThreadsExtractedPost[] {
  const roots = parseMaybeRelayNdjson(payload);
  const byCode = new Map<string, ThreadsExtractedPost>();
  const seen = new WeakSet<object>();

  const walk = (node: unknown, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 28) return;
    if (seen.has(node as object)) return;
    seen.add(node as object);

    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }

    const rec = node as Record<string, unknown>;
    const rawCode = typeof rec.code === 'string' ? rec.code.trim() : '';
    const hasMediaField =
      Array.isArray(rec.carousel_media) ||
      Array.isArray(rec.video_versions) ||
      Boolean(rec.image_versions2 && typeof rec.image_versions2 === 'object');

    if (rawCode && /^[A-Za-z0-9_-]{4,64}$/.test(rawCode) && hasMediaField) {
      const media: ThreadsMediaItem[] = [];
      const carousel = Array.isArray(rec.carousel_media) ? rec.carousel_media : [];
      if (carousel.length > 0) {
        carousel.forEach((slide, idx) => {
          if (!slide || typeof slide !== 'object') return;
          const item = extractSingleThreadsMediaNode(
            slide as Record<string, unknown>,
            `${rawCode}_${idx + 1}`
          );
          if (item) media.push(item);
        });
      } else {
        const single = extractSingleThreadsMediaNode(rec, rawCode);
        if (single) media.push(single);
      }

      if (media.length > 0) {
        const userObj = (rec.user && typeof rec.user === 'object'
          ? rec.user
          : {}) as Record<string, unknown>;
        const username = sanitizePathSegment(String(userObj.username || '')) || 'threads_user';
        const pk = String(rec.pk || rec.id || '').split('_')[0] || rawCode;
        const ts = Number(rec.taken_at);
        const takenAt =
          Number.isFinite(ts) && ts > 1_000_000_000
            ? new Date(ts * 1000).toISOString().slice(0, 10)
            : '';

        const existing = byCode.get(rawCode);
        if (!existing || media.length > existing.media.length) {
          byCode.set(rawCode, { code: rawCode, pk, username, takenAt, media });
        }
      }
    }

    for (const value of Object.values(rec)) {
      if (value && typeof value === 'object') {
        walk(value, depth + 1);
      }
    }
  };

  for (const root of roots) walk(root, 0);
  return Array.from(byCode.values());
}

// ============================================================================
// Twitter / X (`x.com` / `twitter.com`) Pure Parsers & Extractors
// ============================================================================

export interface TwitterStatusTarget {
  username: string;
  tweetId: string;
}

export interface TwitterMediaItem {
  id: string;
  format: 'photo' | 'video';
  mediaType: 'photo' | 'video' | 'animated_gif';
  url: string;
  width: number;
  height: number;
  ext: string;
  bitrate?: number;
}

export interface TwitterExtractedTweet {
  tweetId: string;
  username: string;
  takenAt: string;
  media: TwitterMediaItem[];
}

/**
 * Parses a Twitter / X status URL across x.com, twitter.com, and mobile subdomains:
 * - https://x.com/alice/status/1889123456789012345
 * - https://twitter.com/alice/status/1889123456789012345/photo/1
 * - https://x.com/i/web/status/1889123456789012345
 */
export function parseTwitterStatusUrl(rawUrl: string | null | undefined): TwitterStatusTarget | null {
  try {
    const parsed = new URL(String(rawUrl || ''), 'https://x.com');
    const host = parsed.hostname.toLowerCase();
    if (
      host !== 'x.com' &&
      !host.endsWith('.x.com') &&
      host !== 'twitter.com' &&
      !host.endsWith('.twitter.com')
    ) {
      return null;
    }
    const iWebMatch = parsed.pathname.match(/^\/i\/(?:web\/)?status\/(\d{6,24})(?:\/|$)/);
    if (iWebMatch) {
      return { username: '', tweetId: iWebMatch[1] };
    }
    const userMatch = parsed.pathname.match(/^\/([A-Za-z0-9_]{1,32})\/status\/(\d{6,24})(?:\/|$)/);
    if (userMatch) {
      return {
        username: sanitizePathSegment(userMatch[1]) || 'x_user',
        tweetId: userMatch[2],
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Upgrades any pbs.twimg.com/media URL to original uncompressed resolution (`name=orig`),
 * preserving its native image format (`jpg`, `png`, `webp`).
 */
export function upgradeTwitterImageUrlToOrig(rawUrl: string | null | undefined): string {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  try {
    const parsed = new URL(str);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'pbs.twimg.com' || !parsed.pathname.includes('/media/')) {
      return str;
    }
    // Strip legacy `:small` / `:large` / `:orig` suffix from pathname if present
    let pathname = parsed.pathname.replace(/:[a-z0-9_]+$/i, '');
    const extMatch = pathname.match(/\.([a-z0-9]{2,5})$/i);
    let format = parsed.searchParams.get('format') || '';
    if (extMatch) {
      if (!format) format = extMatch[1].toLowerCase();
      pathname = pathname.slice(0, -extMatch[0].length);
    }
    if (!format) format = 'jpg';
    if (format === 'jpeg') format = 'jpg';
    parsed.pathname = pathname;
    parsed.searchParams.set('format', format);
    parsed.searchParams.set('name', 'orig');
    return parsed.toString();
  } catch {
    return str;
  }
}

/**
 * Picks the highest-bitrate progressive MP4 variant from Twitter's `video_info.variants`.
 * Ignores HLS playlists (`application/x-mpegURL`) so downloads are direct playable MP4s.
 */
export function pickBestTwitterVideoVariant(
  variants: unknown
): { url: string; bitrate: number } | null {
  if (!Array.isArray(variants) || variants.length === 0) return null;
  let best: { url: string; bitrate: number } | null = null;
  for (const v of variants) {
    if (!v || typeof v !== 'object') continue;
    const rec = v as Record<string, unknown>;
    const contentType = String(rec.content_type || '').toLowerCase();
    const url = normalizeHttpMediaUrl(rec.url);
    if (!url || contentType !== 'video/mp4') continue;
    const bitrate = Number(rec.bitrate) || 0;
    if (!best || bitrate > best.bitrate) {
      best = { url, bitrate };
    }
  }
  return best;
}

function parseTwitterCreatedAtDate(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toISOString().slice(0, 10);
}

/**
 * Mirrors x_hook.js::extractTwitterTweetsFromPayload.
 * Extracts tweets with photos, videos, or animated GIFs from X GraphQL/API payloads.
 * Strictly indexes each tweet (and any nested quoted tweet) under its OWN `tweetId` so
 * quote-tweet media NEVER bleeds into the outer tweet.
 */
export function extractTwitterTweetsFromPayload(payload: unknown): TwitterExtractedTweet[] {
  const roots = parseMaybeRelayNdjson(payload);
  const byId = new Map<string, TwitterExtractedTweet>();
  const seen = new WeakSet<object>();

  const extractUsernameFromTweetNode = (node: Record<string, unknown>): string => {
    const core = node.core as Record<string, unknown> | undefined;
    const userResults = core?.user_results as Record<string, unknown> | undefined;
    const userResult = userResults?.result as Record<string, unknown> | undefined;
    const fromCore = (userResult?.core as Record<string, unknown> | undefined)?.screen_name;
    const fromLegacy = (userResult?.legacy as Record<string, unknown> | undefined)?.screen_name;
    const direct = (node.user as Record<string, unknown> | undefined)?.screen_name;
    const raw = String(fromCore || fromLegacy || direct || '').trim();
    return sanitizePathSegment(raw) || '';
  };

  const parseMediaArray = (rawList: unknown[], tweetId: string): TwitterMediaItem[] => {
    const media: TwitterMediaItem[] = [];
    const seenUrls = new Set<string>();
    rawList.forEach((m, idx) => {
      if (!m || typeof m !== 'object') return;
      const mRec = m as Record<string, unknown>;
      const mType = String(mRec.type || 'photo').toLowerCase();
      const origInfo = (mRec.original_info && typeof mRec.original_info === 'object'
        ? mRec.original_info
        : {}) as Record<string, unknown>;
      const width = Number(origInfo.width || mRec.width) || 0;
      const height = Number(origInfo.height || mRec.height) || 0;
      const mediaId = String(mRec.id_str || mRec.id || `${tweetId}_${idx + 1}`);

      if (mType === 'video' || mType === 'animated_gif') {
        const videoInfo = mRec.video_info as Record<string, unknown> | undefined;
        const best = pickBestTwitterVideoVariant(videoInfo?.variants);
        if (best && !seenUrls.has(best.url)) {
          seenUrls.add(best.url);
          media.push({
            id: mediaId,
            format: 'video',
            mediaType: mType === 'animated_gif' ? 'animated_gif' : 'video',
            url: best.url,
            width,
            height,
            ext: 'mp4',
            bitrate: best.bitrate,
          });
        }
      } else {
        const rawUrl = normalizeHttpMediaUrl(mRec.media_url_https || mRec.media_url);
        if (rawUrl) {
          const origUrl = upgradeTwitterImageUrlToOrig(rawUrl);
          if (origUrl && !seenUrls.has(origUrl)) {
            seenUrls.add(origUrl);
            media.push({
              id: mediaId,
              format: 'photo',
              mediaType: 'photo',
              url: origUrl,
              width,
              height,
              ext: inferExtFromUrl(origUrl, 'photo'),
            });
          }
        }
      }
    });
    return media;
  };

  const extractUnifiedCardMedia = (rec: Record<string, unknown>, tweetId: string): TwitterMediaItem[] => {
    const card = rec.card as Record<string, unknown> | undefined;
    const cardLegacy = (card?.legacy && typeof card.legacy === 'object'
      ? card.legacy
      : card) as Record<string, unknown> | undefined;
    const bindings = cardLegacy?.binding_values;
    if (!Array.isArray(bindings)) return [];
    for (const b of bindings) {
      if (!b || typeof b !== 'object') continue;
      const bRec = b as Record<string, unknown>;
      if (bRec.key !== 'unified_card') continue;
      const valObj = bRec.value as Record<string, unknown> | undefined;
      const rawJson = typeof valObj?.string_value === 'string' ? valObj.string_value : '';
      if (!rawJson) continue;
      try {
        const parsed = JSON.parse(rawJson) as Record<string, unknown>;
        const entities = parsed?.media_entities;
        if (entities && typeof entities === 'object') {
          const list = Array.isArray(entities) ? entities : Object.values(entities as Record<string, unknown>);
          const media = parseMediaArray(list, tweetId);
          if (media.length > 0) return media;
        }
      } catch {
        // ignore malformed card JSON
      }
    }
    return [];
  };

  const upsertTweet = (tweetId: string, username: string, takenAt: string, media: TwitterMediaItem[]) => {
    if (!/^\d{6,24}$/.test(tweetId) || media.length === 0) return;
    const existing = byId.get(tweetId);
    if (
      !existing ||
      media.length > existing.media.length ||
      (existing.username === 'x_user' && username !== 'x_user')
    ) {
      byId.set(tweetId, { tweetId, username: username || 'x_user', takenAt, media });
    }
  };

  const walk = (node: unknown, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 30) return;
    if (seen.has(node as object)) return;
    seen.add(node as object);

    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }

    const rec = node as Record<string, unknown>;
    const legacy =
      rec.legacy && typeof rec.legacy === 'object'
        ? (rec.legacy as Record<string, unknown>)
        : null;

    if (legacy) {
      const tweetId = String(legacy.id_str || rec.rest_id || '').trim();
      const extEntities = legacy.extended_entities as Record<string, unknown> | undefined;
      const entities = legacy.entities as Record<string, unknown> | undefined;
      const rawMediaList = Array.isArray(extEntities?.media)
        ? extEntities!.media
        : Array.isArray(entities?.media)
          ? entities!.media
          : [];

      if (/^\d{6,24}$/.test(tweetId)) {
        let media = rawMediaList.length > 0 ? parseMediaArray(rawMediaList, tweetId) : [];
        if (media.length === 0) {
          media = extractUnifiedCardMedia(rec, tweetId);
        }
        if (media.length > 0) {
          upsertTweet(
            tweetId,
            extractUsernameFromTweetNode(rec) || 'x_user',
            parseTwitterCreatedAtDate(legacy.created_at),
            media
          );
        }
      }
    } else if (Array.isArray(rec.mediaDetails) && rec.mediaDetails.length > 0) {
      // X Syndication / Embed API shape ({ id_str, user: { screen_name }, created_at, mediaDetails })
      const tweetId = String(rec.id_str || rec.rest_id || '').trim();
      if (/^\d{6,24}$/.test(tweetId)) {
        const media = parseMediaArray(rec.mediaDetails, tweetId);
        if (media.length > 0) {
          upsertTweet(
            tweetId,
            extractUsernameFromTweetNode(rec) || 'x_user',
            parseTwitterCreatedAtDate(rec.created_at),
            media
          );
        }
      }
    }

    // Continue walking children so retweeted_status_result & quoted_status_result
    // are indexed strictly under their own tweetIds!
    for (const value of Object.values(rec)) {
      if (value && typeof value === 'object') {
        walk(value, depth + 1);
      }
    }
  };

  for (const root of roots) walk(root, 0);
  return Array.from(byId.values());
}

// ============================================================================
// TikTok (`tiktok.com`) Pure Parsers & Extractors (Video, Photo Mode, Stories)
// ============================================================================

export interface TikTokRouteTarget {
  username: string;
  itemId: string;
  isPhoto: boolean;
  isStory: boolean;
}

export interface TikTokMediaItem {
  id: string;
  format: 'photo' | 'video';
  url: string;
  backupUrls?: string[];
  width: number;
  height: number;
  ext: string;
  bitrate?: number;
}

export interface TikTokExtractedItem {
  itemId: string;
  username: string;
  takenAt: string;
  isStory: boolean;
  isPhotoPost: boolean;
  media: TikTokMediaItem[];
}

/**
 * Parses a TikTok post, photo carousel, or story URL across tiktok.com subdomains:
 * - https://www.tiktok.com/@alice/video/7412345678901234567
 * - https://www.tiktok.com/@alice/photo/7412345678901234567
 * - https://www.tiktok.com/@alice/story/7412345678901234567
 * - https://www.tiktok.com/story/7412345678901234567
 * - https://m.tiktok.com/v/7412345678901234567.html
 */
export function parseTikTokUrl(rawUrl: string | null | undefined): TikTokRouteTarget | null {
  try {
    const parsed = new URL(String(rawUrl || ''), 'https://www.tiktok.com');
    const host = parsed.hostname.toLowerCase();
    if (host !== 'tiktok.com' && !host.endsWith('.tiktok.com')) {
      return null;
    }
    const path = parsed.pathname.replace(/\/+$/, '');
    const isStoryQuery =
      parsed.searchParams.get('is_story') === '1' ||
      parsed.searchParams.get('story') === '1';

    const userItemMatch = path.match(/^\/@([^/?#]+)\/(video|photo|story)\/(\d{6,24})(?:\/|$)/i);
    if (userItemMatch) {
      const kind = userItemMatch[2].toLowerCase();
      return {
        username: sanitizePathSegment(decodeURIComponent(userItemMatch[1])) || 'tiktok_user',
        itemId: userItemMatch[3],
        isPhoto: kind === 'photo',
        isStory: kind === 'story' || isStoryQuery,
      };
    }

    const directStoryMatch = path.match(/^\/story\/(\d{6,24})(?:\/|$)/i);
    if (directStoryMatch) {
      return {
        username: '',
        itemId: directStoryMatch[1],
        isPhoto: false,
        isStory: true,
      };
    }

    const mobileMatch = path.match(/^\/v\/(\d{6,24})(?:\.html)?$/i);
    if (mobileMatch) {
      return {
        username: '',
        itemId: mobileMatch[1],
        isPhoto: false,
        isStory: isStoryQuery,
      };
    }

    return null;
  } catch {
    return null;
  }
}

function collectTikTokUrlList(raw: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (val: unknown) => {
    const u = normalizeHttpMediaUrl(val);
    if (!u || u.startsWith('blob:') || seen.has(u)) return;
    seen.add(u);
    out.push(u);
  };
  if (typeof raw === 'string') {
    add(raw);
  } else if (Array.isArray(raw)) {
    for (const entry of raw) add(entry);
  } else if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    const list = rec.UrlList || rec.urlList || rec.url_list;
    if (Array.isArray(list)) {
      for (const entry of list) add(entry);
    }
    if (typeof rec.url === 'string') add(rec.url);
  }
  return out;
}

/**
 * Picks the highest-quality no-watermark progressive MP4 stream from a TikTok `video` object.
 * Prefers `bitrateInfo[].PlayAddr` / `playAddr` (clean no-watermark stream) over `downloadAddr`,
 * and favors H.264/AVC streams for universal desktop playback compatibility.
 */
export function pickBestTikTokVideoUrl(
  videoObj: unknown
): { url: string; backupUrls: string[]; width: number; height: number; bitrate: number } | null {
  if (!videoObj || typeof videoObj !== 'object') return null;
  const v = videoObj as Record<string, unknown>;
  const baseW = Number(v.width) || 0;
  const baseH = Number(v.height) || 0;

  interface VideoCandidate {
    urls: string[];
    width: number;
    height: number;
    bitrate: number;
    score: number;
  }

  const candidates: VideoCandidate[] = [];

  const bitrateList = Array.isArray(v.bitrateInfo)
    ? v.bitrateInfo
    : Array.isArray(v.bit_rate)
      ? v.bit_rate
      : [];
  for (const entry of bitrateList) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const playAddrObj = e.PlayAddr || e.play_addr || e.playAddr;
    const urls = collectTikTokUrlList(playAddrObj);
    if (urls.length === 0) continue;
    const playRec = (playAddrObj && typeof playAddrObj === 'object'
      ? playAddrObj
      : {}) as Record<string, unknown>;
    const width = Number(playRec.Width || playRec.width || baseW) || 0;
    const height = Number(playRec.Height || playRec.height || baseH) || 0;
    const bitrate = Number(e.Bitrate || e.bit_rate || e.bitrate) || 0;
    const codec = String(e.CodecType || e.codec_type || '').toLowerCase();
    const isH264 = codec.includes('h264') || codec.includes('avc') || (!codec.includes('h265') && !codec.includes('hevc') && !codec.includes('bytevc'));
    const isHevc = codec.includes('h265') || codec.includes('hevc') || codec.includes('bytevc1');
    // Prefer H.264 highest resolution + bitrate, while still allowing HEVC if it's the only high-res stream
    const score =
      (isH264 ? 50_000_000 : isHevc ? 10_000_000 : 25_000_000) +
      width * height * 10 +
      bitrate / 100;
    candidates.push({ urls, width, height, bitrate, score });
  }

  const directPlayUrls = [
    ...collectTikTokUrlList(v.playAddr),
    ...collectTikTokUrlList(v.play_addr),
    ...collectTikTokUrlList(v.PlayAddrStruct),
  ];
  if (directPlayUrls.length > 0) {
    candidates.push({
      urls: directPlayUrls,
      width: baseW,
      height: baseH,
      bitrate: Number(v.bitrate) || 0,
      score: 45_000_000 + baseW * baseH * 10,
    });
  }

  // Last-resort fallback only if no playAddr exists at all (downloadAddr may have watermark)
  if (candidates.length === 0) {
    const dlUrls = [
      ...collectTikTokUrlList(v.downloadAddr),
      ...collectTikTokUrlList(v.download_addr),
    ];
    if (dlUrls.length > 0) {
      candidates.push({
        urls: dlUrls,
        width: baseW,
        height: baseH,
        bitrate: Number(v.bitrate) || 0,
        score: 1_000,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);

  const orderedUrls: string[] = [];
  const seenUrls = new Set<string>();
  for (const c of candidates) {
    for (const u of c.urls) {
      if (!seenUrls.has(u)) {
        seenUrls.add(u);
        orderedUrls.push(u);
      }
    }
  }
  if (orderedUrls.length === 0) return null;

  const top = candidates[0];
  return {
    url: orderedUrls[0],
    backupUrls: orderedUrls.slice(1, 5),
    width: top.width || baseW,
    height: top.height || baseH,
    bitrate: top.bitrate,
  };
}

function rankTikTokImageUrl(url: string): number {
  const low = url.toLowerCase();
  if (/\.heic(?:[?#]|$)/.test(low) || /~tplv-[^/]*\.heic/.test(low)) return 10;
  if (/\.avif(?:[?#]|$)/.test(low)) return 20;
  if (/\.(?:jpe?g|png)(?:[?#]|$)/.test(low) || /~tplv-[^/]*\.jpe?g/.test(low)) return 100;
  if (/\.webp(?:[?#]|$)/.test(low)) return 75;
  return 60;
}

/**
 * Extracts ONLY the full-resolution photo slides from a TikTok Photo Mode / Carousel `imagePost`.
 * Intentionally ignores audio/music tracks (photo-only Stash).
 */
export function extractTikTokImagePostSlides(
  imagePostObj: unknown,
  itemId: string
): TikTokMediaItem[] {
  if (!imagePostObj || typeof imagePostObj !== 'object') return [];
  const rec = imagePostObj as Record<string, unknown>;
  const rawImages = Array.isArray(rec.images) ? rec.images : [];
  if (rawImages.length === 0) return [];

  const slides: TikTokMediaItem[] = [];
  rawImages.forEach((imgEntry, idx) => {
    if (!imgEntry || typeof imgEntry !== 'object') return;
    const e = imgEntry as Record<string, unknown>;
    const urls = [
      ...collectTikTokUrlList(e.imageURL),
      ...collectTikTokUrlList(e.displayImage),
      ...collectTikTokUrlList(e.display_image),
      ...collectTikTokUrlList(e.image_url),
    ];
    if (urls.length === 0) return;

    // Deduplicate and rank JPEG/PNG > WebP > HEIC so saved files open natively everywhere
    const unique = Array.from(new Set(urls)).sort(
      (a, b) => rankTikTokImageUrl(b) - rankTikTokImageUrl(a)
    );
    const bestUrl = unique[0];
    const width = Number(e.imageWidth || e.width || 0) || 0;
    const height = Number(e.imageHeight || e.height || 0) || 0;
    slides.push({
      id: `${itemId}_photo_${idx + 1}`,
      format: 'photo',
      url: bestUrl,
      backupUrls: unique.slice(1, 4),
      width,
      height,
      ext: inferExtFromUrl(bestUrl, 'photo'),
    });
  });

  return slides;
}

/**
 * Mirrors tt_hook.js::extractTikTokItemsFromPayload.
 * Passively extracts TikTok Videos (no-watermark playAddr), Photo Mode carousels (photos only, no audio),
 * and TikTok Web Stories from hydration JSON (`__UNIVERSAL_DATA_FOR_REHYDRATION__`, `SIGI_STATE`)
 * and feed/detail/story API payloads.
 */
export function extractTikTokItemsFromPayload(payload: unknown): TikTokExtractedItem[] {
  const roots = parseMaybeRelayNdjson(payload);
  const byId = new Map<string, TikTokExtractedItem>();
  const seen = new WeakSet<object>();

  const extractAuthorUsername = (node: Record<string, unknown>): string => {
    if (typeof node.author === 'string' && node.author.trim()) {
      return sanitizePathSegment(node.author.trim()) || 'tiktok_user';
    }
    const authorObj = (node.author && typeof node.author === 'object'
      ? node.author
      : null) as Record<string, unknown> | null;
    const raw = String(
      authorObj?.uniqueId ||
        authorObj?.unique_id ||
        node.authorUniqueId ||
        authorObj?.nickname ||
        ''
    ).trim();
    return sanitizePathSegment(raw) || 'tiktok_user';
  };

  const looksLikeStoryNode = (node: Record<string, unknown>, inheritedStory: boolean): boolean => {
    if (inheritedStory) return true;
    if (node.isStory === true || node.is_story === true) return true;
    if (node.storyInfo || node.story_info || node.storyModel || node.isStoryItem === true) return true;
    const awemeType = Number(node.aweme_type ?? node.awemeType);
    if (awemeType === 40 || awemeType === 41) return true;
    return false;
  };

  const walk = (node: unknown, depth: number, inStoryCtx: boolean) => {
    if (!node || typeof node !== 'object' || depth > 28) return;
    if (seen.has(node as object)) return;
    seen.add(node as object);

    if (Array.isArray(node)) {
      for (const el of node) walk(el, depth + 1, inStoryCtx);
      return;
    }

    const rec = node as Record<string, unknown>;
    const rawId = String(rec.id || rec.aweme_id || rec.itemId || '').trim();
    const hasImagePost = Boolean(
      (rec.imagePost && typeof rec.imagePost === 'object') ||
        (rec.image_post_info && typeof rec.image_post_info === 'object')
    );
    const hasVideo = Boolean(rec.video && typeof rec.video === 'object');

    if (/^\d{10,24}$/.test(rawId) && (hasImagePost || hasVideo)) {
      const isStory = looksLikeStoryNode(rec, inStoryCtx);
      const imagePostObj = rec.imagePost || rec.image_post_info;
      const photoSlides = hasImagePost ? extractTikTokImagePostSlides(imagePostObj, rawId) : [];

      let media: TikTokMediaItem[] = [];
      let isPhotoPost = false;

      if (photoSlides.length > 0) {
        // Photo Mode: strictly photos only, never attach music/audio tracks
        media = photoSlides;
        isPhotoPost = true;
      } else if (hasVideo) {
        const bestVid = pickBestTikTokVideoUrl(rec.video);
        if (bestVid) {
          media = [
            {
              id: rawId,
              format: 'video',
              url: bestVid.url,
              backupUrls: bestVid.backupUrls,
              width: bestVid.width,
              height: bestVid.height,
              ext: 'mp4',
              bitrate: bestVid.bitrate,
            },
          ];
        }
      }

      if (media.length > 0) {
        const username = extractAuthorUsername(rec);
        const ts = Number(rec.createTime || rec.create_time || 0);
        const takenAt =
          Number.isFinite(ts) && ts > 1_000_000_000
            ? new Date(ts * 1000).toISOString().slice(0, 10)
            : '';

        const existing = byId.get(rawId);
        const shouldReplace =
          !existing ||
          media.length > existing.media.length ||
          (existing.username === 'tiktok_user' && username !== 'tiktok_user') ||
          (!existing.isStory && isStory) ||
          ((media[0]?.bitrate || 0) > (existing.media[0]?.bitrate || 0) && !isPhotoPost);

        if (shouldReplace) {
          byId.set(rawId, {
            itemId: rawId,
            username: username !== 'tiktok_user' ? username : existing?.username || 'tiktok_user',
            takenAt: takenAt || existing?.takenAt || '',
            isStory: Boolean(isStory || existing?.isStory),
            isPhotoPost,
            media,
          });
        }
      }
    }

    for (const [k, value] of Object.entries(rec)) {
      if (!value || typeof value !== 'object') continue;
      const childInStory =
        inStoryCtx || /^(?:stories|storyList|storyItems|storyFeed|userStories|storyStruct)$/i.test(k);
      walk(value, depth + 1, childInStory);
    }
  };

  for (const root of roots) walk(root, 0, false);
  return Array.from(byId.values());
}




