import { createInstagramStoryHighlightEngine } from './shared/instagramStoryHighlight.js';
import { emitSharedEngineBindings } from './shared/emitSharedEngine.ts';

export function buildIgHookScript(): string {
  const sharedStoryHookSnippet = emitSharedEngineBindings(
    '__RS_STORY_HOOK_ENGINE',
    createInstagramStoryHighlightEngine,
    [{ exportName: 'parseInstagramMaybeNdjson', localName: 'parseMaybeNdjsonPayloads' }]
  );

  const igHookJs = `// Rusty Squirrel — Instagram MAIN-world Story & Highlight Sniffer (100% local, read-only)
// Passively caches Story/Highlight reel items from Instagram's own GraphQL/REST responses
// (including Relay NDJSON chunks) and inspects React Fiber props on demand when the URL
// omits mediaId (e.g. /stories/<username>/) or <video> uses blob: MSE streams.
(() => {
  if (window.__rustyIgStoryHookInstalled) return;
  window.__rustyIgStoryHookInstalled = true;

  ${sharedStoryHookSnippet}

  const MAX_REELS = 80;
  const reelsByUser = new Map();
  const reelsById = new Map();
  const highlightReelsById = new Map();
  const userIdsByName = new Map();
  const mediaByPk = new Map();

  function capMap(map, maxSize) {
    while (map.size > maxSize) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  function normalizeSlideEntry(entry, category, reelOwner, highlightTitle) {
    if (!entry || typeof entry !== 'object') return null;
    const pkRaw = String(entry.pk_id || entry.id || entry.pk || '').split('_')[0].trim();
    const shortcode = String(entry.code || entry.shortcode || pkRaw || '').trim();
    const userObj = entry.user || entry.owner;
    const username = String(userObj?.username || reelOwner || '').trim();
    const userPk = String(userObj?.pk || userObj?.id || '').split('_')[0].trim();
    if (username && userPk && /^\\d+$/.test(userPk)) {
      userIdsByName.set(username.toLowerCase(), userPk);
      capMap(userIdsByName, 400);
    }

    const vidVersions = Array.isArray(entry.video_versions) ? entry.video_versions : [];
    const vidResources = Array.isArray(entry.video_resources) ? entry.video_resources : [];
    const bestRestVid = [...vidVersions]
      .filter((v) => typeof v?.url === 'string' && v.url.startsWith('https://'))
      .sort((a, b) => (Number(b.width) || 0) * (Number(b.height) || 0) - (Number(a.width) || 0) * (Number(a.height) || 0))[0];
    const bestGqlVid = [...vidResources]
      .filter((v) => typeof v?.src === 'string' && v.src.startsWith('https://'))
      .sort((a, b) => (Number(b.config_width) || 0) * (Number(b.config_height) || 0) - (Number(a.config_width) || 0) * (Number(a.config_height) || 0))[0];
    const directVidUrl = typeof entry.video_url === 'string' && entry.video_url.startsWith('https://') ? entry.video_url : '';

    const imgCandidates = Array.isArray(entry.image_versions2?.candidates) ? entry.image_versions2.candidates : [];
    const displayResources = Array.isArray(entry.display_resources) ? entry.display_resources : [];
    const bestRestImg = [...imgCandidates]
      .filter((c) => typeof c?.url === 'string' && c.url.startsWith('https://'))
      .sort((a, b) => (Number(b.width) || 0) * (Number(b.height) || 0) - (Number(a.width) || 0) * (Number(a.height) || 0))[0];
    const bestGqlImg = [...displayResources]
      .filter((c) => typeof c?.src === 'string' && c.src.startsWith('https://'))
      .sort((a, b) => (Number(b.config_width) || 0) * (Number(b.config_height) || 0) - (Number(a.config_width) || 0) * (Number(a.config_height) || 0))[0];
    const displayUrl = typeof entry.display_url === 'string' && entry.display_url.startsWith('https://') ? entry.display_url : '';

    const photoUrl = String(bestRestImg?.url || bestGqlImg?.src || displayUrl || '');
    const photoW = Number(bestRestImg?.width || bestGqlImg?.config_width || entry.original_width || 1080);
    const photoH = Number(bestRestImg?.height || bestGqlImg?.config_height || entry.original_height || 1920);
    const videoUrl = String(bestRestVid?.url || bestGqlVid?.src || directVidUrl || '');
    const isVideo = Boolean(bestRestVid || bestGqlVid || directVidUrl || entry.media_type === 2 || entry.is_video === true);
    const videoW = Number(bestRestVid?.width || bestGqlVid?.config_width || photoW || 1080);
    const videoH = Number(bestRestVid?.height || bestGqlVid?.config_height || photoH || 1920);

    const isVideoPosterOnly = Boolean(isVideo && !videoUrl);
    const url = isVideo && videoUrl ? videoUrl : photoUrl;
    if (!url) return null;

    const ts = Number(entry.taken_at || entry.taken_at_timestamp || 0);
    const takenAt = ts > 1000000000 ? new Date(ts * 1000).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
    const slide = {
      id: \`\${pkRaw || shortcode || Date.now()}_\${category}\`,
      pk: pkRaw,
      parentMediaId: pkRaw,
      fullMediaId: String(entry.id || pkRaw || ''),
      shortcode: shortcode || pkRaw,
      slideIndex: 0,
      username: username || 'instagram_user',
      category,
      highlightName: highlightTitle || undefined,
      format: isVideo && videoUrl ? 'video' : 'photo',
      isVideoPosterOnly,
      url,
      thumbnailUrl: photoUrl || url,
      width: isVideo && videoUrl ? videoW : photoW,
      height: isVideo && videoUrl ? videoH : photoH,
      takenAt,
    };
    if (pkRaw) {
      const prev = mediaByPk.get(pkRaw);
      if (!prev || (prev.format === 'photo' && slide.format === 'video') || (prev.isVideoPosterOnly && !slide.isVideoPosterOnly)) {
        mediaByPk.set(pkRaw, slide);
        capMap(mediaByPk, 300);
      }
    }
    return slide;
  }

  function mergeReelSlides(existing, incoming) {
    const byKey = new Map();
    for (const it of existing || []) {
      const k = it.pk || it.url;
      if (k) byKey.set(k, it);
    }
    for (const it of incoming || []) {
      const k = it.pk || it.url;
      if (!k) continue;
      const prev = byKey.get(k);
      if (!prev || (prev.format === 'photo' && it.format === 'video') || (prev.isVideoPosterOnly && !it.isVideoPosterOnly)) {
        byKey.set(k, it);
      }
    }
    return Array.from(byKey.values());
  }

  function ingestPayloadObject(payload) {
    if (!payload || typeof payload !== 'object') return { reels: [], highlights: [], users: {} };
    const updatedReels = [];
    const updatedHighlights = [];
    const discoveredUsers = {};
    const stack = [payload];
    const seen = new Set();
    let visited = 0;

    while (stack.length > 0 && visited < 25000) {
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

      // Capture username -> userId pairs
      if (typeof cur.username === 'string' && cur.username.length >= 2) {
        const uid = String(cur.pk || cur.id || '').split('_')[0].trim();
        if (/^\\d{4,}$/.test(uid)) {
          const unameLower = cur.username.toLowerCase();
          userIdsByName.set(unameLower, uid);
          discoveredUsers[unameLower] = uid;
          capMap(userIdsByName, 400);
        }
      }

      // Capture Story / Highlight reels with items[]
      if (Array.isArray(cur.items) && cur.items.length > 0) {
        const first = cur.items[0];
        if (
          first &&
          typeof first === 'object' &&
          (first.image_versions2 ||
            first.video_versions ||
            first.display_resources ||
            first.video_resources ||
            first.display_url ||
            first.video_url)
        ) {
          const rawReelId = String(cur.id || cur.highlight_reel_id || '').trim();
          const reelTypeStr = String(cur.reel_type || cur.__typename || '').toLowerCase();
          const isHighlight =
            rawReelId.startsWith('highlight:') ||
            reelTypeStr.includes('highlight') ||
            Boolean(cur.highlight_reel_id) ||
            Boolean(cur.cover_media && /^\\d{10,}$/.test(rawReelId)) ||
            Boolean(typeof cur.title === 'string' && cur.title.trim() && /^\\d{10,}$/.test(rawReelId));
          const reelUserObj = cur.user || cur.owner;
          const reelOwner =
            String(reelUserObj?.username || first.user?.username || first.owner?.username || '').trim();
          const reelUid = String(reelUserObj?.pk || reelUserObj?.id || (isHighlight ? '' : rawReelId)).split('_')[0].trim();
          const hlId = isHighlight ? rawReelId.replace(/^highlight:/i, '').split('_')[0].trim() : '';
          const hlTitle = isHighlight ? String(cur.title || '').trim() || \`Highlight_\${hlId}\` : undefined;

          if (reelOwner && /^\\d{4,}$/.test(reelUid)) {
            userIdsByName.set(reelOwner.toLowerCase(), reelUid);
            discoveredUsers[reelOwner.toLowerCase()] = reelUid;
          }

          const slides = [];
          for (let i = 0; i < cur.items.length; i++) {
            const s = normalizeSlideEntry(cur.items[i], isHighlight ? 'highlight' : 'story', reelOwner, hlTitle);
            if (s) slides.push(s);
          }

          if (slides.length > 0) {
            if (isHighlight && hlId) {
              const merged = mergeReelSlides(highlightReelsById.get(hlId), slides);
              highlightReelsById.set(hlId, merged);
              capMap(highlightReelsById, MAX_REELS);
              updatedHighlights.push({ highlightId: hlId, items: merged });
            } else if (!isHighlight) {
              const ownerKey = (reelOwner || slides[0].username || '').toLowerCase();
              if (ownerKey && ownerKey !== 'instagram_user') {
                const merged = mergeReelSlides(reelsByUser.get(ownerKey), slides);
                reelsByUser.set(ownerKey, merged);
                capMap(reelsByUser, MAX_REELS);
                updatedReels.push({ username: ownerKey, userId: reelUid, items: merged });
              }
              if (/^\\d{4,}$/.test(reelUid)) {
                const mergedById = mergeReelSlides(reelsById.get(reelUid), slides);
                reelsById.set(reelUid, mergedById);
                capMap(reelsById, MAX_REELS);
              }
            }
          }
        }
      }

      for (const v of Object.values(cur)) {
        if (v && typeof v === 'object') stack.push(v);
      }
    }

    return { reels: updatedReels, highlights: updatedHighlights, users: discoveredUsers };
  }

  function postHookUpdate(result) {
    if (!result) return;
    const hasUsers = result.users && Object.keys(result.users).length > 0;
    if (result.reels.length === 0 && result.highlights.length === 0 && !hasUsers) return;
    try {
      window.postMessage(
        {
          type: 'RUSTY_IG_STORY_HOOK_UPDATE',
          reels: result.reels,
          highlights: result.highlights,
          users: result.users,
        },
        window.location.origin
      );
    } catch {
      // Ignore postMessage errors
    }
  }

  function shouldSniffUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return (
      url.includes('/graphql/query') ||
      url.includes('/api/graphql') ||
      url.includes('/api/v1/feed/reels_media') ||
      url.includes('/api/v1/feed/reels_tray') ||
      url.includes('/api/v1/feed/user/') ||
      url.includes('/api/v1/highlights/') ||
      url.includes('/api/v1/users/web_profile_info') ||
      url.includes('/api/v1/media/')
    );
  }

  function sniffResponseText(text) {
    if (!text || text.length < 40) return;
    if (
      !text.includes('reels_media') &&
      !text.includes('reels_tray') &&
      !text.includes('highlight:') &&
      !text.includes('highlight_reel') &&
      !text.includes('video_versions') &&
      !text.includes('image_versions2') &&
      !text.includes('video_resources') &&
      !text.includes('display_resources') &&
      !text.includes('web_profile_info') &&
      !text.includes('"reel"') &&
      !text.includes('"reels"')
    ) {
      return;
    }
    const payloads = parseMaybeNdjsonPayloads(text);
    for (const p of payloads) {
      postHookUpdate(ingestPayloadObject(p));
    }
  }

  // Passive window.fetch sniffer
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const promise = origFetch.apply(this, args);
      try {
        const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
        if (shouldSniffUrl(reqUrl)) {
          promise
            .then((res) => {
              if (!res || !res.ok) return;
              const ct = res.headers?.get('content-type') || '';
              if (ct && !ct.includes('json') && !ct.includes('text') && !ct.includes('javascript')) return;
              res
                .clone()
                .text()
                .then(sniffResponseText)
                .catch(() => {});
            })
            .catch(() => {});
        }
      } catch {
        // Never disrupt Instagram fetch
      }
      return promise;
    };
  }

  // Passive XMLHttpRequest sniffer
  const origXhrOpen = XMLHttpRequest.prototype.open;
  const origXhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__rustyUrl = typeof url === 'string' ? url : '';
    return origXhrOpen.apply(this, [method, url, ...rest]);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    try {
      if (shouldSniffUrl(this.__rustyUrl)) {
        this.addEventListener('load', () => {
          try {
            if (this.status >= 200 && this.status < 300) {
              if (!this.responseType || this.responseType === 'text') {
                sniffResponseText(this.responseText || '');
              } else if (this.responseType === 'json' && this.response && typeof this.response === 'object') {
                postHookUpdate(ingestPayloadObject(this.response));
              } else if (this.responseType === 'arraybuffer' && this.response) {
                const decoded = new TextDecoder('utf-8').decode(this.response);
                sniffResponseText(decoded);
              }
            }
          } catch {
            // Ignore XHR inspect error
          }
        });
      }
    } catch {
      // Ignore
    }
    return origXhrSend.apply(this, args);
  };

  function inspectVisibleStoryReactFiber(targetUsername, highlightId) {
    const vpCx = (window.innerWidth || 1280) / 2;
    const vpCy = (window.innerHeight || 900) / 2;
    const elements = [
      ...Array.from(document.querySelectorAll('video')),
      ...Array.from(document.querySelectorAll('img')),
    ]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width >= 150 && r.height >= 180 && r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
      })
      .sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const da = Math.hypot(ra.left + ra.width / 2 - vpCx, ra.top + ra.height / 2 - vpCy);
        const db = Math.hypot(rb.left + rb.width / 2 - vpCx, rb.top + rb.height / 2 - vpCy);
        return rb.width * rb.height - db * 220 - (ra.width * ra.height - da * 220);
      })
      .slice(0, 4);

    let activeMediaId = '';
    let discoveredItems = [];
    const wantUser = String(targetUsername || '').trim().toLowerCase();
    const isHl = Boolean(highlightId);

    for (const el of elements) {
      let fiber = null;
      for (const k of Object.keys(el)) {
        if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) {
          fiber = el[k];
          break;
        }
      }
      let hops = 0;
      while (fiber && hops < 45) {
        hops++;
        const props = fiber.memoizedProps || fiber.pendingProps;
        if (props && typeof props === 'object') {
          const candidates = [
            props.item,
            props.media,
            props.storyItem,
            props.currentItem,
            props.reelItem,
            props.post,
            props.reel,
            props.currentReel,
            props.highlightReel,
            props.storyReel,
            props.story,
          ].filter((x) => x && typeof x === 'object');

          for (const cand of candidates) {
            if (Array.isArray(cand.items) && cand.items.length > 0) {
              const candId = String(cand.id || cand.highlight_reel_id || '').trim();
              const candHlId = candId.replace(/^highlight:/i, '').split('_')[0].trim();
              const res = ingestPayloadObject({ reels_media: [cand] });
              if (isHl) {
                // Strictly match the requested highlightId; never leak regular Stories into Highlights!
                if (highlightReelsById.get(highlightId)?.length) {
                  discoveredItems = highlightReelsById.get(highlightId);
                } else if (candHlId && candHlId === highlightId) {
                  const hlTitle = String(cand.title || '').trim() || \`Highlight_\${highlightId}\`;
                  const hlOwner = String(cand.user?.username || cand.owner?.username || targetUsername || '').trim();
                  const norm = cand.items
                    .map((entry) => normalizeSlideEntry(entry, 'highlight', hlOwner, hlTitle))
                    .filter(Boolean);
                  if (norm.length > 0) {
                    const merged = mergeReelSlides(highlightReelsById.get(highlightId), norm);
                    highlightReelsById.set(highlightId, merged);
                    capMap(highlightReelsById, MAX_REELS);
                    discoveredItems = merged;
                  }
                }
              } else if (wantUser && reelsByUser.get(wantUser)?.length) {
                discoveredItems = reelsByUser.get(wantUser);
              } else if (res.reels[0]?.items?.length) {
                discoveredItems = res.reels[0].items;
              }
            } else if (
              cand.video_versions ||
              cand.image_versions2 ||
              cand.video_resources ||
              cand.display_resources ||
              cand.video_url ||
              cand.display_url
            ) {
              const slide = normalizeSlideEntry(
                cand,
                isHl ? 'highlight' : 'story',
                targetUsername || '',
                isHl ? \`Highlight_\${highlightId}\` : undefined
              );
              if (slide) {
                if (!activeMediaId && slide.pk) activeMediaId = slide.pk;
                if (discoveredItems.length === 0) discoveredItems = [slide];
              }
            }
            const rawPk = String(cand.pk_id || cand.pk || cand.id || '').split('_')[0].trim();
            if (!activeMediaId && /^\\d{15,}$/.test(rawPk)) {
              activeMediaId = rawPk;
            }
          }

          const propMediaId = String(props.mediaId || props.storyId || props.itemId || '').split('_')[0].trim();
          if (!activeMediaId && /^\\d{15,}$/.test(propMediaId)) {
            activeMediaId = propMediaId;
          }
        }
        fiber = fiber.return;
      }
      if (discoveredItems.length > 0 && activeMediaId) break;
    }

    return { activeMediaId, items: discoveredItems };
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'RUSTY_IG_STORY_HOOK_SYNC_REQ') {
      const reels = Array.from(reelsByUser.entries()).map(([username, items]) => ({
        username,
        userId: userIdsByName.get(username) || '',
        items,
      }));
      const highlights = Array.from(highlightReelsById.entries()).map(([highlightId, items]) => ({
        highlightId,
        items,
      }));
      const users = Object.fromEntries(userIdsByName.entries());
      postHookUpdate({ reels, highlights, users });
      return;
    }

    if (ev.data.type === 'RUSTY_IG_INSPECT_STORY_REQ') {
      const reqId = ev.data.reqId;
      const username = String(ev.data.username || '').trim();
      const unameLower = username.toLowerCase();
      const highlightId = String(ev.data.highlightId || '').trim();
      const mediaId = String(ev.data.mediaId || '').trim();

      let items = [];
      let source = 'none';
      let userId = unameLower ? userIdsByName.get(unameLower) || '' : '';

      if (highlightId) {
        // Strict isolation: when resolving a Highlight, NEVER fall back to regular Story caches (reelsByUser / reelsById)!
        if (highlightReelsById.get(highlightId)?.length) {
          items = highlightReelsById.get(highlightId);
          source = 'hook_highlight_cache';
        }
      } else if (unameLower && reelsByUser.get(unameLower)?.length) {
        items = reelsByUser.get(unameLower);
        source = 'hook_user_cache';
      } else if (userId && reelsById.get(userId)?.length) {
        items = reelsById.get(userId);
        source = 'hook_uid_cache';
      }

      const fiberInfo = inspectVisibleStoryReactFiber(username, highlightId);
      const activeMediaId = mediaId || fiberInfo.activeMediaId || '';
      if (highlightId && items.length === 0 && highlightReelsById.get(highlightId)?.length) {
        items = highlightReelsById.get(highlightId);
        source = 'hook_highlight_cache';
      }
      if (items.length === 0 && fiberInfo.items.length > 0) {
        items = fiberInfo.items;
        source = 'hook_react_fiber';
      }
      if (items.length === 0 && activeMediaId && mediaByPk.has(activeMediaId)) {
        const cachedMedia = mediaByPk.get(activeMediaId);
        items = [
          highlightId
            ? {
                ...cachedMedia,
                category: 'highlight',
                highlightName: cachedMedia.highlightName || \`Highlight_\${highlightId}\`,
              }
            : cachedMedia,
        ];
        source = 'hook_media_pk_cache';
      }
      if (!userId && unameLower) {
        userId = userIdsByName.get(unameLower) || '';
      }

      try {
        window.postMessage(
          {
            type: 'RUSTY_IG_INSPECT_STORY_RES',
            reqId,
            items,
            userId,
            activeMediaId,
            source,
          },
          window.location.origin
        );
      } catch {
        // Ignore
      }
    }
  });
})();
`;


  return igHookJs;
}
