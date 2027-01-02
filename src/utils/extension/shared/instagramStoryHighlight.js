/**
 * Single-source, browser-safe & minification-safe Instagram Story/Highlight engine.
 * Executed directly by TypeScript (`rustEngine.ts` + tests) AND serialized into
 * generated `content.js` and `ig_hook.js` via `createInstagramStoryHighlightEngine.toString()`.
 *
 * IMPORTANT: Keep all logic inside `createInstagramStoryHighlightEngine` completely
 * self-contained (zero external references) so `factory.toString()` works cleanly
 * across native Node v22, tsx, Vite dev, and minified Vite production builds.
 */
export function createInstagramStoryHighlightEngine() {
  function extractHighlightIdFromUrl(url) {
    const match = String(url || '').match(/\/stories\/highlights\/(\d+)/);
    return match && match[1] ? match[1] : null;
  }

  function extractStoryMediaIdFromUrl(url) {
    const match = String(url || '').match(/\/stories\/(?!highlights\/)[^/?#]+\/(\d+)/);
    return match && match[1] ? match[1] : null;
  }

  function extractStoryTargetFromUrl(url) {
    const match = String(url || '').match(/\/stories\/(?!highlights\/)([^/?#]+)(?:\/(\d+))?/);
    if (!match || !match[1]) return null;
    return {
      username: match[1],
      mediaId: match[2] || null,
    };
  }

  function parseInstagramStoryOrHighlightUrl(href) {
    const raw = String(href || '');
    const hlMatch = raw.match(/\/stories\/highlights\/(\d+)(?:\/(\d+))?/);
    if (hlMatch && hlMatch[1]) {
      return {
        kind: 'highlight',
        highlightId: hlMatch[1],
        mediaId: hlMatch[2] || null,
      };
    }
    const storyMatch = raw.match(/\/stories\/(?!highlights\/)([^/?#]+)(?:\/(\d+))?/);
    if (storyMatch && storyMatch[1]) {
      return {
        kind: 'story',
        username: storyMatch[1],
        mediaId: storyMatch[2] || null,
      };
    }
    return null;
  }

  function parseInstagramMaybeNdjson(rawText) {
    const cleaned = String(rawText || '').trim().replace(/^for\s*\(\s*;\s*;\s*\)\s*;\s*/, '');
    if (!cleaned) return [];
    try {
      return [JSON.parse(cleaned)];
    } catch {
      // Fall through to line-by-line NDJSON parsing
    }
    const out = [];
    const lines = cleaned.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) continue;
      try {
        out.push(JSON.parse(trimmed));
      } catch {
        // Ignore partial or non-JSON lines
      }
    }
    return out;
  }

  function resolveActiveSlideIndexFromRatios(ratios) {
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

  function extractCdnFilenameToken(url) {
    if (!url) return '';
    try {
      const cleanPath = new URL(String(url)).pathname;
      const parts = cleanPath.split('/').filter(Boolean);
      const seg = parts.length > 0 ? parts[parts.length - 1] : '';
      return seg.toLowerCase();
    } catch {
      return '';
    }
  }

  function extractInstagramHighlightReelItems(payload, highlightId, fallbackUsername = 'instagram_user') {
    if (!payload || typeof payload !== 'object') return [];
    const dataObj = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    const targetId = String(highlightId || '').trim();
    const reelKey = `highlight:${targetId}`;

    const matchesHighlightId = (rawId) => {
      const s = String(rawId || '').trim();
      if (!s) return false;
      const clean = s.replace(/^highlight:/i, '').split('_')[0].trim();
      return s === reelKey || s === targetId || clean === targetId;
    };

    const pickMatchingReelFromList = (list) => {
      const objs = list.filter((r) => Boolean(r && typeof r === 'object'));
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

    let reel = null;
    const reelsMap = dataObj.reels;
    if (reelsMap && typeof reelsMap === 'object') {
      const entries = Object.entries(reelsMap).filter((e) => Boolean(e[1] && typeof e[1] === 'object'));
      const matchedEntry = entries.find(
        (e) => matchesHighlightId(e[0]) || matchesHighlightId(e[1].id)
      );
      reel =
        reelsMap[reelKey] ||
        reelsMap[targetId] ||
        (matchedEntry ? matchedEntry[1] : null) ||
        (entries.length === 1 && (!entries[0][1].id || matchesHighlightId(entries[0][1].id))
          ? entries[0][1]
          : null);
    }
    if (!reel && Array.isArray(dataObj.reels_media) && dataObj.reels_media.length > 0) {
      reel = pickMatchingReelFromList(dataObj.reels_media);
    }
    if (
      !reel &&
      dataObj.xdt_api__v1__feed__reels_media &&
      Array.isArray(dataObj.xdt_api__v1__feed__reels_media.reels_media)
    ) {
      reel = pickMatchingReelFromList(dataObj.xdt_api__v1__feed__reels_media.reels_media);
    }
    if (
      !reel &&
      dataObj.xdt_api__v1__feed__reels_media__connection &&
      Array.isArray(dataObj.xdt_api__v1__feed__reels_media__connection.edges)
    ) {
      const nodes = dataObj.xdt_api__v1__feed__reels_media__connection.edges
        .map((e) => (e ? e.node : null))
        .filter(Boolean);
      reel = pickMatchingReelFromList(nodes);
    }
    if (!reel) return [];

    const title = String(reel.title || '').trim() || `Highlight_${targetId}`;
    const reelUser = reel.user || reel.owner;
    const defaultUser = String((reelUser && reelUser.username) || fallbackUsername || 'instagram_user');
    const rawItems = Array.isArray(reel.items) ? reel.items : [];

    const results = [];
    for (let idx = 0; idx < rawItems.length; idx++) {
      const entry = rawItems[idx];
      if (!entry || typeof entry !== 'object') continue;
      const pkRaw = String(entry.pk_id || entry.pk || entry.id || `${targetId}_${idx + 1}`).split('_')[0];
      const shortcode = String(entry.code || entry.shortcode || pkRaw);
      const entryUser = entry.user || entry.owner;
      const username = String((entryUser && entryUser.username) || defaultUser || 'instagram_user');
      const ts = Number(entry.taken_at || entry.taken_at_timestamp || 0);
      const takenAt = ts > 1000000000 ? new Date(ts * 1000).toISOString().slice(0, 10) : '';

      const videoVersions = Array.isArray(entry.video_versions) ? entry.video_versions : [];
      const videoResources = Array.isArray(entry.video_resources) ? entry.video_resources : [];

      const bestRestVid = [...videoVersions]
        .filter((v) => typeof (v && v.url) === 'string' && String(v.url).startsWith('https://'))
        .sort(
          (a, b) =>
            (Number(b.width) || 0) * (Number(b.height) || 0) -
            (Number(a.width) || 0) * (Number(a.height) || 0)
        )[0];
      const bestGqlVid = [...videoResources]
        .filter((v) => typeof (v && v.src) === 'string' && String(v.src).startsWith('https://'))
        .sort(
          (a, b) =>
            (Number(b.config_width) || 0) * (Number(b.config_height) || 0) -
            (Number(a.config_width) || 0) * (Number(a.config_height) || 0)
        )[0];
      const directVidUrl =
        typeof entry.video_url === 'string' && entry.video_url.startsWith('https://')
          ? entry.video_url
          : '';

      const imgCandidates = Array.isArray(entry.image_versions2 && entry.image_versions2.candidates)
        ? entry.image_versions2.candidates
        : [];
      const displayResources = Array.isArray(entry.display_resources) ? entry.display_resources : [];

      const bestRestImg = [...imgCandidates]
        .filter((c) => typeof (c && c.url) === 'string' && String(c.url).startsWith('https://'))
        .sort(
          (a, b) =>
            (Number(b.width) || 0) * (Number(b.height) || 0) -
            (Number(a.width) || 0) * (Number(a.height) || 0)
        )[0];
      const bestGqlImg = [...displayResources]
        .filter((c) => typeof (c && c.src) === 'string' && String(c.src).startsWith('https://'))
        .sort(
          (a, b) =>
            (Number(b.config_width) || 0) * (Number(b.config_height) || 0) -
            (Number(a.config_width) || 0) * (Number(a.config_height) || 0)
        )[0];
      const displayUrl =
        typeof entry.display_url === 'string' && entry.display_url.startsWith('https://')
          ? entry.display_url
          : '';

      const photoUrl = String((bestRestImg && bestRestImg.url) || (bestGqlImg && bestGqlImg.src) || displayUrl || '');
      const photoW = Number(
        (bestRestImg && bestRestImg.width) ||
          (bestGqlImg && bestGqlImg.config_width) ||
          entry.original_width ||
          0
      );
      const photoH = Number(
        (bestRestImg && bestRestImg.height) ||
          (bestGqlImg && bestGqlImg.config_height) ||
          entry.original_height ||
          0
      );

      const isVideo = Boolean(
        bestRestVid || bestGqlVid || directVidUrl || entry.media_type === 2 || entry.is_video === true
      );
      const videoUrl = String((bestRestVid && bestRestVid.url) || (bestGqlVid && bestGqlVid.src) || directVidUrl || '');
      const videoW = Number(
        (bestRestVid && bestRestVid.width) ||
          (bestGqlVid && bestGqlVid.config_width) ||
          photoW ||
          0
      );
      const videoH = Number(
        (bestRestVid && bestRestVid.height) ||
          (bestGqlVid && bestGqlVid.config_height) ||
          photoH ||
          0
      );

      const finalUrl = isVideo && videoUrl ? videoUrl : photoUrl;
      if (!finalUrl) continue;

      results.push({
        id: `${pkRaw}_hl_${idx}`,
        pk: pkRaw,
        parentMediaId: pkRaw,
        fullMediaId: String(entry.id || pkRaw || ''),
        shortcode,
        slideIndex: idx,
        username,
        category: 'highlight',
        highlightName: title,
        format: isVideo && videoUrl ? 'video' : 'photo',
        isVideoPosterOnly: Boolean(isVideo && !videoUrl),
        url: finalUrl,
        thumbnailUrl: photoUrl || finalUrl,
        width: isVideo && videoUrl ? videoW : photoW,
        height: isVideo && videoUrl ? videoH : photoH,
        takenAt,
      });
    }

    return results;
  }

  function normalizeStoryReelUserId(reel) {
    const userObj = reel.user || reel.owner;
    const rawId = String((userObj && (userObj.pk || userObj.id)) || reel.id || '').trim();
    if (!rawId || rawId.startsWith('highlight:')) return '';
    return rawId.split('_')[0];
  }

  function normalizeStoryReelUsername(reel) {
    const userObj = reel.user || reel.owner;
    const direct = String((userObj && userObj.username) || '').trim();
    if (direct) return direct;
    const items = Array.isArray(reel.items) ? reel.items : [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const u = it && (it.user || it.owner);
      const uname = String((u && u.username) || '').trim();
      if (uname) return uname;
    }
    return '';
  }

  function collectCandidateStoryReels(payload) {
    const found = [];
    if (!payload || typeof payload !== 'object') return found;
    const stack = [payload];
    let visited = 0;
    const seen = new Set();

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

      if (Array.isArray(cur.items) && cur.items.length > 0 && !String(cur.id || '').startsWith('highlight:')) {
        const firstItem = cur.items[0];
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
          found.push(cur);
        }
      }

      const vals = Object.values(cur);
      for (let i = 0; i < vals.length; i++) {
        if (vals[i] && typeof vals[i] === 'object') stack.push(vals[i]);
      }
    }
    return found;
  }

  function extractInstagramStoryReelItems(payload, target = {}) {
    const safeTarget = target || {};
    const targetUser = String(safeTarget.username || '').trim().toLowerCase();
    const targetUid = String(safeTarget.userId || '').trim();
    const targetMediaId = String(safeTarget.mediaId || '').trim();

    const reels = collectCandidateStoryReels(payload);
    if (reels.length === 0) return [];

    const matchesTarget = (reel) => {
      if (!targetUser && !targetUid && !targetMediaId) return true;
      const rUser = normalizeStoryReelUsername(reel).toLowerCase();
      const rUid = normalizeStoryReelUserId(reel);
      if (targetUser && rUser && rUser === targetUser) return true;
      if (targetUid && rUid && rUid === targetUid) return true;
      if (targetMediaId && Array.isArray(reel.items)) {
        const hasMedia = reel.items.some((it) => {
          const pk = String((it && (it.pk_id || it.id || it.pk)) || '').split('_')[0];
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

    const reelUser = normalizeStoryReelUsername(selectedReel) || safeTarget.username || 'instagram_user';
    const reelUid = normalizeStoryReelUserId(selectedReel) || targetUid || undefined;
    const rawItems = selectedReel.items;

    const out = [];
    const seenPk = new Set();
    for (let idx = 0; idx < rawItems.length; idx++) {
      const entry = rawItems[idx];
      if (!entry || typeof entry !== 'object') continue;
      const pkRaw = String(entry.pk_id || entry.id || entry.pk || `story_${idx + 1}`).split('_')[0];
      if (pkRaw && seenPk.has(pkRaw)) continue;
      const shortcode = String(entry.code || entry.shortcode || pkRaw);
      const entryUserObj = entry.user || entry.owner;
      const username = String((entryUserObj && entryUserObj.username) || reelUser || 'instagram_user');
      const ts = Number(entry.taken_at || entry.taken_at_timestamp || 0);
      const takenAt = ts > 1000000000 ? new Date(ts * 1000).toISOString().slice(0, 10) : '';

      const videoVersions = Array.isArray(entry.video_versions) ? entry.video_versions : [];
      const videoResources = Array.isArray(entry.video_resources) ? entry.video_resources : [];
      const bestRestVid = [...videoVersions]
        .filter((v) => typeof (v && v.url) === 'string' && String(v.url).startsWith('https://'))
        .sort(
          (a, b) =>
            (Number(b.width) || 0) * (Number(b.height) || 0) -
            (Number(a.width) || 0) * (Number(a.height) || 0)
        )[0];
      const bestGqlVid = [...videoResources]
        .filter((v) => typeof (v && v.src) === 'string' && String(v.src).startsWith('https://'))
        .sort(
          (a, b) =>
            (Number(b.config_width) || 0) * (Number(b.config_height) || 0) -
            (Number(a.config_width) || 0) * (Number(a.config_height) || 0)
        )[0];
      const directVidUrl =
        typeof entry.video_url === 'string' && entry.video_url.startsWith('https://')
          ? entry.video_url
          : '';

      const imgCandidates = Array.isArray(entry.image_versions2 && entry.image_versions2.candidates)
        ? entry.image_versions2.candidates
        : [];
      const displayResources = Array.isArray(entry.display_resources) ? entry.display_resources : [];
      const bestRestImg = [...imgCandidates]
        .filter((c) => typeof (c && c.url) === 'string' && String(c.url).startsWith('https://'))
        .sort(
          (a, b) =>
            (Number(b.width) || 0) * (Number(b.height) || 0) -
            (Number(a.width) || 0) * (Number(a.height) || 0)
        )[0];
      const bestGqlImg = [...displayResources]
        .filter((c) => typeof (c && c.src) === 'string' && String(c.src).startsWith('https://'))
        .sort(
          (a, b) =>
            (Number(b.config_width) || 0) * (Number(b.config_height) || 0) -
            (Number(a.config_width) || 0) * (Number(a.config_height) || 0)
        )[0];
      const displayUrl =
        typeof entry.display_url === 'string' && entry.display_url.startsWith('https://')
          ? entry.display_url
          : '';

      const photoUrl = String((bestRestImg && bestRestImg.url) || (bestGqlImg && bestGqlImg.src) || displayUrl || '');
      const photoW = Number(
        (bestRestImg && bestRestImg.width) ||
          (bestGqlImg && bestGqlImg.config_width) ||
          entry.original_width ||
          1080
      );
      const photoH = Number(
        (bestRestImg && bestRestImg.height) ||
          (bestGqlImg && bestGqlImg.config_height) ||
          entry.original_height ||
          1920
      );
      const videoUrl = String((bestRestVid && bestRestVid.url) || (bestGqlVid && bestGqlVid.src) || directVidUrl || '');
      const isVideo = Boolean(
        bestRestVid || bestGqlVid || directVidUrl || entry.media_type === 2 || entry.is_video === true
      );
      const videoW = Number(
        (bestRestVid && bestRestVid.width) ||
          (bestGqlVid && bestGqlVid.config_width) ||
          photoW ||
          1080
      );
      const videoH = Number(
        (bestRestVid && bestRestVid.height) ||
          (bestGqlVid && bestGqlVid.config_height) ||
          photoH ||
          1920
      );
      const finalUrl = isVideo && videoUrl ? videoUrl : photoUrl;
      if (!finalUrl) continue;

      if (pkRaw) seenPk.add(pkRaw);
      out.push({
        id: `${pkRaw}_story_${idx + 1}`,
        pk: pkRaw,
        parentMediaId: pkRaw,
        fullMediaId: String(entry.id || pkRaw || ''),
        shortcode,
        slideIndex: idx,
        username,
        userId: reelUid,
        category: 'story',
        format: isVideo && videoUrl ? 'video' : 'photo',
        isVideoPosterOnly: Boolean(isVideo && !videoUrl),
        url: finalUrl,
        thumbnailUrl: photoUrl || finalUrl,
        width: isVideo && videoUrl ? videoW : photoW,
        height: isVideo && videoUrl ? videoH : photoH,
        takenAt,
      });
    }
    return out;
  }

  /**
   * Decides whether a Tier-0 MAIN-world hook cache hit is complete enough to
   * short-circuit API fetches for Story / Highlight downloads:
   * - Never short-circuits Hoard All on single-slide Fiber/pk caches.
   * - Never short-circuits Hoard All when DOM progress bars indicate more slides
   *   than the hook has cached (`expectedSlideCount > items.length`).
   * - Never short-circuits when the visible slide is a video but the cached item
   *   only has a photo/poster URL.
   * - Never short-circuits when `effectiveMediaId` is known but missing from cache.
   */
  function canShortCircuitStoryHook(
    items,
    source,
    effectiveMediaId,
    downloadAll,
    hasVisibleVideo = false,
    expectedSlideCount = 0
  ) {
    if (!Array.isArray(items) || items.length === 0) return false;
    const isSingleFallbackSource = source === 'hook_react_fiber' || source === 'hook_media_pk_cache';
    if (downloadAll && isSingleFallbackSource) {
      return false;
    }
    const expected = Number(expectedSlideCount) || 0;
    if (downloadAll && expected > 1 && items.length < expected) {
      return false;
    }
    if (effectiveMediaId) {
      const matched = items.find(
        (it) => it && (it.pk === effectiveMediaId || String(it.id || '').startsWith(effectiveMediaId))
      );
      if (!matched) return false;
      if (matched.isVideoPosterOnly) return false;
      if (matched.format === 'photo' && hasVisibleVideo) return false;
      return true;
    }
    if (items.length === 1 && items[0] && items[0].isVideoPosterOnly) return false;
    if (!downloadAll && items.length === 1 && items[0] && items[0].format === 'photo' && hasVisibleVideo) {
      return false;
    }
    return true;
  }

  /**
   * Selects the exact Story/Highlight slide that was on screen when the user clicked Stash,
   * prioritizing click-time snapshot signals over post-resolve live DOM so auto-advance
   * during slow network resolution never downloads the wrong slide.
   */
  function selectCurrentStorySlide(items, opts = {}) {
    if (!Array.isArray(items) || items.length === 0) return [];
    const safeOpts = opts || {};
    const activeMediaId = String(safeOpts.activeMediaId || '').trim();
    const snapshotToken = String(safeOpts.snapshotToken || '').trim().toLowerCase();
    const liveToken = String(safeOpts.liveToken || '').trim().toLowerCase();
    const snapshotBarIndex =
      typeof safeOpts.snapshotBarIndex === 'number' && Number.isFinite(safeOpts.snapshotBarIndex)
        ? Math.floor(safeOpts.snapshotBarIndex)
        : -1;
    const snapshotBarCount =
      typeof safeOpts.snapshotBarCount === 'number' && Number.isFinite(safeOpts.snapshotBarCount)
        ? Math.floor(safeOpts.snapshotBarCount)
        : 0;
    const liveBarIndex =
      typeof safeOpts.liveBarIndex === 'number' && Number.isFinite(safeOpts.liveBarIndex)
        ? Math.floor(safeOpts.liveBarIndex)
        : -1;

    // 1. Exact media_id match from URL or click-time hook discovery
    if (activeMediaId) {
      const exact = items.find(
        (it) => it && (it.pk === activeMediaId || String(it.id || '').startsWith(activeMediaId))
      );
      if (exact) return [exact];
    }

    const matchByToken = (token) => {
      if (!token) return null;
      return (
        items.find((it) => {
          if (!it) return false;
          const thumbToken = extractCdnFilenameToken(it.thumbnailUrl);
          const mediaToken = extractCdnFilenameToken(it.url);
          return (thumbToken && thumbToken === token) || (mediaToken && mediaToken === token);
        }) || null
      );
    };

    // 2. Click-time CDN filename token (from visible <img> or <video poster="...">)
    const matchedBySnapshotToken = matchByToken(snapshotToken);
    if (matchedBySnapshotToken) return [matchedBySnapshotToken];

    // 3. Click-time progress-bar index when bar count aligns with fetched slide count (or unknown)
    if (
      snapshotBarIndex >= 0 &&
      snapshotBarIndex < items.length &&
      (!snapshotBarCount || snapshotBarCount === items.length)
    ) {
      return [items[snapshotBarIndex]];
    }

    // 4. Live post-resolve CDN filename token
    const matchedByLiveToken = matchByToken(liveToken);
    if (matchedByLiveToken) return [matchedByLiveToken];

    // 5. Live post-resolve progress-bar index
    if (liveBarIndex >= 0 && liveBarIndex < items.length) {
      return [items[liveBarIndex]];
    }

    // 6. Click-time progress-bar index fallback even when bar count differed slightly
    if (snapshotBarIndex >= 0 && snapshotBarIndex < items.length) {
      return [items[snapshotBarIndex]];
    }

    return [items[0]];
  }

  return {
    extractHighlightIdFromUrl,
    extractStoryMediaIdFromUrl,
    extractStoryTargetFromUrl,
    parseInstagramStoryOrHighlightUrl,
    parseInstagramMaybeNdjson,
    resolveActiveSlideIndexFromRatios,
    extractCdnFilenameToken,
    extractInstagramHighlightReelItems,
    extractInstagramStoryReelItems,
    canShortCircuitStoryHook,
    selectCurrentStorySlide,
  };
}

const sharedStoryHighlightEngine = createInstagramStoryHighlightEngine();

export const {
  extractHighlightIdFromUrl,
  extractStoryMediaIdFromUrl,
  extractStoryTargetFromUrl,
  parseInstagramStoryOrHighlightUrl,
  parseInstagramMaybeNdjson,
  resolveActiveSlideIndexFromRatios,
  extractCdnFilenameToken,
  extractInstagramHighlightReelItems,
  extractInstagramStoryReelItems,
  canShortCircuitStoryHook,
  selectCurrentStorySlide,
} = sharedStoryHighlightEngine;
