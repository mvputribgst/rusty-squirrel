/**
 * Generates the dedicated optional Manifest V3 scripts for:
 * - Threads Stash (`th_hook.js` MAIN world + `th_content.js` ISOLATED world)
 * - Twitter / X Stash (`x_hook.js` MAIN world + `x_content.js` ISOLATED world)
 *
 * Kept modular outside `content.js` and `extraPlatformsExtension.ts` so Instagram,
 * WhatsApp Web, and Facebook stay completely isolated.
 */

export interface ThreadsAndXScripts {
  thHookJs: string;
  thContentJs: string;
  xHookJs: string;
  xContentJs: string;
}

export function generateThreadsAndXScripts(params: {
  extensionVersion: string;
  embeddedRustyIconDataUrl: string;
  defaultConfigJson: string;
}): ThreadsAndXScripts {
  const { extensionVersion, embeddedRustyIconDataUrl, defaultConfigJson } = params;

  const thHookJs = `// Rusty Squirrel — Threads MAIN-World GraphQL & SSR Media Sniffer v${extensionVersion}
// 100% local & read-only: passively indexes Threads post media (photos, videos, carousels)
// from Threads' own GraphQL/Relay responses & SSR JSON scripts so inline Stash buttons can
// save original-quality media without making extra requests.
(() => {
  if (window.__rustyThreadsHookInstalled) return;
  window.__rustyThreadsHookInstalled = true;

  const MAX_PAYLOAD_CHARS = 3500000;
  const MAX_POSTS = 400;
  const postsByCode = new Map();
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

  function pickBestVideo(versions) {
    if (!Array.isArray(versions) || versions.length === 0) return null;
    let best = null;
    for (const v of versions) {
      if (!v || typeof v !== 'object') continue;
      const url = normalizeHttpUrl(v.url);
      if (!url || url.startsWith('blob:')) continue;
      const width = Number(v.width) || 0;
      const height = Number(v.height) || 0;
      const score = width * height + (url.includes('.mp4') ? 500 : 0);
      if (!best || score > best.score) best = { url, width, height, score };
    }
    return best ? { url: best.url, width: best.width, height: best.height } : null;
  }

  function pickBestImage(imgObj) {
    const candidates = imgObj && typeof imgObj === 'object' ? imgObj.candidates : null;
    if (!Array.isArray(candidates) || candidates.length === 0) return null;
    let best = null;
    for (const c of candidates) {
      if (!c || typeof c !== 'object') continue;
      const url = normalizeHttpUrl(c.url);
      if (!url || url.startsWith('blob:')) continue;
      const width = Number(c.width) || 0;
      const height = Number(c.height) || 0;
      const score = width * height;
      if (!best || score > best.score) best = { url, width, height, score };
    }
    return best ? { url: best.url, width: best.width, height: best.height } : null;
  }

  function extractSingleSlide(node, fallbackId) {
    if (!node || typeof node !== 'object') return null;
    const vid = pickBestVideo(node.video_versions);
    if (vid) {
      return {
        id: String(node.pk || node.id || fallbackId),
        format: 'video',
        url: vid.url,
        width: vid.width || Number(node.original_width) || 0,
        height: vid.height || Number(node.original_height) || 0,
        ext: 'mp4',
      };
    }
    const img = pickBestImage(node.image_versions2);
    if (img) {
      return {
        id: String(node.pk || node.id || fallbackId),
        format: 'photo',
        url: img.url,
        width: img.width || Number(node.original_width) || 0,
        height: img.height || Number(node.original_height) || 0,
        ext: inferExt(img.url, 'photo'),
      };
    }
    return null;
  }

  function parseMaybeNdjson(text) {
    if (typeof text !== 'string') return text ? [text] : [];
    const cleaned = text.trim().replace(/^for\\s*\\(\\s*;\\s*;\\s*\\)\\s*;\\s*/, '');
    if (!cleaned) return [];
    try {
      return [JSON.parse(cleaned)];
    } catch {
      const out = [];
      for (const line of cleaned.split(/\\r?\\n/)) {
        const t = line.trim();
        if (!t || (t[0] !== '{' && t[0] !== '[')) continue;
        try {
          out.push(JSON.parse(t));
        } catch {
          // skip
        }
      }
      return out;
    }
  }

  function extractPostsFromObject(rootObj) {
    const found = [];
    const seen = new WeakSet();

    const walk = (node, depth) => {
      if (!node || typeof node !== 'object' || depth > 28) return;
      if (seen.has(node)) return;
      seen.add(node);

      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) walk(node[i], depth + 1);
        return;
      }

      const rawCode = typeof node.code === 'string' ? node.code.trim() : '';
      const hasMediaField =
        Array.isArray(node.carousel_media) ||
        Array.isArray(node.video_versions) ||
        Boolean(node.image_versions2 && typeof node.image_versions2 === 'object');

      if (rawCode && /^[A-Za-z0-9_-]{4,64}$/.test(rawCode) && hasMediaField) {
        const media = [];
        const carousel = Array.isArray(node.carousel_media) ? node.carousel_media : [];
        if (carousel.length > 0) {
          for (let i = 0; i < carousel.length; i++) {
            const slide = extractSingleSlide(carousel[i], \`\${rawCode}_\${i + 1}\`);
            if (slide) media.push(slide);
          }
        } else {
          const single = extractSingleSlide(node, rawCode);
          if (single) media.push(single);
        }

        if (media.length > 0) {
          const username = sanitizeUser(node.user?.username || '') || 'threads_user';
          const pk = String(node.pk || node.id || '').split('_')[0] || rawCode;
          const ts = Number(node.taken_at);
          const takenAt =
            Number.isFinite(ts) && ts > 1000000000
              ? new Date(ts * 1000).toISOString().slice(0, 10)
              : '';
          found.push({ code: rawCode, pk, username, takenAt, media });
        }
      }

      const keys = Object.keys(node);
      for (let i = 0; i < keys.length; i++) {
        const val = node[keys[i]];
        if (val && typeof val === 'object') walk(val, depth + 1);
      }
    };

    walk(rootObj, 0);
    return found;
  }

  function rememberAndEmitPosts(posts) {
    if (!Array.isArray(posts) || posts.length === 0) return;
    const changed = [];
    for (const p of posts) {
      if (!p?.code || !Array.isArray(p.media) || p.media.length === 0) continue;
      const prev = postsByCode.get(p.code);
      if (
        !prev ||
        p.media.length > prev.media.length ||
        (prev.username === 'threads_user' && p.username !== 'threads_user')
      ) {
        postsByCode.set(p.code, p);
        changed.push(p);
      }
    }
    while (postsByCode.size > MAX_POSTS) {
      const oldest = postsByCode.keys().next().value;
      if (!oldest) break;
      postsByCode.delete(oldest);
    }
    if (changed.length > 0) {
      try {
        window.postMessage({ type: 'RUSTY_TH_MEDIA_BATCH', posts: changed }, '*');
      } catch {
        // ignore
      }
    }
  }

  function ingestPayloadText(text) {
    if (typeof text !== 'string' || text.length < 40 || text.length > MAX_PAYLOAD_CHARS) return;
    if (
      !text.includes('image_versions2') &&
      !text.includes('video_versions') &&
      !text.includes('carousel_media')
    ) {
      return;
    }
    const roots = parseMaybeNdjson(text);
    const collected = [];
    for (const r of roots) {
      const items = extractPostsFromObject(r);
      for (const it of items) collected.push(it);
    }
    rememberAndEmitPosts(collected);
  }

  function scanInlineSsrScripts(force = false) {
    const now = Date.now();
    if (!force && now - lastSsrScanAt < 2500) return;
    lastSsrScanAt = now;
    try {
      const scripts = document.querySelectorAll('script[type="application/json"], script[data-sjs]');
      for (let i = 0; i < scripts.length; i++) {
        const txt = scripts[i]?.textContent || '';
        if (txt.length > 80 && txt.length <= MAX_PAYLOAD_CHARS) {
          ingestPayloadText(txt);
        }
      }
    } catch {
      // ignore
    }
  }

  function probePostViaReactFiber(code) {
    if (!code) return null;
    try {
      const anchors = document.querySelectorAll(\`a[href*="/post/\${CSS.escape(code)}"], a[href*="/t/\${CSS.escape(code)}"]\`);
      for (let a = 0; a < anchors.length; a++) {
        let cur = anchors[a];
        for (let hop = 0; cur && hop < 14; hop++) {
          const keys = Object.keys(cur);
          for (let k = 0; k < keys.length; k++) {
            const key = keys[k];
            if (!key.startsWith('__reactFiber$') && !key.startsWith('__reactProps$')) continue;
            let fiber = cur[key];
            for (let f = 0; fiber && f < 22; f++) {
              const props = fiber.memoizedProps || fiber.pendingProps || fiber;
              if (props && typeof props === 'object') {
                const items = extractPostsFromObject(props);
                const match = items.find((p) => p.code === code);
                if (match) {
                  rememberAndEmitPosts(items);
                  return match;
                }
              }
              fiber = fiber.return || null;
            }
          }
          cur = cur.parentElement;
        }
      }
    } catch {
      // ignore
    }
    return null;
  }

  function isThreadsApiUrl(url) {
    const s = String(url || '');
    return s.includes('/graphql') || s.includes('/api/v1/') || s.includes('threads.');
  }

  if (typeof window.fetch === 'function') {
    const origFetch = window.fetch.bind(window);
    window.fetch = function (...args) {
      const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      const p = origFetch(...args);
      if (isThreadsApiUrl(reqUrl)) {
        p.then((res) => {
          try {
            if (!res || !res.ok) return;
            const ct = String(res.headers?.get('content-type') || '').toLowerCase();
            if (!ct.includes('json') && !ct.includes('javascript') && !ct.includes('text/plain')) return;
            res
              .clone()
              .text()
              .then((txt) => ingestPayloadText(txt))
              .catch(() => {});
          } catch {
            // ignore
          }
        }).catch(() => {});
      }
      return p;
    };
  }

  if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype) {
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      try {
        this.__rustyThUrl = String(url || '');
      } catch {
        // ignore
      }
      return origOpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function (...args) {
      try {
        if (isThreadsApiUrl(this.__rustyThUrl)) {
          this.addEventListener('load', () => {
            try {
              if (this.status >= 200 && this.status < 400 && typeof this.responseText === 'string') {
                ingestPayloadText(this.responseText);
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
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;
    if (event.data.type === 'RUSTY_TH_PROBE_POST') {
      const reqId = event.data.reqId;
      const code = String(event.data.code || '').trim();
      let post = code ? postsByCode.get(code) || null : null;
      if (!post && code) {
        scanInlineSsrScripts(true);
        post = postsByCode.get(code) || null;
      }
      if (!post && code) {
        post = probePostViaReactFiber(code);
      }
      window.postMessage({ type: 'RUSTY_TH_PROBE_POST_RES', reqId, code, post }, '*');
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(() => scanInlineSsrScripts(true), 200));
  } else {
    setTimeout(() => scanInlineSsrScripts(true), 200);
  }
})();
`;

  const thContentJs = `// Rusty Squirrel — Threads Stash Content Script v${extensionVersion}
// 100% local & opt-in: injects clean inline Stash buttons on Threads media posts +
// a collapsed-by-default Rusty · Threads utility & diagnostic dock.
(() => {
  if (window.__rustyThreadsContentInstalled) return;
  window.__rustyThreadsContentInstalled = true;

  const DEFAULT_CONFIG = ${defaultConfigJson};
  const RUSTY_ICON_URL = ${JSON.stringify(embeddedRustyIconDataUrl)};
  const DOCK_ID = 'rusty-squirrel-th-dock';
  const STYLE_ID = 'rusty-squirrel-th-dock-style';
  const DOCK_COLLAPSED_KEY = 'rusty_squirrel_th_dock_collapsed_v2';
  const DOCK_POS_KEY = 'rusty_squirrel_th_dock_pos_v1';
  const HISTORY_KEY = 'rustySquirrelDownloadHistory';
  const IPC_TIMEOUT_MS = 45000;

  const TH_I18N = {
    id: {
      dockTitle: 'Rusty · Threads',
      stash: 'Stash',
      stashing: 'Menyimpan...',
      stashed: '✓ Stashed',
      retry: 'Coba lagi',
      noMedia: 'Media tidak ditemukan di postingan ini.',
      videoNotReady: 'Video Threads belum termuat di indeks — muat ulang tab (F5) atau buka detail post lalu Stash lagi.',
      readyHint: 'Klik tombol Stash di bawah postingan foto/video Threads untuk menyimpan kualitas asli.',
      savedToast: '✓ {count} file dari @{user} tersimpan!',
      directFallback: '✓ {count} file tersimpan via browser (izin Folder Utama belum aktif).',
      folderBtn: 'Folder',
      folderTitle: 'Atur Folder Utama di Pengaturan',
      collapseTitle: 'Lipat jadi ikon Rusty',
      expandTitle: 'Buka dock Rusty · Threads (seret untuk pindahkan)',
      logBtn: 'Log',
      logTitle: 'Log Diagnostik · Threads',
      copyLog: 'Salin Log',
      copied: 'Tersalin!',
      sendLog: 'Kirim Log',
      sendingLog: 'Mengirim...',
      sentLog: 'Terkirim!',
      sendLogFail: 'Gagal Kirim',
      clearLog: 'Hapus',
      logEmpty: 'Belum ada log Threads.',
      reloadedErr: 'Ekstensi baru dimuat ulang — muat ulang tab Threads (F5) lalu coba lagi.',
    },
    en: {
      dockTitle: 'Rusty · Threads',
      stash: 'Stash',
      stashing: 'Saving...',
      stashed: '✓ Stashed',
      retry: 'Retry',
      noMedia: 'No stashable media found in this post.',
      videoNotReady: 'Threads video stream is not indexed yet — reload tab (F5) or open post detail and click Stash again.',
      readyHint: 'Click the inline Stash button on any Threads photo/video post to save original quality.',
      savedToast: '✓ Saved {count} file(s) from @{user}!',
      directFallback: '✓ Saved {count} file(s) via browser (Unified Folder permission not granted).',
      folderBtn: 'Folder',
      folderTitle: 'Configure Main Folder in Settings',
      collapseTitle: 'Collapse to Rusty icon',
      expandTitle: 'Expand Rusty · Threads dock (drag to move)',
      logBtn: 'Log',
      logTitle: 'Diagnostic Log · Threads',
      copyLog: 'Copy Log',
      copied: 'Copied!',
      sendLog: 'Send Log',
      sendingLog: 'Sending...',
      sentLog: 'Sent!',
      sendLogFail: 'Failed',
      clearLog: 'Clear',
      logEmpty: 'No Threads logs yet.',
      reloadedErr: 'Extension was reloaded — refresh this Threads tab (F5) and try again.',
    },
  };

  let activeConfig = { ...DEFAULT_CONFIG };
  const postIndex = new Map();
  const stashedCodes = new Set();
  const diagLogs = [];
  let dockStatusEl = null;
  let dockLogToggleBtn = null;
  let dockLogBodyEl = null;
  let dockLogDrawerEl = null;
  let dockLogOpen = false;
  let scanScheduled = false;

  function t(key, vars = {}) {
    const lang = activeConfig.language === 'en' ? 'en' : 'id';
    const dict = TH_I18N[lang] || TH_I18N.id;
    let str = dict[key] || TH_I18N.id[key] || key;
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(new RegExp(\`\\\\{\${k}\\\\}\`, 'g'), String(v));
    }
    return str;
  }

  let thAutoReportTimer = null;

  function dispatchThDiagnosticLog(trigger, entriesOverride) {
    const list = Array.isArray(entriesOverride) && entriesOverride.length > 0
      ? entriesOverride
      : diagLogs.slice(-25);
    return sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_SEND_DEBUG_LOG',
        platform: 'threads',
        trigger: trigger || 'manual',
        pageRoute: window.location.href,
        summary: list[list.length - 1] || 'Threads diagnostic log',
        entries: list,
      },
      12000
    );
  }

  function addThLog(level, code, detail) {
    const time = new Date().toTimeString().slice(0, 8);
    const line = \`[\${time}] [TH:\${level}] \${code}\${detail ? ' · ' + detail : ''}\`;
    diagLogs.push(line);
    if (diagLogs.length > 200) diagLogs.shift();
    if (dockLogToggleBtn) dockLogToggleBtn.textContent = \`\${t('logBtn')} (\${diagLogs.length})\`;
    if (dockLogOpen && dockLogBodyEl) {
      dockLogBodyEl.textContent = diagLogs.length ? diagLogs.join('\\n') : t('logEmpty');
      dockLogBodyEl.scrollTop = dockLogBodyEl.scrollHeight;
    }
    if (/^(ERR|ERROR|FAIL|WARN)$/i.test(String(level || ''))) {
      clearTimeout(thAutoReportTimer);
      thAutoReportTimer = setTimeout(() => {
        dispatchThDiagnosticLog('auto_error', diagLogs.slice(-18)).catch(() => {});
      }, 3000);
    }
    sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_LOG_PLATFORM_EVENT',
        platform: 'TH',
        level,
        code,
        detail: String(detail || '').slice(0, 220),
      },
      4000
    ).catch(() => {});
  }

  function setDockStatus(text, tone = 'info') {
    if (!dockStatusEl) return;
    dockStatusEl.textContent = text || t('readyHint');
    dockStatusEl.style.color =
      tone === 'error' ? '#fda4af' : tone === 'success' ? '#6ee7b7' : tone === 'warn' ? '#fcd34d' : '#cbd5e1';
  }

  function sendRuntimeMessageSafe(payload, timeoutMs = IPC_TIMEOUT_MS) {
    return new Promise((resolve) => {
      if (!chrome?.runtime?.id) {
        resolve({ ok: false, code: 'context_invalidated', error: 'context_invalidated' });
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, code: 'timeout', error: 'timeout' });
      }, timeoutMs);
      try {
        chrome.runtime.sendMessage(payload, (response) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const lastErr = chrome.runtime.lastError;
          if (lastErr) {
            const msg = String(lastErr.message || 'runtime_error');
            const invalidated = /context invalidated|receiving end does not exist/i.test(msg);
            resolve({ ok: false, code: invalidated ? 'context_invalidated' : 'runtime_error', error: msg });
            return;
          }
          resolve(response || { ok: false, error: 'empty_response' });
        });
      } catch (err) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ ok: false, code: 'context_invalidated', error: String(err?.message || err) });
      }
    });
  }

  function parseThreadsHref(href) {
    try {
      const u = new URL(href, window.location.origin);
      const m1 = u.pathname.match(/^\\/@([^/?#]+)\\/post\\/([A-Za-z0-9_-]{4,64})(?:\\/|$)/);
      if (m1) return { username: m1[1], code: m1[2] };
      const m2 = u.pathname.match(/^\\/t\\/([A-Za-z0-9_-]{4,64})(?:\\/|$)/);
      if (m2) return { username: '', code: m2[1] };
    } catch {
      // ignore
    }
    return null;
  }

  function probeThreadsPostFromMainWorld(code, timeoutMs = 1500) {
    return new Promise((resolve) => {
      const reqId = \`th_\${Date.now()}_\${Math.random().toString(36).slice(2, 8)}\`;
      let done = false;
      const onMsg = (ev) => {
        if (ev.source !== window || !ev.data) return;
        if (ev.data.type === 'RUSTY_TH_PROBE_POST_RES' && ev.data.reqId === reqId) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          window.removeEventListener('message', onMsg);
          if (ev.data.post?.code) postIndex.set(ev.data.post.code, ev.data.post);
          resolve(ev.data.post || null);
        }
      };
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        window.removeEventListener('message', onMsg);
        resolve(null);
      }, timeoutMs);
      window.addEventListener('message', onMsg);
      window.postMessage({ type: 'RUSTY_TH_PROBE_POST', reqId, code }, '*');
    });
  }

  function hydrateStashedHistory(historyList) {
    if (!Array.isArray(historyList)) return;
    for (const entry of historyList) {
      const src = String(entry?.source || '');
      const pid = String(entry?.parentMediaId || '');
      const sc = String(entry?.shortcode || '');
      if (pid.startsWith('th_')) stashedCodes.add(pid.slice(3));
      if (src.includes('threads') && sc) stashedCodes.add(sc);
    }
    syncAllButtonStates();
  }

  function parseLargestSrcsetUrl(imgEl) {
    const srcset = imgEl?.getAttribute?.('srcset') || '';
    if (!srcset) return imgEl?.currentSrc || imgEl?.src || '';
    let bestUrl = imgEl?.currentSrc || imgEl?.src || '';
    let bestW = 0;
    for (const part of srcset.split(',')) {
      const seg = part.trim().split(/\\s+/);
      if (!seg[0]) continue;
      const wMatch = (seg[1] || '').match(/^(\\d+)w$/i);
      const w = wMatch ? Number(wMatch[1]) : 0;
      if (w >= bestW) {
        bestW = w;
        bestUrl = seg[0];
      }
    }
    return bestUrl;
  }

  function isElementInsideDifferentPost(el, rootCard, ownCode) {
    let cur = el?.parentElement;
    while (cur && cur !== rootCard) {
      const links = cur.querySelectorAll('a[href*="/post/"], a[href*="/t/"]');
      if (links.length > 0 && cur.querySelectorAll('svg').length >= 1) {
        let hasOther = false;
        let hasOwn = false;
        for (let i = 0; i < links.length; i++) {
          const parsed = parseThreadsHref(links[i].getAttribute('href') || '');
          if (!parsed) continue;
          if (parsed.code === ownCode) hasOwn = true;
          else hasOther = true;
        }
        if (hasOther && !hasOwn) return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function extractDomMediaForThreadsCard(card, code) {
    const media = [];
    const seenUrls = new Set();
    let sawBlobVideo = false;

    const videos = card.querySelectorAll('video');
    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      if (isElementInsideDifferentPost(v, card, code)) continue;
      const src = v.currentSrc || v.src || v.querySelector('source')?.src || '';
      if (!src) continue;
      if (src.startsWith('blob:')) {
        sawBlobVideo = true;
        continue;
      }
      if (!src.startsWith('http') || seenUrls.has(src)) continue;
      seenUrls.add(src);
      media.push({
        id: \`\${code}_v\${media.length + 1}\`,
        format: 'video',
        url: src,
        width: v.videoWidth || 0,
        height: v.videoHeight || 0,
        ext: 'mp4',
      });
    }

    const imgs = card.querySelectorAll('img');
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i];
      if (isElementInsideDifferentPost(img, card, code)) continue;
      const rect = img.getBoundingClientRect();
      const natW = img.naturalWidth || 0;
      const natH = img.naturalHeight || 0;
      // Skip avatars, emoji icons, and tiny decorative thumbnails
      if (Math.max(rect.width, natW) < 140 || Math.max(rect.height, natH) < 110) continue;
      if (img.closest('a[href^="/@"]:not([href*="/post/"])') && rect.width <= 96) continue;
      const url = parseLargestSrcsetUrl(img);
      if (!url || !url.startsWith('http') || seenUrls.has(url)) continue;
      // Skip obvious profile pic URLs if tiny square
      if (rect.width <= 96 && rect.height <= 96) continue;
      seenUrls.add(url);
      let ext = 'jpg';
      try {
        const p = new URL(url).pathname.toLowerCase();
        if (p.endsWith('.png')) ext = 'png';
        else if (p.endsWith('.webp')) ext = 'webp';
      } catch {
        // ignore
      }
      media.push({
        id: \`\${code}_p\${media.length + 1}\`,
        format: 'photo',
        url,
        width: natW || Math.round(rect.width) || 0,
        height: natH || Math.round(rect.height) || 0,
        ext,
      });
    }

    return { media, sawBlobVideo };
  }

  function findActionBarInCard(card, ownCode) {
    const candidates = card.querySelectorAll('div');
    let bestRow = null;
    let bestScore = -1;
    for (let i = 0; i < candidates.length; i++) {
      const div = candidates[i];
      if (div.dataset?.rustyThBtnRow === '1') continue;
      if (isElementInsideDifferentPost(div, card, ownCode)) continue;
      const directBtns = Array.from(div.children).filter(
        (ch) =>
          ch.matches?.('button, [role="button"], div') &&
          ch.querySelector?.('svg') &&
          ch.getBoundingClientRect().width < 110 &&
          ch.getBoundingClientRect().height < 64
      );
      if (directBtns.length < 3 || directBtns.length > 6) continue;
      const style = window.getComputedStyle(div);
      if (style.display !== 'flex' && style.display !== 'grid') continue;
      const rect = div.getBoundingClientRect();
      if (rect.height > 72 || rect.height < 20 || rect.width < 110) continue;
      // Prefer lower row inside the card (action bars sit below media)
      const score = directBtns.length * 100 + rect.top;
      if (score > bestScore) {
        bestScore = score;
        bestRow = div;
      }
    }
    return bestRow;
  }

  function findPostCardForLink(linkEl, code) {
    let cur = linkEl.parentElement;
    let bestCard = null;
    for (let hop = 0; cur && cur !== document.body && hop < 12; hop++) {
      const rect = cur.getBoundingClientRect();
      if (rect.width > 240 && rect.height > 80 && rect.height < window.innerHeight * 3.5) {
        // Check how many distinct post permalinks with <time> exist inside cur
        const timeLinks = cur.querySelectorAll('a[href*="/post/"] time, a[href*="/t/"] time');
        const distinctCodes = new Set();
        for (let i = 0; i < timeLinks.length; i++) {
          const a = timeLinks[i].closest('a');
          const parsed = a ? parseThreadsHref(a.getAttribute('href') || '') : null;
          if (parsed?.code) distinctCodes.add(parsed.code);
        }
        if (distinctCodes.size > 1) break;
        const hasActionBar = Boolean(findActionBarInCard(cur, code));
        if (hasActionBar) {
          bestCard = cur;
          // Keep walking 1-2 hops only if media isn't inside yet
          const hasMedia = cur.querySelector('video, img[src*="cdninstagram"], img[src*="fbcdn"]');
          if (hasMedia) break;
        }
      }
      cur = cur.parentElement;
    }
    return bestCard;
  }

  function patchInlineBtn(btn, state, labelText) {
    if (!btn) return;
    btn.dataset.rsState = state;
    const iconSlot = btn.querySelector('[data-rs-slot="icon"]');
    const labelSlot = btn.querySelector('[data-rs-slot="label"]');
    if (iconSlot) {
      iconSlot.textContent = state === 'stashed' ? '✓' : state === 'busy' ? '⏳' : state === 'error' ? '!' : '↓';
    }
    if (labelSlot) {
      labelSlot.textContent = labelText;
    }
    if (state === 'stashed') {
      btn.style.background = 'rgba(16, 185, 129, 0.16)';
      btn.style.borderColor = 'rgba(16, 185, 129, 0.45)';
      btn.style.color = '#10b981';
    } else if (state === 'error') {
      btn.style.background = 'rgba(244, 63, 94, 0.16)';
      btn.style.borderColor = 'rgba(244, 63, 94, 0.45)';
      btn.style.color = '#f43f5e';
    } else if (state === 'busy') {
      btn.style.background = 'rgba(245, 158, 11, 0.18)';
      btn.style.borderColor = 'rgba(245, 158, 11, 0.48)';
      btn.style.color = '#f59e0b';
    } else {
      btn.style.background = 'rgba(245, 158, 11, 0.12)';
      btn.style.borderColor = 'rgba(245, 158, 11, 0.38)';
      btn.style.color = '#f59e0b';
    }
  }

  function syncAllButtonStates() {
    const btns = document.querySelectorAll('button[data-rusty-th-code]');
    for (let i = 0; i < btns.length; i++) {
      const btn = btns[i];
      if (btn.dataset.rsBusy === '1') continue;
      const code = btn.dataset.rustyThCode || '';
      if (stashedCodes.has(code)) {
        patchInlineBtn(btn, 'stashed', t('stashed'));
      } else {
        patchInlineBtn(btn, 'idle', t('stash'));
      }
    }
  }

  async function dispatchBatch(items, sourceTag) {
    const dlMode = activeConfig.downloadMode || 'browser';
    let fallbackFromDirect = false;

    if (dlMode === 'direct_folder') {
      const check = await sendRuntimeMessageSafe({ type: 'RUSTY_SQUIRREL_CHECK_EXT_DIR_HANDLE' }, 8000);
      if (check?.code === 'context_invalidated') return check;
      if (check?.granted) {
        const directRes = await sendRuntimeMessageSafe(
          {
            type: 'RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH',
            items,
            options: { source: sourceTag },
          },
          IPC_TIMEOUT_MS
        );
        if (directRes?.ok && (directRes?.succeededCount ?? items.length) > 0) {
          return { ...directRes, ok: true, usedDirect: true };
        }
        if (directRes?.code === 'context_invalidated') return directRes;
        if (directRes?.needsPermission) {
          fallbackFromDirect = true;
        } else {
          return { ok: false, error: directRes?.results?.[0]?.error || directRes?.error || 'write_error' };
        }
      } else {
        fallbackFromDirect = true;
      }
    }

    const browserRes = await sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
        items,
        options: {
          verifyCompletion: true,
          source: sourceTag,
          downloadMode: dlMode === 'zip_bundle' ? 'zip_bundle' : 'browser',
        },
      },
      IPC_TIMEOUT_MS
    );
    if (browserRes?.code === 'context_invalidated' || browserRes?.code === 'timeout') {
      return browserRes;
    }
    const okCount = Array.isArray(browserRes?.results)
      ? browserRes.results.filter((r) => r.completed).length
      : browserRes?.ok
        ? items.length
        : 0;
    if (!browserRes?.ok || okCount === 0) {
      return {
        ok: false,
        error: browserRes?.results?.[0]?.error || browserRes?.error || 'download_failed',
      };
    }
    return { ...browserRes, ok: true, fallbackFromDirect };
  }

  async function handleThreadsStashClick(btn, card, target) {
    if (btn.dataset.rsBusy === '1') return;
    btn.dataset.rsBusy = '1';
    patchInlineBtn(btn, 'busy', t('stashing'));
    const code = target.code;

    try {
      addThLog('INFO', 'th_stash_start', \`code=\${code} user=@\${target.username || '-'} mode=\${activeConfig.downloadMode || 'browser'}\`);
      let post = postIndex.get(code) || null;
      const domFallback = extractDomMediaForThreadsCard(card, code);

      if (!post || (domFallback.sawBlobVideo && !post.media.some((m) => m.format === 'video'))) {
        const probed = await probeThreadsPostFromMainWorld(code);
        if (probed?.media?.length) post = probed;
      }

      const username = post?.username || target.username || 'threads_user';
      const takenAt = post?.takenAt || new Date().toISOString().slice(0, 10);
      const rawMedia = post?.media?.length ? post.media : domFallback.media;

      if (!rawMedia || rawMedia.length === 0) {
        const msg = domFallback.sawBlobVideo ? t('videoNotReady') : t('noMedia');
        addThLog('WARN', domFallback.sawBlobVideo ? 'th_video_not_indexed' : 'th_no_media', \`code=\${code}\`);
        patchInlineBtn(btn, 'error', t('retry'));
        setDockStatus(msg, 'warn');
        return;
      }

      const items = rawMedia.map((m, idx) => ({
        id: m.id || \`\${code}_\${idx + 1}\`,
        platform: 'threads',
        username,
        category: 'post',
        shortcode: code,
        parentMediaId: \`th_\${code}\`,
        slideIndex: rawMedia.length > 1 ? idx + 1 : 0,
        format: m.format === 'video' ? 'video' : 'photo',
        url: m.url,
        width: m.width || 0,
        height: m.height || 0,
        ext: m.ext || (m.format === 'video' ? 'mp4' : 'jpg'),
        takenAt,
      }));

      addThLog('INFO', 'th_resolved', \`code=\${code} user=@\${username} slides=\${items.length} src=\${post?.media?.length ? 'hook' : 'dom'}\`);
      const res = await dispatchBatch(items, 'threads_stash');
      if (res?.code === 'context_invalidated') {
        patchInlineBtn(btn, 'error', t('retry'));
        setDockStatus(t('reloadedErr'), 'error');
        return;
      }
      if (!res?.ok) {
        addThLog('ERR', 'th_stash_fail', res?.error || 'unknown');
        patchInlineBtn(btn, 'error', t('retry'));
        setDockStatus(\`Threads Stash: \${res?.error || 'error'}\`, 'error');
        return;
      }

      stashedCodes.add(code);
      addThLog('INFO', 'th_stash_ok', \`code=\${code} saved=\${items.length} user=@\${username}\`);
      patchInlineBtn(btn, 'stashed', t('stashed'));
      setDockStatus(
        res.fallbackFromDirect
          ? t('directFallback', { count: items.length })
          : t('savedToast', { count: items.length, user: username }),
        'success'
      );
    } catch (err) {
      addThLog('ERR', 'th_stash_exception', String(err?.message || err));
      patchInlineBtn(btn, 'error', t('retry'));
      setDockStatus(String(err?.message || err), 'error');
    } finally {
      btn.dataset.rsBusy = '0';
    }
  }

  function injectInlineButtonIntoCard(card, target) {
    if (!card || !target?.code) return;
    const existing = card.querySelector(\`button[data-rusty-th-code="\${CSS.escape(target.code)}"]\`);
    if (existing) return;

    const cached = postIndex.get(target.code);
    const domCheck = cached?.media?.length ? null : extractDomMediaForThreadsCard(card, target.code);
    const hasMedia = Boolean(cached?.media?.length || domCheck?.media?.length || domCheck?.sawBlobVideo);
    if (!hasMedia) return;

    const actionBar = findActionBarInCard(card, target.code);
    if (!actionBar) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.rustyThCode = target.code;
    btn.dataset.rsBusy = '0';
    btn.style.cssText =
      'display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 10px;margin-left:6px;border-radius:999px;border:1px solid rgba(245,158,11,0.38);background:rgba(245,158,11,0.12);color:#f59e0b;font-family:system-ui,-apple-system,sans-serif;font-size:11.5px;font-weight:700;line-height:1;cursor:pointer;white-space:nowrap;flex-shrink:0;transition:opacity 0.15s ease,transform 0.12s ease;box-sizing:border-box;';

    const iconSlot = document.createElement('span');
    iconSlot.dataset.rsSlot = 'icon';
    iconSlot.textContent = '↓';
    const labelSlot = document.createElement('span');
    labelSlot.dataset.rsSlot = 'label';
    labelSlot.textContent = t('stash');
    btn.append(iconSlot, labelSlot);

    if (stashedCodes.has(target.code)) {
      patchInlineBtn(btn, 'stashed', t('stashed'));
    }

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleThreadsStashClick(btn, card, target);
    });

    actionBar.appendChild(btn);
  }

  function scanThreadsPosts() {
    const links = document.querySelectorAll('a[href*="/post/"], a[href*="/t/"]');
    const handledCodes = new Set();
    for (let i = 0; i < links.length; i++) {
      const link = links[i];
      if (!link.querySelector('time') && !/^\\/(@[^/]+\\/post|t)\\//.test(window.location.pathname)) {
        continue;
      }
      const target = parseThreadsHref(link.getAttribute('href') || '');
      if (!target?.code || handledCodes.has(target.code)) continue;
      const card = findPostCardForLink(link, target.code);
      if (!card) continue;
      handledCodes.add(target.code);
      injectInlineButtonIntoCard(card, target);
    }
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => {
      scanScheduled = false;
      scanThreadsPosts();
    });
  }

  function ensureThDockResetStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent =
      \`#\${DOCK_ID}, #\${DOCK_ID} * { box-sizing: border-box !important; }\\n\` +
      \`#\${DOCK_ID} * { max-width: 100%; }\`;
    (document.head || document.documentElement).appendChild(st);
  }

  function clampDock(dock) {
    if (!dock) return;
    const rect = dock.getBoundingClientRect();
    const w = rect.width || (dock.dataset.collapsed === '1' ? 38 : 300);
    const h = rect.height || (dock.dataset.collapsed === '1' ? 38 : 64);
    const maxL = Math.max(8, window.innerWidth - w - 8);
    const maxT = Math.max(8, window.innerHeight - h - 8);
    const curL = Number.parseFloat(dock.style.left);
    const curT = Number.parseFloat(dock.style.top);
    if (Number.isFinite(curL)) dock.style.left = \`\${Math.min(maxL, Math.max(8, curL))}px\`;
    if (Number.isFinite(curT)) dock.style.top = \`\${Math.min(maxT, Math.max(8, curT))}px\`;
  }

  function mountThDock() {
    if (document.getElementById(DOCK_ID) || !document.body) return;
    ensureThDockResetStyle();

    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    const COLLAPSED_CSS =
      'position:fixed;z-index:2147483645;width:38px;height:38px;max-width:38px;max-height:38px;padding:0;border-radius:999px;background:rgba(15,23,42,0.92);border:1px solid rgba(245,158,11,0.45);box-shadow:0 8px 24px rgba(0,0,0,0.42);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center;overflow:hidden;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;';
    const EXPANDED_CSS =
      'position:fixed;z-index:2147483645;width:min(320px, calc(100vw - 24px));max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);padding:10px 12px;border-radius:16px;background:rgba(15,23,42,0.94);border:1px solid rgba(245,158,11,0.35);box-shadow:0 12px 32px rgba(0,0,0,0.48);backdrop-filter:blur(14px);color:#f8fafc;display:flex;flex-direction:column;gap:8px;overflow:hidden;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;';

    const acornBtn = document.createElement('button');
    acornBtn.type = 'button';
    acornBtn.title = t('expandTitle');
    acornBtn.style.cssText =
      'width:36px;height:36px;padding:0;border:none;border-radius:999px;background:transparent;display:flex;align-items:center;justify-content:center;cursor:grab;overflow:hidden;flex-shrink:0;';
    const acornImg = document.createElement('img');
    acornImg.src = RUSTY_ICON_URL;
    acornImg.alt = 'Rusty';
    acornImg.draggable = false;
    acornImg.style.cssText = 'width:24px;height:24px;border-radius:6px;pointer-events:none;display:block;';
    acornBtn.appendChild(acornImg);

    const expandedWrap = document.createElement('div');
    expandedWrap.dataset.rustyThExpanded = '1';
    expandedWrap.style.cssText =
      'display:flex;flex-direction:column;gap:8px;width:100%;min-width:0;max-height:calc(100vh - 44px);overflow-y:auto;overflow-x:hidden;';

    const headerRow = document.createElement('div');
    headerRow.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;width:100%;min-width:0;cursor:grab;';
    const titleWrap = document.createElement('div');
    titleWrap.style.cssText = 'display:flex;align-items:center;gap:6px;min-width:0;flex:1 1 auto;';
    const miniImg = document.createElement('img');
    miniImg.src = RUSTY_ICON_URL;
    miniImg.alt = 'Rusty';
    miniImg.draggable = false;
    miniImg.style.cssText = 'width:20px;height:20px;border-radius:5px;flex-shrink:0;';
    const titleEl = document.createElement('span');
    titleEl.textContent = t('dockTitle');
    titleEl.style.cssText = 'font-size:12.5px;font-weight:700;color:#fbbf24;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    titleWrap.append(miniImg, titleEl);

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

    dockLogToggleBtn = makeSmallBtn(\`\${t('logBtn')} (0)\`, t('logTitle'));
    const collapseBtn = makeSmallBtn('–', t('collapseTitle'));
    actions.append(folderBtn, dockLogToggleBtn, collapseBtn);
    headerRow.append(titleWrap, actions);

    dockStatusEl = document.createElement('div');
    dockStatusEl.textContent = t('readyHint');
    dockStatusEl.style.cssText =
      'font-size:11.5px;line-height:1.4;color:#cbd5e1;overflow-wrap:anywhere;word-break:break-word;width:100%;';

    dockLogDrawerEl = document.createElement('div');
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
      const res = await dispatchThDiagnosticLog('manual', diagLogs.slice(-30));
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

    expandedWrap.append(headerRow, dockStatusEl, dockLogDrawerEl);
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
        if (e.button !== 0 || e.target?.closest?.('button') !== handleEl && handleEl !== headerRow) return;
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

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;
    if (event.data.type === 'RUSTY_TH_MEDIA_BATCH' && Array.isArray(event.data.posts)) {
      for (const p of event.data.posts) {
        if (p?.code && Array.isArray(p.media) && p.media.length > 0) {
          postIndex.set(p.code, p);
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
    mountThDock();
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
      mountThDock();
      scheduleScan();
      sendResponse({ ok: true, dockVisible: Boolean(document.getElementById(DOCK_ID)) });
      return true;
    }
    return false;
  });

  // Mouse-wheel slide navigation on Threads multi-slide carousels
  (() => {
    if (window.__rustyThCarouselWheelInstalled) return;
    window.__rustyThCarouselWheelInstalled = true;
    let lastStepAtMs = 0;
    let lastDir = null;

    function findThreadsScroller(targetEl) {
      let node = targetEl && targetEl.nodeType === 1 ? targetEl : targetEl?.parentElement || null;
      for (let d = 0; d < 10 && node && node !== document.body; d++) {
        if (node.id === DOCK_ID || node.dataset?.rustyThBtn === '1') return null;
        if (node.scrollWidth > node.clientWidth + 24) {
          const mediaCount = node.querySelectorAll('img, video').length;
          if (mediaCount >= 2) return node;
        }
        node = node.parentElement;
      }
      return null;
    }

    function findThreadsCarouselArrow(root, dir) {
      const re =
        dir === 'next'
          ? /^(next|berikutnya|selanjutnya|next slide)$/i
          : /^(previous|prev|go back|back|sebelumnya|kembali|previous slide)$/i;
      const btns = Array.from(root.querySelectorAll('button, [role="button"]'));
      for (const b of btns) {
        if (b.disabled || b.getAttribute('aria-disabled') === 'true') continue;
        const lbl = String(
          b.getAttribute('aria-label') ||
            b.getAttribute('title') ||
            b.querySelector('svg')?.getAttribute('aria-label') ||
            ''
        ).trim();
        if (!re.test(lbl)) continue;
        const r = b.getBoundingClientRect();
        if (r.width >= 14 && r.height >= 14) return b;
      }
      return null;
    }

    window.addEventListener(
      'wheel',
      (e) => {
        if (activeConfig.wheelSlideNavigation === false) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || Math.abs(e.deltaY) < 6) return;
        const targetEl = e.target && e.target.nodeType === 1 ? e.target : e.target?.parentElement || null;
        if (!targetEl || targetEl.closest(\`#\${DOCK_ID}\`)) return;
        const scroller = findThreadsScroller(targetEl);
        if (!scroller) return;

        const dir = e.deltaY > 0 ? 'next' : 'prev';
        const maxLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
        const canNext = scroller.scrollLeft < maxLeft - 6;
        const canPrev = scroller.scrollLeft > 6;
        const canMove = dir === 'next' ? canNext : canPrev;

        const nowMs = Date.now();
        const elapsed = nowMs - lastStepAtMs;
        if (elapsed >= 0 && elapsed < 240) {
          if (lastDir === dir && (canMove || elapsed < 140)) {
            e.preventDefault();
            e.stopPropagation();
          }
          return;
        }
        if (!canMove) return;

        e.preventDefault();
        e.stopPropagation();
        lastStepAtMs = nowMs;
        lastDir = dir;

        const wrap = scroller.parentElement || scroller;
        const arrowBtn = findThreadsCarouselArrow(wrap, dir);
        if (arrowBtn) {
          arrowBtn.click();
        } else {
          const step = Math.max(240, Math.round(scroller.clientWidth * 0.85));
          scroller.scrollBy({ left: dir === 'next' ? step : -step, behavior: 'smooth' });
        }
      },
      { passive: false, capture: true }
    );
  })();

  const observer = new MutationObserver(() => {
    if (!document.getElementById(DOCK_ID)) mountThDock();
    scheduleScan();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('resize', () => clampDock(document.getElementById(DOCK_ID)));
})();
`;

  const xHookJs = `// Rusty Squirrel — Twitter/X MAIN-World GraphQL Media Sniffer v${extensionVersion}
// 100% local & read-only: passively extracts photo orig URLs and highest-bitrate MP4 video/GIF
// variants from X's own GraphQL/API responses, strictly keyed per tweetId (zero quote-tweet bleed).
(() => {
  if (window.__rustyXHookInstalled) return;
  window.__rustyXHookInstalled = true;

  const MAX_PAYLOAD_CHARS = 4000000;
  const MAX_TWEETS = 600;
  const tweetsById = new Map();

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

  function upgradeImageToOrig(rawUrl) {
    const str = String(rawUrl || '').trim();
    if (!str) return '';
    try {
      const parsed = new URL(str);
      if (parsed.hostname.toLowerCase() !== 'pbs.twimg.com' || !parsed.pathname.includes('/media/')) {
        return str;
      }
      let pathname = parsed.pathname.replace(/:[a-z0-9_]+$/i, '');
      const extMatch = pathname.match(/\\.([a-z0-9]{2,5})$/i);
      let format = parsed.searchParams.get('format') || '';
      if (extMatch) {
        if (!format) format = extMatch[1].toLowerCase();
        pathname = pathname.slice(0, -extMatch[0].length);
      }
      if (!format || format === 'jpeg') format = 'jpg';
      parsed.pathname = pathname;
      parsed.searchParams.set('format', format);
      parsed.searchParams.set('name', 'orig');
      return parsed.toString();
    } catch {
      return str;
    }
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
        if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'webm'].includes(l)) {
          return l === 'jpeg' ? 'jpg' : l;
        }
      }
    } catch {
      // ignore
    }
    return format === 'video' ? 'mp4' : 'jpg';
  }

  function pickBestMp4Variant(variants) {
    if (!Array.isArray(variants) || variants.length === 0) return null;
    let best = null;
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      if (!v || typeof v !== 'object') continue;
      const ct = String(v.content_type || '').toLowerCase();
      const url = normalizeHttpUrl(v.url);
      if (!url || ct !== 'video/mp4') continue;
      const bitrate = Number(v.bitrate) || 0;
      if (!best || bitrate > best.bitrate) best = { url, bitrate };
    }
    return best;
  }

  function parseCreatedDate(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return '';
    const ts = Date.parse(raw);
    return Number.isFinite(ts) ? new Date(ts).toISOString().slice(0, 10) : '';
  }

  function extractUsername(node) {
    const userResult = node?.core?.user_results?.result;
    const raw =
      userResult?.core?.screen_name ||
      userResult?.legacy?.screen_name ||
      node?.user?.screen_name ||
      '';
    return sanitizeUser(raw);
  }

  function parseMediaArray(rawMediaList, tweetId) {
    const media = [];
    const seenUrls = new Set();
    for (let i = 0; i < rawMediaList.length; i++) {
      const m = rawMediaList[i];
      if (!m || typeof m !== 'object') continue;
      const mType = String(m.type || 'photo').toLowerCase();
      const width = Number(m.original_info?.width || m.width) || 0;
      const height = Number(m.original_info?.height || m.height) || 0;
      const mediaId = String(m.id_str || m.id || \`\${tweetId}_\${i + 1}\`);

      if (mType === 'video' || mType === 'animated_gif') {
        const best = pickBestMp4Variant(m.video_info?.variants);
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
        const rawUrl = normalizeHttpUrl(m.media_url_https || m.media_url);
        if (rawUrl) {
          const origUrl = upgradeImageToOrig(rawUrl);
          if (origUrl && !seenUrls.has(origUrl)) {
            seenUrls.add(origUrl);
            media.push({
              id: mediaId,
              format: 'photo',
              mediaType: 'photo',
              url: origUrl,
              width,
              height,
              ext: inferExt(origUrl, 'photo'),
            });
          }
        }
      }
    }
    return media;
  }

  function extractUnifiedCardMedia(node, tweetId) {
    const cardLegacy = node?.card?.legacy || node?.card;
    const bindings = cardLegacy?.binding_values;
    if (!Array.isArray(bindings)) return [];
    for (let i = 0; i < bindings.length; i++) {
      const b = bindings[i];
      if (!b || b.key !== 'unified_card') continue;
      const rawJson = typeof b.value?.string_value === 'string' ? b.value.string_value : '';
      if (!rawJson) continue;
      try {
        const parsed = JSON.parse(rawJson);
        const entities = parsed?.media_entities;
        if (entities && typeof entities === 'object') {
          const list = Array.isArray(entities) ? entities : Object.values(entities);
          const media = parseMediaArray(list, tweetId);
          if (media.length > 0) return media;
        }
      } catch {
        // ignore malformed card JSON
      }
    }
    return [];
  }

  function extractTweetsFromObject(rootObj) {
    const found = [];
    const seen = new WeakSet();

    const walk = (node, depth) => {
      if (!node || typeof node !== 'object' || depth > 30) return;
      if (seen.has(node)) return;
      seen.add(node);

      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) walk(node[i], depth + 1);
        return;
      }

      const legacy = node.legacy && typeof node.legacy === 'object' ? node.legacy : null;
      if (legacy) {
        const tweetId = String(legacy.id_str || node.rest_id || '').trim();
        const rawMediaList = Array.isArray(legacy.extended_entities?.media)
          ? legacy.extended_entities.media
          : Array.isArray(legacy.entities?.media)
            ? legacy.entities.media
            : [];

        if (/^\\d{6,24}$/.test(tweetId)) {
          let media = rawMediaList.length > 0 ? parseMediaArray(rawMediaList, tweetId) : [];
          if (media.length === 0) {
            media = extractUnifiedCardMedia(node, tweetId);
          }
          if (media.length > 0) {
            found.push({
              tweetId,
              username: extractUsername(node) || 'x_user',
              takenAt: parseCreatedDate(legacy.created_at),
              media,
            });
          }
        }
      } else if (Array.isArray(node.mediaDetails) && node.mediaDetails.length > 0) {
        const tweetId = String(node.id_str || node.rest_id || '').trim();
        if (/^\\d{6,24}$/.test(tweetId)) {
          const media = parseMediaArray(node.mediaDetails, tweetId);
          if (media.length > 0) {
            found.push({
              tweetId,
              username: extractUsername(node) || 'x_user',
              takenAt: parseCreatedDate(node.created_at),
              media,
            });
          }
        }
      }

      const keys = Object.keys(node);
      for (let i = 0; i < keys.length; i++) {
        const val = node[keys[i]];
        if (val && typeof val === 'object') walk(val, depth + 1);
      }
    };

    walk(rootObj, 0);
    return found;
  }

  function rememberAndEmitTweets(tweets) {
    if (!Array.isArray(tweets) || tweets.length === 0) return;
    const changed = [];
    for (let i = 0; i < tweets.length; i++) {
      const tw = tweets[i];
      if (!tw?.tweetId || !Array.isArray(tw.media) || tw.media.length === 0) continue;
      const prev = tweetsById.get(tw.tweetId);
      if (
        !prev ||
        tw.media.length > prev.media.length ||
        (prev.username === 'x_user' && tw.username !== 'x_user')
      ) {
        tweetsById.set(tw.tweetId, tw);
        changed.push(tw);
      }
    }
    while (tweetsById.size > MAX_TWEETS) {
      const oldest = tweetsById.keys().next().value;
      if (!oldest) break;
      tweetsById.delete(oldest);
    }
    if (changed.length > 0) {
      try {
        window.postMessage({ type: 'RUSTY_X_MEDIA_BATCH', tweets: changed }, '*');
      } catch {
        // ignore
      }
    }
  }

  function ingestParsedObject(parsed) {
    if (!parsed || typeof parsed !== 'object') return;
    try {
      rememberAndEmitTweets(extractTweetsFromObject(parsed));
    } catch {
      // ignore
    }
  }

  function ingestJsonText(text) {
    if (typeof text !== 'string' || text.length < 40 || text.length > MAX_PAYLOAD_CHARS) return;
    if (
      !text.includes('extended_entities') &&
      !text.includes('video_info') &&
      !text.includes('media_url_https') &&
      !text.includes('unified_card') &&
      !text.includes('mediaDetails')
    ) {
      return;
    }
    try {
      const parsed = JSON.parse(text);
      ingestParsedObject(parsed);
    } catch {
      // ignore non-JSON
    }
  }

  function probeElementFiberForTweet(el, tweetId) {
    if (!el) return null;
    const keys = Object.keys(el);
    for (let k = 0; k < keys.length; k++) {
      const key = keys[k];
      if (!key.startsWith('__reactFiber$') && !key.startsWith('__reactProps$')) continue;
      let fiber = el[key];
      for (let f = 0; fiber && f < 36; f++) {
        const candidates = [fiber.memoizedProps, fiber.pendingProps, fiber.memoizedState];
        for (let c = 0; c < candidates.length; c++) {
          const obj = candidates[c];
          if (obj && typeof obj === 'object') {
            const items = extractTweetsFromObject(obj);
            if (items.length > 0) {
              rememberAndEmitTweets(items);
              const match = items.find((tw) => tw.tweetId === tweetId);
              if (match) return match;
            }
          }
        }
        fiber = fiber.return || null;
      }
    }
    return null;
  }

  function probeTweetViaReactFiber(tweetId) {
    if (!tweetId) return null;
    try {
      const matchedNodes = [];
      const fallbackNodes = [];
      const articles = document.querySelectorAll('article[data-testid="tweet"]');
      for (let i = 0; i < articles.length; i++) {
        const art = articles[i];
        if (art.querySelector(\`a[href*="/status/\${CSS.escape(tweetId)}"]\`)) {
          matchedNodes.push(art);
          const vp = art.querySelector('[data-testid="videoPlayer"], [data-testid="videoComponent"]');
          if (vp) matchedNodes.push(vp);
        } else {
          fallbackNodes.push(art);
        }
      }
      const modals = document.querySelectorAll('[aria-modal="true"]');
      for (let i = 0; i < modals.length; i++) {
        matchedNodes.push(modals[i]);
        const vp = modals[i].querySelector('[data-testid="videoPlayer"], [data-testid="videoComponent"]');
        if (vp) matchedNodes.push(vp);
      }

      for (let i = 0; i < matchedNodes.length; i++) {
        const hit = probeElementFiberForTweet(matchedNodes[i], tweetId);
        if (hit) return hit;
      }
      for (let i = 0; i < fallbackNodes.length; i++) {
        const hit = probeElementFiberForTweet(fallbackNodes[i], tweetId);
        if (hit) return hit;
      }
    } catch {
      // ignore
    }
    return tweetsById.get(tweetId) || null;
  }

  function isXApiUrl(url) {
    const s = String(url || '');
    return (
      s.includes('/i/api/') ||
      s.includes('/graphql/') ||
      s.includes('/2/timeline/') ||
      s.includes('api.x.com') ||
      s.includes('api.twitter.com')
    );
  }

  if (typeof window.fetch === 'function') {
    const origFetch = window.fetch.bind(window);
    window.fetch = function (...args) {
      const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      const p = origFetch(...args);
      if (isXApiUrl(reqUrl)) {
        p.then((res) => {
          try {
            if (!res || !res.ok) return;
            const ct = String(res.headers?.get('content-type') || '').toLowerCase();
            if (ct && (ct.startsWith('image/') || ct.startsWith('video/') || ct.startsWith('audio/') || ct.startsWith('font/'))) {
              return;
            }
            res
              .clone()
              .text()
              .then((txt) => ingestJsonText(txt))
              .catch(() => {});
          } catch {
            // ignore
          }
        }).catch(() => {});
      }
      return p;
    };
  }

  if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype) {
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      try {
        this.__rustyXUrl = String(url || '');
      } catch {
        // ignore
      }
      return origOpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function (...args) {
      try {
        if (isXApiUrl(this.__rustyXUrl)) {
          this.addEventListener('load', () => {
            try {
              if (this.status < 200 || this.status >= 400) return;
              const rType = String(this.responseType || '').toLowerCase();
              if (rType === 'json') {
                if (this.response && typeof this.response === 'object') {
                  ingestParsedObject(this.response);
                }
              } else if (rType === '' || rType === 'text') {
                if (typeof this.responseText === 'string') {
                  ingestJsonText(this.responseText);
                }
              } else if (rType === 'arraybuffer' && this.response instanceof ArrayBuffer) {
                if (this.response.byteLength > 40 && this.response.byteLength <= MAX_PAYLOAD_CHARS) {
                  ingestJsonText(new TextDecoder('utf-8').decode(this.response));
                }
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
  }

  // Bootstrap from __INITIAL_STATE__ if already embedded by X SSR
  try {
    if (window.__INITIAL_STATE__ && typeof window.__INITIAL_STATE__ === 'object') {
      ingestParsedObject(window.__INITIAL_STATE__);
    }
  } catch {
    // ignore
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;
    if (event.data.type === 'RUSTY_X_PROBE_TWEET') {
      const reqId = event.data.reqId;
      const tweetId = String(event.data.tweetId || '').trim();
      let tweet = tweetId ? tweetsById.get(tweetId) || null : null;
      if (!tweet && tweetId) {
        tweet = probeTweetViaReactFiber(tweetId);
      }
      window.postMessage({ type: 'RUSTY_X_PROBE_TWEET_RES', reqId, tweetId, tweet }, '*');
    }
  });
})();
`;

  const xContentJs = `// Rusty Squirrel — Twitter / X Stash Content Script v${extensionVersion}
// 100% local & opt-in: injects inline Stash buttons on media Tweets (strict quote-tweet isolation)
// + Lightbox support + syndication fallback + collapsed-by-default Rusty · X dock.
(() => {
  if (window.__rustyXContentInstalled) return;
  window.__rustyXContentInstalled = true;

  const DEFAULT_CONFIG = ${defaultConfigJson};
  const DOCK_ID = 'rusty-squirrel-x-dock';
  const STYLE_ID = 'rusty-squirrel-x-dock-style';
  const DOCK_COLLAPSED_KEY = 'rusty_squirrel_x_dock_collapsed_v2';
  const DOCK_POS_KEY = 'rusty_squirrel_x_dock_pos_v1';
  const HISTORY_KEY = 'rustySquirrelDownloadHistory';
  const IPC_TIMEOUT_MS = 45000;

  const X_I18N = {
    id: {
      dockTitle: 'Rusty · X',
      stash: 'Stash',
      stashing: 'Menyimpan...',
      stashed: '✓ Stashed',
      retry: 'Coba lagi',
      noMedia: 'Media tidak ditemukan pada tweet ini.',
      videoNotIndexed: 'Video/GIF X belum tertangkap indeks (tab dibuka sebelum izin aktif) — muat ulang tab (F5) atau buka detail tweet lalu klik Stash lagi.',
      readyHint: 'Klik tombol Stash di bilah bawah tweet foto/video/GIF untuk menyimpan resolusi asli.',
      savedToast: '✓ {count} file dari @{user} tersimpan!',
      directFallback: '✓ {count} file tersimpan via browser (izin Folder Utama belum aktif).',
      folderBtn: 'Folder',
      folderTitle: 'Atur Folder Utama di Pengaturan',
      collapseTitle: 'Lipat jadi ikon Rusty',
      expandTitle: 'Buka dock Rusty · X (seret untuk pindahkan)',
      logBtn: 'Log',
      logTitle: 'Log Diagnostik · Twitter/X',
      copyLog: 'Salin Log',
      copied: 'Tersalin!',
      sendLog: 'Kirim Log',
      sendingLog: 'Mengirim...',
      sentLog: 'Terkirim!',
      sendLogFail: 'Gagal Kirim',
      clearLog: 'Hapus',
      logEmpty: 'Belum ada log Twitter/X.',
      reloadedErr: 'Ekstensi baru dimuat ulang — muat ulang tab X (F5) lalu coba lagi.',
    },
    en: {
      dockTitle: 'Rusty · X',
      stash: 'Stash',
      stashing: 'Saving...',
      stashed: '✓ Stashed',
      retry: 'Retry',
      noMedia: 'No stashable media found in this tweet.',
      videoNotIndexed: 'X video/GIF is not indexed yet (tab loaded before permission was active) — reload tab (F5) or open tweet detail and click Stash again.',
      readyHint: 'Click the inline Stash button on any photo/video/GIF tweet to save original quality.',
      savedToast: '✓ Saved {count} file(s) from @{user}!',
      directFallback: '✓ Saved {count} file(s) via browser (Unified Folder permission not granted).',
      folderBtn: 'Folder',
      folderTitle: 'Configure Main Folder in Settings',
      collapseTitle: 'Collapse to Rusty icon',
      expandTitle: 'Expand Rusty · X dock (drag to move)',
      logBtn: 'Log',
      logTitle: 'Diagnostic Log · Twitter/X',
      copyLog: 'Copy Log',
      copied: 'Copied!',
      sendLog: 'Send Log',
      sendingLog: 'Sending...',
      sentLog: 'Sent!',
      sendLogFail: 'Failed',
      clearLog: 'Clear',
      logEmpty: 'No Twitter/X logs yet.',
      reloadedErr: 'Extension was reloaded — refresh this X tab (F5) and try again.',
    },
  };

  let activeConfig = { ...DEFAULT_CONFIG };
  const tweetIndex = new Map();
  const stashedIds = new Set();
  const diagLogs = [];
  let dockStatusEl = null;
  let dockLogToggleBtn = null;
  let dockLogBodyEl = null;
  let dockLogDrawerEl = null;
  let dockLogOpen = false;
  let scanScheduled = false;

  function createAcornSvg(size = 20) {
    return (
      \`<svg width="\${size}" height="\${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:block;flex-shrink:0;pointer-events:none;">\` +
      '<path d="M12 3.2C12 2.5 12.6 2 13.4 2C14.1 2 14.7 2.4 14.9 3.1C14.1 3.4 13.4 4.1 13.1 5.1H11.5C11.6 4.3 11.8 3.7 12 3.2Z" fill="#d97706"/>' +
      '<path d="M5.2 9.4C5.2 6.5 8.1 4.8 12 4.8C15.9 4.8 18.8 6.5 18.8 9.4C18.8 10.3 18.2 10.9 17.2 10.9H6.8C5.8 10.9 5.2 10.3 5.2 9.4Z" fill="#92400e"/>' +
      '<path d="M6.9 10.9H17.1V13.4C17.1 17.3 14.8 20.4 12 21.8C9.2 20.4 6.9 17.3 6.9 13.4V10.9Z" fill="#f59e0b"/>' +
      '<path d="M9.4 13.1C9.4 15.6 10.4 17.7 12 19.2" stroke="#fef3c7" stroke-width="1.35" stroke-linecap="round" opacity="0.65"/>' +
      '</svg>'
    );
  }

  function t(key, vars = {}) {
    const lang = activeConfig.language === 'en' ? 'en' : 'id';
    const dict = X_I18N[lang] || X_I18N.id;
    let str = dict[key] || X_I18N.id[key] || key;
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(new RegExp(\`\\\\{\${k}\\\\}\`, 'g'), String(v));
    }
    return str;
  }

  let xAutoReportTimer = null;

  function dispatchXDiagnosticLog(trigger, entriesOverride) {
    const list = Array.isArray(entriesOverride) && entriesOverride.length > 0
      ? entriesOverride
      : diagLogs.slice(-25);
    return sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_SEND_DEBUG_LOG',
        platform: 'x',
        trigger: trigger || 'manual',
        pageRoute: window.location.href,
        summary: list[list.length - 1] || 'X diagnostic log',
        entries: list,
      },
      12000
    );
  }

  function addXLog(level, code, detail) {
    const time = new Date().toTimeString().slice(0, 8);
    const line = \`[\${time}] [X:\${level}] \${code}\${detail ? ' · ' + detail : ''}\`;
    diagLogs.push(line);
    if (diagLogs.length > 200) diagLogs.shift();
    if (dockLogToggleBtn) dockLogToggleBtn.textContent = \`\${t('logBtn')} (\${diagLogs.length})\`;
    if (dockLogOpen && dockLogBodyEl) {
      dockLogBodyEl.textContent = diagLogs.length ? diagLogs.join('\\n') : t('logEmpty');
      dockLogBodyEl.scrollTop = dockLogBodyEl.scrollHeight;
    }
    if (/^(ERR|ERROR|FAIL|WARN)$/i.test(String(level || ''))) {
      clearTimeout(xAutoReportTimer);
      xAutoReportTimer = setTimeout(() => {
        dispatchXDiagnosticLog('auto_error', diagLogs.slice(-18)).catch(() => {});
      }, 3000);
    }
    sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_LOG_PLATFORM_EVENT',
        platform: 'X',
        level,
        code,
        detail: String(detail || '').slice(0, 220),
      },
      4000
    ).catch(() => {});
  }

  function setDockStatus(text, tone = 'info') {
    if (!dockStatusEl) return;
    dockStatusEl.textContent = text || t('readyHint');
    dockStatusEl.style.color =
      tone === 'error' ? '#fda4af' : tone === 'success' ? '#6ee7b7' : tone === 'warn' ? '#fcd34d' : '#cbd5e1';
  }

  function sendRuntimeMessageSafe(payload, timeoutMs = IPC_TIMEOUT_MS) {
    return new Promise((resolve) => {
      if (!chrome?.runtime?.id) {
        resolve({ ok: false, code: 'context_invalidated', error: 'context_invalidated' });
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, code: 'timeout', error: 'timeout' });
      }, timeoutMs);
      try {
        chrome.runtime.sendMessage(payload, (response) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const lastErr = chrome.runtime.lastError;
          if (lastErr) {
            const msg = String(lastErr.message || 'runtime_error');
            const invalidated = /context invalidated|receiving end does not exist/i.test(msg);
            resolve({ ok: false, code: invalidated ? 'context_invalidated' : 'runtime_error', error: msg });
            return;
          }
          resolve(response || { ok: false, error: 'empty_response' });
        });
      } catch (err) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ ok: false, code: 'context_invalidated', error: String(err?.message || err) });
      }
    });
  }

  function parseStatusHref(href) {
    try {
      const u = new URL(href, window.location.origin);
      const m1 = u.pathname.match(/^\\/i\\/(?:web\\/)?status\\/(\\d{6,24})(?:\\/|$)/);
      if (m1) return { username: '', tweetId: m1[1] };
      const m2 = u.pathname.match(/^\\/([A-Za-z0-9_]{1,32})\\/status\\/(\\d{6,24})(?:\\/|$)/);
      if (m2) return { username: m2[1], tweetId: m2[2] };
    } catch {
      // ignore
    }
    return null;
  }

  function upgradeImageToOrig(rawUrl) {
    const str = String(rawUrl || '').trim();
    if (!str) return '';
    try {
      const parsed = new URL(str);
      if (parsed.hostname.toLowerCase() !== 'pbs.twimg.com' || !parsed.pathname.includes('/media/')) {
        return str;
      }
      let pathname = parsed.pathname.replace(/:[a-z0-9_]+$/i, '');
      const extMatch = pathname.match(/\\.([a-z0-9]{2,5})$/i);
      let format = parsed.searchParams.get('format') || '';
      if (extMatch) {
        if (!format) format = extMatch[1].toLowerCase();
        pathname = pathname.slice(0, -extMatch[0].length);
      }
      if (!format || format === 'jpeg') format = 'jpg';
      parsed.pathname = pathname;
      parsed.searchParams.set('format', format);
      parsed.searchParams.set('name', 'orig');
      return parsed.toString();
    } catch {
      return str;
    }
  }

  function probeTweetFromMainWorld(tweetId, timeoutMs = 1500) {
    return new Promise((resolve) => {
      const reqId = \`x_\${Date.now()}_\${Math.random().toString(36).slice(2, 8)}\`;
      let done = false;
      const onMsg = (ev) => {
        if (ev.source !== window || !ev.data) return;
        if (ev.data.type === 'RUSTY_X_PROBE_TWEET_RES' && ev.data.reqId === reqId) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          window.removeEventListener('message', onMsg);
          if (ev.data.tweet?.tweetId) tweetIndex.set(ev.data.tweet.tweetId, ev.data.tweet);
          resolve(ev.data.tweet || null);
        }
      };
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        window.removeEventListener('message', onMsg);
        resolve(null);
      }, timeoutMs);
      window.addEventListener('message', onMsg);
      window.postMessage({ type: 'RUSTY_X_PROBE_TWEET', reqId, tweetId }, '*');
    });
  }

  function hydrateStashedHistory(historyList) {
    if (!Array.isArray(historyList)) return;
    for (const entry of historyList) {
      const src = String(entry?.source || '');
      const pid = String(entry?.parentMediaId || '');
      const sc = String(entry?.shortcode || '');
      if (pid.startsWith('x_')) stashedIds.add(pid.slice(2));
      if (src.includes('x_stash') && sc) stashedIds.add(sc);
    }
    syncAllButtonStates();
  }

  /**
   * Detects ONLY nested quote-tweet cards inside an article[data-testid="tweet"].
   * Strictly excludes any container holding the outer tweet's primary author header
   * or primary action bar so outer tweets are NEVER misclassified as quote cards.
   */
  function findQuoteCardContainers(article, ownTweetId) {
    const quotes = [];
    if (!article) return quotes;
    const primaryUser =
      article.querySelector('[data-testid="User-Name"]') ||
      article.querySelector('[data-testid="Tweet-User-Avatar"]');
    const roleLinks = article.querySelectorAll('div[role="link"][tabindex="0"], div[role="link"]');
    for (let i = 0; i < roleLinks.length; i++) {
      const box = roleLinks[i];
      if (box === article) continue;
      // Never classify an outer wrapper containing the article's own primary author header or action bar!
      if (primaryUser && box.contains(primaryUser)) continue;
      if (box.querySelector('[data-testid="reply"], [data-testid="retweet"], [data-testid="unretweet"], [data-testid="like"], [data-testid="unlike"]')) {
        continue;
      }
      const hasUserBlock = Boolean(box.querySelector('[data-testid="User-Name"], [data-testid="Tweet-User-Avatar"]'));
      if (!hasUserBlock) continue;
      const statusLink = box.querySelector('a[href*="/status/"]');
      const parsed = statusLink ? parseStatusHref(statusLink.getAttribute('href') || '') : null;
      if (!parsed || !ownTweetId || parsed.tweetId !== ownTweetId) {
        quotes.push(box);
      }
    }
    return quotes;
  }

  function isInsideAny(el, containers) {
    for (let i = 0; i < containers.length; i++) {
      if (containers[i].contains(el)) return true;
    }
    return false;
  }

  function resolveOuterTweetIdentity(article) {
    const prelimQuotes = findQuoteCardContainers(article, '');
    const statusLinks = article.querySelectorAll('a[href*="/status/"]');

    // 1. Prefer a status link wrapping <time> that is NOT inside a nested quote card
    for (let i = 0; i < statusLinks.length; i++) {
      const a = statusLinks[i];
      if (!a.querySelector('time')) continue;
      if (isInsideAny(a, prelimQuotes)) continue;
      const parsed = parseStatusHref(a.getAttribute('href') || '');
      if (parsed?.tweetId) return parsed;
    }

    // 2. Focal tweet on /<user>/status/<id> detail page
    const pageTarget = parseStatusHref(window.location.href);
    if (pageTarget?.tweetId) {
      const selfLink = article.querySelector(\`a[href*="/status/\${CSS.escape(pageTarget.tweetId)}"]\`);
      if (selfLink && !isInsideAny(selfLink, prelimQuotes)) {
        return pageTarget;
      }
      // On focal tweet detail view, if article has no conflicting outer <time> status link, treat as focal tweet
      const hasOtherTimeLink = Array.from(statusLinks).some((a) => {
        if (isInsideAny(a, prelimQuotes)) return false;
        const p = parseStatusHref(a.getAttribute('href') || '');
        return Boolean(p?.tweetId && p.tweetId !== pageTarget.tweetId);
      });
      if (!hasOtherTimeLink) {
        return pageTarget;
      }
    }

    // 3. Fallback to first non-quoted status link
    for (let i = 0; i < statusLinks.length; i++) {
      const a = statusLinks[i];
      if (isInsideAny(a, prelimQuotes)) continue;
      const parsed = parseStatusHref(a.getAttribute('href') || '');
      if (parsed?.tweetId) return parsed;
    }

    return null;
  }

  function extractDomMediaForTweet(container, tweetId, skipQuoteCheck = false) {
    const quotes = skipQuoteCheck ? [] : findQuoteCardContainers(container, tweetId);
    const media = [];
    const seenUrls = new Set();
    let hasVideoOrGif = false;
    let hasPhotoContainer = false;

    const videoEls = container.querySelectorAll('[data-testid="videoPlayer"], [data-testid="videoComponent"], video');
    for (let i = 0; i < videoEls.length; i++) {
      const el = videoEls[i];
      if (isInsideAny(el, quotes)) continue;
      hasVideoOrGif = true;
      const vid = el.tagName === 'VIDEO' ? el : el.querySelector('video');
      const src = vid?.currentSrc || vid?.src || vid?.querySelector?.('source')?.src || '';
      if (src && src.startsWith('http') && !src.startsWith('blob:') && !seenUrls.has(src)) {
        seenUrls.add(src);
        media.push({
          id: \`\${tweetId}_v\${media.length + 1}\`,
          format: 'video',
          url: src,
          width: vid?.videoWidth || 0,
          height: vid?.videoHeight || 0,
          ext: 'mp4',
        });
      }
    }

    const photoContainers = container.querySelectorAll('[data-testid="tweetPhoto"], a[href*="/photo/"]');
    for (let i = 0; i < photoContainers.length; i++) {
      if (!isInsideAny(photoContainers[i], quotes)) {
        hasPhotoContainer = true;
        break;
      }
    }

    const photoImgs = container.querySelectorAll(
      '[data-testid="tweetPhoto"] img, a[href*="/photo/"] img, img[src*="pbs.twimg.com/media/"]'
    );
    for (let i = 0; i < photoImgs.length; i++) {
      const img = photoImgs[i];
      if (isInsideAny(img, quotes)) continue;
      const rawSrc = img.currentSrc || img.src || '';
      if (!rawSrc || !rawSrc.includes('pbs.twimg.com/media/')) continue;
      const origUrl = upgradeImageToOrig(rawSrc);
      if (!origUrl || seenUrls.has(origUrl)) continue;
      seenUrls.add(origUrl);
      let ext = 'jpg';
      try {
        const fp = new URL(origUrl).searchParams.get('format');
        if (fp) ext = fp.toLowerCase() === 'jpeg' ? 'jpg' : fp.toLowerCase();
      } catch {
        // ignore
      }
      media.push({
        id: \`\${tweetId}_p\${media.length + 1}\`,
        format: 'photo',
        url: origUrl,
        width: img.naturalWidth || 0,
        height: img.naturalHeight || 0,
        ext,
      });
    }

    return { media, hasVideoOrGif, hasPhotoContainer };
  }

  function findOuterActionGroup(container, tweetId, skipQuoteCheck = false) {
    const quotes = skipQuoteCheck ? [] : findQuoteCardContainers(container, tweetId);
    const groups = container.querySelectorAll('div[role="group"]');
    let best = null;
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (isInsideAny(g, quotes)) continue;
      if (g.querySelector('[data-testid="reply"], [data-testid="retweet"], [data-testid="unretweet"], [data-testid="like"], [data-testid="unlike"]')) {
        best = g;
      }
    }
    return best;
  }

  function patchInlineBtn(btn, state, labelText) {
    if (!btn) return;
    btn.dataset.rsState = state;
    const iconSlot = btn.querySelector('[data-rs-slot="icon"]');
    const labelSlot = btn.querySelector('[data-rs-slot="label"]');
    if (iconSlot) {
      iconSlot.textContent = state === 'stashed' ? '✓' : state === 'busy' ? '⏳' : state === 'error' ? '!' : '↓';
    }
    if (labelSlot) {
      labelSlot.textContent = labelText;
    }
    if (state === 'stashed') {
      btn.style.background = 'rgba(16, 185, 129, 0.16)';
      btn.style.borderColor = 'rgba(16, 185, 129, 0.45)';
      btn.style.color = '#10b981';
    } else if (state === 'error') {
      btn.style.background = 'rgba(244, 63, 94, 0.16)';
      btn.style.borderColor = 'rgba(244, 63, 94, 0.45)';
      btn.style.color = '#f43f5e';
    } else if (state === 'busy') {
      btn.style.background = 'rgba(245, 158, 11, 0.18)';
      btn.style.borderColor = 'rgba(245, 158, 11, 0.48)';
      btn.style.color = '#f59e0b';
    } else {
      btn.style.background = 'rgba(245, 158, 11, 0.12)';
      btn.style.borderColor = 'rgba(245, 158, 11, 0.38)';
      btn.style.color = '#f59e0b';
    }
  }

  function syncAllButtonStates() {
    const btns = document.querySelectorAll('button[data-rusty-x-id]');
    for (let i = 0; i < btns.length; i++) {
      const btn = btns[i];
      if (btn.dataset.rsBusy === '1') continue;
      const id = btn.dataset.rustyXId || '';
      if (stashedIds.has(id)) {
        patchInlineBtn(btn, 'stashed', t('stashed'));
      } else {
        patchInlineBtn(btn, 'idle', t('stash'));
      }
    }
  }

  async function dispatchBatch(items, sourceTag) {
    const dlMode = activeConfig.downloadMode || 'browser';
    let fallbackFromDirect = false;

    if (dlMode === 'direct_folder') {
      const check = await sendRuntimeMessageSafe({ type: 'RUSTY_SQUIRREL_CHECK_EXT_DIR_HANDLE' }, 8000);
      if (check?.code === 'context_invalidated') return check;
      if (check?.granted) {
        const directRes = await sendRuntimeMessageSafe(
          {
            type: 'RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH',
            items,
            options: { source: sourceTag },
          },
          IPC_TIMEOUT_MS
        );
        if (directRes?.ok && (directRes?.succeededCount ?? items.length) > 0) {
          return { ...directRes, ok: true, usedDirect: true };
        }
        if (directRes?.code === 'context_invalidated') return directRes;
        if (directRes?.needsPermission) {
          fallbackFromDirect = true;
        } else {
          return { ok: false, error: directRes?.results?.[0]?.error || directRes?.error || 'write_error' };
        }
      } else {
        fallbackFromDirect = true;
      }
    }

    const browserRes = await sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
        items,
        options: {
          verifyCompletion: true,
          source: sourceTag,
          downloadMode: dlMode === 'zip_bundle' ? 'zip_bundle' : 'browser',
        },
      },
      IPC_TIMEOUT_MS
    );
    if (browserRes?.code === 'context_invalidated' || browserRes?.code === 'timeout') {
      return browserRes;
    }
    const okCount = Array.isArray(browserRes?.results)
      ? browserRes.results.filter((r) => r.completed).length
      : browserRes?.ok
        ? items.length
        : 0;
    if (!browserRes?.ok || okCount === 0) {
      return {
        ok: false,
        error: browserRes?.results?.[0]?.error || browserRes?.error || 'download_failed',
      };
    }
    return { ...browserRes, ok: true, fallbackFromDirect };
  }

  async function handleXStashClick(btn, container, target, isLightbox = false) {
    if (btn.dataset.rsBusy === '1') return;
    btn.dataset.rsBusy = '1';
    patchInlineBtn(btn, 'busy', t('stashing'));
    const tweetId = target.tweetId;

    try {
      addXLog('INFO', 'x_stash_start', \`id=\${tweetId} user=@\${target.username || '-'} indexed=\${tweetIndex.size} mode=\${activeConfig.downloadMode || 'browser'}\`);
      let tw = tweetIndex.get(tweetId) || null;
      const domFallback = extractDomMediaForTweet(container, tweetId, isLightbox);
      let resolveSrc = tw?.media?.length ? 'hook' : 'dom';

      if (!tw || (domFallback.hasVideoOrGif && !tw.media.some((m) => m.format === 'video'))) {
        const probed = await probeTweetFromMainWorld(tweetId);
        if (probed?.media?.length) {
          tw = probed;
          resolveSrc = 'fiber';
        }
      }

      // Last-resort Syndication API fallback via background.js (works even if tab opened before enabling X!)
      if (
        (!tw?.media?.length && domFallback.media.length === 0) ||
        (domFallback.hasVideoOrGif && !tw?.media?.some((m) => m.format === 'video') && !domFallback.media.some((m) => m.format === 'video'))
      ) {
        const synRes = await sendRuntimeMessageSafe(
          { type: 'RUSTY_SQUIRREL_FETCH_X_TWEET', tweetId },
          12000
        );
        if (synRes?.ok && synRes.tweet?.media?.length) {
          tw = synRes.tweet;
          tweetIndex.set(tweetId, tw);
          resolveSrc = 'syndication';
        }
      }

      const username = tw?.username && tw.username !== 'x_user' ? tw.username : target.username || 'x_user';
      const takenAt = tw?.takenAt || new Date().toISOString().slice(0, 10);
      const rawMedia = tw?.media?.length ? tw.media : domFallback.media;

      if (!rawMedia || rawMedia.length === 0) {
        const msg = domFallback.hasVideoOrGif ? t('videoNotIndexed') : t('noMedia');
        addXLog('WARN', domFallback.hasVideoOrGif ? 'x_video_not_indexed' : 'x_no_media', \`id=\${tweetId} indexed=\${tweetIndex.size}\`);
        patchInlineBtn(btn, 'error', t('retry'));
        setDockStatus(msg, 'warn');
        return;
      }

      const items = rawMedia.map((m, idx) => ({
        id: m.id || \`\${tweetId}_\${idx + 1}\`,
        platform: 'x',
        username,
        category: 'post',
        shortcode: tweetId,
        parentMediaId: \`x_\${tweetId}\`,
        slideIndex: rawMedia.length > 1 ? idx + 1 : 0,
        format: m.format === 'video' ? 'video' : 'photo',
        url: m.url,
        width: m.width || 0,
        height: m.height || 0,
        ext: m.ext || (m.format === 'video' ? 'mp4' : 'jpg'),
        takenAt,
      }));

      addXLog('INFO', 'x_resolved', \`id=\${tweetId} user=@\${username} items=\${items.length} src=\${resolveSrc}\`);
      const res = await dispatchBatch(items, 'x_stash');
      if (res?.code === 'context_invalidated') {
        patchInlineBtn(btn, 'error', t('retry'));
        setDockStatus(t('reloadedErr'), 'error');
        return;
      }
      if (!res?.ok) {
        addXLog('ERR', 'x_stash_fail', res?.error || 'unknown');
        patchInlineBtn(btn, 'error', t('retry'));
        setDockStatus(\`X Stash: \${res?.error || 'error'}\`, 'error');
        return;
      }

      stashedIds.add(tweetId);
      addXLog('INFO', 'x_stash_ok', \`id=\${tweetId} saved=\${items.length} user=@\${username}\`);
      patchInlineBtn(btn, 'stashed', t('stashed'));
      setDockStatus(
        res.fallbackFromDirect
          ? t('directFallback', { count: items.length })
          : t('savedToast', { count: items.length, user: username }),
        'success'
      );
    } catch (err) {
      addXLog('ERR', 'x_stash_exception', String(err?.message || err));
      patchInlineBtn(btn, 'error', t('retry'));
      setDockStatus(String(err?.message || err), 'error');
    } finally {
      btn.dataset.rsBusy = '0';
    }
  }

  function createStashButtonWrap(container, target, isLightbox = false) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:inline-flex;align-items:center;margin-left:6px;flex-shrink:0;position:relative;z-index:3;';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.rustyXId = target.tweetId;
    btn.dataset.rsBusy = '0';
    btn.style.cssText =
      'display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 9px;border-radius:999px;border:1px solid rgba(245,158,11,0.38);background:rgba(245,158,11,0.12);color:#f59e0b;font-family:system-ui,-apple-system,sans-serif;font-size:11.5px;font-weight:700;line-height:1;cursor:pointer;white-space:nowrap;flex-shrink:0;box-sizing:border-box;';

    const iconSlot = document.createElement('span');
    iconSlot.dataset.rsSlot = 'icon';
    iconSlot.textContent = '↓';
    const labelSlot = document.createElement('span');
    labelSlot.dataset.rsSlot = 'label';
    labelSlot.textContent = t('stash');
    btn.append(iconSlot, labelSlot);

    if (stashedIds.has(target.tweetId)) {
      patchInlineBtn(btn, 'stashed', t('stashed'));
    }

    // Stop pointerdown/mousedown too so X's outer tweet click-to-open-detail handler NEVER hijacks Stash!
    const stopNav = (e) => {
      e.stopPropagation();
    };
    btn.addEventListener('pointerdown', stopNav);
    btn.addEventListener('mousedown', stopNav);
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleXStashClick(btn, container, target, isLightbox);
    });

    wrap.appendChild(btn);
    return wrap;
  }

  function injectInlineButtonIntoTweet(article) {
    const target = resolveOuterTweetIdentity(article);
    if (!target?.tweetId) return;

    const actionGroup = findOuterActionGroup(article, target.tweetId, false);
    if (!actionGroup) return;

    if (actionGroup.querySelector(\`button[data-rusty-x-id="\${CSS.escape(target.tweetId)}"]\`)) {
      return;
    }

    const cached = tweetIndex.get(target.tweetId);
    const domCheck = cached?.media?.length ? null : extractDomMediaForTweet(article, target.tweetId, false);
    const hasMedia = Boolean(
      cached?.media?.length ||
      domCheck?.media?.length ||
      domCheck?.hasVideoOrGif ||
      domCheck?.hasPhotoContainer
    );
    if (!hasMedia) return;

    actionGroup.appendChild(createStashButtonWrap(article, target, false));
  }

  function injectInlineButtonIntoLightbox() {
    const pageTarget = parseStatusHref(window.location.href);
    if (!pageTarget?.tweetId) return;
    const modals = document.querySelectorAll('[aria-modal="true"]');
    for (let i = 0; i < modals.length; i++) {
      const modal = modals[i];
      if (modal.querySelector('article[data-testid="tweet"]')) continue;
      const actionGroup = findOuterActionGroup(modal, pageTarget.tweetId, true);
      if (!actionGroup) continue;
      if (actionGroup.querySelector(\`button[data-rusty-x-id="\${CSS.escape(pageTarget.tweetId)}"]\`)) continue;
      const domCheck = extractDomMediaForTweet(modal, pageTarget.tweetId, true);
      if (!tweetIndex.get(pageTarget.tweetId)?.media?.length && !domCheck.media.length && !domCheck.hasVideoOrGif && !domCheck.hasPhotoContainer) {
        continue;
      }
      actionGroup.appendChild(createStashButtonWrap(modal, pageTarget, true));
    }
  }

  function scanTweets() {
    const articles = document.querySelectorAll('article[data-testid="tweet"]');
    for (let i = 0; i < articles.length; i++) {
      injectInlineButtonIntoTweet(articles[i]);
    }
    injectInlineButtonIntoLightbox();
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => {
      scanScheduled = false;
      scanTweets();
    });
  }

  function ensureXDockResetStyle() {
    if (document.getElementById(STYLE_ID)) return;
    try {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent =
        \`#\${DOCK_ID}, #\${DOCK_ID} * { box-sizing: border-box !important; }\\n\` +
        \`#\${DOCK_ID} * { max-width: 100%; }\`;
      (document.head || document.documentElement).appendChild(st);
    } catch {
      // Inline styles on dock elements still guarantee containment even under strict CSP
    }
  }

  function clampDock(dock) {
    if (!dock) return;
    const rect = dock.getBoundingClientRect();
    const w = rect.width || (dock.dataset.collapsed === '1' ? 38 : 300);
    const h = rect.height || (dock.dataset.collapsed === '1' ? 38 : 64);
    const maxL = Math.max(8, window.innerWidth - w - 8);
    const maxT = Math.max(8, window.innerHeight - h - 8);
    const curL = Number.parseFloat(dock.style.left);
    const curT = Number.parseFloat(dock.style.top);
    if (Number.isFinite(curL)) dock.style.left = \`\${Math.min(maxL, Math.max(8, curL))}px\`;
    if (Number.isFinite(curT)) dock.style.top = \`\${Math.min(maxT, Math.max(8, curT))}px\`;
  }

  function mountXDock() {
    if (document.getElementById(DOCK_ID) || !document.body) return;
    ensureXDockResetStyle();

    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    const COLLAPSED_CSS =
      'position:fixed;z-index:2147483645;width:38px;height:38px;max-width:38px;max-height:38px;padding:0;border-radius:999px;background:rgba(15,23,42,0.92);border:1px solid rgba(245,158,11,0.45);box-shadow:0 8px 24px rgba(0,0,0,0.42);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center;overflow:hidden;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;';
    const EXPANDED_CSS =
      'position:fixed;z-index:2147483645;width:min(320px, calc(100vw - 24px));max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);padding:10px 12px;border-radius:16px;background:rgba(15,23,42,0.94);border:1px solid rgba(245,158,11,0.35);box-shadow:0 12px 32px rgba(0,0,0,0.48);backdrop-filter:blur(14px);color:#f8fafc;display:flex;flex-direction:column;gap:8px;overflow:hidden;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;';

    const acornBtn = document.createElement('button');
    acornBtn.type = 'button';
    acornBtn.title = t('expandTitle');
    acornBtn.style.cssText =
      'width:36px;height:36px;padding:0;border:none;border-radius:999px;background:transparent;display:flex;align-items:center;justify-content:center;cursor:grab;overflow:hidden;flex-shrink:0;';
    acornBtn.innerHTML = createAcornSvg(22);

    const expandedWrap = document.createElement('div');
    expandedWrap.dataset.rustyXExpanded = '1';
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
    const titleEl = document.createElement('span');
    titleEl.textContent = t('dockTitle');
    titleEl.style.cssText = 'font-size:12.5px;font-weight:700;color:#fbbf24;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    titleWrap.append(miniIconWrap, titleEl);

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

    dockStatusEl = document.createElement('div');
    dockStatusEl.textContent = t('readyHint');
    dockStatusEl.style.cssText =
      'font-size:11.5px;line-height:1.4;color:#cbd5e1;overflow-wrap:anywhere;word-break:break-word;width:100%;';

    dockLogDrawerEl = document.createElement('div');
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
      const res = await dispatchXDiagnosticLog('manual', diagLogs.slice(-30));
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

    expandedWrap.append(headerRow, dockStatusEl, dockLogDrawerEl);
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

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;
    if (event.data.type === 'RUSTY_X_MEDIA_BATCH' && Array.isArray(event.data.tweets)) {
      for (let i = 0; i < event.data.tweets.length; i++) {
        const tw = event.data.tweets[i];
        if (tw?.tweetId && Array.isArray(tw.media) && tw.media.length > 0) {
          tweetIndex.set(tw.tweetId, tw);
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
    mountXDock();
    addXLog('INFO', 'x_ready', \`host=\${window.location.hostname} path=\${window.location.pathname}\`);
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
      mountXDock();
      scheduleScan();
      sendResponse({ ok: true, dockVisible: Boolean(document.getElementById(DOCK_ID)) });
      return true;
    }
    return false;
  });

  const observer = new MutationObserver(() => {
    if (!document.getElementById(DOCK_ID)) mountXDock();
    scheduleScan();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => {
    if (!document.getElementById(DOCK_ID)) mountXDock();
    scanTweets();
  }, 1500);
  window.addEventListener('resize', () => clampDock(document.getElementById(DOCK_ID)));
})();
`;

  return {
    thHookJs,
    thContentJs,
    xHookJs,
    xContentJs,
  };
}
