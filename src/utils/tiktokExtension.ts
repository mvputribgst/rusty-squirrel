/**
 * Generates the dedicated optional Manifest V3 scripts for:
 * - TikTok Posts, Photo Mode (photos only, no audio), and Web Stories
 *   (`tt_hook.js` MAIN world + `tt_content.js` ISOLATED world)
 *
 * Kept modular outside `content.js`, `extraPlatformsExtension.ts`, and
 * `threadsAndXExtension.ts` so every platform remains cleanly isolated.
 */

export interface TikTokScripts {
  ttHookJs: string;
  ttContentJs: string;
}

export function generateTikTokScripts(params: {
  extensionVersion: string;
  defaultConfigJson: string;
}): TikTokScripts {
  const { extensionVersion, defaultConfigJson } = params;

  const ttHookJs = `// Rusty Squirrel — TikTok MAIN-World Hydration, API & Session Fetch Hook v${extensionVersion}
// 100% local & passive: indexes TikTok videos (no-watermark playAddr), Photo Mode slides
// (photos only, no audio), and Web Stories from TikTok's own hydration JSON, API responses,
// and React Fiber tree, and provides a same-session fetch bridge so TikTok video CDNs
// never fail with HTTP 403 due to missing Referer/cookies.
(() => {
  if (window.__rustyTikTokHookInstalled) return;
  window.__rustyTikTokHookInstalled = true;

  const origFetch = window.fetch;
  const MAX_PAYLOAD_CHARS = 5000000;
  const MAX_ITEMS = 500;
  const MAX_FETCH_BYTES = 85 * 1024 * 1024;
  const itemsById = new Map();
  let lastSsrScanAt = 0;

  function normalizeHttpUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim().replace(/\\\\u0026/gi, '&').replace(/\\\\\\//g, '/');
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://')) return '';
    return trimmed;
  }

  function sanitizeUser(raw) {
    return String(raw || '')
      .replace(/^@+/, '')
      .replace(/[^A-Za-z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, 64);
  }

  function inferExt(url, format) {
    try {
      const u = new URL(url);
      const fp = u.searchParams.get('format');
      if (fp && /^[a-z0-9]{2,5}$/i.test(fp)) {
        const l = fp.toLowerCase();
        return l === 'jpeg' ? 'jpg' : l;
      }
      const m = u.pathname.match(/\\.([a-z0-9]{2,5})(?:$|:)/i);
      if (m) {
        const l = m[1].toLowerCase();
        if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'webm', 'mov'].includes(l)) {
          return l === 'jpeg' ? 'jpg' : l;
        }
      }
    } catch {
      // ignore
    }
    return format === 'video' ? 'mp4' : 'jpg';
  }

  function collectUrlList(raw) {
    const out = [];
    const seen = new Set();
    const add = (val) => {
      const u = normalizeHttpUrl(val);
      if (!u || u.startsWith('blob:') || seen.has(u)) return;
      seen.add(u);
      out.push(u);
    };
    if (typeof raw === 'string') {
      add(raw);
    } else if (Array.isArray(raw)) {
      for (let i = 0; i < raw.length; i++) add(raw[i]);
    } else if (raw && typeof raw === 'object') {
      const list = raw.UrlList || raw.urlList || raw.url_list;
      if (Array.isArray(list)) {
        for (let i = 0; i < list.length; i++) add(list[i]);
      }
      if (typeof raw.url === 'string') add(raw.url);
    }
    return out;
  }

  function pickBestVideo(videoObj) {
    if (!videoObj || typeof videoObj !== 'object') return null;
    const baseW = Number(videoObj.width) || 0;
    const baseH = Number(videoObj.height) || 0;
    const candidates = [];

    const bitrateList = Array.isArray(videoObj.bitrateInfo)
      ? videoObj.bitrateInfo
      : Array.isArray(videoObj.bit_rate)
        ? videoObj.bit_rate
        : [];
    for (let i = 0; i < bitrateList.length; i++) {
      const e = bitrateList[i];
      if (!e || typeof e !== 'object') continue;
      const playAddrObj = e.PlayAddr || e.play_addr || e.playAddr;
      const urls = collectUrlList(playAddrObj);
      if (urls.length === 0) continue;
      const playRec = playAddrObj && typeof playAddrObj === 'object' ? playAddrObj : {};
      const width = Number(playRec.Width || playRec.width || baseW) || 0;
      const height = Number(playRec.Height || playRec.height || baseH) || 0;
      const bitrate = Number(e.Bitrate || e.bit_rate || e.bitrate) || 0;
      const codec = String(e.CodecType || e.codec_type || '').toLowerCase();
      const isH264 =
        codec.includes('h264') ||
        codec.includes('avc') ||
        (!codec.includes('h265') && !codec.includes('hevc') && !codec.includes('bytevc'));
      const isHevc = codec.includes('h265') || codec.includes('hevc') || codec.includes('bytevc1');
      const score =
        (isH264 ? 50000000 : isHevc ? 10000000 : 25000000) +
        width * height * 10 +
        bitrate / 100;
      candidates.push({ urls, width, height, bitrate, score });
    }

    const directPlay = [
      ...collectUrlList(videoObj.playAddr),
      ...collectUrlList(videoObj.play_addr),
      ...collectUrlList(videoObj.PlayAddrStruct),
    ];
    if (directPlay.length > 0) {
      candidates.push({
        urls: directPlay,
        width: baseW,
        height: baseH,
        bitrate: Number(videoObj.bitrate) || 0,
        score: 45000000 + baseW * baseH * 10,
      });
    }

    if (candidates.length === 0) {
      const dlUrls = [
        ...collectUrlList(videoObj.downloadAddr),
        ...collectUrlList(videoObj.download_addr),
      ];
      if (dlUrls.length > 0) {
        candidates.push({
          urls: dlUrls,
          width: baseW,
          height: baseH,
          bitrate: Number(videoObj.bitrate) || 0,
          score: 1000,
        });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score);

    const ordered = [];
    const seen = new Set();
    for (let i = 0; i < candidates.length; i++) {
      const urls = candidates[i].urls;
      for (let j = 0; j < urls.length; j++) {
        if (!seen.has(urls[j])) {
          seen.add(urls[j]);
          ordered.push(urls[j]);
        }
      }
    }
    if (ordered.length === 0) return null;
    const top = candidates[0];
    return {
      url: ordered[0],
      backupUrls: ordered.slice(1, 5),
      width: top.width || baseW,
      height: top.height || baseH,
      bitrate: top.bitrate,
    };
  }

  function rankImageUrl(url) {
    const low = String(url || '').toLowerCase();
    if (/\\.heic(?:[?#]|$)/.test(low) || /~tplv-[^/]*\\.heic/.test(low)) return 10;
    if (/\\.avif(?:[?#]|$)/.test(low)) return 20;
    if (/\\.(?:jpe?g|png)(?:[?#]|$)/.test(low) || /~tplv-[^/]*\\.jpe?g/.test(low)) return 100;
    if (/\\.webp(?:[?#]|$)/.test(low)) return 75;
    return 60;
  }

  // Photo Mode: strictly extract images only (no audio/music)
  function extractImagePostSlides(imagePostObj, itemId) {
    if (!imagePostObj || typeof imagePostObj !== 'object') return [];
    const rawImages = Array.isArray(imagePostObj.images) ? imagePostObj.images : [];
    if (rawImages.length === 0) return [];
    const slides = [];
    for (let i = 0; i < rawImages.length; i++) {
      const e = rawImages[i];
      if (!e || typeof e !== 'object') continue;
      const urls = [
        ...collectUrlList(e.imageURL),
        ...collectUrlList(e.displayImage),
        ...collectUrlList(e.display_image),
        ...collectUrlList(e.image_url),
      ];
      if (urls.length === 0) continue;
      const unique = Array.from(new Set(urls)).sort((a, b) => rankImageUrl(b) - rankImageUrl(a));
      const bestUrl = unique[0];
      slides.push({
        id: \`\${itemId}_photo_\${i + 1}\`,
        format: 'photo',
        url: bestUrl,
        backupUrls: unique.slice(1, 4),
        width: Number(e.imageWidth || e.width || 0) || 0,
        height: Number(e.imageHeight || e.height || 0) || 0,
        ext: inferExt(bestUrl, 'photo'),
      });
    }
    return slides;
  }

  function extractAuthor(node) {
    if (typeof node.author === 'string' && node.author.trim()) {
      return sanitizeUser(node.author.trim()) || 'tiktok_user';
    }
    const a = node.author && typeof node.author === 'object' ? node.author : null;
    const raw = String(
      a?.uniqueId || a?.unique_id || node.authorUniqueId || a?.nickname || ''
    ).trim();
    return sanitizeUser(raw) || 'tiktok_user';
  }

  function looksLikeStoryNode(node, inStoryCtx) {
    if (inStoryCtx) return true;
    if (node.isStory === true || node.is_story === true || node.isStoryItem === true) return true;
    if (node.storyInfo || node.story_info || node.storyModel) return true;
    const awemeType = Number(node.aweme_type ?? node.awemeType);
    if (awemeType === 40 || awemeType === 41) return true;
    return false;
  }

  function extractItemsFromObject(rootObj, urlHintIsStory = false) {
    const byId = new Map();
    const seen = new WeakSet();

    const walk = (node, depth, inStoryCtx) => {
      if (!node || typeof node !== 'object' || depth > 28) return;
      if (seen.has(node)) return;
      seen.add(node);

      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) walk(node[i], depth + 1, inStoryCtx);
        return;
      }

      const rawId = String(node.id || node.aweme_id || node.itemId || '').trim();
      const hasImagePost = Boolean(
        (node.imagePost && typeof node.imagePost === 'object') ||
        (node.image_post_info && typeof node.image_post_info === 'object')
      );
      const hasVideo = Boolean(node.video && typeof node.video === 'object');

      if (/^\\d{10,24}$/.test(rawId) && (hasImagePost || hasVideo)) {
        const isStory = looksLikeStoryNode(node, inStoryCtx);
        const photoSlides = hasImagePost
          ? extractImagePostSlides(node.imagePost || node.image_post_info, rawId)
          : [];
        let media = [];
        let isPhotoPost = false;

        if (photoSlides.length > 0) {
          media = photoSlides;
          isPhotoPost = true;
        } else if (hasVideo) {
          const bestVid = pickBestVideo(node.video);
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
          const username = extractAuthor(node);
          const ts = Number(node.createTime || node.create_time || 0);
          const takenAt =
            Number.isFinite(ts) && ts > 1000000000
              ? new Date(ts * 1000).toISOString().slice(0, 10)
              : '';
          const prev = byId.get(rawId);
          if (
            !prev ||
            media.length > prev.media.length ||
            (prev.username === 'tiktok_user' && username !== 'tiktok_user') ||
            (!prev.isStory && isStory) ||
            ((media[0]?.bitrate || 0) > (prev.media[0]?.bitrate || 0) && !isPhotoPost)
          ) {
            byId.set(rawId, {
              itemId: rawId,
              username: username !== 'tiktok_user' ? username : prev?.username || 'tiktok_user',
              takenAt: takenAt || prev?.takenAt || '',
              isStory: Boolean(isStory || prev?.isStory),
              isPhotoPost,
              media,
            });
          }
        }
      }

      const keys = Object.keys(node);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const val = node[k];
        if (!val || typeof val !== 'object') continue;
        const childStory =
          inStoryCtx || /^(?:stories|storyList|storyItems|storyFeed|userStories|storyStruct)$/i.test(k);
        walk(val, depth + 1, childStory);
      }
    };

    walk(rootObj, 0, urlHintIsStory);
    return Array.from(byId.values());
  }

  function rememberAndEmit(items) {
    if (!Array.isArray(items) || items.length === 0) return;
    const changed = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it?.itemId || !Array.isArray(it.media) || it.media.length === 0) continue;
      const prev = itemsById.get(it.itemId);
      const merged = prev
        ? {
            ...prev,
            ...it,
            username: it.username !== 'tiktok_user' ? it.username : prev.username,
            takenAt: it.takenAt || prev.takenAt,
            isStory: Boolean(prev.isStory || it.isStory),
            media: it.media.length >= prev.media.length ? it.media : prev.media,
          }
        : it;
      if (
        !prev ||
        merged.media.length > prev.media.length ||
        merged.media[0]?.url !== prev.media[0]?.url ||
        merged.username !== prev.username ||
        merged.isStory !== prev.isStory
      ) {
        itemsById.set(it.itemId, merged);
        changed.push(merged);
      }
    }
    while (itemsById.size > MAX_ITEMS) {
      const oldest = itemsById.keys().next().value;
      if (!oldest) break;
      itemsById.delete(oldest);
    }
    if (changed.length > 0) {
      try {
        window.postMessage({ type: 'RUSTY_TT_MEDIA_BATCH', items: changed }, '*');
      } catch {
        // ignore
      }
    }
  }

  function ingestObject(obj, urlHintIsStory = false) {
    if (!obj || typeof obj !== 'object') return [];
    const found = extractItemsFromObject(obj, urlHintIsStory);
    rememberAndEmit(found);
    return found;
  }

  function ingestText(text, urlHintIsStory = false) {
    if (typeof text !== 'string' || text.length < 40 || text.length > MAX_PAYLOAD_CHARS) return [];
    if (
      !text.includes('playAddr') &&
      !text.includes('play_addr') &&
      !text.includes('bitrateInfo') &&
      !text.includes('imagePost') &&
      !text.includes('image_post_info')
    ) {
      return [];
    }
    try {
      const parsed = JSON.parse(text);
      return ingestObject(parsed, urlHintIsStory);
    } catch {
      return [];
    }
  }

  function scanHydrationScripts(force = false) {
    const now = Date.now();
    if (!force && now - lastSsrScanAt < 2000) return;
    lastSsrScanAt = now;
    try {
      const ids = ['__UNIVERSAL_DATA_FOR_REHYDRATION__', 'SIGI_STATE', '__NEXT_DATA__'];
      for (let i = 0; i < ids.length; i++) {
        const el = document.getElementById(ids[i]);
        if (el?.textContent) {
          ingestText(el.textContent, false);
        }
      }
      if (window.__UNIVERSAL_DATA_FOR_REHYDRATION__) {
        ingestObject(window.__UNIVERSAL_DATA_FOR_REHYDRATION__, false);
      }
      if (window.SIGI_STATE) {
        ingestObject(window.SIGI_STATE, false);
      }
    } catch {
      // ignore
    }
  }

  function isTikTokApiUrl(rawUrl) {
    const s = String(rawUrl || '');
    return (
      s.includes('/api/') ||
      s.includes('/node/share/') ||
      s.includes('item_list') ||
      s.includes('item/detail') ||
      s.includes('/story') ||
      s.includes('aweme')
    );
  }

  function isStoryEndpointUrl(rawUrl) {
    return /\\/(?:api\\/)?story|stories/i.test(String(rawUrl || ''));
  }

  // Passive fetch sniffer
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const reqUrl =
        typeof args[0] === 'string'
          ? args[0]
          : args[0] && typeof args[0].url === 'string'
            ? args[0].url
            : '';
      const promise = origFetch.apply(this, args);
      if (isTikTokApiUrl(reqUrl)) {
        const storyHint = isStoryEndpointUrl(reqUrl);
        promise
          .then((res) => {
            if (!res || !res.ok) return;
            const ct = String(res.headers?.get?.('content-type') || '').toLowerCase();
            if (ct.startsWith('image/') || ct.startsWith('video/') || ct.startsWith('audio/') || ct.startsWith('font/')) {
              return;
            }
            return res
              .clone()
              .text()
              .then((txt) => ingestText(txt, storyHint))
              .catch(() => {});
          })
          .catch(() => {});
      }
      return promise;
    };
  }

  // Passive XHR sniffer (responseType-safe)
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    try {
      this.__rustyTtUrl = typeof url === 'string' ? url : String(url || '');
    } catch {
      // ignore
    }
    return origOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    try {
      if (isTikTokApiUrl(this.__rustyTtUrl)) {
        const storyHint = isStoryEndpointUrl(this.__rustyTtUrl);
        this.addEventListener('load', function () {
          try {
            if (this.status < 200 || this.status >= 300) return;
            const rt = this.responseType || '';
            if (rt === 'json' && this.response && typeof this.response === 'object') {
              ingestObject(this.response, storyHint);
            } else if ((rt === '' || rt === 'text') && typeof this.responseText === 'string') {
              ingestText(this.responseText, storyHint);
            } else if (rt === 'arraybuffer' && this.response instanceof ArrayBuffer && this.response.byteLength < MAX_PAYLOAD_CHARS) {
              const decoded = new TextDecoder('utf-8').decode(this.response);
              ingestText(decoded, storyHint);
            }
          } catch {
            // ignore
          }
        });
      }
    } catch {
      // ignore
    }
    return origSend.apply(this, args);
  };

  function probeElementFiber(el, targetId) {
    if (!el) return null;
    const key = Object.keys(el).find(
      (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactProps$') || k.startsWith('__reactInternalInstance$')
    );
    if (!key) return null;
    let cur = el[key];
    let hops = 0;
    let fallbackItem = null;
    while (cur && hops < 38) {
      hops++;
      const candidates = [cur.memoizedProps, cur.pendingProps];
      let st = cur.memoizedState;
      let stHops = 0;
      while (st && stHops < 6) {
        stHops++;
        if (st.memoizedState && typeof st.memoizedState === 'object') {
          candidates.push(st.memoizedState);
        }
        st = st.next;
      }
      for (let i = 0; i < candidates.length; i++) {
        const bag = candidates[i];
        if (!bag || typeof bag !== 'object') continue;
        const found = extractItemsFromObject(bag, false);
        if (found.length > 0) {
          rememberAndEmit(found);
          if (targetId) {
            const exact = found.find((x) => x.itemId === targetId);
            if (exact) return exact;
          }
          if (!fallbackItem) fallbackItem = found[0];
        }
      }
      cur = cur.return;
    }
    return fallbackItem;
  }

  async function fetchMediaInPageSession(urls) {
    const list = Array.isArray(urls) ? urls.filter((u) => typeof u === 'string' && /^https?:\\/\\//i.test(u)) : [];
    let lastError = 'no_urls';
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      const controller = new AbortController();
      const timer = setTimeout(() => {
        try { controller.abort(); } catch {}
      }, 35000);
      try {
        const res = await origFetch(u, {
          credentials: 'include',
          mode: 'cors',
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) {
          lastError = \`HTTP \${res.status}\`;
          continue;
        }
        const ct = String(res.headers?.get?.('content-type') || '').toLowerCase();
        if (ct.includes('text/html') || ct.includes('application/json')) {
          lastError = \`unexpected_mime:\${ct.slice(0, 40)}\`;
          continue;
        }
        const blob = await res.blob();
        if (!blob || blob.size < 512) {
          lastError = 'empty_media_response';
          continue;
        }
        if (blob.size > MAX_FETCH_BYTES) {
          lastError = 'media_too_large_for_bridge';
          continue;
        }
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('file_reader_failed'));
          reader.readAsDataURL(blob);
        });
        if (!dataUrl.startsWith('data:')) {
          lastError = 'invalid_data_url';
          continue;
        }
        return {
          ok: true,
          dataUrl,
          mimeType: blob.type || ct || '',
          size: blob.size,
          usedUrl: u,
        };
      } catch (err) {
        clearTimeout(timer);
        lastError = err?.name === 'AbortError' ? 'timeout' : String(err?.message || err || 'fetch_failed');
      }
    }
    return { ok: false, error: lastError };
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;
    const msg = event.data;

    if (msg.type === 'RUSTY_TT_SCAN_SSR') {
      scanHydrationScripts(true);
      if (itemsById.size > 0) {
        try {
          window.postMessage(
            { type: 'RUSTY_TT_MEDIA_BATCH', items: Array.from(itemsById.values()) },
            '*'
          );
        } catch {
          // ignore
        }
      }
      return;
    }

    if (msg.type === 'RUSTY_TT_PROBE_ITEM') {
      const reqId = msg.reqId;
      const targetId = String(msg.itemId || '').trim();
      scanHydrationScripts(true);
      let resolved = targetId ? itemsById.get(targetId) || null : null;

      if (!resolved) {
        // Probe marked element first, then centered video/modal/feed elements
        const marked = document.querySelector('[data-rusty-tt-probe="1"]');
        if (marked) {
          resolved = probeElementFiber(marked, targetId);
          marked.removeAttribute('data-rusty-tt-probe');
        }
      }
      if (!resolved) {
        const selectors = [
          '[role="dialog"]',
          '[aria-modal="true"]',
          '[data-e2e="browse-video"]',
          'video',
          '[data-e2e="recommend-list-item-container"]',
          'article',
        ];
        const vpCx = window.innerWidth / 2;
        const vpCy = window.innerHeight / 2;
        let bestEl = null;
        let bestDist = Infinity;
        for (let s = 0; s < selectors.length; s++) {
          const nodes = document.querySelectorAll(selectors[s]);
          for (let i = 0; i < nodes.length; i++) {
            const el = nodes[i];
            const r = el.getBoundingClientRect();
            if (r.width < 120 || r.height < 120) continue;
            const d = Math.hypot(r.left + r.width / 2 - vpCx, r.top + r.height / 2 - vpCy);
            if (d < bestDist) {
              bestDist = d;
              bestEl = el;
            }
          }
          if (bestEl) {
            const hit = probeElementFiber(bestEl, targetId);
            if (hit) {
              resolved = hit;
              break;
            }
            bestEl = null;
            bestDist = Infinity;
          }
        }
      }

      if (!resolved && targetId) {
        resolved = itemsById.get(targetId) || null;
      }

      try {
        window.postMessage(
          { type: 'RUSTY_TT_PROBE_RESULT', reqId, item: resolved || null },
          '*'
        );
      } catch {
        // ignore
      }
      return;
    }

    if (msg.type === 'RUSTY_TT_FETCH_MEDIA') {
      const reqId = msg.reqId;
      fetchMediaInPageSession(msg.urls).then((result) => {
        try {
          window.postMessage(
            { type: 'RUSTY_TT_FETCH_MEDIA_RESULT', reqId, ...result },
            '*'
          );
        } catch {
          // ignore
        }
      });
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => scanHydrationScripts(true), { once: true });
  } else {
    scanHydrationScripts(true);
  }
  setTimeout(() => scanHydrationScripts(true), 1200);
})();
`;

  const ttContentJs = `// Rusty Squirrel — TikTok Content Script (Video, Photo Mode & Web Stories) v${extensionVersion}
// 100% local & opt-in: adds inline Stash buttons on TikTok feed/detail/story views plus a
// collapsed-by-default draggable Rusty · TikTok floating dock.
// - Videos: no-watermark playAddr MP4 (fetched with active session cookies/Referer to avoid HTTP 403).
// - Photo Mode: saves all photo slides ONLY (no audio).
// - TikTok Web Stories: automatically routed to TikTok/<Author>/Stories/ with live slide unlock guard.
(() => {
  if (window.__rustyTikTokContentInstalled) return;
  window.__rustyTikTokContentInstalled = true;

  const DEFAULT_CONFIG = ${defaultConfigJson};
  const HISTORY_KEY = 'rustySquirrelDownloadHistory';
  const DOCK_ID = 'rusty-squirrel-tt-dock';
  const STYLE_ID = 'rusty-squirrel-tt-style';
  const DOCK_POS_KEY = 'rusty_tt_dock_pos_v1';
  const DOCK_COLLAPSED_KEY = 'rusty_tt_dock_collapsed_v1';

  let activeConfig = { ...DEFAULT_CONFIG };
  const itemIndex = new Map();
  const stashedIds = new Set();
  const diagLogs = [];
  let scanScheduled = false;
  let dockLogOpen = false;
  let dockTitleEl = null;
  let dockContextEl = null;
  let dockStashBtn = null;
  let dockStatusEl = null;
  let dockLogBodyEl = null;
  let dockLogToggleBtn = null;

  // Run-token + transition unlock guard (prevents stuck "Stashing..." when scrolling or when Story advances)
  let ttDockRunSeq = 0;
  let activeTtDockRunId = 0;
  let activeTtDockPhase = 'idle'; // 'idle' | 'resolve' | 'save'
  let activeTtDockKey = '';
  let ttDockWatchdog = null;
  let lastVisibleContextKey = '';
  let lastVisibleContext = null;

  const I18N = {
    id: {
      dockTitle: 'Rusty · TikTok',
      dockStoryTitle: 'Rusty · TT Story',
      stash: 'Stash',
      stashStory: 'Stash Story',
      stashing: 'Stashing...',
      stashed: 'Stashed',
      retry: 'Coba lagi',
      readyHint: 'Klik Stash pada postingan/video/foto atau tombol Stash di atas untuk item aktif.',
      noActiveItem: 'Buka atau posisikan video, slide foto, atau Story TikTok di layar terlebih dahulu.',
      notIndexed: 'Media belum terindeks — putar sebentar atau muat ulang halaman lalu klik Stash lagi.',
      photoOnlyNote: '{count} foto (tanpa audio)',
      savedToast: '✓ {count} file dari @{user} tersimpan!',
      savedStoryToast: '✓ Story ({count} file) dari @{user} tersimpan!',
      directFallback: '✓ {count} file tersimpan (via unduhan browser — izin Direct Folder belum aktif).',
      bgContinuing: 'Item berpindah — penyimpanan sebelumnya dilanjutkan di latar belakang.',
      watchdogErr: 'Unduhan terlalu lama — tombol direset, silakan klik Stash lagi.',
      reloadedErr: 'Ekstensi baru dimuat ulang — refresh tab ini (F5) lalu coba lagi.',
      folderBtn: 'Folder',
      folderTitle: 'Pilih folder tujuan langsung',
      logBtn: 'Log',
      logTitle: 'Log Diagnostik TikTok',
      copyLog: 'Salin',
      copied: 'Tersalin!',
      sendLog: 'Kirim Log',
      sendingLog: 'Mengirim...',
      sentLog: 'Terkirim!',
      sendLogFail: 'Gagal Kirim',
      clearLog: 'Hapus',
      logEmpty: 'Belum ada log TikTok.',
      collapseTitle: 'Kecilkan dock',
      expandTitle: 'Buka dock Rusty · TikTok',
    },
    en: {
      dockTitle: 'Rusty · TikTok',
      dockStoryTitle: 'Rusty · TT Story',
      stash: 'Stash',
      stashStory: 'Stash Story',
      stashing: 'Stashing...',
      stashed: 'Stashed',
      retry: 'Retry',
      readyHint: 'Click inline Stash on any post or use the Stash button above for the active item.',
      noActiveItem: 'Open or center a TikTok video, photo carousel, or Story on screen first.',
      notIndexed: 'Media not indexed yet — let it play briefly or reload the page, then click Stash.',
      photoOnlyNote: '{count} photos (no audio)',
      savedToast: '✓ Saved {count} file(s) from @{user}!',
      savedStoryToast: '✓ Saved Story ({count} file(s)) from @{user}!',
      directFallback: '✓ Saved {count} file(s) (via browser download — Direct Folder permission needed).',
      bgContinuing: 'Moved to next item — previous save is finishing in the background.',
      watchdogErr: 'Download took too long — button reset, please try Stash again.',
      reloadedErr: 'Extension was reloaded — refresh this tab (F5) and try again.',
      folderBtn: 'Folder',
      folderTitle: 'Choose Direct Folder destination',
      logBtn: 'Log',
      logTitle: 'TikTok Diagnostic Log',
      copyLog: 'Copy',
      copied: 'Copied!',
      sendLog: 'Send Log',
      sendingLog: 'Sending...',
      sentLog: 'Sent!',
      sendLogFail: 'Failed',
      clearLog: 'Clear',
      logEmpty: 'No TikTok logs yet.',
      collapseTitle: 'Collapse dock',
      expandTitle: 'Expand Rusty · TikTok dock',
    },
  };

  function t(key, vars = {}) {
    const lang = activeConfig.language === 'en' ? 'en' : 'id';
    const dict = I18N[lang] || I18N.id;
    let out = dict[key] || I18N.id[key] || key;
    for (const [k, v] of Object.entries(vars)) {
      out = out.replace(new RegExp(\`\\\\{\${k}\\\\}\`, 'g'), String(v));
    }
    return out;
  }

  function createAcornSvg(size) {
    const px = Number(size) || 20;
    return \`<svg width="\${px}" height="\${px}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:block;flex-shrink:0;"><path d="M16 5c0-1.6 1.2-2.8 2.8-3" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round"/><path d="M7.5 13.5C7.5 9.8 11.2 7.5 16 7.5s8.5 2.3 8.5 6c0 .9-.7 1.5-1.6 1.5H9.1c-.9 0-1.6-.6-1.6-1.5Z" fill="#d97706" stroke="#fbbf24" stroke-width="1.3"/><path d="M9.5 15.2h13c-.3 6.2-2.9 10.6-6.5 12.6-3.6-2-6.2-6.4-6.5-12.6Z" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.2"/><circle cx="13.2" cy="19.2" r="1.4" fill="#fef3c7" fill-opacity="0.7"/></svg>\`;
  }

  function sanitizeUser(raw) {
    return String(raw || '')
      .replace(/^@+/, '')
      .replace(/[^A-Za-z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, 64);
  }

  let ttAutoReportTimer = null;

  function dispatchTtDiagnosticLog(trigger, entriesOverride) {
    return new Promise((resolve) => {
      try {
        const list = Array.isArray(entriesOverride) && entriesOverride.length > 0
          ? entriesOverride
          : diagLogs.slice(-25);
        chrome.runtime.sendMessage(
          {
            type: 'RUSTY_SQUIRREL_SEND_DEBUG_LOG',
            platform: 'tiktok',
            trigger: trigger || 'manual',
            pageRoute: window.location.href,
            summary: list[list.length - 1] || 'TikTok diagnostic log',
            entries: list,
          },
          (resp) => {
            if (chrome.runtime.lastError) {
              resolve({ ok: false, error: chrome.runtime.lastError.message });
              return;
            }
            resolve(resp || { ok: false, error: 'no_response' });
          }
        );
      } catch (err) {
        resolve({ ok: false, error: err?.message || 'send_failed' });
      }
    });
  }

  function addTtLog(level, code, detail) {
    const time = new Date().toTimeString().slice(0, 8);
    const line = \`[\${time}] [\${level}] [TT:\${code}]\${detail ? ' ' + String(detail).slice(0, 180) : ''}\`;
    diagLogs.push(line);
    if (diagLogs.length > 250) diagLogs.shift();
    if (dockLogToggleBtn) {
      dockLogToggleBtn.textContent = \`\${t('logBtn')} (\${diagLogs.length})\`;
    }
    if (dockLogOpen && dockLogBodyEl) {
      dockLogBodyEl.textContent = diagLogs.join('\\n');
      dockLogBodyEl.scrollTop = dockLogBodyEl.scrollHeight;
    }
    if (/^(ERR|ERROR|FAIL|WARN)$/i.test(String(level || ''))) {
      clearTimeout(ttAutoReportTimer);
      ttAutoReportTimer = setTimeout(() => {
        dispatchTtDiagnosticLog('auto_error', diagLogs.slice(-18)).catch(() => {});
      }, 3000);
    }
  }

  function setDockStatus(text, tone = 'info') {
    if (!dockStatusEl) return;
    dockStatusEl.textContent = text;
    if (tone === 'error') dockStatusEl.style.color = '#fda4af';
    else if (tone === 'success') dockStatusEl.style.color = '#6ee7b7';
    else if (tone === 'warn') dockStatusEl.style.color = '#fcd34d';
    else dockStatusEl.style.color = '#cbd5e1';
  }

  function parseTikTokHref(href) {
    try {
      const u = new URL(String(href || ''), window.location.origin);
      const host = u.hostname.toLowerCase();
      if (host !== 'tiktok.com' && !host.endsWith('.tiktok.com')) return null;
      const p = u.pathname.replace(/\\/+$/, '');
      const isStoryQ = u.searchParams.get('is_story') === '1' || u.searchParams.get('story') === '1';
      const m = p.match(/^\\/@([^/?#]+)\\/(video|photo|story)\\/(\\d{6,24})(?:\\/|$)/i);
      if (m) {
        const kind = m[2].toLowerCase();
        return {
          username: sanitizeUser(decodeURIComponent(m[1])) || 'tiktok_user',
          itemId: m[3],
          isPhoto: kind === 'photo',
          isStory: kind === 'story' || isStoryQ,
        };
      }
      const sm = p.match(/^\\/story\\/(\\d{6,24})(?:\\/|$)/i);
      if (sm) {
        return { username: '', itemId: sm[1], isPhoto: false, isStory: true };
      }
      const mm = p.match(/^\\/v\\/(\\d{6,24})(?:\\.html)?$/i);
      if (mm) {
        return { username: '', itemId: mm[1], isPhoto: false, isStory: isStoryQ };
      }
    } catch {
      // ignore
    }
    return null;
  }

  function inferExt(url, format, mimeType) {
    const cleanMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
    if (cleanMime === 'video/mp4') return 'mp4';
    if (cleanMime === 'video/webm') return 'webm';
    if (cleanMime === 'image/jpeg' || cleanMime === 'image/jpg') return 'jpg';
    if (cleanMime === 'image/png') return 'png';
    if (cleanMime === 'image/webp') return 'webp';
    try {
      const u = new URL(url);
      const m = u.pathname.match(/\\.([a-z0-9]{2,5})(?:$|:)/i);
      if (m) {
        const l = m[1].toLowerCase();
        if (['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm'].includes(l)) {
          return l === 'jpeg' ? 'jpg' : l;
        }
      }
    } catch {
      // ignore
    }
    return format === 'video' ? 'mp4' : 'jpg';
  }

  function sendRuntimeMessageSafe(payload, timeoutMs = 45000) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => done({ ok: false, error: 'timeout' }), timeoutMs);
      try {
        chrome.runtime.sendMessage(payload, (resp) => {
          const err = chrome.runtime.lastError;
          if (err) {
            const msg = String(err.message || '');
            if (/context invalidated/i.test(msg)) {
              done({ ok: false, code: 'context_invalidated', error: msg });
            } else {
              done({ ok: false, error: msg || 'runtime_error' });
            }
            return;
          }
          done(resp || { ok: false, error: 'empty_response' });
        });
      } catch (err) {
        const msg = String(err?.message || err || 'send_failed');
        done({
          ok: false,
          code: /context invalidated/i.test(msg) ? 'context_invalidated' : 'send_failed',
          error: msg,
        });
      }
    });
  }

  function probeItemFromHook(itemId, anchorEl) {
    return new Promise((resolve) => {
      const reqId = \`tt_probe_\${Date.now()}_\${Math.random().toString(36).slice(2, 7)}\`;
      if (anchorEl && anchorEl.setAttribute) {
        try { anchorEl.setAttribute('data-rusty-tt-probe', '1'); } catch {}
      }
      let settled = false;
      const finish = (item) => {
        if (settled) return;
        settled = true;
        window.removeEventListener('message', onMsg);
        clearTimeout(timer);
        if (anchorEl && anchorEl.removeAttribute) {
          try { anchorEl.removeAttribute('data-rusty-tt-probe'); } catch {}
        }
        resolve(item || null);
      };
      const onMsg = (ev) => {
        if (ev.source !== window || !ev.data) return;
        if (ev.data.type === 'RUSTY_TT_PROBE_RESULT' && ev.data.reqId === reqId) {
          finish(ev.data.item || null);
        }
      };
      const timer = setTimeout(() => finish(null), 1600);
      window.addEventListener('message', onMsg);
      try {
        window.postMessage({ type: 'RUSTY_TT_PROBE_ITEM', reqId, itemId: itemId || '' }, '*');
      } catch {
        finish(null);
      }
    });
  }

  function fetchMediaViaPageHook(urls) {
    return new Promise((resolve) => {
      const reqId = \`tt_fetch_\${Date.now()}_\${Math.random().toString(36).slice(2, 7)}\`;
      let settled = false;
      const finish = (res) => {
        if (settled) return;
        settled = true;
        window.removeEventListener('message', onMsg);
        clearTimeout(timer);
        resolve(res || { ok: false, error: 'hook_timeout' });
      };
      const onMsg = (ev) => {
        if (ev.source !== window || !ev.data) return;
        if (ev.data.type === 'RUSTY_TT_FETCH_MEDIA_RESULT' && ev.data.reqId === reqId) {
          finish(ev.data);
        }
      };
      const timer = setTimeout(() => finish({ ok: false, error: 'hook_fetch_timeout' }), 38000);
      window.addEventListener('message', onMsg);
      try {
        window.postMessage({ type: 'RUSTY_TT_FETCH_MEDIA', reqId, urls }, '*');
      } catch {
        finish({ ok: false, error: 'post_message_failed' });
      }
    });
  }

  function isStoryOverlayElement(el) {
    if (!el) return false;
    const attrText = \`\${el.getAttribute?.('data-e2e') || ''} \${el.getAttribute?.('aria-label') || ''} \${typeof el.className === 'string' ? el.className : ''}\`;
    if (/\\bstory\\b|stories|story-viewer|storyviewer|storyplayer/i.test(attrText)) {
      return true;
    }
    if (el.querySelector?.('[data-e2e*="story" i], [class*="StoryProgress" i], [class*="story-progress" i]')) {
      return true;
    }
    return false;
  }

  function detectContainerAuthor(container) {
    if (!container) return '';
    const authorSelectors = [
      'a[data-e2e="video-author-uniqueid"]',
      'a[data-e2e="browse-username"]',
      '[data-e2e="video-author-uniqueid"]',
      '[data-e2e="browse-username"]',
      'a[href^="/@"]',
    ];
    for (let i = 0; i < authorSelectors.length; i++) {
      const el = container.querySelector(authorSelectors[i]);
      if (!el) continue;
      const href = el.getAttribute('href') || '';
      const hm = href.match(/^\\/@([^/?#]+)/);
      if (hm?.[1]) {
        const clean = sanitizeUser(decodeURIComponent(hm[1]));
        if (clean) return clean;
      }
      const txt = sanitizeUser(el.textContent || '');
      if (txt && txt.length >= 2) return txt;
    }
    return '';
  }

  function detectContainerTarget(container) {
    const pageTarget = parseTikTokHref(window.location.href);
    let itemId = '';
    let username = '';
    let isPhoto = false;
    let isStory = Boolean(pageTarget?.isStory || isStoryOverlayElement(container));

    if (container) {
      // Check data attributes or links inside the card/container
      const directId =
        container.getAttribute?.('data-item-id') ||
        container.getAttribute?.('data-aweme-id') ||
        container.getAttribute?.('id')?.match(/xgwrapper-\\d+-(\\d{10,24})/)?.[1] ||
        '';
      if (/^\\d{10,24}$/.test(directId)) {
        itemId = directId;
      }
      if (!itemId) {
        const vidWrap = container.querySelector?.('[id*="xgwrapper-"], [id^="video-"]');
        const m = vidWrap?.id?.match(/(\\d{15,24})/);
        if (m?.[1]) itemId = m[1];
      }
      if (!itemId) {
        const links = container.querySelectorAll?.('a[href*="/video/"], a[href*="/photo/"], a[href*="/story/"]') || [];
        for (let i = 0; i < links.length; i++) {
          const parsed = parseTikTokHref(links[i].getAttribute('href'));
          if (parsed?.itemId) {
            itemId = parsed.itemId;
            if (parsed.username) username = parsed.username;
            if (parsed.isPhoto) isPhoto = true;
            if (parsed.isStory) isStory = true;
            break;
          }
        }
      }
      if (!username) {
        username = detectContainerAuthor(container);
      }
    }

    if (!itemId && pageTarget?.itemId) {
      itemId = pageTarget.itemId;
      if (!username && pageTarget.username) username = pageTarget.username;
      if (pageTarget.isPhoto) isPhoto = true;
      if (pageTarget.isStory) isStory = true;
    }

    // Also try matching by active <video src> against indexed items
    if (!itemId && container) {
      const vid = container.querySelector?.('video');
      const vSrc = vid?.currentSrc || vid?.src || '';
      if (vSrc && !vSrc.startsWith('blob:')) {
        for (const [id, rec] of itemIndex.entries()) {
          if (rec.media.some((m) => m.url === vSrc || (m.backupUrls || []).includes(vSrc))) {
            itemId = id;
            if (!username) username = rec.username;
            if (rec.isStory) isStory = true;
            if (rec.isPhotoPost) isPhoto = true;
            break;
          }
        }
      }
    }

    const cached = itemId ? itemIndex.get(itemId) : null;
    if (cached) {
      if (!username || username === 'tiktok_user') username = cached.username;
      if (cached.isStory) isStory = true;
      if (cached.isPhotoPost) isPhoto = true;
    }

    return {
      itemId,
      username: username || 'tiktok_user',
      isPhoto,
      isStory,
      container,
    };
  }

  function extractDomFallbackMedia(container, target) {
    const scope = container || document.body;
    const photos = [];
    const seenPhoto = new Set();

    // Check photo carousel slides first (Photo Mode -> photos only, no audio!)
    const imgs = scope.querySelectorAll('img');
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i];
      const src = img.currentSrc || img.src || '';
      if (!src || !/^https?:\\/\\//i.test(src)) continue;
      if (/avatar|profile|p16-sign-va.*c_100x100|c_200x200|tiktok-obj/i.test(src)) continue;
      const r = img.getBoundingClientRect();
      const nw = img.naturalWidth || 0;
      const nh = img.naturalHeight || 0;
      if (Math.max(r.width, nw) < 220 || Math.max(r.height, nh) < 220) continue;
      const alt = String(img.alt || '').toLowerCase();
      if (alt.includes('avatar')) continue;
      if (seenPhoto.has(src)) continue;
      seenPhoto.add(src);
      photos.push({
        id: \`\${target.itemId || 'tt'}_dom_photo_\${photos.length + 1}\`,
        format: 'photo',
        url: src,
        backupUrls: [],
        width: nw || Math.round(r.width),
        height: nh || Math.round(r.height),
        ext: inferExt(src, 'photo', ''),
      });
    }

    if (target.isPhoto && photos.length > 0) {
      return { media: photos, isPhotoPost: true };
    }

    const videos = scope.querySelectorAll('video');
    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      const src = v.currentSrc || v.src || v.querySelector('source')?.src || '';
      if (src && /^https?:\\/\\//i.test(src) && !src.startsWith('blob:')) {
        return {
          media: [
            {
              id: target.itemId || \`tt_dom_vid_\${Date.now()}\`,
              format: 'video',
              url: src,
              backupUrls: [],
              width: v.videoWidth || 0,
              height: v.videoHeight || 0,
              ext: 'mp4',
            },
          ],
          isPhotoPost: false,
        };
      }
    }

    // If no direct video URL found and there are large carousel photos (e.g. Photo Mode or Photo Story)
    if (photos.length > 0 && videos.length === 0) {
      return { media: photos, isPhotoPost: true };
    }

    return { media: [], isPhotoPost: false };
  }

  async function fetchSameOriginDetailFallback(target) {
    if (!target?.itemId || !target?.username || target.username === 'tiktok_user') return null;
    const segment = target.isPhoto ? 'photo' : 'video';
    const detailUrl = \`\${window.location.origin}/@\${encodeURIComponent(target.username)}/\${segment}/\${encodeURIComponent(target.itemId)}\`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => { try { controller.abort(); } catch {} }, 10000);
      const res = await fetch(detailUrl, { credentials: 'include', signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const html = await res.text();
      const m =
        html.match(/<script[^>]*id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\\s\\S]*?)<\\/script>/i) ||
        html.match(/<script[^>]*id=["']SIGI_STATE["'][^>]*>([\\s\\S]*?)<\\/script>/i);
      if (!m?.[1]) return null;
      // Hand off to hook or parse lightweight directly
      const parsed = JSON.parse(m[1]);
      const found = extractLightweightFromParsed(parsed, target.itemId);
      if (found) {
        itemIndex.set(found.itemId, found);
        return found;
      }
    } catch {
      // ignore fallback errors
    }
    return null;
  }

  function extractLightweightFromParsed(rootObj, targetId) {
    const seen = new WeakSet();
    let result = null;
    const walk = (node, depth) => {
      if (result || !node || typeof node !== 'object' || depth > 24 || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) walk(node[i], depth + 1);
        return;
      }
      const id = String(node.id || node.aweme_id || '').trim();
      if (id === targetId && (node.imagePost || node.video)) {
        const isStory = Boolean(node.isStory || node.is_story || node.storyInfo || node.story_info);
        const media = [];
        let isPhotoPost = false;
        if (Array.isArray(node.imagePost?.images) && node.imagePost.images.length > 0) {
          isPhotoPost = true;
          node.imagePost.images.forEach((img, idx) => {
            const urls = [
              ...(Array.isArray(img?.imageURL?.urlList) ? img.imageURL.urlList : []),
              ...(Array.isArray(img?.displayImage?.urlList) ? img.displayImage.urlList : []),
            ].filter((u) => typeof u === 'string' && /^https?:\\/\\//i.test(u));
            if (urls.length > 0) {
              media.push({
                id: \`\${id}_photo_\${idx + 1}\`,
                format: 'photo',
                url: urls[0],
                backupUrls: urls.slice(1, 4),
                width: Number(img.imageWidth) || 0,
                height: Number(img.imageHeight) || 0,
                ext: inferExt(urls[0], 'photo', ''),
              });
            }
          });
        } else if (node.video) {
          const urls = [];
          const pushUrl = (u) => {
            if (typeof u === 'string' && /^https?:\\/\\//i.test(u) && !u.startsWith('blob:') && !urls.includes(u)) {
              urls.push(u);
            }
          };
          if (Array.isArray(node.video.bitrateInfo)) {
            const sorted = [...node.video.bitrateInfo].sort((a, b) => (Number(b?.Bitrate) || 0) - (Number(a?.Bitrate) || 0));
            for (const b of sorted) {
              const list = b?.PlayAddr?.UrlList || [];
              for (const u of list) pushUrl(u);
            }
          }
          if (typeof node.video.playAddr === 'string') pushUrl(node.video.playAddr);
          else if (Array.isArray(node.video.playAddr?.UrlList)) {
            for (const u of node.video.playAddr.UrlList) pushUrl(u);
          }
          if (urls.length > 0) {
            media.push({
              id,
              format: 'video',
              url: urls[0],
              backupUrls: urls.slice(1, 5),
              width: Number(node.video.width) || 0,
              height: Number(node.video.height) || 0,
              ext: 'mp4',
            });
          }
        }
        if (media.length > 0) {
          const username = sanitizeUser(node.author?.uniqueId || node.author || '') || 'tiktok_user';
          const ts = Number(node.createTime || 0);
          const takenAt = Number.isFinite(ts) && ts > 1000000000 ? new Date(ts * 1000).toISOString().slice(0, 10) : '';
          result = { itemId: id, username, takenAt, isStory, isPhotoPost, media };
          return;
        }
      }
      const vals = Object.values(node);
      for (let i = 0; i < vals.length; i++) {
        if (vals[i] && typeof vals[i] === 'object') walk(vals[i], depth + 1);
      }
    };
    walk(rootObj, 0);
    return result;
  }

  function hydrateStashedHistory(entries) {
    if (!Array.isArray(entries)) return;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (!e) continue;
      const pid = String(e.parentMediaId || '');
      if (pid.startsWith('tt_')) {
        stashedIds.add(pid.slice(3));
      } else if (String(e.source || '').startsWith('tt_') && e.shortcode) {
        stashedIds.add(String(e.shortcode));
      }
    }
    syncAllButtonStates();
  }

  function patchInlineBtn(btn, state, labelText) {
    if (!btn) return;
    const iconSlot = btn.querySelector('[data-rs-slot="icon"]');
    const labelSlot = btn.querySelector('[data-rs-slot="label"]');
    if (iconSlot) {
      iconSlot.textContent =
        state === 'stashed' ? '✓' : state === 'busy' ? '⏳' : state === 'error' ? '!' : '↓';
    }
    if (labelSlot && labelText) {
      labelSlot.textContent = labelText;
    }
    if (state === 'stashed') {
      btn.style.background = 'rgba(16,185,129,0.22)';
      btn.style.borderColor = 'rgba(16,185,129,0.55)';
      btn.style.color = '#34d399';
    } else if (state === 'busy') {
      btn.style.background = 'rgba(245,158,11,0.28)';
      btn.style.borderColor = 'rgba(245,158,11,0.65)';
      btn.style.color = '#fbbf24';
    } else if (state === 'error') {
      btn.style.background = 'rgba(244,63,94,0.22)';
      btn.style.borderColor = 'rgba(244,63,94,0.55)';
      btn.style.color = '#fda4af';
    } else {
      btn.style.background = 'rgba(245,158,11,0.16)';
      btn.style.borderColor = 'rgba(245,158,11,0.45)';
      btn.style.color = '#fbbf24';
    }
  }

  function syncAllButtonStates() {
    const btns = document.querySelectorAll('button[data-rusty-tt-id]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      if (b.dataset.rsBusy === '1') continue;
      const id = b.dataset.rustyTtId || '';
      if (id && stashedIds.has(id)) {
        patchInlineBtn(b, 'stashed', t('stashed'));
      } else {
        patchInlineBtn(b, 'idle', t('stash'));
      }
    }
    refreshDockContextUi();
  }

  async function saveItemsForTikTok(items, isStory) {
    const mode = activeConfig.downloadMode || 'browser';
    const source = isStory ? 'tt_story' : 'tt_post';

    // For TikTok videos (outside ZIP mode), prefer MAIN-world session fetch -> SAVE_DATA_ITEM
    // so Referer: tiktok.com + tt_chain_token cookie are ALWAYS included (prevents HTTP 403!).
    if (mode !== 'zip_bundle' && items.length === 1 && items[0].format === 'video') {
      const item = items[0];
      const allUrls = [item.url, ...(Array.isArray(item.backupUrls) ? item.backupUrls : [])];
      const hookRes = await fetchMediaViaPageHook(allUrls);
      if (hookRes?.ok && hookRes.dataUrl) {
        const finalExt = inferExt(hookRes.usedUrl || item.url, 'video', hookRes.mimeType);
        const saveRes = await sendRuntimeMessageSafe(
          {
            type: 'RUSTY_SQUIRREL_SAVE_DATA_ITEM',
            item: { ...item, ext: finalExt },
            dataUrl: hookRes.dataUrl,
            source,
          },
          60000
        );
        if (saveRes?.ok || saveRes?.code === 'context_invalidated') {
          return saveRes;
        }
        addTtLog('WARN', 'tt_data_save_fallback', saveRes?.error || 'fallback_to_bg');
      } else {
        addTtLog('WARN', 'tt_hook_fetch_fallback', hookRes?.error || 'fallback_to_bg');
      }
    }

    // Standard multi-mode dispatch (handles Photo Mode batches, Direct Folder, ZIP Bundle, & fallback video)
    let bgRes;
    if (mode === 'direct_folder') {
      bgRes = await sendRuntimeMessageSafe(
        {
          type: 'RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH',
          items,
          options: { source },
        },
        120000
      );
      if (bgRes?.needsPermission) {
        const fallback = await sendRuntimeMessageSafe(
          {
            type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
            items,
            options: { source, downloadMode: 'browser' },
          },
          120000
        );
        if (fallback?.ok && (fallback.succeededCount || 0) > 0) {
          return { ...fallback, fallbackFromDirect: true };
        }
        bgRes = fallback;
      }
    } else {
      bgRes = await sendRuntimeMessageSafe(
        {
          type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
          items,
          options: { source, downloadMode: mode },
        },
        120000
      );
    }

    if (bgRes?.ok && (bgRes.succeededCount || 0) > 0) {
      return bgRes;
    }

    // Final safety fallback: if background batch failed (e.g. strict CDN 403 on Photo Mode slides),
    // try fetching each slide through the active page session!
    if (mode !== 'zip_bundle' && items.length <= 20) {
      let saved = 0;
      let fallbackFromDirect = false;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const urls = [it.url, ...(Array.isArray(it.backupUrls) ? it.backupUrls : [])];
        const hr = await fetchMediaViaPageHook(urls);
        if (!hr?.ok || !hr.dataUrl) continue;
        const ext = inferExt(hr.usedUrl || it.url, it.format, hr.mimeType);
        const sr = await sendRuntimeMessageSafe(
          {
            type: 'RUSTY_SQUIRREL_SAVE_DATA_ITEM',
            item: { ...it, ext },
            dataUrl: hr.dataUrl,
            source,
          },
          60000
        );
        if (sr?.ok) {
          saved++;
          if (sr.fallbackFromDirect) fallbackFromDirect = true;
        }
      }
      if (saved > 0) {
        return { ok: true, succeededCount: saved, fallbackFromDirect };
      }
    }

    return bgRes || { ok: false, error: 'stash_failed' };
  }

  async function resolveTikTokMediaForTarget(target) {
    let resolved = target?.itemId ? itemIndex.get(target.itemId) || null : null;
    let resolveSrc = resolved ? 'hook_index' : '';

    if (!resolved) {
      resolved = await probeItemFromHook(target?.itemId || '', target?.container || null);
      if (resolved) {
        itemIndex.set(resolved.itemId, resolved);
        resolveSrc = 'react_fiber';
      }
    }

    if (!resolved && target?.itemId) {
      resolved = await fetchSameOriginDetailFallback(target);
      if (resolved) resolveSrc = 'detail_ssr';
    }

    let rawMedia = resolved?.media || [];
    let isPhotoPost = Boolean(resolved?.isPhotoPost || target?.isPhoto);
    let isStory = Boolean(resolved?.isStory || target?.isStory);
    let username =
      (resolved?.username && resolved.username !== 'tiktok_user' ? resolved.username : '') ||
      (target?.username && target.username !== 'tiktok_user' ? target.username : '') ||
      'tiktok_user';
    const itemId = resolved?.itemId || target?.itemId || \`tt_\${Date.now()}\`;
    const takenAt = resolved?.takenAt || new Date().toISOString().slice(0, 10);

    if (rawMedia.length === 0) {
      const domRes = extractDomFallbackMedia(target?.container || document.body, {
        itemId,
        isPhoto: isPhotoPost,
      });
      if (domRes.media.length > 0) {
        rawMedia = domRes.media;
        isPhotoPost = domRes.isPhotoPost;
        resolveSrc = 'dom_fallback';
      }
    }

    // Strict Photo Mode invariant: photos ONLY, never audio!
    if (isPhotoPost) {
      rawMedia = rawMedia.filter((m) => m.format === 'photo');
    }

    return {
      itemId,
      username,
      takenAt,
      isStory,
      isPhotoPost,
      rawMedia,
      resolveSrc: resolveSrc || 'none',
    };
  }

  async function executeStash(target, inlineBtn = null) {
    const isDockTrigger = !inlineBtn;
    let runId = 0;

    if (inlineBtn) {
      if (inlineBtn.dataset.rsBusy === '1') return;
      inlineBtn.dataset.rsBusy = '1';
      patchInlineBtn(inlineBtn, 'busy', t('stashing'));
    } else {
      if (activeTtDockRunId !== 0) return;
      runId = ++ttDockRunSeq;
      activeTtDockRunId = runId;
      activeTtDockPhase = 'resolve';
      activeTtDockKey = lastVisibleContextKey;
      if (dockStashBtn) {
        dockStashBtn.disabled = true;
        dockStashBtn.textContent = \`⏳ \${t('stashing')}\`;
      }
      if (ttDockWatchdog) clearTimeout(ttDockWatchdog);
      ttDockWatchdog = setTimeout(() => {
        if (activeTtDockRunId !== runId) return;
        activeTtDockRunId = 0;
        activeTtDockPhase = 'idle';
        activeTtDockKey = '';
        ttDockWatchdog = null;
        refreshDockContextUi();
        setDockStatus(t('watchdogErr'), 'warn');
        addTtLog('WARN', 'watchdog_reset', 'Dock stash watchdog triggered after 55s');
      }, 55000);
    }

    const isStillActiveDockRun = () => isDockTrigger && activeTtDockRunId === runId;

    try {
      const resolved = await resolveTikTokMediaForTarget(target);
      if (resolved.rawMedia.length === 0) {
        addTtLog('WARN', 'tt_no_media', \`id=\${resolved.itemId} user=@\${resolved.username}\`);
        if (inlineBtn) {
          patchInlineBtn(inlineBtn, 'error', t('retry'));
        }
        if (!isDockTrigger || isStillActiveDockRun()) {
          setDockStatus(t('notIndexed'), 'warn');
        }
        return;
      }

      if (isStillActiveDockRun()) {
        activeTtDockPhase = 'save';
      }

      const items = resolved.rawMedia.map((m, idx) => ({
        id: m.id || \`\${resolved.itemId}_\${idx + 1}\`,
        platform: 'tiktok',
        username: resolved.username,
        category: resolved.isStory ? 'story' : 'post',
        shortcode: resolved.itemId,
        parentMediaId: \`tt_\${resolved.itemId}\`,
        slideIndex: resolved.rawMedia.length > 1 ? idx + 1 : 0,
        format: m.format === 'video' ? 'video' : 'photo',
        url: m.url,
        backupUrls: Array.isArray(m.backupUrls) ? m.backupUrls : [],
        width: m.width || 0,
        height: m.height || 0,
        ext: m.ext || (m.format === 'video' ? 'mp4' : 'jpg'),
        takenAt: resolved.takenAt,
      }));

      addTtLog(
        'INFO',
        'tt_resolved',
        \`id=\${resolved.itemId} user=@\${resolved.username} kind=\${resolved.isStory ? 'story' : resolved.isPhotoPost ? 'photo_slides' : 'video'} items=\${items.length} src=\${resolved.resolveSrc}\`
      );

      const res = await saveItemsForTikTok(items, resolved.isStory);
      if (res?.code === 'context_invalidated') {
        if (inlineBtn) patchInlineBtn(inlineBtn, 'error', t('retry'));
        if (!isDockTrigger || isStillActiveDockRun()) setDockStatus(t('reloadedErr'), 'error');
        return;
      }
      if (!res?.ok) {
        addTtLog('ERR', 'tt_stash_fail', res?.error || 'unknown');
        if (inlineBtn) patchInlineBtn(inlineBtn, 'error', t('retry'));
        if (!isDockTrigger || isStillActiveDockRun()) {
          setDockStatus(\`TikTok Stash: \${res?.error || 'error'}\`, 'error');
        }
        return;
      }

      stashedIds.add(resolved.itemId);
      addTtLog(
        'INFO',
        'tt_stash_ok',
        \`id=\${resolved.itemId} saved=\${items.length} user=@\${resolved.username} story=\${resolved.isStory}\`
      );
      if (inlineBtn) {
        patchInlineBtn(inlineBtn, 'stashed', t('stashed'));
      }
      syncAllButtonStates();
      if (!isDockTrigger || isStillActiveDockRun()) {
        const msg = res.fallbackFromDirect
          ? t('directFallback', { count: items.length })
          : resolved.isStory
            ? t('savedStoryToast', { count: items.length, user: resolved.username })
            : t('savedToast', { count: items.length, user: resolved.username });
        setDockStatus(msg, 'success');
      }
    } catch (err) {
      addTtLog('ERR', 'tt_stash_exception', String(err?.message || err));
      if (inlineBtn) patchInlineBtn(inlineBtn, 'error', t('retry'));
      if (!isDockTrigger || isStillActiveDockRun()) {
        setDockStatus(String(err?.message || err), 'error');
      }
    } finally {
      if (inlineBtn) {
        inlineBtn.dataset.rsBusy = '0';
      } else if (activeTtDockRunId === runId) {
        activeTtDockRunId = 0;
        activeTtDockPhase = 'idle';
        activeTtDockKey = '';
        if (ttDockWatchdog) {
          clearTimeout(ttDockWatchdog);
          ttDockWatchdog = null;
        }
        refreshDockContextUi();
      }
    }
  }

  function unlockDockOnTransition(nextKey) {
    if (activeTtDockRunId === 0 || activeTtDockPhase !== 'save') return;
    if (!nextKey || nextKey === activeTtDockKey) return;
    addTtLog('INFO', 'tt_unlock_transition', \`prev=\${activeTtDockKey} -> next=\${nextKey}\`);
    activeTtDockRunId = 0;
    activeTtDockPhase = 'idle';
    activeTtDockKey = '';
    if (ttDockWatchdog) {
      clearTimeout(ttDockWatchdog);
      ttDockWatchdog = null;
    }
    setDockStatus(t('bgContinuing'), 'info');
    refreshDockContextUi();
  }

  function findActiveVisibleTarget() {
    const vpCx = window.innerWidth / 2;
    const vpCy = window.innerHeight / 2;

    // 1. Check active fullscreen modal / Story / Browse detail dialog first
    const dialogs = document.querySelectorAll('[role="dialog"], [aria-modal="true"], [data-e2e="browse-video"]');
    for (let i = dialogs.length - 1; i >= 0; i--) {
      const dlg = dialogs[i];
      const r = dlg.getBoundingClientRect();
      if (r.width < 200 || r.height < 200) continue;
      const target = detectContainerTarget(dlg);
      if (target.itemId || dlg.querySelector('video') || isStoryOverlayElement(dlg)) {
        return target;
      }
    }

    // 2. Check centered feed item container
    const cards = document.querySelectorAll(
      '[data-e2e="recommend-list-item-container"], [data-e2e="feed-item"], article'
    );
    let bestCard = null;
    let bestDist = Infinity;
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const r = card.getBoundingClientRect();
      if (r.width < 200 || r.height < 200 || r.bottom < 0 || r.top > window.innerHeight) continue;
      const d = Math.hypot(r.left + r.width / 2 - vpCx, r.top + r.height / 2 - vpCy);
      if (d < bestDist) {
        bestDist = d;
        bestCard = card;
      }
    }
    if (bestCard) {
      return detectContainerTarget(bestCard);
    }

    // 3. URL fallback on detail / photo / story routes
    const pageTarget = parseTikTokHref(window.location.href);
    if (pageTarget?.itemId) {
      return detectContainerTarget(document.body);
    }

    // 4. Centered <video> fallback
    const videos = document.querySelectorAll('video');
    let bestVid = null;
    let bestVidDist = Infinity;
    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      const r = v.getBoundingClientRect();
      if (r.width < 150 || r.height < 150 || r.bottom < 0 || r.top > window.innerHeight) continue;
      const d = Math.hypot(r.left + r.width / 2 - vpCx, r.top + r.height / 2 - vpCy);
      if (d < bestVidDist) {
        bestVidDist = d;
        bestVid = v;
      }
    }
    if (bestVid) {
      return detectContainerTarget(bestVid.parentElement?.parentElement || document.body);
    }

    return null;
  }

  function refreshDockContextUi() {
    const ctx = findActiveVisibleTarget();
    lastVisibleContext = ctx;
    const nextKey = ctx
      ? \`\${ctx.itemId || 'dom'}|\${ctx.username}|\${ctx.isStory ? 'story' : ctx.isPhoto ? 'photo' : 'video'}\`
      : '';
    if (nextKey && lastVisibleContextKey && nextKey !== lastVisibleContextKey) {
      unlockDockOnTransition(nextKey);
    }
    lastVisibleContextKey = nextKey;

    if (dockTitleEl) {
      dockTitleEl.textContent = ctx?.isStory ? t('dockStoryTitle') : t('dockTitle');
    }
    if (dockContextEl) {
      if (!ctx) {
        dockContextEl.textContent = t('noActiveItem');
      } else {
        const cached = ctx.itemId ? itemIndex.get(ctx.itemId) : null;
        const kindLabel = ctx.isStory
          ? 'Story'
          : cached?.isPhotoPost || ctx.isPhoto
            ? t('photoOnlyNote', { count: cached?.media?.length || '?' })
            : 'Video (HD)';
        const stashedTag = ctx.itemId && stashedIds.has(ctx.itemId) ? ' · ✓' : '';
        dockContextEl.textContent = \`@\${ctx.username} · \${kindLabel}\${stashedTag}\`;
      }
    }
    if (dockStashBtn && activeTtDockRunId === 0) {
      dockStashBtn.disabled = !ctx;
      const isAlreadyStashed = Boolean(ctx?.itemId && stashedIds.has(ctx.itemId));
      const baseLabel = ctx?.isStory ? t('stashStory') : t('stash');
      dockStashBtn.textContent = isAlreadyStashed ? \`✓ \${t('stashed')}\` : \`↓ \${baseLabel}\`;
      dockStashBtn.style.opacity = ctx ? '1' : '0.55';
    }
  }

  function createInlineStashButton(container, target) {
    const wrap = document.createElement('div');
    wrap.dataset.rustyTtWrap = '1';
    wrap.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;margin:6px 0;flex-shrink:0;position:relative;z-index:5;';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.rustyTtId = target.itemId || '';
    btn.dataset.rsBusy = '0';
    btn.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;border-radius:999px;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.16);color:#fbbf24;font-family:system-ui,-apple-system,sans-serif;font-size:11.5px;font-weight:700;line-height:1;cursor:pointer;white-space:nowrap;flex-shrink:0;box-sizing:border-box;backdrop-filter:blur(6px);';

    const iconSlot = document.createElement('span');
    iconSlot.dataset.rsSlot = 'icon';
    iconSlot.style.pointerEvents = 'none';
    iconSlot.textContent = '↓';
    const labelSlot = document.createElement('span');
    labelSlot.dataset.rsSlot = 'label';
    labelSlot.style.pointerEvents = 'none';
    labelSlot.textContent = target.isStory ? t('stashStory') : t('stash');
    btn.append(iconSlot, labelSlot);

    if (target.itemId && stashedIds.has(target.itemId)) {
      patchInlineBtn(btn, 'stashed', t('stashed'));
    }

    const stopProp = (e) => e.stopPropagation();
    btn.addEventListener('pointerdown', stopProp);
    btn.addEventListener('mousedown', stopProp);
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const freshTarget = detectContainerTarget(container);
      if (freshTarget.itemId) btn.dataset.rustyTtId = freshTarget.itemId;
      executeStash(freshTarget, btn);
    });

    wrap.appendChild(btn);
    return wrap;
  }

  function findActionRailForContainer(container) {
    if (!container) return null;
    const markers = container.querySelectorAll(
      '[data-e2e="like-icon"], [data-e2e="browse-like-icon"], [data-e2e="comment-icon"], [data-e2e="share-icon"]'
    );
    for (let i = 0; i < markers.length; i++) {
      const btn = markers[i].closest('button') || markers[i];
      const rail = btn.parentElement;
      if (rail && rail.children.length >= 2) {
        return rail;
      }
    }
    return null;
  }

  function injectInlineButtons() {
    const containers = document.querySelectorAll(
      '[data-e2e="recommend-list-item-container"], [data-e2e="feed-item"], article, [data-e2e="browse-video"], [role="dialog"]'
    );
    for (let i = 0; i < containers.length; i++) {
      const container = containers[i];
      const rail = findActionRailForContainer(container);
      if (!rail) continue;
      if (rail.querySelector('[data-rusty-tt-wrap="1"]')) continue;
      const target = detectContainerTarget(container);
      if (!target.itemId && !container.querySelector('video, img')) continue;
      rail.appendChild(createInlineStashButton(container, target));
    }
  }

  function ensureTikTokDockResetStyle() {
    if (document.getElementById(STYLE_ID)) return;
    try {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent =
        \`#\${DOCK_ID}, #\${DOCK_ID} * { box-sizing: border-box !important; }\\n\` +
        \`#\${DOCK_ID} * { max-width: 100%; }\`;
      (document.head || document.documentElement).appendChild(st);
    } catch {
      // Inline styles guarantee containment even under strict CSP
    }
  }

  function clampDock(dock) {
    if (!dock) return;
    const rect = dock.getBoundingClientRect();
    const w = rect.width || (dock.dataset.collapsed === '1' ? 38 : 300);
    const h = rect.height || (dock.dataset.collapsed === '1' ? 38 : 96);
    const maxL = Math.max(8, window.innerWidth - w - 8);
    const maxT = Math.max(8, window.innerHeight - h - 8);
    const curL = Number.parseFloat(dock.style.left);
    const curT = Number.parseFloat(dock.style.top);
    if (Number.isFinite(curL)) dock.style.left = \`\${Math.min(maxL, Math.max(8, curL))}px\`;
    if (Number.isFinite(curT)) dock.style.top = \`\${Math.min(maxT, Math.max(8, curT))}px\`;
  }

  function mountTikTokDock() {
    if (document.getElementById(DOCK_ID) || !document.body) return;
    ensureTikTokDockResetStyle();

    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    const COLLAPSED_CSS =
      'position:fixed;z-index:2147483645;width:38px;height:38px;max-width:38px;max-height:38px;padding:0;border-radius:999px;background:rgba(15,23,42,0.92);border:1px solid rgba(245,158,11,0.45);box-shadow:0 8px 24px rgba(0,0,0,0.42);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center;overflow:hidden;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;';
    const EXPANDED_CSS =
      'position:fixed;z-index:2147483645;width:min(324px, calc(100vw - 24px));max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);padding:10px 12px;border-radius:16px;background:rgba(15,23,42,0.94);border:1px solid rgba(245,158,11,0.35);box-shadow:0 12px 32px rgba(0,0,0,0.48);backdrop-filter:blur(14px);color:#f8fafc;display:flex;flex-direction:column;gap:8px;overflow:hidden;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;';

    const acornBtn = document.createElement('button');
    acornBtn.type = 'button';
    acornBtn.title = t('expandTitle');
    acornBtn.style.cssText =
      'width:36px;height:36px;padding:0;border:none;border-radius:999px;background:transparent;display:flex;align-items:center;justify-content:center;cursor:grab;overflow:hidden;flex-shrink:0;';
    acornBtn.innerHTML = createAcornSvg(22);

    const expandedWrap = document.createElement('div');
    expandedWrap.dataset.rustyTtExpanded = '1';
    expandedWrap.style.cssText =
      'display:flex;flex-direction:column;gap:8px;width:100%;min-width:0;max-height:calc(100vh - 44px);overflow-y:auto;overflow-x:hidden;box-sizing:border-box;';

    const headerRow = document.createElement('div');
    headerRow.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;width:100%;min-width:0;cursor:grab;';
    const titleWrap = document.createElement('div');
    titleWrap.style.cssText = 'display:flex;align-items:center;gap:6px;min-width:0;flex:1 1 auto;';
    const miniIconWrap = document.createElement('span');
    miniIconWrap.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;';
    miniIconWrap.innerHTML = createAcornSvg(18);
    dockTitleEl = document.createElement('span');
    dockTitleEl.textContent = t('dockTitle');
    dockTitleEl.style.cssText =
      'font-size:12.5px;font-weight:700;color:#fbbf24;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    titleWrap.append(miniIconWrap, dockTitleEl);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-left:auto;';

    const makeSmallBtn = (label, title) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      if (title) b.title = title;
      b.style.cssText =
        'padding:4px 8px;border-radius:8px;border:1px solid rgba(148,163,184,0.28);background:rgba(30,41,59,0.85);color:#e2e8f0;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;';
      return b;
    };

    const folderBtn = makeSmallBtn(\`📁 \${t('folderBtn')}\`, t('folderTitle'));
    folderBtn.addEventListener('click', () => {
      sendRuntimeMessageSafe({ type: 'RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER' }, 5000);
    });
    dockLogToggleBtn = makeSmallBtn(\`\${t('logBtn')} (\${diagLogs.length})\`, t('logTitle'));
    const collapseBtn = makeSmallBtn('–', t('collapseTitle'));
    actions.append(folderBtn, dockLogToggleBtn, collapseBtn);
    headerRow.append(titleWrap, actions);

    const mainRow = document.createElement('div');
    mainRow.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;width:100%;min-width:0;';

    dockContextEl = document.createElement('div');
    dockContextEl.textContent = t('noActiveItem');
    dockContextEl.style.cssText =
      'font-size:11.5px;font-weight:600;color:#e2e8f0;min-width:0;flex:1 1 130px;overflow-wrap:anywhere;word-break:break-word;';

    dockStashBtn = document.createElement('button');
    dockStashBtn.type = 'button';
    dockStashBtn.textContent = \`↓ \${t('stash')}\`;
    dockStashBtn.style.cssText =
      'padding:6px 12px;border-radius:10px;border:1px solid rgba(245,158,11,0.55);background:linear-gradient(135deg,#f59e0b,#d97706);color:#0f172a;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;flex-shrink:0;';
    dockStashBtn.addEventListener('click', () => {
      const ctx = findActiveVisibleTarget();
      if (!ctx) {
        setDockStatus(t('noActiveItem'), 'warn');
        return;
      }
      executeStash(ctx, null);
    });
    mainRow.append(dockContextEl, dockStashBtn);

    dockStatusEl = document.createElement('div');
    dockStatusEl.textContent = t('readyHint');
    dockStatusEl.style.cssText =
      'font-size:11px;line-height:1.4;color:#cbd5e1;overflow-wrap:anywhere;word-break:break-word;width:100%;';

    const dockLogDrawerEl = document.createElement('div');
    dockLogDrawerEl.style.cssText =
      'display:none;flex-direction:column;gap:6px;padding:8px;border-radius:10px;background:rgba(2,6,23,0.72);border:1px solid rgba(148,163,184,0.2);width:100%;';
    const logHead = document.createElement('div');
    logHead.style.cssText = 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px;';
    const logHeadTitle = document.createElement('span');
    logHeadTitle.textContent = t('logTitle');
    logHeadTitle.style.cssText = 'font-size:11px;font-weight:700;color:#fbbf24;';
    const logBtns = document.createElement('div');
    logBtns.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;';
    const sendBtn = makeSmallBtn(t('sendLog'));
    const copyBtn = makeSmallBtn(t('copyLog'));
    const clearBtn = makeSmallBtn(t('clearLog'));
    sendBtn.addEventListener('click', async () => {
      if (diagLogs.length === 0) return;
      sendBtn.disabled = true;
      sendBtn.textContent = t('sendingLog');
      const res = await dispatchTtDiagnosticLog('manual', diagLogs.slice(-30));
      sendBtn.textContent = res?.ok ? t('sentLog') : t('sendLogFail');
      setTimeout(() => {
        sendBtn.disabled = false;
        sendBtn.textContent = t('sendLog');
      }, 2200);
    });
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(diagLogs.join('\\n') || t('logEmpty'));
        copyBtn.textContent = t('copied');
        setTimeout(() => { copyBtn.textContent = t('copyLog'); }, 1400);
      } catch {
        // ignore
      }
    });
    clearBtn.addEventListener('click', () => {
      diagLogs.length = 0;
      if (dockLogToggleBtn) dockLogToggleBtn.textContent = \`\${t('logBtn')} (0)\`;
      if (dockLogBodyEl) dockLogBodyEl.textContent = t('logEmpty');
    });
    logBtns.append(sendBtn, copyBtn, clearBtn);
    logHead.append(logHeadTitle, logBtns);

    dockLogBodyEl = document.createElement('pre');
    dockLogBodyEl.textContent = t('logEmpty');
    dockLogBodyEl.style.cssText =
      'margin:0;max-height:140px;overflow-y:auto;overflow-x:hidden;white-space:pre-wrap;overflow-wrap:anywhere;font-family:ui-monospace,monospace;font-size:10px;line-height:1.35;color:#cbd5e1;';
    dockLogDrawerEl.append(logHead, dockLogBodyEl);

    expandedWrap.append(headerRow, mainRow, dockStatusEl, dockLogDrawerEl);
    dock.append(acornBtn, expandedWrap);

    const setCollapsed = (collapsed, persist) => {
      dock.dataset.collapsed = collapsed ? '1' : '0';
      const curLeft = dock.style.left;
      const curTop = dock.style.top;
      const curRight = dock.style.right;
      const curBottom = dock.style.bottom;
      dock.style.cssText = collapsed ? COLLAPSED_CSS : EXPANDED_CSS;
      if (curLeft) dock.style.left = curLeft;
      else dock.style.right = curRight || '16px';
      if (curTop) dock.style.top = curTop;
      else dock.style.bottom = curBottom || '16px';
      acornBtn.style.display = collapsed ? 'flex' : 'none';
      expandedWrap.style.display = collapsed ? 'none' : 'flex';
      if (persist) {
        try { localStorage.setItem(DOCK_COLLAPSED_KEY, collapsed ? '1' : '0'); } catch {}
      }
      requestAnimationFrame(() => clampDock(dock));
    };

    const bindDrag = (handleEl, onTap) => {
      let dragging = false;
      let moved = false;
      let startX = 0;
      let startY = 0;
      let origL = 0;
      let origT = 0;
      handleEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (handleEl === headerRow && e.target?.closest?.('button')) return;
        dragging = true;
        moved = false;
        const rect = dock.getBoundingClientRect();
        startX = e.clientX;
        startY = e.clientY;
        origL = rect.left;
        origT = rect.top;
        handleEl.setPointerCapture?.(e.pointerId);
      });
      handleEl.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
        if (!moved) return;
        dock.style.right = 'auto';
        dock.style.bottom = 'auto';
        dock.style.left = \`\${origL + dx}px\`;
        dock.style.top = \`\${origT + dy}px\`;
        clampDock(dock);
      });
      handleEl.addEventListener('pointerup', () => {
        if (!dragging) return;
        dragging = false;
        if (moved) {
          try {
            localStorage.setItem(DOCK_POS_KEY, JSON.stringify({ left: dock.style.left, top: dock.style.top }));
          } catch {}
        } else if (typeof onTap === 'function') {
          onTap();
        }
      });
    };

    bindDrag(acornBtn, () => setCollapsed(false, true));
    bindDrag(headerRow, null);
    collapseBtn.addEventListener('click', () => setCollapsed(true, true));
    dockLogToggleBtn.addEventListener('click', () => {
      dockLogOpen = !dockLogOpen;
      dockLogDrawerEl.style.display = dockLogOpen ? 'flex' : 'none';
      if (dockLogOpen && dockLogBodyEl) {
        dockLogBodyEl.textContent = diagLogs.length ? diagLogs.join('\\n') : t('logEmpty');
        dockLogBodyEl.scrollTop = dockLogBodyEl.scrollHeight;
      }
      requestAnimationFrame(() => clampDock(dock));
    });

    let storedCollapsed = null;
    try { storedCollapsed = localStorage.getItem(DOCK_COLLAPSED_KEY); } catch {}
    const isCollapsedInit = storedCollapsed === '0' ? false : true;
    try {
      const savedPos = JSON.parse(localStorage.getItem(DOCK_POS_KEY) || 'null');
      if (savedPos?.left && savedPos?.top) {
        dock.style.left = savedPos.left;
        dock.style.top = savedPos.top;
      }
    } catch {}
    setCollapsed(isCollapsedInit, false);
    document.body.appendChild(dock);
    requestAnimationFrame(() => clampDock(dock));
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => {
      scanScheduled = false;
      injectInlineButtons();
      refreshDockContextUi();
    });
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;
    if (event.data.type === 'RUSTY_TT_MEDIA_BATCH' && Array.isArray(event.data.items)) {
      for (let i = 0; i < event.data.items.length; i++) {
        const it = event.data.items[i];
        if (it?.itemId && Array.isArray(it.media) && it.media.length > 0) {
          itemIndex.set(it.itemId, it);
        }
      }
      scheduleScan();
    }
  });

  chrome.storage?.local?.get?.(['rustySquirrelConfig', HISTORY_KEY], (stored) => {
    if (stored?.rustySquirrelConfig) {
      activeConfig = { ...DEFAULT_CONFIG, ...stored.rustySquirrelConfig };
    }
    hydrateStashedHistory(stored?.[HISTORY_KEY]);
    mountTikTokDock();
    addTtLog('INFO', 'tt_ready', \`host=\${window.location.hostname} path=\${window.location.pathname}\`);
    try { window.postMessage({ type: 'RUSTY_TT_SCAN_SSR' }, '*'); } catch {}
    scheduleScan();
  });

  chrome.storage?.onChanged?.addListener?.((changes, area) => {
    if (area !== 'local') return;
    if (changes.rustySquirrelConfig?.newValue) {
      activeConfig = { ...DEFAULT_CONFIG, ...changes.rustySquirrelConfig.newValue };
      syncAllButtonStates();
    }
    if (changes[HISTORY_KEY]?.newValue) {
      hydrateStashedHistory(changes[HISTORY_KEY].newValue);
    }
  });

  chrome.runtime?.onMessage?.addListener?.((msg, _sender, sendResponse) => {
    if (msg?.type === 'RUSTY_SQUIRREL_PING_DOCK') {
      mountTikTokDock();
      try { window.postMessage({ type: 'RUSTY_TT_SCAN_SSR' }, '*'); } catch {}
      scheduleScan();
      sendResponse({ ok: true, dockVisible: Boolean(document.getElementById(DOCK_ID)) });
      return true;
    }
    return false;
  });

  // Mouse-wheel & two-finger touchpad swipe slide navigation strictly for TikTok photo carousels
  (() => {
    if (window.__rustyTtPhotoWheelInstalled) return;
    window.__rustyTtPhotoWheelInstalled = true;
    let lastStepAtMs = 0;
    let lastDir = null;
    let pendingDeltaX = 0;
    let lastHorizAtMs = 0;

    function findPhotoCarouselBox(targetEl) {
      let node = targetEl && targetEl.nodeType === 1 ? targetEl : targetEl?.parentElement || null;
      for (let d = 0; d < 10 && node && node !== document.body; d++) {
        if (node.id === DOCK_ID || node.dataset?.rustyTtBtn === '1') return null;
        if (
          node.matches?.('.swiper, .swiper-container, [class*="DivPhotoMode"], [class*="PhotoCarousel"]') ||
          node.querySelector?.('.swiper-button-next, .swiper-button-prev, [data-e2e="photo-next-btn"], [data-e2e="photo-prev-btn"]')
        ) {
          if (node.querySelector('img')) return node;
        }
        node = node.parentElement;
      }
      return null;
    }

    function findTikTokSlideArrow(box, dir) {
      const sel =
        dir === 'next'
          ? '.swiper-button-next, [data-e2e="photo-next-btn"], button[aria-label*="Next" i], button[aria-label*="Berikutnya" i]'
          : '.swiper-button-prev, [data-e2e="photo-prev-btn"], button[aria-label*="Prev" i], button[aria-label*="Back" i], button[aria-label*="Sebelumnya" i]';
      const candidates = Array.from(box.querySelectorAll(sel));
      for (const el of candidates) {
        if (
          el.disabled ||
          el.getAttribute('aria-disabled') === 'true' ||
          el.classList?.contains('swiper-button-disabled')
        ) {
          continue;
        }
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
          continue;
        }
        const r = el.getBoundingClientRect();
        if (r.width >= 12 && r.height >= 12) return el;
      }
      return null;
    }

    window.addEventListener(
      'wheel',
      (e) => {
        if (activeConfig.wheelSlideNavigation === false) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const absX = Math.abs(Number(e.deltaX) || 0);
        const absY = Math.abs(Number(e.deltaY) || 0);
        const isHoriz = absX > absY;
        if (!isHoriz && absY < 6) return;
        if (isHoriz && absX < 2) return;

        const targetEl = e.target && e.target.nodeType === 1 ? e.target : e.target?.parentElement || null;
        if (!targetEl || targetEl.closest(\`#\${DOCK_ID}\`)) return;
        const box = findPhotoCarouselBox(targetEl);
        if (!box) return;

        const nextBtn = findTikTokSlideArrow(box, 'next');
        const prevBtn = findTikTokSlideArrow(box, 'prev');
        if (!nextBtn && !prevBtn) return;

        const nowMs = Date.now();
        let dir;
        if (isHoriz) {
          if (nowMs - lastHorizAtMs > 160 || (pendingDeltaX !== 0 && Math.sign(pendingDeltaX) !== Math.sign(e.deltaX))) {
            pendingDeltaX = 0;
          }
          pendingDeltaX += Number(e.deltaX) || 0;
          lastHorizAtMs = nowMs;
          dir = pendingDeltaX > 0 ? 'next' : 'prev';
        } else {
          pendingDeltaX = 0;
          dir = e.deltaY > 0 ? 'next' : 'prev';
        }

        const targetBtn = dir === 'next' ? nextBtn : prevBtn;
        const cooldownMs = isHoriz ? 380 : 240;
        const boundaryShieldMs = isHoriz ? 300 : 140;
        const elapsed = nowMs - lastStepAtMs;
        if (elapsed >= 0 && elapsed < cooldownMs) {
          if (lastDir === dir && (targetBtn || elapsed < boundaryShieldMs)) {
            e.preventDefault();
            e.stopPropagation();
          }
          return;
        }
        if (!targetBtn) return;

        if (isHoriz && Math.max(absX, Math.abs(pendingDeltaX)) < 16) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        e.preventDefault();
        e.stopPropagation();
        lastStepAtMs = nowMs;
        lastDir = dir;
        pendingDeltaX = 0;
        targetBtn.click();
      },
      { passive: false, capture: true }
    );
  })();

  const observer = new MutationObserver(() => {
    if (!document.getElementById(DOCK_ID)) mountTikTokDock();
    scheduleScan();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => {
    if (!document.getElementById(DOCK_ID)) mountTikTokDock();
    injectInlineButtons();
    refreshDockContextUi();
  }, 1500);
  window.addEventListener('scroll', scheduleScan, { passive: true });
  window.addEventListener('resize', () => clampDock(document.getElementById(DOCK_ID)));
})();
`;

  return {
    ttHookJs,
    ttContentJs,
  };
}
