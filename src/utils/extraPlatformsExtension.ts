/**
 * Generates the dedicated optional Manifest V3 scripts for:
 * - WhatsApp Web Status Stash (`wa_hook.js` MAIN world + `wa_content.js` ISOLATED world)
 * - Facebook Stories & Reels Stash (`fb_hook.js` MAIN world + `fb_content.js` ISOLATED world)
 *
 * Kept modular outside `content.js` so Instagram code stays completely untouched and isolated.
 */

export interface ExtraPlatformScripts {
  waHookJs: string;
  waContentJs: string;
  fbHookJs: string;
  fbContentJs: string;
}

export function generateExtraPlatformScripts(params: {
  extensionVersion: string;
  embeddedRustyIconDataUrl: string;
  defaultConfigJson: string;
}): ExtraPlatformScripts {
  const { extensionVersion, embeddedRustyIconDataUrl, defaultConfigJson } = params;

  const waHookJs = `// Rusty Squirrel WhatsApp Web MAIN-World Blob Cache Hook v${extensionVersion}
// 100% local: caches recent media Blob references created by URL.createObjectURL so Status
// photos/videos remain stashable even if WhatsApp revokes the blob: URL right after load.
(() => {
  if (window.__rustyWaHookInstalled) return;
  window.__rustyWaHookInstalled = true;

  const MAX_CACHE = 28;
  const MAX_CACHE_BYTES = 60 * 1024 * 1024;
  const MAX_IPC_BYTES = 35 * 1024 * 1024;
  const blobCache = new Map();
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  const origCreateObjectURL = URL.createObjectURL.bind(URL);

  URL.createObjectURL = function (obj) {
    const url = origCreateObjectURL(obj);
    try {
      if (typeof Blob !== 'undefined' && obj instanceof Blob && obj.size > 0 && obj.size <= MAX_CACHE_BYTES) {
        const mime = String(obj.type || '').toLowerCase();
        const isMedia =
          mime.startsWith('image/') ||
          mime.startsWith('video/') ||
          (mime === '' && obj.size >= 4096);
        if (isMedia) {
          blobCache.set(url, obj);
          while (blobCache.size > MAX_CACHE) {
            const oldestKey = blobCache.keys().next().value;
            if (!oldestKey) break;
            blobCache.delete(oldestKey);
          }
        }
      }
    } catch {
      // Never interfere with WhatsApp Web object URL creation
    }
    return url;
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || !data.reqId) return;

    if (data.type === 'RUSTY_WA_DIRECT_SAVE_BLOB_REQ') {
      const blob = blobCache.get(String(data.url || ''));
      if (!blob) {
        window.postMessage(
          { type: 'RUSTY_WA_DIRECT_SAVE_BLOB_RES', reqId: data.reqId, ok: false, error: 'wa_blob_revoked' },
          '*'
        );
        return;
      }
      try {
        const tempUrl = origCreateObjectURL(blob);
        const a = document.createElement('a');
        a.href = tempUrl;
        a.download = String(data.filename || 'whatsapp_status.mp4');
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => {
          try {
            URL.revokeObjectURL(tempUrl);
          } catch {
            // Ignore revoke error
          }
        }, 12000);
        window.postMessage(
          {
            type: 'RUSTY_WA_DIRECT_SAVE_BLOB_RES',
            reqId: data.reqId,
            ok: true,
            mimeType: blob.type || '',
            size: blob.size || 0,
          },
          '*'
        );
      } catch (err) {
        window.postMessage(
          {
            type: 'RUSTY_WA_DIRECT_SAVE_BLOB_RES',
            reqId: data.reqId,
            ok: false,
            error: err?.message || 'direct_save_failed',
          },
          '*'
        );
      }
      return;
    }

    if (data.type !== 'RUSTY_WA_READ_BLOB_REQ') return;

    const blob = blobCache.get(String(data.url || ''));
    if (!blob) {
      window.postMessage(
        { type: 'RUSTY_WA_READ_BLOB_RES', reqId: data.reqId, ok: false, error: 'wa_blob_revoked' },
        '*'
      );
      return;
    }

    if (blob.size > MAX_IPC_BYTES) {
      window.postMessage(
        {
          type: 'RUSTY_WA_READ_BLOB_RES',
          reqId: data.reqId,
          ok: false,
          error: 'wa_oversized_ipc',
          mimeType: blob.type || '',
          size: blob.size || 0,
        },
        '*'
      );
      return;
    }

    try {
      const reader = new FileReader();
      reader.onloadend = () => {
        const ok = typeof reader.result === 'string' && reader.result.length > 0;
        window.postMessage(
          {
            type: 'RUSTY_WA_READ_BLOB_RES',
            reqId: data.reqId,
            ok,
            dataUrl: ok ? reader.result : '',
            mimeType: blob.type || '',
            size: blob.size || 0,
            error: ok ? '' : 'read_empty',
          },
          '*'
        );
      };
      reader.onerror = () => {
        window.postMessage(
          { type: 'RUSTY_WA_READ_BLOB_RES', reqId: data.reqId, ok: false, error: 'read_failed' },
          '*'
        );
      };
      reader.onabort = () => {
        window.postMessage(
          { type: 'RUSTY_WA_READ_BLOB_RES', reqId: data.reqId, ok: false, error: 'read_aborted' },
          '*'
        );
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      window.postMessage(
        {
          type: 'RUSTY_WA_READ_BLOB_RES',
          reqId: data.reqId,
          ok: false,
          error: err?.message || 'exception',
        },
        '*'
      );
    }
  });
})();
`;

  const waContentJs = `// Rusty Squirrel WhatsApp Web Status Content Script v${extensionVersion}
// 100% local: detects active Status Viewer and stashes decrypted native photo/video media.
(() => {
  if (window.__rustyWaContentInstalled) return;
  window.__rustyWaContentInstalled = true;

  const DEFAULT_CONFIG = ${defaultConfigJson};
  const RUSTY_ICON_DATA_URL = '${embeddedRustyIconDataUrl}';
  const DOCK_ID = 'rusty-squirrel-wa-status-dock';
  const DOCK_POS_KEY = 'rusty_squirrel_wa_dock_pos_v1';
  const DOCK_COLLAPSED_KEY = 'rusty_squirrel_wa_dock_collapsed_v1';

  const MAX_IPC_BYTES = 35 * 1024 * 1024;
  const FETCH_TIMEOUT_MS = 15000;
  const IPC_TIMEOUT_MS = 45000;

  let activeConfig = { ...DEFAULT_CONFIG };
  let activeLang = activeConfig.language === 'en' ? 'en' : 'id';
  let stashBusy = false;

  const WA_I18N = {
    id: {
      dockTitle: 'Rusty · WA Status',
      stashBtn: 'Stash',
      stashing: 'Memungut...',
      stashed: '✓ Stashed',
      failed: 'Gagal',
      stashTitle: 'Stash — memungut foto/video Status yang sedang tampil',
      noMedia: 'Status ini berupa teks atau media belum termuat penuh.',
      stashedOk: 'Rusty memungut Status dari {contact}.',
      stashedDirect: 'Rusty memungut Status dari {contact} ke "{folder}".',
      stashedFallbackDirect: 'Tersimpan ke Downloads standar (izin Direct Folder perlu diperbarui di Pengaturan).',
      stashedOversized: 'Video Status besar dari {contact} disimpan langsung lewat unduhan browser.',
      stashedLocalFallback: 'Status dari {contact} disimpan lewat unduhan lokal browser.',
      stashErr: 'Gagal memungut Status: {error}',
      errContextInvalidated: 'Ekstensi baru dimuat ulang — refresh tab ini (F5) lalu klik Stash lagi.',
      errTimeout: 'Waktu habis saat mengambil media — tunggu sebentar lalu klik Stash lagi.',
      errVideoBuffering: 'Video Status masih buffering — biarkan berputar 1–2 detik lalu klik Stash lagi.',
      errBlobRevoked: 'Buffer media sementara sudah dihapus WhatsApp — refresh web.whatsapp.com sekali lalu buka ulang Status-nya.',
      errTaintedCanvas: 'Browser memblokir pembacaan gambar Status ini — muat ulang web.whatsapp.com lalu coba lagi.',
      errNetwork: 'Koneksi internet terganggu — periksa jaringan Anda lalu klik Stash lagi.',
      errDisk: 'Gagal menyimpan file ke disk — periksa izin unduhan browser atau ruang penyimpanan.',
      errPermission: 'Izin situs atau folder ditolak — periksa halaman Pengaturan Rusty Squirrel.',
      collapseTitle: 'Kecilkan dock jadi ikon buah ek',
      expandTitle: 'Buka dock Rusty · WA Status',
      dragTitle: 'Geser untuk memindahkan posisi dock',
    },
    en: {
      dockTitle: 'Rusty · WA Status',
      stashBtn: 'Stash',
      stashing: 'Stashing...',
      stashed: '✓ Stashed',
      failed: 'Failed',
      stashTitle: 'Stash — save the active Status photo or video',
      noMedia: 'This Status is text-only or media has not finished loading.',
      stashedOk: 'Rusty stashed Status from {contact}.',
      stashedDirect: 'Rusty stashed Status from {contact} into "{folder}".',
      stashedFallbackDirect: 'Saved to standard Downloads (Direct Folder permission needs re-confirming in Settings).',
      stashedOversized: 'Large Status video from {contact} saved directly via browser download.',
      stashedLocalFallback: 'Status from {contact} saved via local browser download.',
      stashErr: 'Could not stash Status: {error}',
      errContextInvalidated: 'Extension was reloaded — refresh this tab (F5) and click Stash again.',
      errTimeout: 'Request timed out while preparing media — wait a moment and try Stash again.',
      errVideoBuffering: 'Status video is still buffering — let it play 1–2 seconds, then click Stash.',
      errBlobRevoked: 'WhatsApp already cleared this temporary media buffer — reload web.whatsapp.com once, then reopen the Status.',
      errTaintedCanvas: 'Browser blocked reading this Status image — reload web.whatsapp.com and try again.',
      errNetwork: 'Network connection interrupted — check your internet and click Stash again.',
      errDisk: 'Could not write file to disk — check browser download permissions or free disk space.',
      errPermission: 'Site or folder permission was denied — check Rusty Squirrel Settings.',
      collapseTitle: 'Collapse dock to acorn icon',
      expandTitle: 'Expand Rusty · WA Status dock',
      dragTitle: 'Drag to reposition dock',
    },
  };

  function t(key, vars = {}) {
    const dict = WA_I18N[activeLang] || WA_I18N.id;
    let str = dict[key] || WA_I18N.id[key] || key;
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(new RegExp(\`\\\\{\${k}\\\\}\`, 'g'), String(v));
    }
    return str;
  }

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      // Ignore storage restrictions
    }
  }

  function sendRuntimeMessageSafe(payload, timeoutMs = IPC_TIMEOUT_MS) {
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.id) {
          resolve({ ok: false, code: 'context_invalidated', error: 'Extension context invalidated' });
          return;
        }
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve({ ok: false, code: 'timeout', error: 'timeout' });
        }, timeoutMs);
        chrome.runtime.sendMessage(payload, (response) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (chrome.runtime.lastError) {
            const msg = chrome.runtime.lastError.message || 'runtime_error';
            const code = /invalidated|receiving end/i.test(msg) ? 'context_invalidated' : 'runtime_error';
            resolve({ ok: false, code, error: msg });
          } else {
            resolve(response || { ok: false, code: 'no_response', error: 'no_response' });
          }
        });
      } catch (err) {
        const msg = err?.message || String(err);
        const code = /invalidated/i.test(msg) ? 'context_invalidated' : 'runtime_error';
        resolve({ ok: false, code, error: msg });
      }
    });
  }

  function reportWaDiag(level, code, detail) {
    sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_LOG_PLATFORM_EVENT',
        platform: 'WA',
        level,
        code,
        detail: String(detail || '').slice(0, 220),
      },
      4000
    ).catch(() => {});
  }

  function formatWaError(rawErr) {
    const raw = typeof rawErr === 'string' ? rawErr : rawErr?.message || String(rawErr || '');
    const lower = raw.toLowerCase();
    if (lower.includes('context_invalidated') || lower.includes('extension context invalidated') || lower.includes('receiving end')) {
      return t('errContextInvalidated');
    }
    if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('abort')) {
      return t('errTimeout');
    }
    if (lower.includes('wa_no_media') || lower.includes('no_media')) {
      return t('noMedia');
    }
    if (lower.includes('wa_video_buffering') || lower.includes('video_not_ready')) {
      return t('errVideoBuffering');
    }
    if (lower.includes('wa_blob_revoked') || lower.includes('not_cached')) {
      return t('errBlobRevoked');
    }
    if (lower.includes('wa_tainted_canvas') || lower.includes('securityerror') || lower.includes('tainted')) {
      return t('errTaintedCanvas');
    }
    if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('offline')) {
      return t('errNetwork');
    }
    if (lower.includes('permission') || lower.includes('denied') || lower.includes('notallowederror')) {
      return t('errPermission');
    }
    if (lower.includes('download_failed') || lower.includes('interrupted') || lower.includes('disk') || lower.includes('write error')) {
      return t('errDisk');
    }
    return t('stashErr', { error: raw.slice(0, 80) || 'unknown' });
  }

  function sanitizePathSegment(input) {
    return String(input || '')
      .replace(/\\.\\./g, '')
      .replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_')
      .replace(/\\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, 64);
  }

  function sanitizePlatformContactName(raw, fallback = 'whatsapp_contact') {
    const firstLine = String(raw || '')
      .split(/[\\r\\n]+/)
      .map((s) => s.trim())
      .find((s) => s.length > 0);
    if (!firstLine) return fallback;
    const cleaned = firstLine
      .replace(/\\b(?:today|yesterday|hari ini|kemarin)\\s+(?:at|pukul)?\\s*\\d{1,2}[:.]\\d{2}.*$/i, '')
      .replace(/\\b\\d+\\s*(?:m|h|d|min|mins|hr|hrs|menit|jam|detik)\\s*(?:ago|lalu)?\\b.*$/i, '')
      .replace(/[\\s·•\\-–—|,]+$/g, '')
      .replace(/^@+/, '')
      .trim();
    return sanitizePathSegment(cleaned || firstLine) || fallback;
  }

  function mimeTypeToExtension(mimeType, fallbackFormat = 'photo') {
    const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
    if (clean === 'video/mp4') return 'mp4';
    if (clean === 'video/webm') return 'webm';
    if (clean === 'video/quicktime') return 'mov';
    if (clean === 'image/jpeg' || clean === 'image/jpg') return 'jpg';
    if (clean === 'image/png') return 'png';
    if (clean === 'image/webp') return 'webp';
    if (clean === 'image/gif') return 'gif';
    return fallbackFormat === 'video' ? 'mp4' : 'jpg';
  }

  function pickActiveWaStatusMediaCandidate(candidates, viewport) {
    if (!Array.isArray(candidates) || candidates.length === 0) return -1;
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
      if (c.tag === 'img' && /^(?:https?:\\/\\/.*(?:pps\\.whatsapp\\.net|static\\.whatsapp\\.net))/i.test(src)) {
        continue;
      }
      const area = c.width * c.height;
      const dist = Math.hypot(c.centerX - vpCx, c.centerY - vpCy);
      const maxDist = Math.hypot(vpCx, vpCy) || 1;
      const centerBonus = (1 - Math.min(1, dist / maxDist)) * 200000;
      const overlayBonus = c.insideStatusOverlay ? 300000 : 0;
      const tagBonus =
        c.tag === 'video' ? (c.playing ? 500000 : 350000) : c.tag === 'img' ? 180000 : 60000;
      const blobBonus = src.startsWith('blob:') ? 120000 : src.startsWith('data:image/') ? 80000 : 0;
      const score = overlayBonus + tagBonus + blobBonus + centerBonus + Math.min(area, 1500000);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function hasTopStatusProgressBars(root) {
    const scope = root || document;
    const bars = scope.querySelectorAll('[role="progressbar"], progress');
    for (const bar of bars) {
      const r = bar.getBoundingClientRect();
      if (r.top >= 0 && r.top <= 110 && r.width >= 20 && r.height > 0 && r.height <= 14) {
        return true;
      }
    }
    return false;
  }

  function findActiveStatusOverlay() {
    // 1. Explicit WhatsApp Web Status Viewer markers
    const explicit = document.querySelector(
      '[data-animate-status-v3-viewer="true"], [data-testid="status-v3-viewer"], [data-testid="media-viewer"]'
    );
    if (explicit) {
      const r = explicit.getBoundingClientRect();
      if (r.width >= window.innerWidth * 0.55 && r.height >= window.innerHeight * 0.55) {
        return explicit;
      }
    }

    // 2. Structural detection: fullscreen overlay with Status top progress bars or reply bar + close icon
    const hasReplyBar = Boolean(
      document.querySelector(
        '[data-testid="status-v3-reply"], [data-icon="x-viewer"], [data-icon="status-v3-pause"], [data-icon="status-v3-play"]'
      )
    );
    const hasProgress = hasTopStatusProgressBars(document);
    if (!hasReplyBar && !hasProgress) return null;

    const overlays = Array.from(document.querySelectorAll('div[role="dialog"], div[data-animate-modal-popup="true"], #app > div > span > div'));
    for (const el of overlays) {
      if (el.id === DOCK_ID) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= window.innerWidth * 0.65 && r.height >= window.innerHeight * 0.65) {
        if (hasTopStatusProgressBars(el) || el.querySelector('[data-icon="x-viewer"], [data-icon="back"], video, img[src^="blob:"]')) {
          return el;
        }
      }
    }

    if (hasProgress) return document.body;
    return null;
  }

  function detectStatusContactName(overlay) {
    const scope = overlay || document;
    const explicitSelectors = [
      '[data-testid="status-v3-contact-name"]',
      '[data-testid="conversation-info-header-chat-title"]',
      'header span[title]',
      'header span[dir="auto"]',
    ];
    for (const sel of explicitSelectors) {
      const el = scope.querySelector(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.top > 160) continue;
      const txt = String(el.getAttribute('title') || el.textContent || '').trim();
      if (txt && !/^(status|tutup|close|back|kembali|pause|jeda|mute|bisukan)$/i.test(txt)) {
        return sanitizePlatformContactName(txt, 'whatsapp_contact');
      }
    }

    // Fallback: inspect top-zone text spans inside the Status Viewer
    const spans = Array.from(scope.querySelectorAll('span[dir="auto"], span[title]'));
    for (const sp of spans) {
      if (sp.closest(\`#\${DOCK_ID}\`)) continue;
      const r = sp.getBoundingClientRect();
      if (r.top < 12 || r.top > 130 || r.width < 16 || r.height < 12) continue;
      const txt = String(sp.getAttribute('title') || sp.textContent || '').trim();
      if (
        !txt ||
        txt.length > 70 ||
        /^(status|today|yesterday|hari ini|kemarin|just now|baru saja|type a reply|ketik balasan|close|tutup)/i.test(txt) ||
        /^\\d{1,2}[:.]\\d{2}/.test(txt)
      ) {
        continue;
      }
      return sanitizePlatformContactName(txt, 'whatsapp_contact');
    }
    return 'whatsapp_contact';
  }

  function findActiveStatusMedia(overlay) {
    const scope = overlay || document;
    const nodes = Array.from(scope.querySelectorAll('video, img, canvas'));
    const candidates = [];
    const elements = [];

    for (const el of nodes) {
      if (el.closest(\`#\${DOCK_ID}\`)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 120) continue;
      if (r.right <= 0 || r.left >= window.innerWidth || r.bottom <= 0 || r.top >= window.innerHeight) {
        continue;
      }
      const tag = el.tagName.toLowerCase();
      let src = '';
      if (tag === 'video') {
        src = el.currentSrc || el.src || el.querySelector('source')?.src || '';
      } else if (tag === 'img') {
        src = el.currentSrc || el.src || '';
      }
      candidates.push({
        tag,
        src,
        width: r.width,
        height: r.height,
        centerX: r.left + r.width / 2,
        centerY: r.top + r.height / 2,
        playing: tag === 'video' ? !el.paused && el.readyState >= 2 : false,
        insideStatusOverlay: Boolean(overlay && overlay !== document.body && overlay.contains(el)),
      });
      elements.push(el);
    }

    const idx = pickActiveWaStatusMediaCandidate(candidates, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    return idx >= 0 ? { el: elements[idx], meta: candidates[idx] } : null;
  }

  function requestBlobFromMainHook(blobUrl) {
    return new Promise((resolve) => {
      const reqId = \`wa_\${Date.now()}_\${Math.random().toString(36).slice(2, 8)}\`;
      const timer = setTimeout(() => {
        window.removeEventListener('message', onMsg);
        resolve({ ok: false, error: 'timeout' });
      }, 6000);
      const onMsg = (event) => {
        if (event.source !== window) return;
        const d = event.data;
        if (!d || d.type !== 'RUSTY_WA_READ_BLOB_RES' || d.reqId !== reqId) return;
        clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        resolve(d);
      };
      window.addEventListener('message', onMsg);
      window.postMessage({ type: 'RUSTY_WA_READ_BLOB_REQ', reqId, url: blobUrl }, '*');
    });
  }

  function requestDirectBlobSaveFromMainHook(blobUrl, filename) {
    return new Promise((resolve) => {
      const reqId = \`wa_save_\${Date.now()}_\${Math.random().toString(36).slice(2, 8)}\`;
      const timer = setTimeout(() => {
        window.removeEventListener('message', onMsg);
        resolve({ ok: false, error: 'timeout' });
      }, 6000);
      const onMsg = (event) => {
        if (event.source !== window) return;
        const d = event.data;
        if (!d || d.type !== 'RUSTY_WA_DIRECT_SAVE_BLOB_RES' || d.reqId !== reqId) return;
        clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        resolve(d);
      };
      window.addEventListener('message', onMsg);
      window.postMessage({ type: 'RUSTY_WA_DIRECT_SAVE_BLOB_REQ', reqId, url: blobUrl, filename }, '*');
    });
  }

  function triggerLocalBlobAnchorDownload(blob, filename) {
    const tempUrl = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = tempUrl;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setTimeout(() => {
        try {
          URL.revokeObjectURL(tempUrl);
        } catch {
          // Ignore revoke error
        }
      }, 12000);
    }
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        typeof reader.result === 'string' && reader.result.length > 0
          ? resolve(reader.result)
          : reject(new Error('empty dataUrl'));
      reader.onerror = () => reject(new Error('FileReader error'));
      reader.onabort = () => reject(new Error('FileReader aborted'));
      reader.readAsDataURL(blob);
    });
  }

  async function fetchWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      return await fetch(url, controller ? { signal: controller.signal } : undefined);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function extractStatusMediaPayload(found) {
    const { el, meta } = found;
    if (meta.tag === 'canvas') {
      try {
        const dataUrl = el.toDataURL('image/png');
        if (!dataUrl || dataUrl === 'data:,') {
          throw new Error('wa_no_media');
        }
        return {
          dataUrl,
          format: 'photo',
          ext: 'png',
          width: el.width || Math.round(meta.width),
          height: el.height || Math.round(meta.height),
        };
      } catch (err) {
        if (err?.name === 'SecurityError') throw new Error('wa_tainted_canvas');
        throw err;
      }
    }

    const fallbackFormat = meta.tag === 'video' ? 'video' : 'photo';
    const src = meta.src;

    if (meta.tag === 'video' && el.readyState < 1 && !src) {
      throw new Error('wa_video_buffering');
    }

    if (src.startsWith('data:')) {
      const semiIdx = src.indexOf(';');
      const mime = semiIdx > 5 ? src.slice(5, semiIdx) : '';
      return {
        dataUrl: src,
        format: fallbackFormat,
        ext: mimeTypeToExtension(mime, fallbackFormat),
        width: el.naturalWidth || el.videoWidth || Math.round(meta.width),
        height: el.naturalHeight || el.videoHeight || Math.round(meta.height),
      };
    }

    let lastFetchErr = '';
    // 1. Direct fetch on blob: or https: inside the web.whatsapp.com tab (with timeout)
    try {
      const res = await fetchWithTimeout(src, FETCH_TIMEOUT_MS);
      if (res.ok) {
        const blob = await res.blob();
        if (blob && blob.size > 0) {
          const ext = mimeTypeToExtension(blob.type, fallbackFormat);
          const width = el.naturalWidth || el.videoWidth || Math.round(meta.width);
          const height = el.naturalHeight || el.videoHeight || Math.round(meta.height);
          // Avoid Chrome's 64MB IPC limit & base64 RAM spike for huge Status videos
          if (blob.size > MAX_IPC_BYTES) {
            return {
              blob,
              oversized: true,
              format: fallbackFormat,
              ext,
              width,
              height,
            };
          }
          const dataUrl = await blobToDataUrl(blob);
          return { dataUrl, blob, format: fallbackFormat, ext, width, height };
        }
      } else {
        lastFetchErr = \`HTTP \${res.status}\`;
      }
    } catch (err) {
      lastFetchErr = err?.name === 'AbortError' ? 'timeout' : err?.message || 'fetch_failed';
    }

    // 2. MAIN-world URL.createObjectURL cache (survives immediate URL.revokeObjectURL)
    let hookError = '';
    if (src.startsWith('blob:')) {
      const cached = await requestBlobFromMainHook(src);
      if (cached?.ok && cached?.dataUrl) {
        return {
          dataUrl: cached.dataUrl,
          format: fallbackFormat,
          ext: mimeTypeToExtension(cached.mimeType, fallbackFormat),
          width: el.naturalWidth || el.videoWidth || Math.round(meta.width),
          height: el.naturalHeight || el.videoHeight || Math.round(meta.height),
        };
      }
      if (cached?.error === 'wa_oversized_ipc') {
        return {
          oversizedInMainHook: true,
          blobUrl: src,
          format: fallbackFormat,
          ext: mimeTypeToExtension(cached.mimeType, fallbackFormat),
          width: el.naturalWidth || el.videoWidth || Math.round(meta.width),
          height: el.naturalHeight || el.videoHeight || Math.round(meta.height),
        };
      }
      hookError = cached?.error || '';
    }

    // 3. Last-resort canvas render for loaded <img> elements
    if (meta.tag === 'img' && el.complete && el.naturalWidth > 0) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = el.naturalWidth;
        canvas.height = el.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(el, 0, 0);
          return {
            dataUrl: canvas.toDataURL('image/jpeg', 0.96),
            format: 'photo',
            ext: 'jpg',
            width: el.naturalWidth,
            height: el.naturalHeight,
          };
        }
      } catch (err) {
        if (err?.name === 'SecurityError') throw new Error('wa_tainted_canvas');
      }
    }

    if (meta.tag === 'video' && el.readyState < 2) {
      throw new Error('wa_video_buffering');
    }
    if (hookError === 'wa_blob_revoked' || src.startsWith('blob:')) {
      throw new Error('wa_blob_revoked');
    }
    if (lastFetchErr === 'timeout') {
      throw new Error('timeout');
    }
    throw new Error(lastFetchErr || 'wa_no_media');
  }

  function createAcornSvg(size = 18) {
    return \`<svg width="\${size}" height="\${size}" viewBox="0 0 24 24" fill="none" style="display:block;flex-shrink:0;"><path d="M12 2.5c.8 0 1.4.6 1.4 1.4 0 .7-.3 1.3-.7 1.7 3.6.3 6.3 2.5 6.3 5.2H5c0-2.7 2.7-4.9 6.3-5.2-.4-.4-.7-1-.7-1.7 0-.8.6-1.4 1.4-1.4Z" fill="#B45309" stroke="#FDE68A" stroke-width="1.2"/><path d="M6.4 11.4h11.2c0 5-2.4 8.7-5.6 10.1-3.2-1.4-5.6-5.1-5.6-10.1Z" fill="#F59E0B" stroke="#FEF3C7" stroke-width="1.2"/></svg>\`;
  }

  function createDownloadSvg() {
    return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';
  }

  function createCollapseSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
  }

  function applySavedDockPos(dock) {
    try {
      const saved = JSON.parse(localStorage.getItem(DOCK_POS_KEY) || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        const left = Math.max(12, Math.min(window.innerWidth - 120, saved.left));
        const top = Math.max(12, Math.min(window.innerHeight - 64, saved.top));
        dock.style.left = \`\${left}px\`;
        dock.style.top = \`\${top}px\`;
        dock.style.right = 'auto';
        dock.style.bottom = 'auto';
        return;
      }
    } catch {
      // Use default bottom-right anchor
    }
    dock.style.right = '22px';
    dock.style.bottom = '24px';
    dock.style.left = 'auto';
    dock.style.top = 'auto';
  }

  function enableDrag(handle, dock) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    handle.style.cursor = 'grab';
    handle.title = t('dragTitle');
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      handle.style.cursor = 'grabbing';
      const rect = dock.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      dock.style.left = \`\${origLeft}px\`;
      dock.style.top = \`\${origTop}px\`;
      dock.style.right = 'auto';
      dock.style.bottom = 'auto';
      handle.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const nextLeft = Math.max(8, Math.min(window.innerWidth - dock.offsetWidth - 8, origLeft + (e.clientX - startX)));
      const nextTop = Math.max(8, Math.min(window.innerHeight - dock.offsetHeight - 8, origTop + (e.clientY - startY)));
      dock.style.left = \`\${nextLeft}px\`;
      dock.style.top = \`\${nextTop}px\`;
    });
    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      handle.style.cursor = 'grab';
      const rect = dock.getBoundingClientRect();
      try {
        localStorage.setItem(DOCK_POS_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
      } catch {
        // Ignore storage errors
      }
    });
  }

  function renderDock() {
    const existing = document.getElementById(DOCK_ID);
    if (existing) return existing;

    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.dataset.rustyWaDock = '1';
    dock.style.cssText =
      'position:fixed;z-index:2147483640;display:flex;flex-direction:column;gap:6px;padding:7px 9px;border-radius:16px;background:rgba(15,17,24,0.92);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,0.16);box-shadow:0 14px 36px rgba(0,0,0,0.48);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;user-select:none;max-width:min(360px,calc(100vw - 24px));box-sizing:border-box;';
    applySavedDockPos(dock);

    const isCollapsedInit = safeStorageGet(DOCK_COLLAPSED_KEY) === '1';

    const mainRow = document.createElement('div');
    mainRow.style.cssText = 'display:flex;align-items:center;gap:8px;';

    const brand = document.createElement('div');
    brand.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding-right:6px;border-right:1px solid rgba(255,255,255,0.14);';
    const iconImg = document.createElement('img');
    iconImg.src = RUSTY_ICON_DATA_URL;
    iconImg.alt = 'Rusty Squirrel';
    iconImg.style.cssText = 'width:18px;height:18px;border-radius:5px;flex-shrink:0;pointer-events:none;';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = t('dockTitle');
    titleSpan.style.cssText = 'font-size:11.5px;font-weight:700;color:#fff;white-space:nowrap;';
    brand.appendChild(iconImg);
    brand.appendChild(titleSpan);
    enableDrag(brand, dock);

    const stashBtn = document.createElement('button');
    stashBtn.type = 'button';
    stashBtn.title = t('stashTitle');
    stashBtn.innerHTML = \`\${createDownloadSvg()}<span>\${t('stashBtn')}</span>\`;
    stashBtn.style.cssText =
      'height:28px;padding:0 12px;border-radius:999px;border:none;background:linear-gradient(135deg,#e1306c,#f56040);color:#fff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:5px;cursor:pointer;white-space:nowrap;';

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.title = t('collapseTitle');
    collapseBtn.setAttribute('aria-label', t('collapseTitle'));
    collapseBtn.innerHTML = createCollapseSvg();
    collapseBtn.style.cssText =
      'width:28px;height:28px;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.08);color:#cbd5e1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;';

    const acornBtn = document.createElement('button');
    acornBtn.type = 'button';
    acornBtn.title = t('expandTitle');
    acornBtn.setAttribute('aria-label', t('expandTitle'));
    acornBtn.innerHTML = createAcornSvg(20);
    acornBtn.style.cssText =
      'width:36px;height:36px;border-radius:999px;border:1px solid rgba(251,191,36,0.45);background:rgba(15,17,24,0.94);display:none;align-items:center;justify-content:center;cursor:pointer;padding:0;';

    const statusLine = document.createElement('div');
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.style.cssText =
      'display:none;font-size:11px;color:#6ee7b7;line-height:1.35;padding-top:4px;border-top:1px solid rgba(255,255,255,0.1);';

    const setStatus = (msg, isError = false) => {
      if (!msg) {
        statusLine.style.display = 'none';
        statusLine.textContent = '';
        return;
      }
      statusLine.style.display = 'block';
      statusLine.style.color = isError ? '#fda4af' : '#6ee7b7';
      statusLine.textContent = msg;
    };

    const setCollapsed = (collapsed) => {
      mainRow.style.display = collapsed ? 'none' : 'flex';
      if (collapsed) statusLine.style.display = 'none';
      acornBtn.style.display = collapsed ? 'inline-flex' : 'none';
      dock.style.padding = collapsed ? '3px' : '7px 9px';
      dock.style.borderRadius = collapsed ? '999px' : '16px';
      safeStorageSet(DOCK_COLLAPSED_KEY, collapsed ? '1' : '0');
    };

    collapseBtn.addEventListener('click', () => setCollapsed(true));
    acornBtn.addEventListener('click', () => setCollapsed(false));

    stashBtn.addEventListener('click', async () => {
      if (stashBusy) return;
      const overlay = findActiveStatusOverlay();
      const found = findActiveStatusMedia(overlay);
      if (!found) {
        setStatus(t('noMedia'), true);
        reportWaDiag('WARN', 'wa_no_media', 'No visible image/video element found inside Status viewer');
        return;
      }

      stashBusy = true;
      const labelSpan = stashBtn.querySelector('span');
      if (labelSpan) labelSpan.textContent = t('stashing');
      stashBtn.style.opacity = '0.75';

      try {
        const contactName = detectStatusContactName(overlay);
        const payload = await extractStatusMediaPayload(found);
        const takenAt = new Date().toISOString().slice(0, 10);
        const code = \`wa_\${Date.now().toString(36)}\`;
        const fallbackFilename = \`\${contactName}_\${takenAt}_\${code}.\${payload.ext}\`;
        const item = {
          id: code,
          platform: 'whatsapp',
          username: contactName,
          category: 'status',
          shortcode: code,
          format: payload.format,
          ext: payload.ext,
          takenAt,
          width: payload.width,
          height: payload.height,
        };

        // Handle oversized (>35MB) Status videos safely without hitting Chrome's 64MB IPC limit
        if (payload.oversized && payload.blob) {
          triggerLocalBlobAnchorDownload(payload.blob, fallbackFilename);
          await sendRuntimeMessageSafe(
            {
              type: 'RUSTY_SQUIRREL_RECORD_LOCAL_DOWNLOAD',
              entries: [
                {
                  id: \`wa_oversized_\${Date.now()}\`,
                  timestamp: new Date().toISOString(),
                  username: contactName,
                  category: 'status',
                  shortcode: code,
                  parentMediaId: code,
                  format: payload.format,
                  filename: fallbackFilename,
                  source: 'wa_status:oversized',
                  unsaved: false,
                },
              ],
            },
            4000
          );
          if (labelSpan) labelSpan.textContent = t('stashed');
          stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
          setStatus(t('stashedOversized', { contact: contactName }), false);
          return;
        }

        if (payload.oversizedInMainHook && payload.blobUrl) {
          const directRes = await requestDirectBlobSaveFromMainHook(payload.blobUrl, fallbackFilename);
          if (!directRes?.ok) {
            throw new Error(directRes?.error || 'wa_blob_revoked');
          }
          if (labelSpan) labelSpan.textContent = t('stashed');
          stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
          setStatus(t('stashedOversized', { contact: contactName }), false);
          return;
        }

        const res = await sendRuntimeMessageSafe(
          {
            type: 'RUSTY_SQUIRREL_SAVE_DATA_ITEM',
            item,
            dataUrl: payload.dataUrl,
            source: 'wa_status',
          },
          IPC_TIMEOUT_MS
        );

        if (res?.ok) {
          if (labelSpan) labelSpan.textContent = t('stashed');
          stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
          if (res.fallbackFromDirect) {
            setStatus(t('stashedFallbackDirect'), false);
          } else {
            setStatus(
              res.folderName
                ? t('stashedDirect', { contact: contactName, folder: res.folderName })
                : t('stashedOk', { contact: contactName }),
              false
            );
          }
        } else if (res?.code === 'context_invalidated') {
          if (labelSpan) labelSpan.textContent = t('failed');
          setStatus(t('errContextInvalidated'), true);
        } else if (payload.blob || payload.dataUrl) {
          // Verified fallback to in-tab download if service worker IPC failed or timed out
          reportWaDiag('WARN', res?.code || 'sw_fallback', res?.error || 'Fell back to local anchor download');
          if (payload.blob) {
            triggerLocalBlobAnchorDownload(payload.blob, fallbackFilename);
          } else {
            const a = document.createElement('a');
            a.href = payload.dataUrl;
            a.download = fallbackFilename;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            a.remove();
          }
          if (labelSpan) labelSpan.textContent = t('stashed');
          stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
          setStatus(t('stashedLocalFallback', { contact: contactName }), false);
        } else {
          throw new Error(res?.error || 'download_failed');
        }
      } catch (err) {
        const errCode = err?.message || 'unknown';
        reportWaDiag('ERR', 'wa_stash_fail', errCode);
        if (labelSpan) labelSpan.textContent = t('failed');
        setStatus(formatWaError(err), true);
      } finally {
        stashBusy = false;
        stashBtn.style.opacity = '1';
        setTimeout(() => {
          const sp = stashBtn.querySelector('span');
          if (sp && !stashBusy) sp.textContent = t('stashBtn');
          stashBtn.style.background = 'linear-gradient(135deg,#e1306c,#f56040)';
        }, 2600);
      }
    });

    mainRow.appendChild(brand);
    mainRow.appendChild(stashBtn);
    mainRow.appendChild(collapseBtn);
    dock.appendChild(mainRow);
    dock.appendChild(statusLine);
    dock.appendChild(acornBtn);
    setCollapsed(isCollapsedInit);
    document.body.appendChild(dock);
    return dock;
  }

  function syncDockVisibility() {
    try {
      const overlay = findActiveStatusOverlay();
      const existing = document.getElementById(DOCK_ID);
      if (overlay) {
        renderDock();
      } else if (existing && !stashBusy) {
        existing.remove();
      }
    } catch {
      // Never throw inside observer/interval callbacks
    }
  }

  try {
    chrome.storage.local.get('rustySquirrelConfig', (data) => {
      if (chrome.runtime.lastError) return;
      if (data?.rustySquirrelConfig) {
        activeConfig = { ...DEFAULT_CONFIG, ...data.rustySquirrelConfig };
        activeLang = activeConfig.language === 'en' ? 'en' : 'id';
      }
      syncDockVisibility();
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.rustySquirrelConfig?.newValue) {
        activeConfig = { ...DEFAULT_CONFIG, ...changes.rustySquirrelConfig.newValue };
        const nextLang = activeConfig.language === 'en' ? 'en' : 'id';
        if (nextLang !== activeLang) {
          activeLang = nextLang;
          document.getElementById(DOCK_ID)?.remove();
          syncDockVisibility();
        }
      }
    });
  } catch {
    // Ignore if extension context is unavailable during teardown
  }

  let syncTimer = null;
  const scheduleSync = () => {
    if (syncTimer) return;
    syncTimer = setTimeout(() => {
      syncTimer = null;
      syncDockVisibility();
    }, 350);
  };

  const observer = new MutationObserver(scheduleSync);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setInterval(syncDockVisibility, 1200);
  try {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg?.type === 'RUSTY_SQUIRREL_PING_DOCK') {
        syncDockVisibility();
        sendResponse({ ok: true, platform: 'whatsapp', dockVisible: Boolean(document.getElementById(DOCK_ID)) });
      }
    });
  } catch {
    // Ignore if extension context unavailable
  }
})();
`;

  const fbHookJs = `// Rusty Squirrel Facebook MAIN-World Passive Media Indexer v${extensionVersion}
// 100% local & passive: observes Facebook's own GraphQL / SSR JSON payloads for Story & Reel
// progressive MP4 & high-res photo URLs without hardcoded doc_ids or extra API spam.
(() => {
  if (window.__rustyFbHookInstalled) return;
  window.__rustyFbHookInstalled = true;

  function normalizeFbUrl(raw) {
    const str = String(raw || '').trim();
    if (!str || !/^https:\\/\\//i.test(str)) return '';
    return str.replace(/\\\\u0026/g, '&').replace(/\\\\\\//g, '/');
  }

  function extractProgressiveUrls(node) {
    let hdUrl = '';
    let sdUrl = '';
    const inspectList = (arr) => {
      if (!Array.isArray(arr)) return;
      for (const entry of arr) {
        if (!entry || typeof entry !== 'object') continue;
        const url = normalizeFbUrl(entry.progressive_url || entry.url || entry.playable_url);
        if (!url) continue;
        const meta = entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {};
        const quality = String(meta.quality || entry.quality || '').toLowerCase();
        if (quality === 'hd' && !hdUrl) hdUrl = url;
        else if (quality === 'sd' && !sdUrl) sdUrl = url;
        else if (!hdUrl && /hd|720|1080/i.test(quality)) hdUrl = url;
        else if (!sdUrl) sdUrl = url;
      }
    };
    inspectList(node?.videoDeliveryResponseFragment?.videoDeliveryResponseResult?.progressive_urls);
    inspectList(node?.videoDeliveryResponseResult?.progressive_urls);
    inspectList(node?.progressive_urls);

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

  function extractAuthor(node, inherited) {
    const candidate =
      node?.owner?.name ||
      node?.owner?.username ||
      (Array.isArray(node?.actors) ? node.actors[0]?.name : '') ||
      node?.story_bucket_owner?.name ||
      node?.author?.name ||
      '';
    const clean = String(candidate || '').trim();
    return clean || inherited;
  }

  function extractFacebookMediaRecordsFromPayload(payload, maxNodes = 4000) {
    const seen = new Map();
    const stack = [{ value: payload, author: '', storyId: '' }];
    let visited = 0;

    while (stack.length > 0 && visited < maxNodes) {
      const current = stack.pop();
      if (!current || !current.value || typeof current.value !== 'object') continue;
      visited++;

      if (Array.isArray(current.value)) {
        for (let i = current.value.length - 1; i >= 0; i--) {
          stack.push({ value: current.value[i], author: current.author, storyId: current.storyId });
        }
        continue;
      }

      const obj = current.value;
      const author = extractAuthor(obj, current.author);
      const nodeId = String(obj.id || obj.video_id || obj.story_id || obj.legacy_id || '').trim();
      const activeStoryId =
        obj.__typename === 'Story' || obj.story_card_info || obj.unified_stories
          ? nodeId || current.storyId
          : current.storyId;

      const { hdUrl, sdUrl } = extractProgressiveUrls(obj);
      const dashList = obj?.videoDeliveryResponseFragment?.videoDeliveryResponseResult?.dash_manifests;
      const hasDash = Boolean(
        obj.dash_manifest ||
          obj.dash_manifest_xml_string ||
          (Array.isArray(dashList) && dashList.length > 0)
      );

      if (hdUrl || sdUrl || (hasDash && nodeId)) {
        const id = nodeId || activeStoryId || \`fb_vid_\${seen.size + 1}\`;
        const bestUrl = hdUrl || sdUrl;
        const ts = Number(obj.publish_time || obj.creation_time || 0);
        const takenAt = ts > 1000000000 ? new Date(ts * 1000).toISOString().slice(0, 10) : '';
        const prev = seen.get(\`video:\${id}\`);
        const mergedHd = hdUrl || prev?.hdUrl || '';
        const mergedSd = sdUrl || prev?.sdUrl || '';
        const mergedUrl = mergedHd || mergedSd;
        const merged = {
          id,
          kind: 'video',
          url: mergedUrl,
          hdUrl: mergedHd,
          sdUrl: mergedSd,
          quality: mergedHd ? 'hd' : 'sd',
          author: author || prev?.author || '',
          width: Number(obj.width || obj.original_width || prev?.width || 0) || 0,
          height: Number(obj.height || obj.original_height || prev?.height || 0) || 0,
          takenAt: takenAt || prev?.takenAt || '',
          hasDashOnly: Boolean(!mergedUrl && (hasDash || prev?.hasDashOnly)),
        };
        seen.set(\`video:\${id}\`, merged);
        if (activeStoryId && activeStoryId !== id && bestUrl) {
          seen.set(\`video:\${activeStoryId}\`, { ...merged, id: activeStoryId });
        }
      }

      const typename = String(obj.__typename || '');
      const imgObj = obj.full_width_image || obj.photo_image || obj.image;
      const imgUri = normalizeFbUrl(imgObj?.uri);
      const imgW = Number(imgObj?.width || obj.width || 0) || 0;
      const imgH = Number(imgObj?.height || obj.height || 0) || 0;
      if (
        imgUri &&
        !hdUrl &&
        !sdUrl &&
        (typename === 'Photo' || typename === 'StoryPhoto' || obj.is_playable === false || (imgW >= 400 && imgH >= 400)) &&
        /fbcdn\\.net/i.test(imgUri)
      ) {
        const id = nodeId || activeStoryId || \`fb_img_\${seen.size + 1}\`;
        const prev = seen.get(\`photo:\${id}\`);
        if (!prev || imgW * imgH >= prev.width * prev.height) {
          const rec = {
            id,
            kind: 'photo',
            url: imgUri,
            hdUrl: imgUri,
            sdUrl: '',
            quality: 'original',
            author: author || prev?.author || '',
            width: imgW,
            height: imgH,
            takenAt: '',
          };
          seen.set(\`photo:\${id}\`, rec);
          if (activeStoryId && activeStoryId !== id) {
            seen.set(\`photo:\${activeStoryId}\`, { ...rec, id: activeStoryId });
          }
        }
      }

      const keys = Object.keys(obj);
      for (let i = keys.length - 1; i >= 0; i--) {
        const v = obj[keys[i]];
        if (v && typeof v === 'object') {
          stack.push({ value: v, author, storyId: activeStoryId });
        }
      }
    }

    return Array.from(seen.values());
  }

  const MAX_PAYLOAD_CHARS = 5 * 1024 * 1024;

  function ingestTextPayload(rawText) {
    try {
      if (!rawText || typeof rawText !== 'string' || rawText.length > MAX_PAYLOAD_CHARS) return;
      if (
        !rawText.includes('progressive_url') &&
        !rawText.includes('videoDeliveryResponseFragment') &&
        !rawText.includes('browser_native_') &&
        !rawText.includes('playable_url') &&
        !rawText.includes('StoryPhoto') &&
        !rawText.includes('story_bucket_owner') &&
        !rawText.includes('full_width_image') &&
        !rawText.includes('short_form_video_context')
      ) {
        return;
      }
      const cleaned = rawText.replace(/^for\\s*\\(;;\\);\\s*/, '');
      const lines = cleaned.split('\\n');
      const batch = [];
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) continue;
        try {
          const parsed = JSON.parse(trimmed);
          const found = extractFacebookMediaRecordsFromPayload(parsed);
          if (found.length > 0) batch.push(...found);
        } catch {
          // Ignore partial/non-JSON lines
        }
      }
      if (batch.length > 0) {
        window.postMessage({ type: 'RUSTY_FB_MEDIA_INDEX', records: batch }, '*');
      }
    } catch {
      // Never interfere with Facebook page scripts
    }
  }

  function scanPageJsonScripts() {
    try {
      const scripts = document.querySelectorAll('script[type="application/json"]');
      for (const sc of scripts) {
        if (sc.dataset.rustyFbScanned === '1') continue;
        const txt = sc.textContent || '';
        if (txt.length > 200 && txt.length <= MAX_PAYLOAD_CHARS) {
          ingestTextPayload(txt);
        }
        sc.dataset.rustyFbScanned = '1';
      }
    } catch {
      // Ignore DOM scan errors
    }
  }

  // Passive fetch hook (clones response asynchronously, never blocks Facebook)
  if (typeof window.fetch === 'function') {
    const origFetch = window.fetch.bind(window);
    window.fetch = function (...args) {
      let reqUrl = '';
      try {
        const first = args[0];
        if (typeof first === 'string') reqUrl = first;
        else if (first instanceof URL) reqUrl = first.href;
        else if (first && typeof first.url === 'string') reqUrl = first.url;
      } catch {
        reqUrl = '';
      }
      const promise = origFetch(...args);
      if (/\\/(?:api\\/graphql|stories|reel|share\\/r|watch)/i.test(reqUrl)) {
        promise
          .then((res) => {
            try {
              const ct = String(res?.headers?.get?.('content-type') || '').toLowerCase();
              if (ct && !/json|text|javascript/.test(ct)) return;
              res.clone().text().then(ingestTextPayload).catch(() => {});
            } catch {
              // Ignore clone failures
            }
          })
          .catch(() => {});
      }
      return promise;
    };
  }

  // Passive XHR hook
  if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype) {
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      try {
        this.__rustyFbUrl = url instanceof URL ? url.href : String(url || '');
      } catch {
        this.__rustyFbUrl = '';
      }
      return origOpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function (...args) {
      if (/\\/(?:api\\/graphql|stories|reel|share\\/r|watch)/i.test(this.__rustyFbUrl || '')) {
        this.addEventListener('load', () => {
          try {
            if ((!this.responseType || this.responseType === 'text') && typeof this.responseText === 'string' && this.responseText.length > 100) {
              ingestTextPayload(this.responseText);
            }
          } catch {
            // Ignore non-text XHR responses
          }
        });
      }
      return origSend.apply(this, args);
    };
  }

  window.addEventListener('message', (event) => {
    if (event.source === window && event.data?.type === 'RUSTY_FB_RESCAN_SCRIPTS') {
      scanPageJsonScripts();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(scanPageJsonScripts, 500));
  } else {
    setTimeout(scanPageJsonScripts, 400);
  }
})();
`;

  const fbContentJs = `// Rusty Squirrel Facebook Stories & Reels Content Script v${extensionVersion}
// 100% local: shows compact Liquid Glass dock on /stories/ and /reel(s)/ for 1-click Stash.
(() => {
  if (window.__rustyFbContentInstalled) return;
  window.__rustyFbContentInstalled = true;

  const DEFAULT_CONFIG = ${defaultConfigJson};
  const RUSTY_ICON_DATA_URL = '${embeddedRustyIconDataUrl}';
  const DOCK_ID = 'rusty-squirrel-fb-dock';
  const DOCK_POS_PREFIX = 'rusty_squirrel_fb_dock_pos_v1_';
  const DOCK_COLLAPSED_PREFIX = 'rusty_squirrel_fb_dock_collapsed_v1_';
  const MAX_INDEX = 220;
  const IPC_TIMEOUT_MS = 50000;

  let activeConfig = { ...DEFAULT_CONFIG };
  let activeLang = activeConfig.language === 'en' ? 'en' : 'id';
  let currentDockMode = '';
  let stashBusy = false;
  const mediaIndex = new Map();

  const FB_I18N = {
    id: {
      dockStory: 'Rusty · FB Story',
      dockReel: 'Rusty · FB Reels',
      stashBtn: 'Stash',
      stashing: 'Memungut...',
      stashed: '✓ Stashed',
      failed: 'Gagal',
      stashStoryTitle: 'Stash — memungut foto/video Story Facebook aktif',
      stashReelTitle: 'Stash — memungut video Reel Facebook aktif',
      stashedOk: 'Rusty memungut {kind} dari {author}.',
      stashedDirect: 'Rusty memungut {kind} dari {author} ke "{folder}".',
      stashedSdFallback: 'Rusty memungut {kind} (SD cadangan) dari {author}.',
      stashedFallbackDirect: 'Tersimpan ke Downloads standar (izin Direct Folder perlu diperbarui di Pengaturan).',
      dashOnlyErr: 'Video ini hanya menyediakan stream DASH terpisah (belum ada MP4 progresif tunggal).',
      notFoundErr: 'URL media belum tertangkap — putar sebentar atau muat ulang halaman lalu klik Stash lagi.',
      stashErr: 'Gagal memungut: {error}',
      errContextInvalidated: 'Ekstensi baru dimuat ulang — refresh tab ini (F5) lalu klik Stash lagi.',
      errTimeout: 'Waktu habis saat mengunduh media — tunggu sebentar lalu coba Stash lagi.',
      errCdnExpired: 'Tautan media kedaluwarsa atau ditolak CDN (HTTP 403/410) — muat ulang halaman lalu coba lagi.',
      errRateLimit: 'Sementara dibatasi server (HTTP 429) — tunggu beberapa detik lalu coba Stash lagi.',
      errNetwork: 'Koneksi internet terganggu — periksa jaringan Anda lalu klik Stash lagi.',
      errDisk: 'Gagal menyimpan file ke disk — periksa izin unduhan browser atau ruang penyimpanan.',
      errPermission: 'Izin situs atau folder ditolak — periksa halaman Pengaturan Rusty Squirrel.',
      collapseTitle: 'Kecilkan dock jadi ikon buah ek',
      expandTitle: 'Buka dock Rusty · Facebook',
      dragTitle: 'Geser untuk memindahkan posisi dock',
    },
    en: {
      dockStory: 'Rusty · FB Story',
      dockReel: 'Rusty · FB Reels',
      stashBtn: 'Stash',
      stashing: 'Stashing...',
      stashed: '✓ Stashed',
      failed: 'Failed',
      stashStoryTitle: 'Stash — save the active Facebook Story photo or video',
      stashReelTitle: 'Stash — save the active Facebook Reel video',
      stashedOk: 'Rusty stashed {kind} from {author}.',
      stashedDirect: 'Rusty stashed {kind} from {author} into "{folder}".',
      stashedSdFallback: 'Rusty stashed {kind} (SD fallback) from {author}.',
      stashedFallbackDirect: 'Saved to standard Downloads (Direct Folder permission needs re-confirming in Settings).',
      dashOnlyErr: 'This video only exposes a split DASH stream (no single progressive MP4 available).',
      notFoundErr: 'Media URL not captured yet — let it play briefly or refresh this tab, then click Stash.',
      stashErr: 'Stash failed: {error}',
      errContextInvalidated: 'Extension was reloaded — refresh this tab (F5) and click Stash again.',
      errTimeout: 'Request timed out while downloading media — wait a moment and try Stash again.',
      errCdnExpired: 'Media link expired or rejected by CDN (HTTP 403/410) — refresh this page and try again.',
      errRateLimit: 'Temporarily rate-limited (HTTP 429) — wait a few seconds before trying Stash again.',
      errNetwork: 'Network connection interrupted — check your internet and click Stash again.',
      errDisk: 'Could not write file to disk — check browser download permissions or free disk space.',
      errPermission: 'Site or folder permission was denied — check Rusty Squirrel Settings.',
      collapseTitle: 'Collapse dock to acorn icon',
      expandTitle: 'Expand Rusty · Facebook dock',
      dragTitle: 'Drag to reposition dock',
    },
  };

  function t(key, vars = {}) {
    const dict = FB_I18N[activeLang] || FB_I18N.id;
    let str = dict[key] || FB_I18N.id[key] || key;
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(new RegExp(\`\\\\{\${k}\\\\}\`, 'g'), String(v));
    }
    return str;
  }

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      // Ignore storage restrictions
    }
  }

  function sendRuntimeMessageSafe(payload, timeoutMs = IPC_TIMEOUT_MS) {
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.id) {
          resolve({ ok: false, code: 'context_invalidated', error: 'Extension context invalidated' });
          return;
        }
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve({ ok: false, code: 'timeout', error: 'timeout' });
        }, timeoutMs);
        chrome.runtime.sendMessage(payload, (response) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (chrome.runtime.lastError) {
            const msg = chrome.runtime.lastError.message || 'runtime_error';
            const code = /invalidated|receiving end/i.test(msg) ? 'context_invalidated' : 'runtime_error';
            resolve({ ok: false, code, error: msg });
          } else {
            resolve(response || { ok: false, code: 'no_response', error: 'no_response' });
          }
        });
      } catch (err) {
        const msg = err?.message || String(err);
        const code = /invalidated/i.test(msg) ? 'context_invalidated' : 'runtime_error';
        resolve({ ok: false, code, error: msg });
      }
    });
  }

  function reportFbDiag(level, code, detail) {
    sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_LOG_PLATFORM_EVENT',
        platform: 'FB',
        level,
        code,
        detail: String(detail || '').slice(0, 220),
      },
      4000
    ).catch(() => {});
  }

  function formatFbError(rawErr) {
    const raw = typeof rawErr === 'string' ? rawErr : rawErr?.message || String(rawErr || '');
    const lower = raw.toLowerCase();
    if (lower.includes('context_invalidated') || lower.includes('extension context invalidated') || lower.includes('receiving end')) {
      return t('errContextInvalidated');
    }
    if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('abort')) {
      return t('errTimeout');
    }
    if (lower.includes('dash_only')) return t('dashOnlyErr');
    if (lower.includes('not_found')) return t('notFoundErr');
    if (/\\b(403|410|forbidden|expired|url signature)\\b/i.test(lower)) return t('errCdnExpired');
    if (/\\b(429|too many requests|rate.?limit)\\b/i.test(lower)) return t('errRateLimit');
    if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('offline')) {
      return t('errNetwork');
    }
    if (lower.includes('permission') || lower.includes('denied') || lower.includes('notallowederror')) {
      return t('errPermission');
    }
    if (lower.includes('download_failed') || lower.includes('interrupted') || lower.includes('disk') || lower.includes('write error')) {
      return t('errDisk');
    }
    return t('stashErr', { error: raw.slice(0, 80) || 'unknown' });
  }

  function sanitizePathSegment(input) {
    return String(input || '')
      .replace(/\\.\\./g, '')
      .replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_')
      .replace(/\\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, 64);
  }

  function parseFacebookMediaUrl(rawUrl) {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== 'facebook.com' && !host.endsWith('.facebook.com')) {
      return null;
    }
    const parts = parsed.pathname.replace(/\\/+$/, '').split('/').filter(Boolean);
    const first = (parts[0] || '').toLowerCase();
    if (first === 'stories' || first === 'stories.php') {
      const bucketId = decodeURIComponent(parts[1] || parsed.searchParams.get('bucket_id') || '');
      const storyId = decodeURIComponent(parts[2] || parsed.searchParams.get('story_fbid') || '');
      if (parts.length >= 2 || bucketId || storyId) {
        return { mode: 'story', bucketId, storyId, reelId: '' };
      }
    }
    if (first === 'reel' && parts[1] && /^[A-Za-z0-9_-]{4,}$/.test(parts[1])) {
      return { mode: 'reel', bucketId: '', storyId: '', reelId: decodeURIComponent(parts[1]) };
    }
    if (first === 'reels') {
      const second = parts[1] ? decodeURIComponent(parts[1]) : '';
      if (second && ['create', 'audio', 'saved'].includes(second.toLowerCase())) return null;
      return { mode: 'reel', bucketId: '', storyId: '', reelId: second };
    }
    if (first === 'share' && parts[1]?.toLowerCase() === 'r' && parts[2] && /^[A-Za-z0-9_-]{4,}$/.test(parts[2])) {
      return { mode: 'reel', bucketId: '', storyId: '', reelId: decodeURIComponent(parts[2]) };
    }
    if (first === 'watch' && parts[1]?.toLowerCase() === 'reels') {
      return { mode: 'reel', bucketId: '', storyId: '', reelId: parts[2] ? decodeURIComponent(parts[2]) : '' };
    }
    return null;
  }

  function upsertRecords(records) {
    if (!Array.isArray(records)) return;
    for (const rec of records) {
      if (!rec || !rec.id) continue;
      const key = \`\${rec.kind || 'video'}:\${rec.id}\`;
      const prev = mediaIndex.get(key);
      const hdUrl = rec.hdUrl || prev?.hdUrl || '';
      const sdUrl = rec.sdUrl || prev?.sdUrl || '';
      const url = hdUrl || sdUrl || rec.url || prev?.url || '';
      mediaIndex.set(key, {
        ...(prev || {}),
        ...rec,
        hdUrl,
        sdUrl,
        url,
        quality: hdUrl ? (rec.kind === 'photo' ? 'original' : 'hd') : rec.quality || prev?.quality || 'sd',
        author: rec.author || prev?.author || '',
        hasDashOnly: Boolean(!url && (rec.hasDashOnly || prev?.hasDashOnly)),
      });
      while (mediaIndex.size > MAX_INDEX) {
        const oldest = mediaIndex.keys().next().value;
        if (!oldest) break;
        mediaIndex.delete(oldest);
      }
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data?.type === 'RUSTY_FB_MEDIA_INDEX' && Array.isArray(event.data.records)) {
      upsertRecords(event.data.records);
    }
  });

  function pickBestFacebookMediaRecord(records, targetId, preferredKind) {
    if (!Array.isArray(records) || records.length === 0) return null;
    const cleanTarget = String(targetId || '').trim();
    const hasExactWithUrl = cleanTarget && records.some((x) => x.id === cleanTarget && x.url);
    let best = null;
    let bestScore = -Infinity;
    for (const r of records) {
      if (hasExactWithUrl && r.id !== cleanTarget) continue;
      let score = 0;
      if (cleanTarget && r.id === cleanTarget) score += 100000;
      if (r.url) score += 50000;
      if (preferredKind && r.kind === preferredKind) score += 20000;
      if (r.quality === 'hd') score += 5000;
      if (r.quality === 'original') score += 4000;
      score += Math.min((r.width || 0) * (r.height || 0), 4000000) / 1000;
      if (score > bestScore) {
        bestScore = score;
        best = r;
      }
    }
    return best;
  }

  function findActiveVisibleVideo() {
    const videos = Array.from(document.querySelectorAll('video')).filter((v) => {
      const r = v.getBoundingClientRect();
      return r.width >= 150 && r.height >= 180 && r.bottom > 0 && r.top < window.innerHeight;
    });
    if (videos.length === 0) return null;
    const vpCenter = (window.innerHeight || 900) / 2;
    let best = videos[0];
    let bestScore = -Infinity;
    for (const v of videos) {
      const r = v.getBoundingClientRect();
      const visH = Math.min(window.innerHeight, r.bottom) - Math.max(0, r.top);
      const center = (r.top + r.bottom) / 2;
      const score = visH + (1 - Math.min(1, Math.abs(center - vpCenter) / (window.innerHeight || 900))) * 400 + (!v.paused ? 350 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  function findActiveStoryPhotoImg() {
    const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
      if (img.closest(\`#\${DOCK_ID}\`)) return false;
      const src = img.currentSrc || img.src || '';
      if (!/^https:\\/\\/scontent/i.test(src) && !/fbcdn\\.net/i.test(src)) return false;
      const r = img.getBoundingClientRect();
      if (r.width < 200 || r.height < 200) return false;
      if (r.right <= 0 || r.left >= window.innerWidth || r.bottom <= 0 || r.top >= window.innerHeight) return false;
      return true;
    });
    if (imgs.length === 0) return null;
    const vpCx = window.innerWidth / 2;
    const vpCy = window.innerHeight / 2;
    let best = imgs[0];
    let bestScore = -Infinity;
    for (const img of imgs) {
      const r = img.getBoundingClientRect();
      const dist = Math.hypot(r.left + r.width / 2 - vpCx, r.top + r.height / 2 - vpCy);
      const area = r.width * r.height;
      const score = area - dist * 180;
      if (score > bestScore) {
        bestScore = score;
        best = img;
      }
    }
    return best;
  }

  function detectAuthorFromDom(fallback = 'facebook_user') {
    const links = Array.from(document.querySelectorAll('a[role="link"] strong, h2 a, header a[role="link"]'));
    for (const el of links) {
      if (el.closest(\`#\${DOCK_ID}\`)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 10 || r.top < 0 || r.top > window.innerHeight) continue;
      const txt = String(el.textContent || '').trim();
      if (txt && txt.length <= 64 && !/^(stories|reels|home|beranda|cerita|ikuti|follow)$/i.test(txt)) {
        return sanitizePathSegment(txt) || fallback;
      }
    }
    return fallback;
  }

  function scanInlineScriptsForId(targetId) {
    const found = [];
    const scripts = document.querySelectorAll('script[type="application/json"]');
    for (const sc of scripts) {
      const txt = sc.textContent || '';
      if (!txt || (targetId && !txt.includes(targetId))) continue;
      const progRe = /"progressive_url"\\s*:\\s*"(https:[^"]+)"/g;
      const hdRe = /"(?:browser_native_hd_url|playable_url_quality_hd)"\\s*:\\s*"(https:[^"]+)"/g;
      const sdRe = /"(?:browser_native_sd_url|playable_url)"\\s*:\\s*"(https:[^"]+)"/g;
      const decode = (u) => u.replace(/\\\\u0026/g, '&').replace(/\\\\\\//g, '/');
      let m;
      let hdUrl = '';
      let sdUrl = '';
      while ((m = hdRe.exec(txt)) !== null) {
        if (!hdUrl) hdUrl = decode(m[1]);
      }
      while ((m = progRe.exec(txt)) !== null) {
        const u = decode(m[1]);
        if (!hdUrl) hdUrl = u;
        else if (!sdUrl) sdUrl = u;
      }
      while ((m = sdRe.exec(txt)) !== null) {
        if (!sdUrl) sdUrl = decode(m[1]);
      }
      if (hdUrl || sdUrl) {
        found.push({
          id: targetId || \`fb_\${Date.now()}\`,
          kind: 'video',
          url: hdUrl || sdUrl,
          hdUrl,
          sdUrl,
          quality: hdUrl ? 'hd' : 'sd',
          author: '',
          width: 0,
          height: 0,
          takenAt: '',
        });
      }
    }
    return found;
  }

  async function resolveCurrentFacebookMedia(route) {
    window.postMessage({ type: 'RUSTY_FB_RESCAN_SCRIPTS' }, '*');
    await new Promise((r) => setTimeout(r, 120));

    const allRecords = Array.from(mediaIndex.values());
    const activeVideo = findActiveVisibleVideo();

    if (route.mode === 'story') {
      const targetId = route.storyId || route.bucketId;
      // 1. Photo Story (no active video playing inside the Story viewer)
      if (!activeVideo) {
        const photoRec = pickBestFacebookMediaRecord(allRecords, targetId, 'photo');
        if (photoRec?.url && photoRec.kind === 'photo') {
          return {
            format: 'photo',
            url: photoRec.url,
            author: sanitizePathSegment(photoRec.author) || detectAuthorFromDom(),
            shortcode: sanitizePathSegment(photoRec.id || targetId || \`story_\${Date.now().toString(36)}\`),
            width: photoRec.width || 0,
            height: photoRec.height || 0,
          };
        }
        const imgEl = findActiveStoryPhotoImg();
        if (imgEl) {
          return {
            format: 'photo',
            url: imgEl.currentSrc || imgEl.src,
            author: detectAuthorFromDom(),
            shortcode: sanitizePathSegment(targetId || \`story_\${Date.now().toString(36)}\`),
            width: imgEl.naturalWidth || 0,
            height: imgEl.naturalHeight || 0,
          };
        }
      }

      // 2. Video Story
      const inlineMatches = targetId ? scanInlineScriptsForId(targetId) : [];
      const bestVid = pickBestFacebookMediaRecord([...allRecords, ...inlineMatches], targetId, 'video');
      if (bestVid?.url) {
        const fallbackUrl = bestVid.sdUrl && bestVid.sdUrl !== bestVid.url ? bestVid.sdUrl : '';
        return {
          format: 'video',
          url: bestVid.url,
          fallbackUrl,
          author: sanitizePathSegment(bestVid.author) || detectAuthorFromDom(),
          shortcode: sanitizePathSegment(bestVid.id || targetId || \`story_\${Date.now().toString(36)}\`),
          width: bestVid.width || activeVideo?.videoWidth || 0,
          height: bestVid.height || activeVideo?.videoHeight || 0,
        };
      }
      const directSrc = activeVideo?.currentSrc || activeVideo?.src || '';
      if (directSrc.startsWith('https://') && !directSrc.startsWith('blob:')) {
        return {
          format: 'video',
          url: directSrc,
          fallbackUrl: '',
          author: detectAuthorFromDom(),
          shortcode: sanitizePathSegment(targetId || \`story_\${Date.now().toString(36)}\`),
          width: activeVideo?.videoWidth || 0,
          height: activeVideo?.videoHeight || 0,
        };
      }
      if (bestVid?.hasDashOnly) {
        return { error: 'dash_only' };
      }
      return { error: 'not_found' };
    }

    // Reel mode (/reel/<id> or /reels/)
    let reelId = route.reelId;
    if (!reelId && activeVideo) {
      let node = activeVideo.parentElement;
      for (let depth = 0; depth < 8 && node && node !== document.body; depth++) {
        const a = node.querySelector('a[href*="/reel/"]');
        const m = a?.href?.match(/\\/reel\\/([A-Za-z0-9_-]{4,})/);
        if (m?.[1]) {
          reelId = m[1];
          break;
        }
        node = node.parentElement;
      }
    }

    const inlineMatches = reelId ? scanInlineScriptsForId(reelId) : [];
    const bestReel = pickBestFacebookMediaRecord([...allRecords, ...inlineMatches], reelId, 'video');
    if (bestReel?.url) {
      const fallbackUrl = bestReel.sdUrl && bestReel.sdUrl !== bestReel.url ? bestReel.sdUrl : '';
      return {
        format: 'video',
        url: bestReel.url,
        fallbackUrl,
        author: sanitizePathSegment(bestReel.author) || detectAuthorFromDom(),
        shortcode: sanitizePathSegment(bestReel.id || reelId || \`reel_\${Date.now().toString(36)}\`),
        width: bestReel.width || activeVideo?.videoWidth || 0,
        height: bestReel.height || activeVideo?.videoHeight || 0,
      };
    }
    const directSrc = activeVideo?.currentSrc || activeVideo?.src || '';
    if (directSrc.startsWith('https://') && !directSrc.startsWith('blob:')) {
      return {
        format: 'video',
        url: directSrc,
        fallbackUrl: '',
        author: detectAuthorFromDom(),
        shortcode: sanitizePathSegment(reelId || \`reel_\${Date.now().toString(36)}\`),
        width: activeVideo?.videoWidth || 0,
        height: activeVideo?.videoHeight || 0,
      };
    }
    if (bestReel?.hasDashOnly) {
      return { error: 'dash_only' };
    }
    return { error: 'not_found' };
  }

  function createAcornSvg(size = 18) {
    return \`<svg width="\${size}" height="\${size}" viewBox="0 0 24 24" fill="none" style="display:block;flex-shrink:0;"><path d="M12 2.5c.8 0 1.4.6 1.4 1.4 0 .7-.3 1.3-.7 1.7 3.6.3 6.3 2.5 6.3 5.2H5c0-2.7 2.7-4.9 6.3-5.2-.4-.4-.7-1-.7-1.7 0-.8.6-1.4 1.4-1.4Z" fill="#B45309" stroke="#FDE68A" stroke-width="1.2"/><path d="M6.4 11.4h11.2c0 5-2.4 8.7-5.6 10.1-3.2-1.4-5.6-5.1-5.6-10.1Z" fill="#F59E0B" stroke="#FEF3C7" stroke-width="1.2"/></svg>\`;
  }

  function createDownloadSvg() {
    return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';
  }

  function createCollapseSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
  }

  function applySavedPos(dock, mode) {
    try {
      const saved = JSON.parse(localStorage.getItem(DOCK_POS_PREFIX + mode) || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        dock.style.left = \`\${Math.max(12, Math.min(window.innerWidth - 120, saved.left))}px\`;
        dock.style.top = \`\${Math.max(12, Math.min(window.innerHeight - 64, saved.top))}px\`;
        dock.style.right = 'auto';
        dock.style.bottom = 'auto';
        return;
      }
    } catch {
      // Ignore
    }
    dock.style.right = '22px';
    dock.style.top = '72px';
    dock.style.left = 'auto';
    dock.style.bottom = 'auto';
  }

  function enableDrag(handle, dock, mode) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    handle.style.cursor = 'grab';
    handle.title = t('dragTitle');
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      handle.style.cursor = 'grabbing';
      const rect = dock.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      dock.style.left = \`\${origLeft}px\`;
      dock.style.top = \`\${origTop}px\`;
      dock.style.right = 'auto';
      dock.style.bottom = 'auto';
      handle.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const nextLeft = Math.max(8, Math.min(window.innerWidth - dock.offsetWidth - 8, origLeft + (e.clientX - startX)));
      const nextTop = Math.max(8, Math.min(window.innerHeight - dock.offsetHeight - 8, origTop + (e.clientY - startY)));
      dock.style.left = \`\${nextLeft}px\`;
      dock.style.top = \`\${nextTop}px\`;
    });
    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      handle.style.cursor = 'grab';
      const rect = dock.getBoundingClientRect();
      try {
        localStorage.setItem(DOCK_POS_PREFIX + mode, JSON.stringify({ left: rect.left, top: rect.top }));
      } catch {
        // Ignore
      }
    });
  }

  function renderDock(mode) {
    const existing = document.getElementById(DOCK_ID);
    if (existing && currentDockMode === mode) return existing;
    if (existing) existing.remove();
    currentDockMode = mode;

    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.dataset.rustyFbDock = mode;
    dock.style.cssText =
      'position:fixed;z-index:2147483640;display:flex;flex-direction:column;gap:6px;padding:7px 9px;border-radius:16px;background:rgba(15,17,24,0.92);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,0.16);box-shadow:0 14px 36px rgba(0,0,0,0.48);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;user-select:none;max-width:min(360px,calc(100vw - 24px));box-sizing:border-box;';
    applySavedPos(dock, mode);

    const isCollapsedInit = safeStorageGet(DOCK_COLLAPSED_PREFIX + mode) === '1';

    const mainRow = document.createElement('div');
    mainRow.style.cssText = 'display:flex;align-items:center;gap:8px;';

    const brand = document.createElement('div');
    brand.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding-right:6px;border-right:1px solid rgba(255,255,255,0.14);';
    const iconImg = document.createElement('img');
    iconImg.src = RUSTY_ICON_DATA_URL;
    iconImg.alt = 'Rusty Squirrel';
    iconImg.style.cssText = 'width:18px;height:18px;border-radius:5px;flex-shrink:0;pointer-events:none;';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = mode === 'story' ? t('dockStory') : t('dockReel');
    titleSpan.style.cssText = 'font-size:11.5px;font-weight:700;color:#fff;white-space:nowrap;';
    brand.appendChild(iconImg);
    brand.appendChild(titleSpan);
    enableDrag(brand, dock, mode);

    const stashBtn = document.createElement('button');
    stashBtn.type = 'button';
    stashBtn.title = mode === 'story' ? t('stashStoryTitle') : t('stashReelTitle');
    stashBtn.innerHTML = \`\${createDownloadSvg()}<span>\${t('stashBtn')}</span>\`;
    stashBtn.style.cssText =
      'height:28px;padding:0 12px;border-radius:999px;border:none;background:linear-gradient(135deg,#e1306c,#f56040);color:#fff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:5px;cursor:pointer;white-space:nowrap;';

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.title = t('collapseTitle');
    collapseBtn.setAttribute('aria-label', t('collapseTitle'));
    collapseBtn.innerHTML = createCollapseSvg();
    collapseBtn.style.cssText =
      'width:28px;height:28px;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.08);color:#cbd5e1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;';

    const acornBtn = document.createElement('button');
    acornBtn.type = 'button';
    acornBtn.title = t('expandTitle');
    acornBtn.setAttribute('aria-label', t('expandTitle'));
    acornBtn.innerHTML = createAcornSvg(20);
    acornBtn.style.cssText =
      'width:36px;height:36px;border-radius:999px;border:1px solid rgba(251,191,36,0.45);background:rgba(15,17,24,0.94);display:none;align-items:center;justify-content:center;cursor:pointer;padding:0;';

    const statusLine = document.createElement('div');
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.style.cssText =
      'display:none;font-size:11px;color:#6ee7b7;line-height:1.35;padding-top:4px;border-top:1px solid rgba(255,255,255,0.1);';

    const setStatus = (msg, isError = false) => {
      if (!msg) {
        statusLine.style.display = 'none';
        statusLine.textContent = '';
        return;
      }
      statusLine.style.display = 'block';
      statusLine.style.color = isError ? '#fda4af' : '#6ee7b7';
      statusLine.textContent = msg;
    };

    const setCollapsed = (collapsed) => {
      mainRow.style.display = collapsed ? 'none' : 'flex';
      if (collapsed) statusLine.style.display = 'none';
      acornBtn.style.display = collapsed ? 'inline-flex' : 'none';
      dock.style.padding = collapsed ? '3px' : '7px 9px';
      dock.style.borderRadius = collapsed ? '999px' : '16px';
      safeStorageSet(DOCK_COLLAPSED_PREFIX + mode, collapsed ? '1' : '0');
    };

    collapseBtn.addEventListener('click', () => setCollapsed(true));
    acornBtn.addEventListener('click', () => setCollapsed(false));

    const dispatchSingleFbItem = async (itemObj, sourceTag) => {
      const useDirect = activeConfig.downloadMode === 'direct_folder';
      let fallbackFromDirect = false;
      if (useDirect) {
        const extCheck = await sendRuntimeMessageSafe({ type: 'RUSTY_SQUIRREL_CHECK_EXT_DIR_HANDLE' }, 8000);
        if (extCheck?.code === 'context_invalidated') return extCheck;
        if (extCheck?.granted) {
          const directRes = await sendRuntimeMessageSafe(
            {
              type: 'RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH',
              items: [itemObj],
              options: { source: sourceTag },
            },
            IPC_TIMEOUT_MS
          );
          if (directRes?.ok && (directRes?.succeededCount ?? 1) > 0) {
            return directRes;
          }
          if (directRes?.code === 'context_invalidated') return directRes;
          if (directRes?.needsPermission) {
            fallbackFromDirect = true;
          } else {
            const firstErr = directRes?.results?.[0]?.error || directRes?.error || 'write_error';
            return { ok: false, error: firstErr };
          }
        } else {
          fallbackFromDirect = true;
        }
      }

      const browserRes = await sendRuntimeMessageSafe(
        {
          type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
          items: [itemObj],
          options: {
            verifyCompletion: true,
            source: sourceTag,
            downloadMode: 'browser',
          },
        },
        IPC_TIMEOUT_MS
      );
      if (browserRes?.code === 'context_invalidated' || browserRes?.code === 'timeout') {
        return browserRes;
      }
      const firstResult = Array.isArray(browserRes?.results) ? browserRes.results[0] : null;
      const completed = Boolean(browserRes?.ok && (firstResult ? firstResult.completed : true));
      if (!completed) {
        return {
          ok: false,
          error: firstResult?.error || browserRes?.error || 'download_failed',
        };
      }
      return { ...browserRes, ok: true, fallbackFromDirect };
    };

    stashBtn.addEventListener('click', async () => {
      if (stashBusy) return;
      const route = parseFacebookMediaUrl(window.location.href);
      if (!route) return;

      stashBusy = true;
      const labelSpan = stashBtn.querySelector('span');
      if (labelSpan) labelSpan.textContent = t('stashing');
      stashBtn.style.opacity = '0.75';

      try {
        const resolved = await resolveCurrentFacebookMedia(route);
        if (resolved?.error === 'dash_only') {
          reportFbDiag('WARN', 'fb_dash_only', \`mode=\${route.mode} id=\${route.storyId || route.reelId || 'feed'}\`);
          if (labelSpan) labelSpan.textContent = t('failed');
          setStatus(t('dashOnlyErr'), true);
          return;
        }
        if (!resolved?.url) {
          reportFbDiag('WARN', 'fb_not_indexed', \`mode=\${route.mode} id=\${route.storyId || route.reelId || 'feed'}\`);
          if (labelSpan) labelSpan.textContent = t('failed');
          setStatus(t('notFoundErr'), true);
          return;
        }

        const sourceTag = route.mode === 'story' ? 'fb_story' : 'fb_reel';
        const baseItem = {
          id: resolved.shortcode,
          platform: 'facebook',
          username: resolved.author || 'facebook_user',
          category: route.mode === 'story' ? 'story' : 'reel',
          shortcode: resolved.shortcode,
          format: resolved.format,
          url: resolved.url,
          takenAt: new Date().toISOString().slice(0, 10),
          width: resolved.width || 0,
          height: resolved.height || 0,
        };

        let res = await dispatchSingleFbItem(baseItem, sourceTag);
        let usedSdFallback = false;

        // Automatic HD -> SD retry if primary video URL failed (e.g. expired HD CDN URL)
        if (!res?.ok && res?.code !== 'context_invalidated' && resolved.fallbackUrl) {
          reportFbDiag('WARN', 'fb_retry_sd', \`Primary URL failed (\${res?.error || 'err'}), retrying SD fallback\`);
          const sdRes = await dispatchSingleFbItem({ ...baseItem, url: resolved.fallbackUrl }, sourceTag);
          if (sdRes?.ok) {
            res = sdRes;
            usedSdFallback = true;
          }
        }

        if (res?.ok) {
          if (labelSpan) labelSpan.textContent = t('stashed');
          stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
          const kindLabel = route.mode === 'story' ? 'Story' : 'Reel';
          if (res.fallbackFromDirect) {
            setStatus(t('stashedFallbackDirect'), false);
          } else if (usedSdFallback) {
            setStatus(t('stashedSdFallback', { kind: kindLabel, author: baseItem.username }), false);
          } else {
            setStatus(
              res.folderName
                ? t('stashedDirect', { kind: kindLabel, author: baseItem.username, folder: res.folderName })
                : t('stashedOk', { kind: kindLabel, author: baseItem.username }),
              false
            );
          }
        } else {
          const errDetail = res?.error || res?.code || 'download_failed';
          reportFbDiag('ERR', 'fb_stash_fail', errDetail);
          if (labelSpan) labelSpan.textContent = t('failed');
          setStatus(formatFbError(errDetail), true);
        }
      } catch (err) {
        reportFbDiag('ERR', 'fb_stash_exc', err?.message || 'unknown');
        if (labelSpan) labelSpan.textContent = t('failed');
        setStatus(formatFbError(err), true);
      } finally {
        stashBusy = false;
        stashBtn.style.opacity = '1';
        setTimeout(() => {
          const sp = stashBtn.querySelector('span');
          if (sp && !stashBusy) sp.textContent = t('stashBtn');
          stashBtn.style.background = 'linear-gradient(135deg,#e1306c,#f56040)';
        }, 2600);
      }
    });

    mainRow.appendChild(brand);
    mainRow.appendChild(stashBtn);
    mainRow.appendChild(collapseBtn);
    dock.appendChild(mainRow);
    dock.appendChild(statusLine);
    dock.appendChild(acornBtn);
    setCollapsed(isCollapsedInit);
    document.body.appendChild(dock);
    return dock;
  }

  function syncRouteDock() {
    try {
      const route = parseFacebookMediaUrl(window.location.href);
      const existing = document.getElementById(DOCK_ID);
      if (route) {
        renderDock(route.mode);
      } else if (existing && !stashBusy) {
        existing.remove();
        currentDockMode = '';
      }
    } catch {
      // Never throw inside route polling
    }
  }

  try {
    chrome.storage.local.get('rustySquirrelConfig', (data) => {
      if (chrome.runtime.lastError) return;
      if (data?.rustySquirrelConfig) {
        activeConfig = { ...DEFAULT_CONFIG, ...data.rustySquirrelConfig };
        activeLang = activeConfig.language === 'en' ? 'en' : 'id';
      }
      syncRouteDock();
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.rustySquirrelConfig?.newValue) {
        activeConfig = { ...DEFAULT_CONFIG, ...changes.rustySquirrelConfig.newValue };
        const nextLang = activeConfig.language === 'en' ? 'en' : 'id';
        if (nextLang !== activeLang) {
          activeLang = nextLang;
          document.getElementById(DOCK_ID)?.remove();
          currentDockMode = '';
          syncRouteDock();
        }
      }
    });
  } catch {
    // Ignore if extension context unavailable
  }

  let lastHref = window.location.href;
  setInterval(() => {
    if (window.location.href !== lastHref) {
      lastHref = window.location.href;
      window.postMessage({ type: 'RUSTY_FB_RESCAN_SCRIPTS' }, '*');
    }
    syncRouteDock();
  }, 850);
  window.addEventListener('popstate', syncRouteDock);
  try {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg?.type === 'RUSTY_SQUIRREL_PING_DOCK') {
        window.postMessage({ type: 'RUSTY_FB_RESCAN_SCRIPTS' }, '*');
        syncRouteDock();
        const route = parseFacebookMediaUrl(window.location.href);
        sendResponse({
          ok: true,
          platform: 'facebook',
          mode: route?.mode || '',
          dockVisible: Boolean(document.getElementById(DOCK_ID)),
        });
      }
    });
  } catch {
    // Ignore if extension context unavailable
  }
})();
`;

  return { waHookJs, waContentJs, fbHookJs, fbContentJs };
}
