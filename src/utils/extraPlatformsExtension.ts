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

  const MAX_CACHE = 40;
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
          ((mime === '' || mime === 'application/octet-stream') && obj.size >= 4096);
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

  function parseContentRangeHeader(rawHeader) {
    const m = String(rawHeader || '').trim().match(/^bytes\\s+(\\d+)-(\\d+)\\/(\\d+|\\*)$/i);
    if (!m) return null;
    const start = Number(m[1]);
    const end = Number(m[2]);
    const total = m[3] === '*' ? null : Number(m[3]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
    if (total !== null && (!Number.isFinite(total) || total <= end)) return null;
    return { start, end, total };
  }

  async function fetchViaPageServiceWorker(targetUrl, timeoutMs = 25000) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    const doFetch = (headers) =>
      fetch(targetUrl, {
        credentials: 'include',
        ...(headers ? { headers } : {}),
        ...(controller ? { signal: controller.signal } : {}),
      });
    try {
      let res = await doFetch(null);
      // WhatsApp Web's SW video streaming route may require a Range header like <video> sends
      if (!res.ok) {
        res = await doFetch({ Range: 'bytes=0-' });
      }
      if (!res.ok) {
        return { ok: false, error: \`HTTP \${res.status}\`, status: res.status };
      }

      const contentType = String(res.headers.get('content-type') || '').split(';')[0].trim();
      const rangeInfo = res.status === 206 ? parseContentRangeHeader(res.headers.get('content-range')) : null;
      if (rangeInfo && rangeInfo.total && rangeInfo.end + 1 < rangeInfo.total) {
        if (rangeInfo.total > MAX_CACHE_BYTES) {
          return { ok: false, error: 'wa_oversized_ipc', mimeType: contentType, size: rangeInfo.total };
        }
        const firstBuf = new Uint8Array(await res.arrayBuffer());
        const chunks = [firstBuf];
        let nextStart = rangeInfo.start + firstBuf.byteLength;
        const chunkStep = Math.max(firstBuf.byteLength, 1024 * 1024);
        let guard = 0;
        while (nextStart < rangeInfo.total && guard < 128) {
          guard++;
          const nextEnd = Math.min(nextStart + chunkStep - 1, rangeInfo.total - 1);
          const partRes = await doFetch({ Range: \`bytes=\${nextStart}-\${nextEnd}\` });
          if (!partRes.ok) {
            return { ok: false, error: \`HTTP \${partRes.status}\`, status: partRes.status };
          }
          const partBuf = new Uint8Array(await partRes.arrayBuffer());
          if (partBuf.byteLength === 0) break;
          chunks.push(partBuf);
          nextStart += partBuf.byteLength;
        }
        const fullBlob = new Blob(chunks, { type: contentType || 'video/mp4' });
        return { ok: true, blob: fullBlob };
      }

      const blob = await res.blob();
      if (!blob || blob.size === 0) {
        return { ok: false, error: 'empty_blob' };
      }
      return { ok: true, blob };
    } catch (err) {
      return { ok: false, error: err?.name === 'AbortError' ? 'timeout' : err?.message || 'fetch_failed' };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function respondBlobAsDataUrl(resType, reqId, blob) {
    if (blob.size > MAX_IPC_BYTES) {
      window.postMessage(
        {
          type: resType,
          reqId,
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
            type: resType,
            reqId,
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
          { type: resType, reqId, ok: false, error: 'read_failed' },
          '*'
        );
      };
      reader.onabort = () => {
        window.postMessage(
          { type: resType, reqId, ok: false, error: 'read_aborted' },
          '*'
        );
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      window.postMessage(
        {
          type: resType,
          reqId,
          ok: false,
          error: err?.message || 'exception',
        },
        '*'
      );
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || !data.reqId) return;

    if (data.type === 'RUSTY_WA_FETCH_URL_REQ') {
      const targetUrl = String(data.url || '');
      if (!targetUrl) {
        window.postMessage(
          { type: 'RUSTY_WA_FETCH_URL_RES', reqId: data.reqId, ok: false, error: 'empty_url' },
          '*'
        );
        return;
      }
      fetchViaPageServiceWorker(targetUrl, Number(data.timeoutMs) || 25000).then((res) => {
        if (!res.ok || !res.blob) {
          window.postMessage(
            {
              type: 'RUSTY_WA_FETCH_URL_RES',
              reqId: data.reqId,
              ok: false,
              error: res.error || 'fetch_failed',
              status: res.status || 0,
              mimeType: res.mimeType || '',
              size: res.size || 0,
            },
            '*'
          );
          return;
        }
        // Cache assembled stream blob so oversized (>35MB) direct-save can reuse it
        if (res.blob.size > 0 && res.blob.size <= MAX_CACHE_BYTES) {
          blobCache.set(targetUrl, res.blob);
          while (blobCache.size > MAX_CACHE) {
            const oldestKey = blobCache.keys().next().value;
            if (!oldestKey) break;
            blobCache.delete(oldestKey);
          }
        }
        respondBlobAsDataUrl('RUSTY_WA_FETCH_URL_RES', data.reqId, res.blob);
      });
      return;
    }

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

    respondBlobAsDataUrl('RUSTY_WA_READ_BLOB_RES', data.reqId, blob);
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
  const DOCK_STYLE_ID = 'rusty-squirrel-wa-dock-style';
  const DOCK_POS_KEY = 'rusty_squirrel_wa_dock_pos_v1';
  const DOCK_COLLAPSED_KEY = 'rusty_squirrel_wa_dock_collapsed_v2';

  const MAX_IPC_BYTES = 35 * 1024 * 1024;
  const FETCH_TIMEOUT_MS = 15000;
  const IPC_TIMEOUT_MS = 45000;
  const MAX_DIAG_LOGS = 150;

  let activeConfig = { ...DEFAULT_CONFIG };
  let activeLang = activeConfig.language === 'en' ? 'en' : 'id';
  let stashBusy = false;
  let waStashRunSeq = 0;
  let activeWaStashRunId = 0;
  let activeWaStashSig = '';
  let activeWaStashPhase = '';
  let activeWaStashWatchdog = null;
  let activeWaDockControls = null;
  let manualDockPinned = false;
  let sawActiveViewerWhilePinned = false;
  let activeViewerMode = 'status';
  let onViewerModeUpdate = null;
  const diagLogs = [];
  let onDiagLogUpdate = null;

  const WA_I18N = {
    id: {
      dockTitle: 'Rusty · WA Status',
      dockTitleProfile: 'Rusty · WA Profil',
      stashBtn: 'Stash',
      stashing: 'Memungut...',
      waitingMedia: 'Menunggu media...',
      stashed: '✓ Stashed',
      failed: 'Gagal',
      stashTitle: 'Stash — memungut foto/video Status yang sedang tampil',
      stashTitleProfile: 'Stash — memungut foto profil WhatsApp yang sedang tampil',
      noMedia: 'Status ini berupa teks atau media belum termuat penuh.',
      noMediaProfile: 'Foto profil belum termuat penuh.',
      stashedOk: 'Rusty memungut Status dari {contact}.',
      stashedDirect: 'Rusty memungut Status dari {contact} ke "{folder}".',
      stashedProfileOk: 'Rusty memungut Foto Profil {contact}.',
      stashedProfileDirect: 'Rusty memungut Foto Profil {contact} ke "{folder}".',
      stashedFallbackDirect: 'Tersimpan ke Downloads standar (izin Direct Folder perlu diperbarui di Pengaturan).',
      stashedOversized: 'Video Status besar dari {contact} disimpan langsung lewat unduhan browser.',
      stashedLocalFallback: 'Status dari {contact} disimpan lewat unduhan lokal browser.',
      stashedProfileLocalFallback: 'Foto Profil {contact} disimpan lewat unduhan lokal browser.',
      bgContinuing: 'Status sebelumnya tetap disimpan di latar — siap Stash status ini.',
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
      expandTitle: 'Buka dock Rusty · WA Status (geser untuk memindahkan)',
      expandTitleProfile: 'Buka dock Rusty · WA Profil (geser untuk memindahkan)',
      dragTitle: 'Geser untuk memindahkan posisi dock',
      reconfirmFolderBtn: 'Konfirmasi 1 Folder Utama →',
      logShort: 'Log ({count})',
      logHideShort: 'Tutup Log',
      diagLogTitle: 'Log Diagnostik · WA Status',
      diagLogTitleProfile: 'Log Diagnostik · WA Profil',
      copyLog: 'Salin Log',
      copiedLog: 'Tersalin!',
      sendLog: 'Kirim Log',
      sendingLog: 'Mengirim...',
      sentLog: 'Terkirim!',
      sendLogFail: 'Gagal Kirim',
      clearLog: 'Hapus',
    },
    en: {
      dockTitle: 'Rusty · WA Status',
      dockTitleProfile: 'Rusty · WA Profile',
      stashBtn: 'Stash',
      stashing: 'Stashing...',
      waitingMedia: 'Waiting for media...',
      stashed: '✓ Stashed',
      failed: 'Failed',
      stashTitle: 'Stash — save the active Status photo or video',
      stashTitleProfile: 'Stash — save the active WhatsApp profile photo',
      noMedia: 'This Status is text-only or media has not finished loading.',
      noMediaProfile: 'Profile photo has not finished loading.',
      stashedOk: 'Rusty stashed Status from {contact}.',
      stashedDirect: 'Rusty stashed Status from {contact} into "{folder}".',
      stashedProfileOk: 'Rusty stashed Profile Photo of {contact}.',
      stashedProfileDirect: 'Rusty stashed Profile Photo of {contact} into "{folder}".',
      stashedFallbackDirect: 'Saved to standard Downloads (Direct Folder permission needs re-confirming in Settings).',
      stashedOversized: 'Large Status video from {contact} saved directly via browser download.',
      stashedLocalFallback: 'Status from {contact} saved via local browser download.',
      stashedProfileLocalFallback: 'Profile Photo of {contact} saved via local browser download.',
      bgContinuing: 'Previous Status is finishing in background — ready to Stash this one.',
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
      expandTitle: 'Expand Rusty · WA Status dock (drag to move)',
      expandTitleProfile: 'Expand Rusty · WA Profile dock (drag to move)',
      dragTitle: 'Drag to reposition dock',
      reconfirmFolderBtn: 'Confirm Unified Main Folder →',
      logShort: 'Log ({count})',
      logHideShort: 'Hide Log',
      diagLogTitle: 'Diagnostic Log · WA Status',
      diagLogTitleProfile: 'Diagnostic Log · WA Profile',
      copyLog: 'Copy Log',
      copiedLog: 'Copied!',
      sendLog: 'Send Log',
      sendingLog: 'Sending...',
      sentLog: 'Sent!',
      sendLogFail: 'Failed',
      clearLog: 'Clear',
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

  let waAutoReportTimer = null;

  function dispatchWaDiagnosticLog(trigger, entriesOverride) {
    const list = Array.isArray(entriesOverride) && entriesOverride.length > 0
      ? entriesOverride
      : diagLogs.slice(-25);
    return sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_SEND_DEBUG_LOG',
        platform: 'whatsapp',
        trigger: trigger || 'manual',
        pageRoute: window.location.href,
        summary: list[list.length - 1] || 'WhatsApp diagnostic log',
        entries: list,
      },
      12000
    );
  }

  function addWaLog(level, code, detail = '') {
    const now = new Date();
    const ts = \`\${String(now.getHours()).padStart(2, '0')}:\${String(now.getMinutes()).padStart(2, '0')}:\${String(now.getSeconds()).padStart(2, '0')}.\${String(now.getMilliseconds()).padStart(3, '0')}\`;
    const lvl = String(level || 'INFO').toUpperCase();
    const detailStr = detail ? \` · \${String(detail).slice(0, 240)}\` : '';
    const line = \`[\${ts}] [WA:\${lvl}] \${String(code || 'event')}\${detailStr}\`;
    diagLogs.push(line);
    if (diagLogs.length > MAX_DIAG_LOGS) {
      diagLogs.splice(0, diagLogs.length - MAX_DIAG_LOGS);
    }
    try {
      onDiagLogUpdate?.(diagLogs);
    } catch {
      // Ignore UI callback error
    }
    if (lvl === 'WARN' || lvl === 'ERR' || lvl === 'FAIL') {
      clearTimeout(waAutoReportTimer);
      waAutoReportTimer = setTimeout(() => {
        dispatchWaDiagnosticLog('auto_error', diagLogs.slice(-18)).catch(() => {});
      }, 3000);
      sendRuntimeMessageSafe(
        {
          type: 'RUSTY_SQUIRREL_LOG_PLATFORM_EVENT',
          platform: 'WA',
          level: lvl,
          code,
          detail: String(detail || '').slice(0, 220),
        },
        4000
      ).catch(() => {});
    }
  }

  function reportWaDiag(level, code, detail) {
    addWaLog(level, code, detail);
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

  function classifyWaViewerMode(signals) {
    if (!signals) return null;
    if (signals.hasExplicitViewerAttr) return 'status';
    if (
      signals.hasExplicitChatMediaViewer ||
      signals.hasChatMediaToolbar ||
      signals.hasMediaThumbStrip
    ) {
      return null;
    }
    const hasProgress = Boolean(signals.hasProgressElement) || Number(signals.topThinTrackCount || 0) >= 1;
    const hasStatusChrome =
      hasProgress || Boolean(signals.hasPlaybackOrAudioControl) || Boolean(signals.hasReplyComposer);
    if (signals.hasFullscreenOverlay) {
      if (hasStatusChrome) return 'status';
      if (signals.hasCloseOrBackControl && signals.hasStatusNavControl && signals.hasLargeViewerMedia) {
        return 'status';
      }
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
    if (
      signals.hasCloseOrBackControl &&
      hasStatusChrome &&
      (signals.hasLargeViewerMedia || signals.hasReplyComposer || hasProgress)
    ) {
      return 'status';
    }
    return null;
  }

  function evaluateWaStatusViewerSignals(signals) {
    return classifyWaViewerMode(signals) !== null;
  }

  function pickActiveWaStatusMediaCandidate(candidates, viewport, options) {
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
      if (c.tag === 'img' && /^(?:https?:\\/\\/.*static\\.whatsapp\\.net)/i.test(src)) {
        continue;
      }
      if (c.tag === 'img' && /^(?:https?:\\/\\/.*pps\\.whatsapp\\.net)/i.test(src)) {
        if (!allowProfileAvatarCdn || c.width < 200 || c.height < 200) {
          continue;
        }
      }
      const displayArea = c.width * c.height;
      const naturalArea =
        Number(c.naturalWidth) > 0 && Number(c.naturalHeight) > 0
          ? Number(c.naturalWidth) * Number(c.naturalHeight)
          : displayArea;
      const areaScore = Math.min(Math.max(displayArea, naturalArea), 1500000) * 0.25;
      const dist = Math.hypot(c.centerX - vpCx, c.centerY - vpCy);
      const maxDist = Math.hypot(vpCx, vpCy) || 1;
      const centerBonus = (1 - Math.min(1, dist / maxDist)) * 200000;
      const overlayBonus = c.insideStatusOverlay ? 300000 : 0;
      const tagBonus =
        c.tag === 'video' ? (c.playing ? 500000 : 350000) : c.tag === 'img' ? 180000 : 60000;
      const blobBonus = src.startsWith('blob:') ? 120000 : src.startsWith('data:image/') ? 80000 : 0;
      const blurPenalty = c.isBlurredBackdrop ? -2000000 : 0;
      const decorativePenalty = c.isHiddenOrDecorative ? -900000 : 0;
      const score =
        overlayBonus + tagBonus + blobBonus + centerBonus + areaScore + blurPenalty + decorativePenalty;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function isElementBlurredBackdrop(el) {
    try {
      const cs = window.getComputedStyle(el);
      if (cs.filter && /blur\\(/i.test(cs.filter)) return true;
      if (cs.pointerEvents === 'none' && parseFloat(cs.opacity || '1') < 0.75) return true;
      const parent = el.parentElement;
      if (parent) {
        const pcs = window.getComputedStyle(parent);
        if (pcs.filter && /blur\\(/i.test(pcs.filter)) return true;
      }
    } catch {
      // Ignore computedStyle errors
    }
    return false;
  }

  function hasTopStatusProgressBars(root) {
    const scope = root || document;
    const bars = scope.querySelectorAll('[role="progressbar"], progress');
    for (const bar of bars) {
      if (bar.closest(\`#\${DOCK_ID}\`)) continue;
      const r = bar.getBoundingClientRect();
      if (r.top >= 0 && r.top <= 115 && r.width >= 20 && r.height > 0 && r.height <= 14) {
        return true;
      }
    }
    return false;
  }

  function countTopThinProgressTracks(root) {
    const scope = root || document;
    const vpW = window.innerWidth || 1280;
    let count = 0;
    // Modern WhatsApp Web renders status progress tracks as thin horizontal <div> bars near top
    const divs = scope.querySelectorAll('div');
    let checked = 0;
    for (const el of divs) {
      checked++;
      if (checked > 900) break;
      if (el.closest(\`#\${DOCK_ID}\`) || el.closest('#pane-side')) continue;
      const r = el.getBoundingClientRect();
      if (r.top < 2 || r.top > 95) continue;
      if (r.height < 1.5 || r.height > 7.5) continue;
      if (r.width < 28 || r.width > vpW * 0.82) continue;
      if (r.width / r.height < 8) continue;
      if (r.left < vpW * 0.08 || r.right > vpW * 0.92) continue;
      try {
        const bg = window.getComputedStyle(el).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
          count++;
          if (count >= 2) return count;
        }
      } catch {
        // Ignore style errors
      }
    }
    return count;
  }

  function collectWaStatusViewerSignals(scope, isFullscreenOverlay) {
    const root = scope || document;
    const vpW = window.innerWidth || 1280;
    const vpH = window.innerHeight || 800;

    // Strictly Status-only markers (NEVER x-viewer or media-viewer which also appear on Chat Media & Profile Photo viewers)
    const hasExplicitViewerAttr = Boolean(
      root.querySelector?.(
        '[data-animate-status-v3-viewer="true"], [data-testid="status-v3-viewer"], [data-testid="status-v3-reply"], [data-icon^="status-v3-"]'
      ) ||
        (root instanceof Element &&
          root.matches?.('[data-animate-status-v3-viewer="true"], [data-testid="status-v3-viewer"]'))
    );
    if (hasExplicitViewerAttr) {
      return { hasExplicitViewerAttr: true, hasFullscreenOverlay: Boolean(isFullscreenOverlay) };
    }

    const hasExplicitChatMediaViewer = Boolean(
      root.querySelector?.(
        '[data-testid="media-viewer"], [data-animate-media-viewer="true"], [data-testid="media-canvas"]'
      ) ||
        (root instanceof Element &&
          root.matches?.('[data-testid="media-viewer"], [data-animate-media-viewer="true"]'))
    );
    if (hasExplicitChatMediaViewer) {
      return { hasExplicitChatMediaViewer: true, hasFullscreenOverlay: Boolean(isFullscreenOverlay) };
    }

    const hasProgressElement = hasTopStatusProgressBars(root);
    let hasCloseOrBackControl = false;
    let hasPlaybackOrAudioControl = false;
    let hasReplyComposer = false;
    let hasStatusNavControl = false;
    let hasChatMediaToolbar = false;
    let topRightActionCount = 0;

    const chatMediaLabelRe =
      /\\b(?:download|unduh|forward|teruskan|star|unstar|beri bintang|hapus bintang|berbintang|zoom in|zoom out|perbesar|perkecil|rotate|putar foto|putar gambar|go to message|buka pesan|lihat di chat|show in chat|view in chat|pin|unpin|sematkan|lepas sematan|add reaction|tambah reaksi|react|reaksi)\\b/i;
    const chatMediaIconRe =
      /(?:^|-)(?:download|forward|zoom-in|zoom-out|rotate|star-filled|star-outline|unstar|reaction|add-reaction|smiley-reaction|pin|unpin)(?:$|-)/i;

    const controls = root.querySelectorAll('button, [role="button"], [data-icon], [contenteditable="true"], input, textarea');
    let inspected = 0;
    for (const ctrl of controls) {
      inspected++;
      if (inspected > 380) break;
      if (ctrl.closest(\`#\${DOCK_ID}\`) || ctrl.closest('#pane-side')) continue;
      const r = ctrl.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;

      const label = [
        ctrl.getAttribute('aria-label') || '',
        ctrl.getAttribute('title') || '',
        ctrl.getAttribute('placeholder') || '',
      ]
        .join(' ')
        .trim();
      const icon = String(ctrl.getAttribute('data-icon') || '').trim();

      if (
        (isFullscreenOverlay || r.top <= 145) &&
        (chatMediaLabelRe.test(label) || chatMediaIconRe.test(icon) || icon === 'star' || icon === 'ic-star')
      ) {
        hasChatMediaToolbar = true;
      }

      if (
        isFullscreenOverlay &&
        ctrl.matches('button, [role="button"]') &&
        r.top >= 0 &&
        r.top <= 125 &&
        r.left >= vpW * 0.45 &&
        r.width >= 18 &&
        r.height >= 18 &&
        r.width <= 140
      ) {
        topRightActionCount++;
      }

      if (r.top >= 0 && r.top <= 145) {
        if (
          /\\b(?:close|tutup|exit|keluar|back|kembali)\\b/i.test(label) ||
          /^(?:x-viewer|x|x-alt|close|ic-close|close-refreshed|back|back-refreshed|arrow-left)$/i.test(icon)
        ) {
          hasCloseOrBackControl = true;
        }
      }

      if (
        /\\b(?:pause|play|jeda|putar|mute|unmute|bisukan|bunyikan|suarakan)\\b/i.test(label) ||
        /(?:pause|play|mute|volume|audio-unmuted|audio-muted)/i.test(icon)
      ) {
        if (isFullscreenOverlay || r.top <= 150) {
          hasPlaybackOrAudioControl = true;
        }
      }

      if (
        r.top >= vpH * 0.52 &&
        /(?:type a reply|reply|ketik balasan|balas)/i.test(label)
      ) {
        hasReplyComposer = true;
      }

      if (
        r.top >= vpH * 0.2 &&
        r.top <= vpH * 0.8 &&
        (/\\b(?:previous|next|sebelumnya|berikutnya)\\b/i.test(label) ||
          /(?:chevron-left|chevron-right|status-v3-next|status-v3-prev)/i.test(icon))
      ) {
        hasStatusNavControl = true;
      }
    }

    let hasLargeViewerMedia = false;
    let hasLargeVideoMedia = false;
    let hasLargeProfilePhotoCandidate = false;
    let bottomThumbCount = 0;
    const mediaNodes = root.querySelectorAll('video, img, canvas');
    for (const el of mediaNodes) {
      if (el.closest(\`#\${DOCK_ID}\`) || el.closest('#pane-side')) continue;
      const r = el.getBoundingClientRect();
      if (r.right <= 0 || r.left >= vpW || r.bottom <= 0 || r.top >= vpH) continue;

      if (
        isFullscreenOverlay &&
        r.top >= vpH * 0.76 &&
        r.width >= 26 &&
        r.width <= 115 &&
        r.height >= 26 &&
        r.height <= 115
      ) {
        bottomThumbCount++;
      }

      if (r.width < 160 || r.height < 160) continue;
      const tag = el.tagName.toLowerCase();
      const src =
        tag === 'video'
          ? el.currentSrc || el.src || el.querySelector('source')?.src || ''
          : tag === 'img'
            ? el.currentSrc || el.src || ''
            : 'canvas';
      if (tag === 'img' && /^(?:https?:\\/\\/.*static\\.whatsapp\\.net)/i.test(src)) continue;
      if (isElementBlurredBackdrop(el)) continue;

      if (tag === 'video') {
        hasLargeViewerMedia = true;
        hasLargeVideoMedia = true;
        continue;
      }

      const cx = r.left + r.width / 2;
      const isCenteredLargePhoto =
        tag === 'img' &&
        r.width >= 200 &&
        r.height >= 200 &&
        Math.abs(cx - vpW / 2) <= vpW * 0.35;

      if (tag === 'img' && /^(?:https?:\\/\\/.*pps\\.whatsapp\\.net)/i.test(src)) {
        if (isCenteredLargePhoto) {
          hasLargeProfilePhotoCandidate = true;
        }
        continue;
      }

      if (tag === 'canvas' || src.startsWith('blob:') || src.startsWith('data:image/')) {
        hasLargeViewerMedia = true;
        if (isCenteredLargePhoto) {
          hasLargeProfilePhotoCandidate = true;
        }
      } else if (isCenteredLargePhoto && /^https?:\\/\\/.*whatsapp\\.net/i.test(src)) {
        hasLargeProfilePhotoCandidate = true;
      }
    }

    const hasMediaThumbStrip = isFullscreenOverlay && bottomThumbCount >= 3;
    const topThinTrackCount =
      !hasProgressElement && !hasChatMediaToolbar && (isFullscreenOverlay || hasCloseOrBackControl)
        ? countTopThinProgressTracks(root)
        : 0;

    return {
      hasExplicitViewerAttr: false,
      hasExplicitChatMediaViewer: false,
      hasChatMediaToolbar,
      hasMediaThumbStrip,
      hasFullscreenOverlay: Boolean(isFullscreenOverlay),
      hasProgressElement,
      topThinTrackCount,
      topRightActionCount,
      hasCloseOrBackControl,
      hasPlaybackOrAudioControl,
      hasReplyComposer,
      hasStatusNavControl,
      hasLargeViewerMedia,
      hasLargeVideoMedia,
      hasLargeProfilePhotoCandidate,
    };
  }

  function findActiveWaViewer() {
    const vpW = window.innerWidth || 1280;
    const vpH = window.innerHeight || 800;

    // 1. Explicit WhatsApp Web Status-only Viewer markers (never media-viewer!)
    const explicit = document.querySelector(
      '[data-animate-status-v3-viewer="true"], [data-testid="status-v3-viewer"]'
    );
    if (explicit) {
      const r = explicit.getBoundingClientRect();
      if (r.width >= vpW * 0.55 && r.height >= vpH * 0.55) {
        return { overlay: explicit, mode: 'status' };
      }
    }

    // 2. Scan fullscreen overlay portals (role="dialog", modal popups, #app overlay spans, top-level fixed overlays)
    const candidateSet = new Set();
    const portalSelectors = [
      'div[role="dialog"]',
      'div[data-animate-modal-popup="true"]',
      '#app > div > span > div',
      '#app > div > div > span > div',
      'body > div',
    ];
    for (const sel of portalSelectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (!el || el.id === DOCK_ID || el.id === 'app') continue;
        const r = el.getBoundingClientRect();
        if (r.width >= vpW * 0.6 && r.height >= vpH * 0.6) {
          candidateSet.add(el);
        }
      }
    }

    let profileFallback = null;
    for (const el of candidateSet) {
      if (el.querySelector('#pane-side')) continue;
      const signals = collectWaStatusViewerSignals(el, true);
      const mode = classifyWaViewerMode(signals);
      if (mode === 'status') {
        return { overlay: el, mode: 'status' };
      }
      if (mode === 'profile_photo' && !profileFallback) {
        profileFallback = { overlay: el, mode: 'profile_photo' };
      }
    }
    if (profileFallback) return profileFallback;

    // 3. Inline / non-modal Status Viewer fallback (Status only; never triggers on chat media or profile photos)
    const docSignals = collectWaStatusViewerSignals(document, false);
    if (classifyWaViewerMode(docSignals) === 'status') {
      return { overlay: document.body, mode: 'status' };
    }

    return null;
  }

  function findActiveStatusOverlay() {
    return findActiveWaViewer()?.overlay || null;
  }

  function detectStatusContactName(overlay) {
    const scope = overlay || document;
    const uiWordRe =
      /^(?:status|tutup|close|back|kembali|pause|jeda|play|putar|mute|unmute|bisukan|bunyikan|suarakan|reply|balas|menu|more|lainnya|previous|next|sebelumnya|berikutnya|exit|keluar|profile photo|foto profil|view photo|lihat foto|change profile photo|ubah foto profil|take photo|ambil foto|upload photo|unggah foto|remove photo|hapus foto)$/i;
    const explicitSelectors = [
      '[data-testid="status-v3-contact-name"]',
      '[data-testid="conversation-info-header-chat-title"]',
      'header span[title]',
      'header span[dir="auto"]',
      'button span[dir="auto"]',
      '[role="button"] span[dir="auto"]',
    ];
    for (const sel of explicitSelectors) {
      const els = scope.querySelectorAll(sel);
      for (const el of els) {
        if (el.closest(\`#\${DOCK_ID}\`) || el.closest('#pane-side')) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || r.top > 165) continue;
        const txt = String(el.getAttribute('title') || el.textContent || '').trim();
        if (txt && txt.length <= 70 && !uiWordRe.test(txt) && !/^\\d{1,2}[:.]\\d{2}/.test(txt)) {
          return sanitizePlatformContactName(txt, 'whatsapp_contact');
        }
      }
    }

    // Fallback: inspect top-zone text spans inside the Viewer
    const spans = Array.from(scope.querySelectorAll('span[dir="auto"], span[title], div[dir="auto"]'));
    for (const sp of spans) {
      if (sp.closest(\`#\${DOCK_ID}\`) || sp.closest('#pane-side')) continue;
      const r = sp.getBoundingClientRect();
      if (r.top < 12 || r.top > 140 || r.width < 16 || r.height < 12) continue;
      const txt = String(sp.getAttribute('title') || sp.textContent || '').trim();
      if (
        !txt ||
        txt.length > 70 ||
        uiWordRe.test(txt) ||
        /^(?:today|yesterday|hari ini|kemarin|just now|baru saja|type a reply|ketik balasan)/i.test(txt) ||
        /^\\d{1,2}[:.]\\d{2}/.test(txt)
      ) {
        continue;
      }
      return sanitizePlatformContactName(txt, 'whatsapp_contact');
    }
    return 'whatsapp_contact';
  }

  function findActiveStatusMedia(overlay, viewerMode = activeViewerMode) {
    const scope = overlay || document;
    const isScopedOverlay = Boolean(overlay && overlay !== document.body);
    const nodes = Array.from(scope.querySelectorAll('video, img, canvas'));
    const candidates = [];
    const elements = [];

    for (const el of nodes) {
      if (el.closest(\`#\${DOCK_ID}\`)) continue;
      if (!isScopedOverlay && el.closest('#pane-side')) continue;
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
        naturalWidth: tag === 'img' ? (el.naturalWidth || 0) : tag === 'video' ? (el.videoWidth || 0) : (el.width || 0),
        naturalHeight: tag === 'img' ? (el.naturalHeight || 0) : tag === 'video' ? (el.videoHeight || 0) : (el.height || 0),
        centerX: r.left + r.width / 2,
        centerY: r.top + r.height / 2,
        playing: tag === 'video' ? !el.paused && el.readyState >= 2 : false,
        insideStatusOverlay: Boolean(isScopedOverlay && overlay.contains(el)),
        isBlurredBackdrop: isElementBlurredBackdrop(el),
        isHiddenOrDecorative: el.getAttribute('aria-hidden') === 'true',
      });
      elements.push(el);
    }

    const idx = pickActiveWaStatusMediaCandidate(
      candidates,
      {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      { allowProfileAvatarCdn: viewerMode === 'profile_photo' }
    );
    if (idx >= 0) {
      return { el: elements[idx], meta: candidates[idx] };
    }

    // Fallback: detect CSS background-image: url("blob:...") / url("data:image/...") Status layers
    const bgDivs = scope.querySelectorAll('div[style*="blob:"], div[style*="data:image/"]');
    for (const div of bgDivs) {
      if (div.closest(\`#\${DOCK_ID}\`) || (!isScopedOverlay && div.closest('#pane-side'))) continue;
      if (isElementBlurredBackdrop(div)) continue;
      const r = div.getBoundingClientRect();
      if (r.width < 160 || r.height < 160) continue;
      const bg = window.getComputedStyle(div).backgroundImage || div.style.backgroundImage || '';
      const m = bg.match(/url\\(["']?((?:blob:|data:image\\/)[^"')]+)["']?\\)/i);
      if (m?.[1]) {
        return {
          el: div,
          meta: {
            tag: 'img',
            src: m[1],
            width: r.width,
            height: r.height,
            centerX: r.left + r.width / 2,
            centerY: r.top + r.height / 2,
            playing: false,
            insideStatusOverlay: isScopedOverlay,
            isBlurredBackdrop: false,
          },
        };
      }
    }
    return null;
  }

  function shouldPreferMainWorldFetchForWaUrl(rawUrl) {
    const str = String(rawUrl || '').trim();
    if (!str || !/^https?:\\/\\//i.test(str)) return false;
    try {
      return new URL(str).origin === window.location.origin;
    } catch {
      return false;
    }
  }

  function requestUrlFetchFromMainHook(targetUrl, timeoutMs = 25000) {
    return new Promise((resolve) => {
      const reqId = \`wa_fetch_\${Date.now()}_\${Math.random().toString(36).slice(2, 8)}\`;
      const timer = setTimeout(() => {
        window.removeEventListener('message', onMsg);
        resolve({ ok: false, error: 'timeout' });
      }, timeoutMs + 2000);
      const onMsg = (event) => {
        if (event.source !== window) return;
        const d = event.data;
        if (!d || d.type !== 'RUSTY_WA_FETCH_URL_RES' || d.reqId !== reqId) return;
        clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        resolve(d);
      };
      window.addEventListener('message', onMsg);
      window.postMessage({ type: 'RUSTY_WA_FETCH_URL_REQ', reqId, url: targetUrl, timeoutMs }, '*');
    });
  }

  function sleepMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function waitForReadyStatusMedia(initialOverlay, initialFound, maxWaitMs = 5500, viewerMode = activeViewerMode) {
    let overlay = initialOverlay;
    let found = initialFound;
    const isMediaReady = (cand) => {
      if (!cand) return false;
      const { el, meta } = cand;
      if (meta.tag === 'canvas') return true;
      const src = String(meta.src || '');
      if (src.startsWith('data:')) return true;
      if (meta.tag === 'img') {
        return Boolean(src) && (src.startsWith('blob:') || (el.complete && el.naturalWidth > 0));
      }
      if (meta.tag === 'video') {
        if (src.startsWith('blob:') && el.readyState >= 1) return true;
        if (src && el.readyState >= 2) return true;
        return false;
      }
      return Boolean(src);
    };

    if (isMediaReady(found)) return { overlay, found, waitedMs: 0 };

    const started = Date.now();
    while (Date.now() - started < maxWaitMs) {
      await sleepMs(250);
      const active = findActiveWaViewer();
      overlay = active?.overlay || overlay;
      const latest = findActiveStatusMedia(overlay, active?.mode || viewerMode);
      if (latest) found = latest;
      if (isMediaReady(found)) {
        return { overlay, found, waitedMs: Date.now() - started };
      }
    }
    return { overlay, found, waitedMs: Date.now() - started };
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

  async function extractStatusMediaPayload(found, overlay = null) {
    let { el, meta } = found;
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
    let src = meta.src;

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

    // 0. Same-origin https://web.whatsapp.com/... streaming URLs MUST be fetched from MAIN world
    // so Chrome routes the request through WhatsApp Web's Service Worker (ISOLATED fetch bypasses SW -> HTTP 404).
    if (shouldPreferMainWorldFetchForWaUrl(src)) {
      const mainRes = await requestUrlFetchFromMainHook(src, 25000);
      if (mainRes?.ok && mainRes?.dataUrl) {
        return {
          dataUrl: mainRes.dataUrl,
          format: fallbackFormat,
          ext: mimeTypeToExtension(mainRes.mimeType, fallbackFormat),
          width: el.naturalWidth || el.videoWidth || Math.round(meta.width),
          height: el.naturalHeight || el.videoHeight || Math.round(meta.height),
        };
      }
      if (mainRes?.error === 'wa_oversized_ipc') {
        return {
          oversizedInMainHook: true,
          blobUrl: src,
          format: fallbackFormat,
          ext: mimeTypeToExtension(mainRes.mimeType, fallbackFormat),
          width: el.naturalWidth || el.videoWidth || Math.round(meta.width),
          height: el.naturalHeight || el.videoHeight || Math.round(meta.height),
        };
      }
      lastFetchErr = mainRes?.error || 'main_fetch_failed';

      // If SW route wasn't ready yet or video is transitioning from http -> blob:, poll briefly for blob: upgrade
      const upgradeStart = Date.now();
      while (Date.now() - upgradeStart < 3000) {
        await sleepMs(250);
        const latest = findActiveStatusMedia(overlay || findActiveStatusOverlay());
        const latestSrc = latest?.meta?.src || el?.currentSrc || el?.src || '';
        if (latestSrc && latestSrc.startsWith('blob:')) {
          if (latest) {
            el = latest.el;
            meta = latest.meta;
          }
          src = latestSrc;
          addWaLog('INFO', 'wa_src_upgraded', 'http->blob ready');
          break;
        }
      }
    }

    // 1. Direct fetch on blob: or non-SW https: inside the web.whatsapp.com tab (with timeout)
    if (src && (!shouldPreferMainWorldFetchForWaUrl(src) || !lastFetchErr)) {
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
        if (err?.name === 'SecurityError') {
          // For remote CDN profile photos (e.g. pps.whatsapp.net) that block CORS canvas reads,
          // let background.js download the URL directly via chrome.downloads / host fetch.
          if (/^https?:\\/\\//i.test(src)) {
            return {
              remoteUrlFallback: src,
              format: 'photo',
              ext: 'jpg',
              width: el.naturalWidth || Math.round(meta.width),
              height: el.naturalHeight || Math.round(meta.height),
            };
          }
          throw new Error('wa_tainted_canvas');
        }
      }
    }

    if (meta.tag === 'img' && /^https?:\\/\\//i.test(src)) {
      return {
        remoteUrlFallback: src,
        format: 'photo',
        ext: 'jpg',
        width: el.naturalWidth || Math.round(meta.width),
        height: el.naturalHeight || Math.round(meta.height),
      };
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

  function clampDockIntoViewport(dock) {
    if (!dock || dock.style.left === 'auto' || !dock.style.left) return;
    const rect = dock.getBoundingClientRect();
    const maxLeft = Math.max(8, (window.innerWidth || 1280) - Math.max(rect.width, 44) - 8);
    const maxTop = Math.max(8, (window.innerHeight || 800) - Math.max(rect.height, 44) - 8);
    const clampedLeft = Math.max(8, Math.min(maxLeft, rect.left));
    const clampedTop = Math.max(8, Math.min(maxTop, rect.top));
    dock.style.left = \`\${Math.round(clampedLeft)}px\`;
    dock.style.top = \`\${Math.round(clampedTop)}px\`;
  }

  function applySavedDockPos(dock) {
    try {
      const saved = JSON.parse(localStorage.getItem(DOCK_POS_KEY) || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        const left = Math.max(12, Math.min(window.innerWidth - 52, saved.left));
        const top = Math.max(12, Math.min(window.innerHeight - 52, saved.top));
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

  function enableDrag(handle, dock, options = {}) {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    const idleCursor = options.idleCursor || 'grab';
    handle.style.cursor = idleCursor;
    handle.style.touchAction = 'none';
    if (!options.preserveTitle) {
      handle.title = t('dragTitle');
    }
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      const rect = dock.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      handle.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    const onPointerMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) >= 5) {
        moved = true;
        handle.style.cursor = 'grabbing';
        dock.style.left = \`\${origLeft}px\`;
        dock.style.top = \`\${origTop}px\`;
        dock.style.right = 'auto';
        dock.style.bottom = 'auto';
      }
      if (!moved) return;
      const nextLeft = Math.max(8, Math.min(window.innerWidth - dock.offsetWidth - 8, origLeft + dx));
      const nextTop = Math.max(8, Math.min(window.innerHeight - dock.offsetHeight - 8, origTop + dy));
      dock.style.left = \`\${nextLeft}px\`;
      dock.style.top = \`\${nextTop}px\`;
    };
    const onPointerEnd = (e) => {
      if (!dragging) return;
      dragging = false;
      handle.style.cursor = idleCursor;
      try {
        handle.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore release errors
      }
      if (moved) {
        const rect = dock.getBoundingClientRect();
        try {
          localStorage.setItem(DOCK_POS_KEY, JSON.stringify({ left: Math.round(rect.left), top: Math.round(rect.top) }));
        } catch {
          // Ignore storage errors
        }
      } else if (typeof options.onTap === 'function') {
        options.onTap();
      }
    };
    handle.addEventListener('pointermove', onPointerMove);
    handle.addEventListener('pointerup', onPointerEnd);
    handle.addEventListener('pointercancel', onPointerEnd);
  }

  function ensureWaDockResetStyle() {
    if (document.getElementById(DOCK_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = DOCK_STYLE_ID;
    style.textContent =
      \`#\${DOCK_ID},#\${DOCK_ID} *,#\${DOCK_ID} *::before,#\${DOCK_ID} *::after{box-sizing:border-box !important;}#\${DOCK_ID} *{max-width:100%;}\`;
    (document.head || document.documentElement).appendChild(style);
  }

  function renderDock(viewerMode = activeViewerMode) {
    activeViewerMode = viewerMode === 'profile_photo' ? 'profile_photo' : 'status';
    const existing = document.getElementById(DOCK_ID);
    if (existing) {
      onViewerModeUpdate?.(activeViewerMode);
      return existing;
    }

    ensureWaDockResetStyle();
    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.dataset.rustyWaDock = '1';
    dock.dataset.rustyWaMode = activeViewerMode;
    dock.style.cssText =
      'position:fixed;z-index:2147483640;display:flex;flex-direction:column;gap:6px;padding:7px 9px;border-radius:16px;background:rgba(15,17,24,0.92);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,0.16);box-shadow:0 14px 36px rgba(0,0,0,0.48);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;user-select:none;max-width:min(360px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:hidden;box-sizing:border-box;';
    applySavedDockPos(dock);

    const storedCollapsed = safeStorageGet(DOCK_COLLAPSED_KEY);
    const isCollapsedInit = storedCollapsed === '0' ? false : true;

    const expandedWrap = document.createElement('div');
    expandedWrap.dataset.rustyWaExpanded = '1';
    expandedWrap.style.cssText =
      'display:flex;flex-direction:column;gap:6px;width:100%;min-width:0;max-width:100%;max-height:calc(100vh - 40px);overflow-y:auto;overflow-x:hidden;box-sizing:border-box;';

    const mainRow = document.createElement('div');
    mainRow.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 8px;width:100%;min-width:0;max-width:100%;box-sizing:border-box;';

    const brand = document.createElement('div');
    brand.style.cssText =
      'display:inline-flex;align-items:center;gap:6px;padding-right:6px;border-right:1px solid rgba(255,255,255,0.14);min-width:0;max-width:100%;overflow:hidden;flex-shrink:1;';
    const iconImg = document.createElement('img');
    iconImg.src = RUSTY_ICON_DATA_URL;
    iconImg.alt = 'Rusty Squirrel';
    iconImg.style.cssText = 'width:18px;height:18px;border-radius:5px;flex-shrink:0;pointer-events:none;';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = activeViewerMode === 'profile_photo' ? t('dockTitleProfile') : t('dockTitle');
    titleSpan.style.cssText =
      'font-size:11.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    brand.appendChild(iconImg);
    brand.appendChild(titleSpan);
    enableDrag(brand, dock);

    const stashBtn = document.createElement('button');
    stashBtn.type = 'button';
    stashBtn.title = activeViewerMode === 'profile_photo' ? t('stashTitleProfile') : t('stashTitle');
    stashBtn.innerHTML = \`\${createDownloadSvg()}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">\${t('stashBtn')}</span>\`;
    stashBtn.style.cssText =
      'height:28px;padding:0 11px;border-radius:999px;border:none;background:linear-gradient(135deg,#e1306c,#f56040);color:#fff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:5px;cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;flex-shrink:0;box-sizing:border-box;';

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.title = t('collapseTitle');
    collapseBtn.setAttribute('aria-label', t('collapseTitle'));
    collapseBtn.innerHTML = createCollapseSvg();
    collapseBtn.style.cssText =
      'width:28px;height:28px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.08);color:#cbd5e1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;margin-left:auto;box-sizing:border-box;';

    const acornBtn = document.createElement('button');
    acornBtn.type = 'button';
    acornBtn.title = activeViewerMode === 'profile_photo' ? t('expandTitleProfile') : t('expandTitle');
    acornBtn.setAttribute('aria-label', acornBtn.title);
    acornBtn.innerHTML = createAcornSvg(20);
    acornBtn.style.cssText =
      'width:38px;height:38px;border-radius:999px;border:none;background:transparent;display:none;align-items:center;justify-content:center;cursor:grab;padding:0;touch-action:none;flex-shrink:0;';

    const statusRow = document.createElement('div');
    statusRow.style.cssText =
      'width:100%;min-width:0;max-width:100%;display:none;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:6px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.1);box-sizing:border-box;';

    const statusLine = document.createElement('div');
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.style.cssText =
      'flex:1 1 160px;min-width:0;max-width:100%;font-size:11px;color:#6ee7b7;line-height:1.35;overflow-wrap:anywhere;word-break:break-word;';

    const logActions = document.createElement('div');
    logActions.style.cssText = 'display:inline-flex;align-items:center;gap:4px;flex-shrink:0;margin-left:auto;';

    const toggleLogBtn = document.createElement('button');
    toggleLogBtn.type = 'button';
    toggleLogBtn.style.cssText =
      'display:none;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.07);color:#cbd5e1;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.textContent = '×';
    dismissBtn.title = t('clearLog');
    dismissBtn.setAttribute('aria-label', t('clearLog'));
    dismissBtn.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#94a3b8;font-size:12px;line-height:1;cursor:pointer;flex-shrink:0;box-sizing:border-box;';

    logActions.appendChild(toggleLogBtn);
    logActions.appendChild(dismissBtn);
    statusRow.appendChild(statusLine);
    statusRow.appendChild(logActions);

    const logDrawerWrap = document.createElement('div');
    logDrawerWrap.style.cssText =
      'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:5px;padding-top:4px;box-sizing:border-box;';

    const logHeaderRow = document.createElement('div');
    logHeaderRow.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;width:100%;min-width:0;box-sizing:border-box;';

    const logHeaderTitle = document.createElement('span');
    logHeaderTitle.textContent = t('diagLogTitle');
    logHeaderTitle.style.cssText = 'font-size:10.5px;font-weight:700;color:#94a3b8;';

    const logHeaderBtns = document.createElement('div');
    logHeaderBtns.style.cssText = 'display:inline-flex;align-items:center;flex-wrap:wrap;gap:4px;';

    const copyLogBtn = document.createElement('button');
    copyLogBtn.type = 'button';
    copyLogBtn.textContent = t('copyLog');
    copyLogBtn.style.cssText =
      'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(56,189,248,0.38);background:rgba(56,189,248,0.14);color:#7dd3fc;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

    const sendLogBtn = document.createElement('button');
    sendLogBtn.type = 'button';
    sendLogBtn.textContent = t('sendLog');
    sendLogBtn.style.cssText =
      'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(52,211,153,0.42);background:rgba(16,185,129,0.16);color:#6ee7b7;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

    const clearLogBtn = document.createElement('button');
    clearLogBtn.type = 'button';
    clearLogBtn.textContent = t('clearLog');
    clearLogBtn.style.cssText =
      'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#cbd5e1;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

    const logBox = document.createElement('pre');
    logBox.style.cssText =
      'width:100%;max-width:100%;max-height:145px;overflow:auto;margin:0;padding:7px 8px;border-radius:10px;background:rgba(5,7,11,0.92);border:1px solid rgba(255,255,255,0.12);color:#cbd5e1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box;';

    sendLogBtn.addEventListener('click', async () => {
      if (diagLogs.length === 0) return;
      sendLogBtn.disabled = true;
      sendLogBtn.textContent = t('sendingLog');
      const res = await dispatchWaDiagnosticLog('manual', diagLogs.slice(-30));
      sendLogBtn.textContent = res?.ok ? t('sentLog') : t('sendLogFail');
      setTimeout(() => {
        sendLogBtn.disabled = false;
        sendLogBtn.textContent = t('sendLog');
      }, 2200);
    });

    logHeaderBtns.appendChild(sendLogBtn);
    logHeaderBtns.appendChild(copyLogBtn);
    logHeaderBtns.appendChild(clearLogBtn);
    logHeaderRow.appendChild(logHeaderTitle);
    logHeaderRow.appendChild(logHeaderBtns);
    logDrawerWrap.appendChild(logHeaderRow);
    logDrawerWrap.appendChild(logBox);

    let isCollapsed = isCollapsedInit;
    let logVisible = false;
    let currentMsg = '';

    const renderLogs = (lines) => {
      const count = lines.length;
      toggleLogBtn.style.display = count > 0 ? 'inline-flex' : 'none';
      toggleLogBtn.textContent = logVisible ? t('logHideShort') : t('logShort', { count });
      const hasErr = lines.some((l) => /\\[WA:(ERR|FAIL)\\]/.test(l));
      toggleLogBtn.style.borderColor = hasErr ? 'rgba(251,113,133,0.48)' : 'rgba(255,255,255,0.16)';
      toggleLogBtn.style.color = hasErr ? '#fda4af' : '#cbd5e1';
      logBox.textContent = lines.join('\\n');
      if (isCollapsed) {
        statusRow.style.display = 'none';
        logDrawerWrap.style.display = 'none';
        return;
      }
      logDrawerWrap.style.display = logVisible && count > 0 ? 'flex' : 'none';
      statusRow.style.display = currentMsg || count > 0 ? 'flex' : 'none';
      if (logVisible) logBox.scrollTop = logBox.scrollHeight;
    };
    onDiagLogUpdate = renderLogs;

    const setStatus = (msg, isError = false, withFolderShortcut = false) => {
      currentMsg = String(msg || '');
      statusLine.textContent = currentMsg;
      statusLine.style.color = isError ? '#fda4af' : '#6ee7b7';
      if (currentMsg && withFolderShortcut) {
        const fixBtn = document.createElement('button');
        fixBtn.type = 'button';
        fixBtn.textContent = t('reconfirmFolderBtn');
        fixBtn.style.cssText =
          'display:inline-block;margin-top:4px;padding:2px 8px;border-radius:999px;border:1px solid rgba(251,191,36,0.5);background:rgba(251,191,36,0.14);color:#fde68a;font-size:10.5px;font-weight:700;cursor:pointer;';
        fixBtn.addEventListener('click', () => {
          sendRuntimeMessageSafe({ type: 'RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER' }, 5000);
        });
        statusLine.appendChild(document.createElement('br'));
        statusLine.appendChild(fixBtn);
      }
      renderLogs(diagLogs);
    };

    toggleLogBtn.addEventListener('click', () => {
      logVisible = !logVisible;
      renderLogs(diagLogs);
      requestAnimationFrame(() => clampDockIntoViewport(dock));
    });

    dismissBtn.addEventListener('click', () => {
      currentMsg = '';
      logVisible = false;
      statusLine.textContent = '';
      statusRow.style.display = 'none';
      logDrawerWrap.style.display = 'none';
    });

    copyLogBtn.addEventListener('click', async () => {
      const text = diagLogs.join('\\n');
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
        } catch {
          // Ignore fallback error
        }
        ta.remove();
      }
      copyLogBtn.textContent = t('copiedLog');
      setTimeout(() => {
        copyLogBtn.textContent = t('copyLog');
      }, 1500);
    });

    clearLogBtn.addEventListener('click', () => {
      diagLogs.length = 0;
      logVisible = false;
      renderLogs(diagLogs);
    });

    const applyViewerModeUi = (mode) => {
      const isProfile = mode === 'profile_photo';
      dock.dataset.rustyWaMode = isProfile ? 'profile_photo' : 'status';
      titleSpan.textContent = isProfile ? t('dockTitleProfile') : t('dockTitle');
      stashBtn.title = isProfile ? t('stashTitleProfile') : t('stashTitle');
      acornBtn.title = isProfile ? t('expandTitleProfile') : t('expandTitle');
      acornBtn.setAttribute('aria-label', acornBtn.title);
      logHeaderTitle.textContent = isProfile ? t('diagLogTitleProfile') : t('diagLogTitle');
    };
    onViewerModeUpdate = applyViewerModeUi;
    applyViewerModeUi(activeViewerMode);

    const setCollapsed = (collapsed, persist = true) => {
      isCollapsed = Boolean(collapsed);
      dock.dataset.collapsed = isCollapsed ? '1' : '0';
      expandedWrap.style.display = isCollapsed ? 'none' : 'flex';
      acornBtn.style.display = isCollapsed ? 'inline-flex' : 'none';
      dock.style.width = isCollapsed ? '38px' : 'auto';
      dock.style.height = isCollapsed ? '38px' : 'auto';
      dock.style.padding = isCollapsed ? '0' : '7px 9px';
      dock.style.borderRadius = isCollapsed ? '999px' : '16px';
      dock.style.borderColor = isCollapsed ? 'rgba(251,191,36,0.45)' : 'rgba(255,255,255,0.16)';
      dock.style.alignItems = isCollapsed ? 'center' : 'stretch';
      dock.style.justifyContent = isCollapsed ? 'center' : 'flex-start';
      if (persist) safeStorageSet(DOCK_COLLAPSED_KEY, isCollapsed ? '1' : '0');
      renderLogs(diagLogs);
      requestAnimationFrame(() => clampDockIntoViewport(dock));
    };

    collapseBtn.addEventListener('click', () => setCollapsed(true, true));
    enableDrag(acornBtn, dock, {
      idleCursor: 'grab',
      preserveTitle: true,
      onTap: () => setCollapsed(false, true),
    });
    acornBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setCollapsed(false, true);
      }
    });

    stashBtn.addEventListener('click', async () => {
      if (stashBusy) return;
      const detected = findActiveWaViewer();
      let overlay = detected?.overlay || null;
      const viewerMode = detected?.mode || activeViewerMode || 'status';
      const isProfile = viewerMode === 'profile_photo';
      let found = findActiveStatusMedia(overlay, viewerMode);

      const runId = ++waStashRunSeq;
      activeWaStashRunId = runId;
      activeWaStashPhase = 'extract';
      activeWaStashSig = '';
      stashBusy = true;
      const labelSpan = stashBtn.querySelector('span');
      if (labelSpan) labelSpan.textContent = found ? t('stashing') : t('waitingMedia');
      stashBtn.style.opacity = '0.75';

      if (activeWaStashWatchdog) clearTimeout(activeWaStashWatchdog);
      activeWaStashWatchdog = setTimeout(() => {
        if (activeWaStashRunId !== runId) return;
        addWaLog('WARN', 'wa_stash_watchdog', 'Unlocked stuck Stash button after 55s');
        activeWaStashRunId = ++waStashRunSeq;
        activeWaStashPhase = '';
        activeWaStashSig = '';
        stashBusy = false;
        activeWaDockControls?.resetBtn?.(t('bgContinuing'));
      }, 55000);

      const isCurrentRun = () => activeWaStashRunId === runId && document.body.contains(dock);

      try {
        // Auto-wait briefly if the Status photo/video is still buffering or attaching its stream/blob
        if (!found || (found.meta?.tag === 'video' && (!found.meta?.src?.startsWith('blob:') || (found.el?.readyState || 0) < 2))) {
          if (isCurrentRun() && labelSpan) labelSpan.textContent = t('waitingMedia');
          const waited = await waitForReadyStatusMedia(overlay, found, 5500, viewerMode);
          overlay = waited.overlay;
          found = waited.found;
        }
        if (!found) {
          addWaLog('WARN', 'wa_no_media', \`No visible image/video element found inside \${viewerMode} viewer\`);
          if (isCurrentRun()) setStatus(isProfile ? t('noMediaProfile') : t('noMedia'), true);
          return;
        }
        if (isCurrentRun() && labelSpan) labelSpan.textContent = t('stashing');

        const contactName = detectStatusContactName(overlay);
        const rawSrc = found.meta?.src || found.el?.currentSrc || found.el?.src || '';
        const runMediaSig = \`\${viewerMode}|\${contactName}|\${rawSrc}\`;
        if (isCurrentRun()) activeWaStashSig = runMediaSig;
        let srcKind = rawSrc.startsWith('blob:') ? 'blob' : rawSrc.startsWith('data:') ? 'data' : rawSrc ? 'http' : 'none';
        if (srcKind === 'http') {
          try {
            srcKind = \`http(\${new URL(rawSrc).pathname.slice(0, 40)})\`;
          } catch {}
        }
        addWaLog('INFO', 'wa_stash_start', \`viewer=\${viewerMode} contact=\${contactName} kind=\${found.meta?.tag || 'media'} src=\${srcKind} ready=\${found.el?.readyState ?? '-'} mode=\${activeConfig.downloadMode || 'browser'}\`);

        const payload = await extractStatusMediaPayload(found, overlay);
        addWaLog(
          'INFO',
          'wa_extracted',
          \`viewer=\${viewerMode} format=\${payload.format} ext=\${payload.ext} dims=\${payload.width || 0}x\${payload.height || 0} oversized=\${Boolean(payload.oversized || payload.oversizedInMainHook)}\`
        );
        if (isCurrentRun()) {
          activeWaStashPhase = 'save';
        }
        const takenAt = new Date().toISOString().slice(0, 10);
        const code = \`\${isProfile ? 'wa_profile_' : 'wa_'}\${Date.now().toString(36)}\`;
        const category = isProfile ? 'profile_photo' : 'status';
        const sourceTag = isProfile ? 'wa_profile_photo' : 'wa_status';
        const fallbackFilename = \`\${contactName}_\${takenAt}_\${code}.\${payload.ext}\`;
        const item = {
          id: code,
          platform: 'whatsapp',
          username: contactName,
          category,
          shortcode: code,
          format: payload.format,
          ext: payload.ext,
          takenAt,
          width: payload.width,
          height: payload.height,
        };

        // Handle remote CDN profile photo fallback (when CORS blocked in-tab fetch/canvas)
        if (payload.remoteUrlFallback) {
          const remoteRes = await sendRuntimeMessageSafe(
            {
              type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
              items: [{ ...item, url: payload.remoteUrlFallback }],
              options: { source: sourceTag },
            },
            IPC_TIMEOUT_MS
          );
          if (remoteRes?.ok) {
            addWaLog('INFO', 'wa_stash_ok', \`viewer=\${viewerMode} saved=remote_url contact=\${contactName}\`);
            if (isCurrentRun()) {
              if (labelSpan) labelSpan.textContent = t('stashed');
              stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
              setStatus(
                isProfile
                  ? t('stashedProfileOk', { contact: contactName })
                  : t('stashedOk', { contact: contactName }),
                false
              );
            }
            return;
          }
          throw new Error(remoteRes?.error || 'download_failed');
        }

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
                  category,
                  shortcode: code,
                  parentMediaId: code,
                  format: payload.format,
                  filename: fallbackFilename,
                  source: \`\${sourceTag}:oversized\`,
                  unsaved: false,
                },
              ],
            },
            4000
          );
          addWaLog('INFO', 'wa_stash_ok', \`oversized local download file=\${fallbackFilename}\`);
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('stashed');
            stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
            setStatus(t('stashedOversized', { contact: contactName }), false);
          }
          return;
        }

        if (payload.oversizedInMainHook && payload.blobUrl) {
          const directRes = await requestDirectBlobSaveFromMainHook(payload.blobUrl, fallbackFilename);
          if (!directRes?.ok) {
            throw new Error(directRes?.error || 'wa_blob_revoked');
          }
          addWaLog('INFO', 'wa_stash_ok', \`oversized main-hook download file=\${fallbackFilename}\`);
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('stashed');
            stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
            setStatus(t('stashedOversized', { contact: contactName }), false);
          }
          return;
        }

        const res = await sendRuntimeMessageSafe(
          {
            type: 'RUSTY_SQUIRREL_SAVE_DATA_ITEM',
            item,
            dataUrl: payload.dataUrl,
            source: sourceTag,
          },
          IPC_TIMEOUT_MS
        );

        if (res?.ok) {
          if (res.fallbackFromDirect) {
            addWaLog('WARN', 'wa_fallback_direct', 'Direct Folder permission needed; saved to standard Downloads');
            if (isCurrentRun()) {
              if (labelSpan) labelSpan.textContent = t('stashed');
              stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
              setStatus(t('stashedFallbackDirect'), false, true);
            }
          } else {
            addWaLog('INFO', 'wa_stash_ok', \`viewer=\${viewerMode} saved=\${res.folderName ? 'direct:' + res.folderName : 'browser'} contact=\${contactName}\`);
            const doneMsg = res.folderName
              ? t(isProfile ? 'stashedProfileDirect' : 'stashedDirect', { contact: contactName, folder: res.folderName })
              : t(isProfile ? 'stashedProfileOk' : 'stashedOk', { contact: contactName });
            if (isCurrentRun()) {
              if (labelSpan) labelSpan.textContent = t('stashed');
              stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
              setStatus(doneMsg, false);
            } else if (!stashBusy && document.body.contains(dock)) {
              setStatus(doneMsg, false);
            }
          }
        } else if (res?.code === 'context_invalidated') {
          addWaLog('ERR', 'context_invalidated', res?.error || 'Extension context invalidated');
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('failed');
            setStatus(t('errContextInvalidated'), true);
          }
        } else if (payload.blob || payload.dataUrl) {
          // Verified fallback to in-tab download if service worker IPC failed or timed out
          addWaLog('WARN', res?.code || 'sw_fallback', res?.error || 'Fell back to local anchor download');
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
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('stashed');
            stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
            setStatus(
              t(isProfile ? 'stashedProfileLocalFallback' : 'stashedLocalFallback', { contact: contactName }),
              false
            );
          }
        } else {
          throw new Error(res?.error || 'download_failed');
        }
      } catch (err) {
        const errCode = err?.message || 'unknown';
        addWaLog('ERR', 'wa_stash_fail', errCode);
        if (isCurrentRun()) {
          if (labelSpan) labelSpan.textContent = t('failed');
          setStatus(formatWaError(err), true);
        }
      } finally {
        if (activeWaStashRunId === runId) {
          if (activeWaStashWatchdog) {
            clearTimeout(activeWaStashWatchdog);
            activeWaStashWatchdog = null;
          }
          activeWaStashPhase = '';
          activeWaStashSig = '';
          stashBusy = false;
          stashBtn.style.opacity = '1';
          setTimeout(() => {
            if (activeWaStashRunId !== runId || stashBusy) return;
            const sp = stashBtn.querySelector('span');
            if (sp) sp.textContent = t('stashBtn');
            stashBtn.style.background = 'linear-gradient(135deg,#e1306c,#f56040)';
          }, 2600);
        }
      }
    });

    activeWaDockControls = {
      resetBtn: (noteMsg) => {
        stashBtn.style.opacity = '1';
        stashBtn.style.background = 'linear-gradient(135deg,#e1306c,#f56040)';
        const sp = stashBtn.querySelector('span');
        if (sp) sp.textContent = t('stashBtn');
        if (noteMsg) setStatus(noteMsg, false);
      },
    };

    mainRow.appendChild(brand);
    mainRow.appendChild(stashBtn);
    mainRow.appendChild(collapseBtn);
    expandedWrap.appendChild(mainRow);
    expandedWrap.appendChild(statusRow);
    expandedWrap.appendChild(logDrawerWrap);
    dock.appendChild(expandedWrap);
    dock.appendChild(acornBtn);
    setCollapsed(isCollapsedInit, false);
    document.body.appendChild(dock);
    requestAnimationFrame(() => clampDockIntoViewport(dock));
    return dock;
  }

  function unlockWaStashOnTransition(reasonNote) {
    if (activeWaStashWatchdog) {
      clearTimeout(activeWaStashWatchdog);
      activeWaStashWatchdog = null;
    }
    activeWaStashRunId = ++waStashRunSeq;
    activeWaStashPhase = '';
    activeWaStashSig = '';
    stashBusy = false;
    activeWaDockControls?.resetBtn?.(reasonNote || '');
  }

  function syncDockVisibility() {
    try {
      const detected = findActiveWaViewer();
      const existing = document.getElementById(DOCK_ID);
      if (detected) {
        if (manualDockPinned) sawActiveViewerWhilePinned = true;
        renderDock(detected.mode);
        // If the Status auto-advanced to a new slide/contact while the previous payload is already
        // saving in background.js, unlock immediately so the user can Stash the new Status!
        if (stashBusy && activeWaStashPhase === 'save' && activeWaStashSig) {
          const liveMedia = findActiveStatusMedia(detected.overlay, detected.mode);
          const liveContact = detectStatusContactName(detected.overlay);
          const liveSrc = liveMedia?.meta?.src || liveMedia?.el?.currentSrc || liveMedia?.el?.src || '';
          const liveSig = \`\${detected.mode}|\${liveContact}|\${liveSrc}\`;
          if (liveSrc && liveSig !== activeWaStashSig) {
            addWaLog('INFO', 'wa_slide_advanced', 'Status changed while saving; unlocking Stash button');
            unlockWaStashOnTransition(t('bgContinuing'));
          }
        }
      } else {
        if (manualDockPinned && sawActiveViewerWhilePinned) {
          manualDockPinned = false;
          sawActiveViewerWhilePinned = false;
        }
        if (manualDockPinned) {
          renderDock('status');
        } else if (existing) {
          if (stashBusy && activeWaStashPhase === 'save') {
            unlockWaStashOnTransition('');
          }
          if (!stashBusy) {
            existing.remove();
            activeWaDockControls = null;
          }
        }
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
        const detected = findActiveWaViewer();
        if (detected) {
          manualDockPinned = false;
          sawActiveViewerWhilePinned = false;
          renderDock(detected.mode);
        } else if (msg.forceShow) {
          manualDockPinned = true;
          sawActiveViewerWhilePinned = false;
          renderDock('status');
        } else {
          syncDockVisibility();
        }
        const media = findActiveStatusMedia(detected?.overlay || null, detected?.mode || 'status');
        sendResponse({
          ok: true,
          platform: 'whatsapp',
          viewerMode: detected?.mode || null,
          dockVisible: Boolean(document.getElementById(DOCK_ID)),
          overlayDetected: Boolean(detected),
          hasMedia: Boolean(media),
        });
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

    if (Array.isArray(node?.implementations)) {
      for (const impl of node.implementations) {
        const d = impl?.data && typeof impl.data === 'object' ? impl.data : impl;
        if (!d || typeof d !== 'object') continue;
        const ihd = normalizeFbUrl(d.hdSrc || d.hdSrcNoRateLimit || d.hd_src || d.playableUrlQualityHd || d.browserNativeHdUrl);
        const isd = normalizeFbUrl(d.sdSrc || d.sdSrcNoRateLimit || d.sd_src || d.playableUrl || d.browserNativeSdUrl || d.src);
        if (!hdUrl && ihd) hdUrl = ihd;
        if (!sdUrl && isd) sdUrl = isd;
      }
    }

    const legacyHd = normalizeFbUrl(
      node.browser_native_hd_url ||
        node.playable_url_quality_hd ||
        node.hd_src ||
        node.hd_src_no_ratelimit ||
        node.hdSrc ||
        node.hdSrcNoRateLimit ||
        node.playableUrlQualityHd ||
        node.browserNativeHdUrl
    );
    const legacySd = normalizeFbUrl(
      node.browser_native_sd_url ||
        node.playable_url ||
        node.sd_src ||
        node.sd_src_no_ratelimit ||
        node.sdSrc ||
        node.sdSrcNoRateLimit ||
        node.playableUrl ||
        node.browserNativeSdUrl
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
    const stack = [{ value: payload, author: '', storyId: '', bucketId: '', slideIndex: -1 }];
    let visited = 0;

    while (stack.length > 0 && visited < maxNodes) {
      const current = stack.pop();
      if (!current || !current.value || typeof current.value !== 'object') continue;
      visited++;

      if (Array.isArray(current.value)) {
        const looksLikeSlideList =
          current.slideIndex < 0 &&
          current.value.length > 0 &&
          current.value.some((el) => {
            if (!el || typeof el !== 'object') return false;
            const inner = el.node && typeof el.node === 'object' ? el.node : el;
            return Boolean(
              inner.__typename === 'Story' ||
                inner.story_card_info ||
                (Array.isArray(inner.attachments) && inner.attachments.length > 0)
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

      const obj = current.value;
      const author = extractAuthor(obj, current.author);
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
          bucketId: activeBucketId || prev?.bucketId || '',
          slideIndex: current.slideIndex >= 0 ? current.slideIndex : prev?.slideIndex,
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
            bucketId: activeBucketId || prev?.bucketId || '',
            slideIndex: current.slideIndex >= 0 ? current.slideIndex : prev?.slideIndex,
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

    return Array.from(seen.values());
  }

  function isElementVisiblyActiveMain(el) {
    if (!el || el.nodeType !== 1) return false;
    let cur = el;
    for (let depth = 0; depth < 6 && cur && cur !== document.body; depth++) {
      if (cur.getAttribute?.('aria-hidden') === 'true') return false;
      const st = window.getComputedStyle(cur);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity || '1') < 0.25) {
        return false;
      }
      cur = cur.parentElement;
    }
    return true;
  }

  function findPrimaryVisibleElementMain() {
    const vpCx = (window.innerWidth || 1280) / 2;
    const vpCy = (window.innerHeight || 800) / 2;
    const topAtCenter = document.elementsFromPoint ? document.elementsFromPoint(vpCx, vpCy) : [];
    const videos = Array.from(document.querySelectorAll('video')).filter((v) => {
      const r = v.getBoundingClientRect();
      if (r.width < 150 || r.height < 180 || r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) {
        return false;
      }
      return isElementVisiblyActiveMain(v);
    });
    if (videos.length > 0) {
      let best = videos[0];
      let bestScore = -Infinity;
      for (let i = 0; i < videos.length; i++) {
        const v = videos[i];
        const r = v.getBoundingClientRect();
        const dist = Math.hypot(r.left + r.width / 2 - vpCx, r.top + r.height / 2 - vpCy);
        const visH = Math.min(window.innerHeight, r.bottom) - Math.max(0, r.top);
        const onTopBonus = topAtCenter.some((el) => el === v || el.contains(v) || v.contains(el)) ? 900 : 0;
        const playingBonus = !v.paused && v.readyState >= 2 ? 600 : v.currentTime > 0 ? 220 : 0;
        const score = visH + onTopBonus + playingBonus - dist * 0.65 + i * 8;
        if (score > bestScore) {
          bestScore = score;
          best = v;
        }
      }
      return { kind: 'video', el: best };
    }
    const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
      const src = img.currentSrc || img.src || '';
      if (!/fbcdn\\.net|scontent/i.test(src)) return false;
      const r = img.getBoundingClientRect();
      if (r.width < 200 || r.height < 200 || r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) {
        return false;
      }
      return isElementVisiblyActiveMain(img);
    });
    if (imgs.length > 0) {
      let best = imgs[0];
      let bestScore = -Infinity;
      for (let i = 0; i < imgs.length; i++) {
        const img = imgs[i];
        const r = img.getBoundingClientRect();
        const dist = Math.hypot(r.left + r.width / 2 - vpCx, r.top + r.height / 2 - vpCy);
        const onTopBonus = topAtCenter.some((el) => el === img || el.contains(img)) ? 120000 : 0;
        const score = r.width * r.height + onTopBonus - dist * 200 + i * 50;
        if (score > bestScore) {
          bestScore = score;
          best = img;
        }
      }
      return { kind: 'photo', el: best };
    }
    return null;
  }

  function probeActiveFacebookElement() {
    const out = {
      kind: '',
      ids: [],
      fiberIds: [],
      bucketId: '',
      author: '',
      hdUrl: '',
      sdUrl: '',
      photoUrl: '',
      directUrl: '',
      slideIndex: -1,
      domFiberHop: -1,
    };
    try {
      const found = findPrimaryVisibleElementMain();
      if (!found?.el) return out;
      out.kind = found.kind;

      const idSet = new Set();
      const addId = (val) => {
        const s = String(val || '').trim();
        if (s && s.length >= 4 && s.length <= 140 && !/^https?:/.test(s)) {
          idSet.add(s);
        }
      };

      // Never descend into multi-slide bucket arrays when inspecting an active <video>/<img> Fiber,
      // otherwise an ancestor StoryBucketViewer Fiber would leak Slide 1's ID/URL onto Slide 2/3!
      const SKIP_COLLECTION_KEYS = new Set([
        'children',
        'ownerDocument',
        'window',
        'stateNode',
        'edges',
        'nodes',
        'unified_stories',
        'stories',
        'buckets',
        'story_buckets',
        'all_stories',
        'cards',
        'items',
        'siblings',
        'nextStory',
        'prevStory',
        'previousStory',
        'nextBucket',
        'prevBucket',
      ]);

      const readSlideIndexFromObj = (obj) => {
        const idxKeys = [
          'currentCardIndex',
          'activeCardIndex',
          'selectedCardIndex',
          'storyCardIndex',
          'cardIndex',
          'storyIndex',
          'currentIndex',
          'activeIndex',
        ];
        for (const k of idxKeys) {
          const val = obj[k];
          if (Number.isInteger(val) && val >= 0 && val < 100) {
            return val;
          }
        }
        return -1;
      };

      const scanPropsObj = (rootObj, allowMediaCapture = true) => {
        if (!rootObj || typeof rootObj !== 'object') return;
        const queue = [{ obj: rootObj, depth: 0 }];
        const visited = new Set();
        let steps = 0;
        while (queue.length > 0 && steps < 320) {
          const { obj, depth } = queue.shift();
          if (!obj || typeof obj !== 'object' || visited.has(obj) || depth > 5) continue;
          visited.add(obj);
          steps++;

          if (out.slideIndex < 0) {
            const idx = readSlideIndexFromObj(obj);
            if (idx >= 0) out.slideIndex = idx;
          }
          if (!out.bucketId && (obj.bucketID || obj.bucketId || obj.storyBucketID || obj.storyBucketId)) {
            out.bucketId = String(obj.bucketID || obj.bucketId || obj.storyBucketID || obj.storyBucketId || '').trim();
          }

          if (allowMediaCapture) {
            if (obj.videoFBID) addId(obj.videoFBID);
            if (obj.videoFbid) addId(obj.videoFbid);
            if (obj.videoID) addId(obj.videoID);
            if (obj.videoId) addId(obj.videoId);
            if (obj.video_id) addId(obj.video_id);
            if (obj.storyCardID) addId(obj.storyCardID);
            if (obj.storyCardId) addId(obj.storyCardId);
            if (obj.storyID) addId(obj.storyID);
            if (obj.storyId) addId(obj.storyId);
            if (obj.story_id) addId(obj.story_id);
            if (obj.mediaID) addId(obj.mediaID);
            if (obj.mediaId) addId(obj.mediaId);
            if (obj.fbid) addId(obj.fbid);
            if (Array.isArray(obj.implementations)) {
              for (const impl of obj.implementations) {
                const d = impl?.data;
                if (d?.videoID) addId(d.videoID);
                if (d?.videoId) addId(d.videoId);
                if (d?.videoFBID) addId(d.videoFBID);
              }
            }
            if (
              obj.id &&
              (obj.__typename === 'Video' ||
                obj.__typename === 'Photo' ||
                obj.__typename === 'Story' ||
                obj.progressive_urls ||
                obj.videoDeliveryResponseFragment ||
                obj.full_width_image ||
                obj.implementations ||
                obj.hdSrc ||
                obj.sdSrc)
            ) {
              addId(obj.id);
            }
            if (!out.author) {
              const a = extractAuthor(obj, '');
              if (a) out.author = a;
            }
            if (!out.hdUrl || !out.sdUrl) {
              const { hdUrl, sdUrl } = extractProgressiveUrls(obj);
              if (!out.hdUrl && hdUrl) out.hdUrl = hdUrl;
              if (!out.sdUrl && sdUrl) out.sdUrl = sdUrl;
            }
            if (!out.photoUrl && found.kind === 'photo') {
              const imgObj = obj.full_width_image || obj.photo_image || obj.image;
              const uri = normalizeFbUrl(imgObj?.uri);
              if (uri && /fbcdn\\.net/i.test(uri) && Number(imgObj?.width || obj.width || 0) >= 350) {
                out.photoUrl = uri;
              }
            }
          }

          if (depth < 5) {
            const keys = Object.keys(obj);
            for (let i = 0; i < Math.min(keys.length, 36); i++) {
              const k = keys[i];
              if (SKIP_COLLECTION_KEYS.has(k) || k.startsWith('_')) continue;
              const v = obj[k];
              if (v && typeof v === 'object' && !(v instanceof Node)) {
                if (Array.isArray(v) && k !== 'implementations' && k !== 'attachments' && k !== 'progressive_urls') {
                  continue;
                }
                queue.push({ obj: v, depth: depth + 1 });
              }
            }
          }
        }
      };

      // Facebook's CometVideoPlayer / OzPlayer creates <video> imperatively via document.createElement('video'),
      // so the <video> node itself has NO __reactFiber$ key — walk up DOM ancestors to find the nearest React Fiber!
      let domNode = found.el;
      let fiber = null;
      let domHop = 0;
      while (domNode && domNode !== document.body && domHop < 12) {
        if (domNode.getAttribute) {
          const dataVidId = domNode.getAttribute('data-video-id') || domNode.getAttribute('data-media-id');
          if (dataVidId) addId(dataVidId);
        }
        const ownKeys = Object.keys(domNode);
        const propsKey = ownKeys.find((k) => k.startsWith('__reactProps$'));
        if (propsKey && domNode[propsKey]) {
          scanPropsObj(domNode[propsKey], true);
        }
        const fiberKey = ownKeys.find(
          (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
        );
        if (fiberKey && domNode[fiberKey]) {
          fiber = domNode[fiberKey];
          out.domFiberHop = domHop;
          break;
        }
        domNode = domNode.parentElement;
        domHop++;
      }

      let hop = 0;
      while (fiber && hop < 48) {
        // Only capture media URLs/IDs from the closest 28 Fiber hops (VideoPlayer -> StoryCard);
        // higher hops may belong to the multi-slide BucketViewer and are only inspected for slideIndex/bucketId.
        const allowMedia = hop <= 28;
        if (fiber.memoizedProps && typeof fiber.memoizedProps === 'object') {
          scanPropsObj(fiber.memoizedProps, allowMedia);
        }
        // Also scan shallow React hook state (memoizedState linked list) for cardIndex / videoFBID
        let stNode = fiber.memoizedState;
        let stStep = 0;
        while (stNode && typeof stNode === 'object' && stStep < 12) {
          const val = stNode.memoizedState;
          if (val && typeof val === 'object' && !(val instanceof Node)) {
            if (out.slideIndex < 0) {
              const idx = readSlideIndexFromObj(val);
              if (idx >= 0) out.slideIndex = idx;
            }
            if (allowMedia && (val.videoFBID || val.videoId || val.videoID || val.hdSrc || val.sdSrc || val.implementations)) {
              scanPropsObj(val, true);
            }
          }
          stNode = stNode.next;
          stStep++;
        }
        if ((out.hdUrl || out.photoUrl) && out.author && idSet.size > 0 && out.slideIndex >= 0) break;
        fiber = fiber.return;
        hop++;
      }
      const idArr = Array.from(idSet);
      out.ids = idArr;
      out.fiberIds = idArr;
      out.directUrl = out.photoUrl;
    } catch {
      // Never throw inside MAIN-world probe
    }
    return out;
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
        const txt = sc.textContent || '';
        const prevLen = Number(sc.dataset.rustyFbScannedLen || '0');
        if (prevLen === txt.length && prevLen > 0) continue;
        if (txt.length > 200 && txt.length <= MAX_PAYLOAD_CHARS) {
          ingestTextPayload(txt);
        }
        sc.dataset.rustyFbScannedLen = String(txt.length || 1);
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
    if (event.source !== window) return;
    if (event.data?.type === 'RUSTY_FB_RESCAN_SCRIPTS') {
      scanPageJsonScripts();
    } else if (event.data?.type === 'RUSTY_FB_PROBE_ACTIVE_STORY') {
      const probe = probeActiveFacebookElement();
      window.postMessage(
        {
          type: 'RUSTY_FB_PROBE_ACTIVE_STORY_RES',
          reqId: event.data.reqId,
          probe,
        },
        '*'
      );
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
  const DOCK_STYLE_ID = 'rusty-squirrel-fb-dock-style';
  const DOCK_POS_PREFIX = 'rusty_squirrel_fb_dock_pos_v1_';
  const DOCK_COLLAPSED_PREFIX = 'rusty_squirrel_fb_dock_collapsed_v2_';
  const MAX_INDEX = 220;
  const IPC_TIMEOUT_MS = 50000;
  const DUPLICATE_COOLDOWN_MS = 10000;
  const MAX_DIAG_LOGS = 150;

  let activeConfig = { ...DEFAULT_CONFIG };
  let activeLang = activeConfig.language === 'en' ? 'en' : 'id';
  let currentDockMode = '';
  let stashBusy = false;
  let fbStashRunSeq = 0;
  let activeFbStashRunId = 0;
  let activeFbStashSig = '';
  let activeFbStashPhase = '';
  let activeFbStashWatchdog = null;
  let activeFbDockResetBtn = null;
  let lastStoryContextSig = '';
  let activeDockContextEl = null;
  let activeDockSetStatus = null;
  const mediaIndex = new Map();
  const recentStashes = new Map();
  const diagLogs = [];
  let onDiagLogUpdate = null;

  const FB_I18N = {
    id: {
      dockStory: 'Rusty · FB Story',
      dockReel: 'Rusty · FB Reels',
      stashBtn: 'Stash',
      stashing: 'Memungut...',
      stashed: '✓ Stashed',
      cooldownBtn: 'Tunggu {sec}d',
      failed: 'Gagal',
      slideLabel: 'Slide {cur}/{total}',
      stashStoryTitle: 'Stash — memungut foto/video Story Facebook aktif',
      stashReelTitle: 'Stash — memungut video Reel Facebook aktif',
      stashedOk: 'Rusty memungut {kind} dari {author}.',
      stashedDirect: 'Rusty memungut {kind} dari {author} ke "{folder}".',
      stashedSdFallback: 'Rusty memungut {kind} (SD cadangan) dari {author}.',
      stashedFallbackDirect: 'Tersimpan ke Downloads standar — izin folder utama perlu diperbarui sekali di Pengaturan.',
      bgContinuing: 'Slide sebelumnya tetap disimpan di latar — siap Stash slide ini.',
      reconfirmFolderBtn: 'Buka Pengaturan Folder',
      dashOnlyErr: 'Video ini hanya menyediakan stream DASH terpisah (belum ada MP4 progresif tunggal).',
      notFoundErr: 'URL media belum tertangkap — putar sebentar atau muat ulang halaman lalu klik Stash lagi.',
      slideNotSyncedErr: 'Slide Story baru belum selesai dimuat — tunggu 1–2 detik atau putar sebentar lalu klik Stash lagi (mencegah unduh slide sebelumnya).',
      duplicateCooldownErr: 'Media Story yang sama baru saja di-stash — tunggu {sec} detik lagi atau pindah ke slide berikutnya.',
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
      logShort: 'Log ({count})',
      logHideShort: 'Tutup Log',
      diagLogTitle: 'Log Diagnostik · Facebook',
      copyLog: 'Salin Log',
      copiedLog: 'Tersalin!',
      sendLog: 'Kirim Log',
      sendingLog: 'Mengirim...',
      sentLog: 'Terkirim!',
      sendLogFail: 'Gagal Kirim',
      clearLog: 'Hapus',
    },
    en: {
      dockStory: 'Rusty · FB Story',
      dockReel: 'Rusty · FB Reels',
      stashBtn: 'Stash',
      stashing: 'Stashing...',
      stashed: '✓ Stashed',
      cooldownBtn: 'Wait {sec}s',
      failed: 'Failed',
      slideLabel: 'Slide {cur}/{total}',
      stashStoryTitle: 'Stash — save the active Facebook Story photo or video',
      stashReelTitle: 'Stash — save the active Facebook Reel video',
      stashedOk: 'Rusty stashed {kind} from {author}.',
      stashedDirect: 'Rusty stashed {kind} from {author} into "{folder}".',
      stashedSdFallback: 'Rusty stashed {kind} (SD fallback) from {author}.',
      stashedFallbackDirect: 'Saved to standard Downloads — renew your unified Direct Folder permission once in Settings.',
      bgContinuing: 'Previous slide is finishing in background — ready to Stash this slide.',
      reconfirmFolderBtn: 'Open Folder Settings',
      dashOnlyErr: 'This video only exposes a split DASH stream (no single progressive MP4 available).',
      notFoundErr: 'Media URL not captured yet — let it play briefly or refresh this tab, then click Stash.',
      slideNotSyncedErr: 'New Story slide is still loading — wait 1–2 seconds or let it play briefly, then click Stash again (blocked stale slide).',
      duplicateCooldownErr: 'This exact Story was just stashed — wait {sec}s or move to the next slide.',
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
      logShort: 'Log ({count})',
      logHideShort: 'Hide Log',
      diagLogTitle: 'Diagnostic Log · Facebook',
      copyLog: 'Copy Log',
      copiedLog: 'Copied!',
      sendLog: 'Send Log',
      sendingLog: 'Sending...',
      sentLog: 'Sent!',
      sendLogFail: 'Failed',
      clearLog: 'Clear',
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

  let fbAutoReportTimer = null;

  function dispatchFbDiagnosticLog(trigger, entriesOverride) {
    const list = Array.isArray(entriesOverride) && entriesOverride.length > 0
      ? entriesOverride
      : diagLogs.slice(-25);
    return sendRuntimeMessageSafe(
      {
        type: 'RUSTY_SQUIRREL_SEND_DEBUG_LOG',
        platform: 'facebook',
        trigger: trigger || 'manual',
        pageRoute: window.location.href,
        summary: list[list.length - 1] || 'Facebook diagnostic log',
        entries: list,
      },
      12000
    );
  }

  function addFbLog(level, code, detail = '') {
    const now = new Date();
    const ts = \`\${String(now.getHours()).padStart(2, '0')}:\${String(now.getMinutes()).padStart(2, '0')}:\${String(now.getSeconds()).padStart(2, '0')}.\${String(now.getMilliseconds()).padStart(3, '0')}\`;
    const lvl = String(level || 'INFO').toUpperCase();
    const detailStr = detail ? \` · \${String(detail).slice(0, 240)}\` : '';
    const line = \`[\${ts}] [FB:\${lvl}] \${String(code || 'event')}\${detailStr}\`;
    diagLogs.push(line);
    if (diagLogs.length > MAX_DIAG_LOGS) {
      diagLogs.splice(0, diagLogs.length - MAX_DIAG_LOGS);
    }
    try {
      onDiagLogUpdate?.(diagLogs);
    } catch {
      // Ignore UI callback error
    }
    if (lvl === 'WARN' || lvl === 'ERR' || lvl === 'FAIL') {
      clearTimeout(fbAutoReportTimer);
      fbAutoReportTimer = setTimeout(() => {
        dispatchFbDiagnosticLog('auto_error', diagLogs.slice(-18)).catch(() => {});
      }, 3000);
      sendRuntimeMessageSafe(
        {
          type: 'RUSTY_SQUIRREL_LOG_PLATFORM_EVENT',
          platform: 'FB',
          level: lvl,
          code,
          detail: String(detail || '').slice(0, 220),
        },
        4000
      ).catch(() => {});
    }
  }

  function reportFbDiag(level, code, detail) {
    addFbLog(level, code, detail);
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
    if (lower.includes('slide_not_synced')) return t('slideNotSyncedErr');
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

  function decodeFacebookStoryTokenIds(token) {
    const out = new Set();
    const raw = String(token || '').trim();
    if (!raw) return [];
    out.add(raw);
    for (const m of raw.matchAll(/\\d{6,}/g)) {
      out.add(m[0]);
    }
    try {
      const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
      const padLen = (4 - (normalized.length % 4)) % 4;
      const decoded = atob(normalized + '='.repeat(padLen));
      if (decoded && /^[\\x20-\\x7e]+$/.test(decoded)) {
        for (const m of decoded.matchAll(/\\d{6,}/g)) {
          out.add(m[0]);
        }
        for (const part of decoded.split(/[^A-Za-z0-9_-]+/)) {
          if (part.length >= 6 && /[0-9]/.test(part)) out.add(part);
        }
      }
    } catch {
      // Token is not base64
    }
    return Array.from(out);
  }

  function extractFacebookAssetFingerprint(url, fallbackId = '', kind = 'media') {
    const cleanUrl = String(url || '').trim();
    if (cleanUrl) {
      try {
        const parsed = new URL(cleanUrl);
        const pathParts = parsed.pathname.split('/').filter(Boolean);
        const fileSeg = pathParts[pathParts.length - 1] || '';
        const cleanFile = fileSeg.replace(/^[a-z0-9]+_/i, '').toLowerCase();
        if (cleanFile && cleanFile.length >= 6) {
          return \`\${kind}:asset:\${cleanFile}\`;
        }
        const strippedPath = parsed.pathname.replace(/\\/+$/, '').toLowerCase();
        if (strippedPath && strippedPath !== '/') {
          return \`\${kind}:path:\${strippedPath}\`;
        }
      } catch {
        // Fall through
      }
    }
    const cleanId = String(fallbackId || '').trim();
    return cleanId ? \`\${kind}:id:\${cleanId}\` : \`\${kind}:raw:\${cleanUrl.slice(0, 96)}\`;
  }

  function checkRecentStashCooldown(recentMap, fingerprint, nowMs = Date.now(), cooldownMs = DUPLICATE_COOLDOWN_MS) {
    const cleanKey = String(fingerprint || '').trim();
    if (!cleanKey) return { blocked: false, remainingMs: 0, remainingSeconds: 0 };
    const lastMs = recentMap.get(cleanKey);
    if (typeof lastMs === 'number' && Number.isFinite(lastMs)) {
      const elapsed = nowMs - lastMs;
      if (elapsed >= 0 && elapsed < cooldownMs) {
        const remainingMs = cooldownMs - elapsed;
        return {
          blocked: true,
          remainingMs,
          remainingSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
        };
      }
    }
    return { blocked: false, remainingMs: 0, remainingSeconds: 0 };
  }

  function pruneRecentStashes(nowMs = Date.now()) {
    for (const [k, ts] of recentStashes.entries()) {
      if (nowMs - ts > DUPLICATE_COOLDOWN_MS * 3) {
        recentStashes.delete(k);
      }
    }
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
        bucketId: rec.bucketId || prev?.bucketId || '',
        slideIndex: typeof rec.slideIndex === 'number' ? rec.slideIndex : prev?.slideIndex,
        hasDashOnly: Boolean(!url && (rec.hasDashOnly || prev?.hasDashOnly)),
      });
      while (mediaIndex.size > MAX_INDEX) {
        const oldest = mediaIndex.keys().next().value;
        if (!oldest) break;
        mediaIndex.delete(oldest);
      }
    }
  }

  const pendingMainProbes = new Map();
  let nextProbeSeq = 1;

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data?.type === 'RUSTY_FB_MEDIA_INDEX' && Array.isArray(event.data.records)) {
      upsertRecords(event.data.records);
      return;
    }
    if (event.data?.type === 'RUSTY_FB_PROBE_ACTIVE_STORY_RES' && event.data.reqId) {
      const resolver = pendingMainProbes.get(event.data.reqId);
      if (resolver) {
        pendingMainProbes.delete(event.data.reqId);
        resolver(event.data.probe || null);
      }
    }
  });

  function probeActiveStoryFromMainWorld(timeoutMs = 260) {
    return new Promise((resolve) => {
      const reqId = \`probe_\${Date.now()}_\${nextProbeSeq++}\`;
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        pendingMainProbes.delete(reqId);
        resolve(null);
      }, timeoutMs);
      pendingMainProbes.set(reqId, (probe) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(probe);
      });
      try {
        window.postMessage({ type: 'RUSTY_FB_PROBE_ACTIVE_STORY', reqId }, '*');
      } catch {
        clearTimeout(timer);
        pendingMainProbes.delete(reqId);
        resolve(null);
      }
    });
  }

  function pickBestFacebookMediaRecord(records, targetId, preferredKind) {
    if (!Array.isArray(records) || records.length === 0) return null;
    const targetIds = new Set(decodeFacebookStoryTokenIds(targetId));
    const hasExactWithUrl = targetIds.size > 0 && records.some((x) => targetIds.has(x.id) && x.url);
    let best = null;
    let bestScore = -Infinity;
    for (const r of records) {
      if (hasExactWithUrl && !targetIds.has(r.id)) continue;
      let score = 0;
      if (targetIds.has(r.id)) score += 100000;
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

  function normAuthor(val) {
    return String(val || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
  }

  function pickActiveFacebookStorySlide(records, ctx) {
    if (!Array.isArray(records) || records.length === 0) return null;
    const fiberIdSet = new Set();
    for (const id of ctx.fiberIds || []) {
      for (const expanded of decodeFacebookStoryTokenIds(id)) fiberIdSet.add(expanded);
    }
    const urlIdSet = new Set();
    for (const token of ctx.urlTokens || []) {
      for (const expanded of decodeFacebookStoryTokenIds(token)) urlIdSet.add(expanded);
    }
    const bucketIdSet = new Set(decodeFacebookStoryTokenIds(ctx.bucketId || ''));
    const activeAuthorNorm = normAuthor(ctx.activeAuthor || '');
    const visiblePhotoFp = ctx.visiblePhotoUrl ? extractFacebookAssetFingerprint(ctx.visiblePhotoUrl, '', 'photo') : '';
    const hasSlideIndex = typeof ctx.activeSlideIndex === 'number' && ctx.activeSlideIndex >= 0;
    // Facebook Web does NOT update the URL story token when moving Slide 1 -> Slide 2 -> Slide 3
    // inside the same person's bucket. Never let stale Slide 1 URL token override slideIndex > 0 or live Fiber IDs.
    const canTrustUrlStoryId = (!hasSlideIndex || ctx.activeSlideIndex <= 0) && fiberIdSet.size === 0;

    let best = null;
    let bestScore = -Infinity;

    for (const rec of records) {
      if (!rec || (!rec.url && !rec.hasDashOnly)) continue;
      const recId = String(rec.id || '').trim();
      const recIds = decodeFacebookStoryTokenIds(recId);
      const recBucket = String(rec.bucketId || '').trim();
      const recAuthorNorm = normAuthor(rec.author || '');
      const recFp = rec.url ? extractFacebookAssetFingerprint(rec.url, recId, rec.kind || 'media') : '';

      const matchesFiberId = recIds.some((id) => fiberIdSet.has(id));
      const matchesUrlId = canTrustUrlStoryId && recIds.some((id) => urlIdSet.has(id));
      const matchesPhotoFp = Boolean(visiblePhotoFp && rec.kind === 'photo' && recFp === visiblePhotoFp);
      const matchesBucket = Boolean(recBucket && (bucketIdSet.has(recBucket) || (ctx.bucketId && recBucket === ctx.bucketId)));
      const matchesAuthor = Boolean(activeAuthorNorm && recAuthorNorm && (recAuthorNorm === activeAuthorNorm || recAuthorNorm.includes(activeAuthorNorm) || activeAuthorNorm.includes(recAuthorNorm)));
      const matchesSlideIdx = hasSlideIndex && typeof rec.slideIndex === 'number' && rec.slideIndex === ctx.activeSlideIndex;

      // Strict identity gate: must match live Fiber ID, visible asset token, (bucket/author + slideIndex), or Slide-1 URL token
      let matchedStrength = 0;
      if (matchesFiberId) matchedStrength = 5;
      else if (matchesPhotoFp) matchedStrength = 4;
      else if ((matchesBucket || matchesAuthor) && matchesSlideIdx) matchedStrength = 3;
      else if (matchesUrlId) matchedStrength = 2;
      else if (matchesBucket && !hasSlideIndex) matchedStrength = 1;
      else if (matchesAuthor && !hasSlideIndex) matchedStrength = 1;

      if (matchedStrength === 0) continue;

      // Reject explicit slide index mismatch unless live Fiber ID or exact Photo fingerprint directly matched
      if (hasSlideIndex && typeof rec.slideIndex === 'number' && rec.slideIndex !== ctx.activeSlideIndex && !matchesFiberId && !matchesPhotoFp) {
        continue;
      }

      // Reject explicit author mismatch when we know the active Story card author
      if (activeAuthorNorm && recAuthorNorm && !matchesAuthor && !matchesFiberId && !matchesPhotoFp) {
        continue;
      }

      let score = matchedStrength * 100000;
      if (rec.url) score += 50000;
      if (ctx.preferredKind && rec.kind === ctx.preferredKind) score += 20000;
      if (matchesSlideIdx) score += 15000;
      if (matchesBucket) score += 8000;
      if (matchesAuthor) score += 6000;
      if (rec.quality === 'hd') score += 5000;
      if (rec.quality === 'original') score += 4000;
      score += Math.min((rec.width || 0) * (rec.height || 0), 4000000) / 1000;

      if (score > bestScore) {
        bestScore = score;
        best = rec;
      }
    }

    return best;
  }

  function isElementVisiblyActive(el) {
    if (!el || el.nodeType !== 1) return false;
    let cur = el;
    for (let depth = 0; depth < 6 && cur && cur !== document.body; depth++) {
      if (cur.getAttribute?.('aria-hidden') === 'true') return false;
      const st = window.getComputedStyle(cur);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity || '1') < 0.25) {
        return false;
      }
      cur = cur.parentElement;
    }
    return true;
  }

  function findActiveVisibleVideo() {
    const vpCx = (window.innerWidth || 1280) / 2;
    const vpCy = (window.innerHeight || 900) / 2;
    const topAtCenter = document.elementsFromPoint ? document.elementsFromPoint(vpCx, vpCy) : [];
    const videos = Array.from(document.querySelectorAll('video')).filter((v) => {
      if (v.closest(\`#\${DOCK_ID}\`)) return false;
      const r = v.getBoundingClientRect();
      if (r.width < 150 || r.height < 180 || r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) {
        return false;
      }
      return isElementVisiblyActive(v);
    });
    if (videos.length === 0) return null;
    let best = videos[0];
    let bestScore = -Infinity;
    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      const r = v.getBoundingClientRect();
      const visH = Math.min(window.innerHeight, r.bottom) - Math.max(0, r.top);
      const visW = Math.min(window.innerWidth, r.right) - Math.max(0, r.left);
      const dist = Math.hypot(r.left + r.width / 2 - vpCx, r.top + r.height / 2 - vpCy);
      const onTopBonus = topAtCenter.some((el) => el === v || el.contains(v) || v.contains(el)) ? 900 : 0;
      const playingBonus = !v.paused && v.readyState >= 2 ? 600 : v.currentTime > 0 ? 220 : 0;
      const score = visH + visW * 0.4 + onTopBonus + playingBonus - dist * 0.65 + i * 8;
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
      if (r.width < 180 || r.height < 220) return false;
      if (r.right <= 0 || r.left >= window.innerWidth || r.bottom <= 0 || r.top >= window.innerHeight) return false;
      return isElementVisiblyActive(img);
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
      const score = area - dist * 260;
      if (score > bestScore) {
        bestScore = score;
        best = img;
      }
    }
    return best;
  }

  function findActiveStoryCardContainer() {
    const anchor = findActiveVisibleVideo() || findActiveStoryPhotoImg();
    if (!anchor) return null;
    let node = anchor.parentElement;
    let bestCard = anchor.parentElement;
    for (let depth = 0; depth < 14 && node && node !== document.body; depth++) {
      const r = node.getBoundingClientRect();
      // Active Facebook Story card is typically 240px..760px wide and sits in the center viewer pane
      if (r.width >= 240 && r.width <= Math.min(760, window.innerWidth * 0.72) && r.height >= 320) {
        bestCard = node;
      }
      if (r.width > window.innerWidth * 0.78) break;
      node = node.parentElement;
    }
    return bestCard;
  }

  function resolveFacebookProgressBarIndex(bars) {
    if (!Array.isArray(bars) || bars.length === 0) {
      return { activeIndex: -1, totalSlides: 0 };
    }
    const hasAria = bars.some((b) => typeof b.ariaNow === 'number' && Number.isFinite(b.ariaNow));
    if (hasAria) {
      let lastPositive = -1;
      for (let i = 0; i < bars.length; i++) {
        const val = Number(bars[i].ariaNow);
        const max = Number(bars[i].ariaMax) || 100;
        if (Number.isFinite(val) && val > 0 && val < max * 0.995) {
          return { activeIndex: i, totalSlides: bars.length };
        }
        if (Number.isFinite(val) && val > 0) lastPositive = i;
      }
      if (lastPositive >= 0) {
        return { activeIndex: lastPositive + 1 < bars.length ? lastPositive + 1 : lastPositive, totalSlides: bars.length };
      }
    }
    let lastFull = -1;
    for (let i = 0; i < bars.length; i++) {
      const r = Number.isFinite(bars[i].fillRatio) ? Math.max(0, Math.min(1, bars[i].fillRatio)) : 0;
      if (r > 0.015 && r < 0.97) {
        return { activeIndex: i, totalSlides: bars.length };
      }
      if (r >= 0.97) lastFull = i;
    }
    if (lastFull >= 0) {
      if (lastFull < bars.length - 1) {
        return { activeIndex: lastFull + 1, totalSlides: bars.length };
      }
      const anyEmpty = bars.some((b) => (Number.isFinite(b.fillRatio) ? b.fillRatio : 0) <= 0.015);
      if (!anyEmpty && bars.length > 1) {
        const lastBright = bars.reduce((acc, b, idx) => (b.isFilledStyle ? idx : acc), -1);
        if (lastBright >= 0) return { activeIndex: lastBright, totalSlides: bars.length };
        return { activeIndex: bars.length - 1, totalSlides: bars.length };
      }
      return { activeIndex: lastFull, totalSlides: bars.length };
    }
    const lastBright = bars.reduce((acc, b, idx) => (b.isFilledStyle ? idx : acc), -1);
    if (lastBright >= 0) {
      return { activeIndex: lastBright, totalSlides: bars.length };
    }
    return { activeIndex: 0, totalSlides: bars.length };
  }

  function measureProgressTrackSample(tr) {
    const trRect = tr.getBoundingClientRect();
    const ariaNowAttr = tr.getAttribute('aria-valuenow');
    const ariaNow = ariaNowAttr !== null && ariaNowAttr !== '' ? Number(ariaNowAttr) : null;
    const ariaMax = Number(tr.getAttribute('aria-valuemax')) || 100;

    // Inspect inner fill bar (supports width: X%, transform: scaleX(X), AND transform: translateX(-X%))
    const inner = tr.querySelector('div, span') || tr.firstElementChild;
    let fillRatio = 0;
    let isFilledStyle = false;
    if (inner) {
      const ir = inner.getBoundingClientRect();
      const visLeft = Math.max(trRect.left, ir.left);
      const visRight = Math.min(trRect.right, ir.right);
      const visW = Math.max(0, visRight - visLeft);
      fillRatio = trRect.width > 0 ? Math.max(0, Math.min(1, visW / trRect.width)) : 0;
      const st = window.getComputedStyle(inner);
      const op = Number(st.opacity || '1');
      if (op < 0.1 || st.visibility === 'hidden' || st.display === 'none') {
        fillRatio = 0;
      } else {
        const bg = String(st.backgroundColor || '');
        const alphaMatch = bg.match(/rgba\\(\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*([\\d.]+)\\s*\\)/i);
        const alpha = alphaMatch ? Number(alphaMatch[1]) : bg.startsWith('rgb(') ? 1 : 0;
        isFilledStyle = fillRatio >= 0.95 && op * alpha >= 0.75;
      }
    } else {
      const st = window.getComputedStyle(tr);
      const bg = String(st.backgroundColor || '');
      const alphaMatch = bg.match(/rgba\\(\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*([\\d.]+)\\s*\\)/i);
      const alpha = alphaMatch ? Number(alphaMatch[1]) : bg.startsWith('rgb(') ? 1 : 0;
      isFilledStyle = alpha >= 0.75;
    }

    return { ariaNow, ariaMax, fillRatio, isFilledStyle };
  }

  function detectStoryProgressBarState() {
    const card = findActiveStoryCardContainer();
    if (!card) return { activeIndex: -1, totalSlides: 0 };
    const cardRect = card.getBoundingClientRect();
    const topBandMin = cardRect.top - 48;
    const topBandMax = cardRect.top + Math.min(110, cardRect.height * 0.2);
    const searchRoot = card.parentElement && card.parentElement.getBoundingClientRect().width <= Math.min(900, window.innerWidth * 0.8)
      ? card.parentElement
      : card;

    const sortByX = (list) =>
      list.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);

    // 1. Prefer explicit role="progressbar" elements inside the active Story card top band
    const progressBars = Array.from(searchRoot.querySelectorAll('[role="progressbar"]')).filter((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.width >= 6 &&
        r.height <= 14 &&
        r.top >= topBandMin &&
        r.bottom <= topBandMax &&
        r.left >= cardRect.left - 18 &&
        r.right <= cardRect.right + 18
      );
    });

    if (progressBars.length >= 2) {
      const sorted = sortByX(progressBars);
      return resolveFacebookProgressBarIndex(sorted.map(measureProgressTrackSample));
    }

    // If Facebook only places role="progressbar" on the CURRENTLY ACTIVE slide's bar (1 element),
    // walk up 1..5 ancestors to find the horizontal multi-slide row and identify which sibling contains it!
    if (progressBars.length === 1) {
      const activePb = progressBars[0];
      let anc = activePb.parentElement;
      for (let up = 0; up < 5 && anc && anc !== searchRoot.parentElement; up++) {
        const kids = Array.from(anc.children);
        if (kids.length >= 2 && kids.length <= 40) {
          const validKids = kids.filter((ch) => {
            const r = ch.getBoundingClientRect();
            return r.height >= 1.5 && r.height <= 18 && r.width >= 6 && r.top >= topBandMin && r.bottom <= topBandMax;
          });
          if (validKids.length === kids.length) {
            const sortedKids = sortByX(validKids);
            const activeIdx = sortedKids.findIndex((k) => k === activePb || k.contains(activePb));
            if (activeIdx >= 0) {
              return { activeIndex: activeIdx, totalSlides: sortedKids.length };
            }
          }
        }
        anc = anc.parentElement;
      }
    }

    // 2. Fallback: detect Facebook's horizontal row of thin progress tracks at the top of the Story card.
    // Scan ALL candidate containers and pick the row with the MOST horizontal tracks (>= 2 preferred),
    // so an outer 1-child wrapper div never prematurely shadows the inner multi-slide flex row!
    const divs = Array.from(searchRoot.querySelectorAll('div'));
    let bestMultiTracks = null;
    let bestSingleTracks = null;
    for (const container of divs) {
      const children = Array.from(container.children);
      if (children.length < 1 || children.length > 40) continue;
      const cr = container.getBoundingClientRect();
      if (
        cr.top < topBandMin ||
        cr.bottom > topBandMax ||
        cr.left < cardRect.left - 18 ||
        cr.right > cardRect.right + 18 ||
        cr.width < cardRect.width * 0.5 ||
        cr.height > 24
      ) {
        continue;
      }
      const tracks = children.filter((ch) => {
        const r = ch.getBoundingClientRect();
        return r.height >= 1.5 && r.height <= 12 && r.width >= 6;
      });
      if (tracks.length !== children.length) continue;

      if (tracks.length >= 2) {
        // Confirm tracks are arranged horizontally (increasing X, not stacked vertically)
        const sorted = sortByX(tracks);
        const isHorizontalRow = sorted.every((tr, idx) => {
          if (idx === 0) return true;
          return tr.getBoundingClientRect().left > sorted[idx - 1].getBoundingClientRect().left + 2;
        });
        if (isHorizontalRow && (!bestMultiTracks || sorted.length > bestMultiTracks.length)) {
          bestMultiTracks = sorted;
        }
      } else if (!bestSingleTracks) {
        bestSingleTracks = tracks;
      }
    }

    if (bestMultiTracks) {
      return resolveFacebookProgressBarIndex(bestMultiTracks.map(measureProgressTrackSample));
    }
    if (progressBars.length === 1) {
      return resolveFacebookProgressBarIndex(progressBars.map(measureProgressTrackSample));
    }
    if (bestSingleTracks) {
      return resolveFacebookProgressBarIndex(bestSingleTracks.map(measureProgressTrackSample));
    }

    return { activeIndex: -1, totalSlides: 0 };
  }

  function detectActiveStoryAuthor(fallback = '') {
    const card = findActiveStoryCardContainer();
    const cardRect = card ? card.getBoundingClientRect() : null;
    const scope = card || document;
    const candidates = Array.from(
      scope.querySelectorAll('a[role="link"] strong, a[role="link"] span, h2 a, h3 a, header a[role="link"]')
    );
    const ignoredRe = /^(stories|reels|home|beranda|cerita|ikuti|follow|following|mengikuti|sponsored|bersponsor|lihat semua|see all|bisukan|mute|unmute|jeda|pause|play|putar|kirim|send|balas|reply|\\d+[mhdwjs]|baru saja|just now)$/i;

    for (const el of candidates) {
      if (el.closest(\`#\${DOCK_ID}\`)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 10 || r.top < 0 || r.top > window.innerHeight) continue;
      // Inside a Story card, the author name always sits near the top header of the card
      if (cardRect && (r.left < cardRect.left - 8 || r.right > cardRect.right + 8 || r.top > cardRect.top + 140)) {
        continue;
      }
      const txt = String(el.textContent || '').trim();
      if (!txt || txt.length < 2 || txt.length > 64) continue;
      if (ignoredRe.test(txt)) continue;
      // Skip elements that wrap multiple lines or include timestamps/menus
      if (txt.includes('\\n')) continue;
      const clean = sanitizePathSegment(txt);
      if (clean) return clean;
    }
    return fallback;
  }

  function detectAuthorFromDom(fallback = 'facebook_user') {
    const storyAuthor = detectActiveStoryAuthor('');
    if (storyAuthor) return storyAuthor;
    const links = Array.from(document.querySelectorAll('a[role="link"] strong, h2 a, header a[role="link"]'));
    for (const el of links) {
      if (el.closest(\`#\${DOCK_ID}\`)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 10 || r.top < 0 || r.top > window.innerHeight) continue;
      // Exclude Facebook's left-hand Stories sidebar column on desktop
      if (window.innerWidth > 900 && r.left < 340) continue;
      const txt = String(el.textContent || '').trim();
      if (txt && txt.length <= 64 && !/^(stories|reels|home|beranda|cerita|ikuti|follow)$/i.test(txt)) {
        return sanitizePathSegment(txt) || fallback;
      }
    }
    return fallback;
  }

  function scanInlineScriptsForId(targetId) {
    const found = [];
    const targets = decodeFacebookStoryTokenIds(targetId);
    const scripts = document.querySelectorAll('script[type="application/json"]');
    for (const sc of scripts) {
      const txt = sc.textContent || '';
      if (!txt) continue;
      if (targets.length > 0 && !targets.some((id) => txt.includes(id))) continue;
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
          id: targets[0] || targetId || \`fb_\${Date.now()}\`,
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
    const [probe] = await Promise.all([
      probeActiveStoryFromMainWorld(280),
      new Promise((r) => setTimeout(r, 110)),
    ]);

    const allRecords = Array.from(mediaIndex.values());
    const activeVideo = findActiveVisibleVideo();
    const probeFiberIds = Array.isArray(probe?.fiberIds)
      ? probe.fiberIds
      : Array.isArray(probe?.ids)
        ? probe.ids
        : [];
    const probePhotoUrl = probe?.photoUrl || probe?.directUrl || '';
    const domProgress = route.mode === 'story' ? detectStoryProgressBarState() : { activeIndex: -1, totalSlides: 0 };
    const effectiveSlideIndex =
      domProgress.activeIndex >= 0 && domProgress.totalSlides > 1
        ? domProgress.activeIndex
        : typeof probe?.slideIndex === 'number' && probe.slideIndex >= 0
          ? probe.slideIndex
          : domProgress.activeIndex;

    addFbLog(
      'INFO',
      'fb_probe',
      \`video=\${Boolean(activeVideo)} probeKind=\${probe?.kind || 'none'} domHop=\${typeof probe?.domFiberHop === 'number' ? probe.domFiberHop : -1} fiberIds=\${probeFiberIds.slice(0, 3).join(',') || '-'} probeUrl=\${Boolean(probe?.hdUrl || probe?.sdUrl || probePhotoUrl)} probeSlide=\${typeof probe?.slideIndex === 'number' ? probe.slideIndex : -1} domSlide=\${domProgress.activeIndex >= 0 ? \`\${domProgress.activeIndex + 1}/\${domProgress.totalSlides}\` : '-'} author=\${probe?.author || '-'} indexed=\${allRecords.length}\`
    );

    if (route.mode === 'story') {
      const cardAuthor = sanitizePathSegment(probe?.author || '') || detectActiveStoryAuthor('');
      const fiberIds = probeFiberIds;
      const urlTokens = [route.storyId, route.bucketId].filter(Boolean);
      const slideTag = effectiveSlideIndex >= 0 ? \`_s\${effectiveSlideIndex + 1}\` : '';

      // 1. Photo Story: ALWAYS prioritize the live centered visible <img> on screen so slide/person changes are instant
      if (!activeVideo) {
        const imgEl = findActiveStoryPhotoImg();
        const visiblePhotoUrl = imgEl ? (imgEl.currentSrc || imgEl.src || '') : (probe?.kind === 'photo' ? probePhotoUrl : '');

        // Upgrade from mediaIndex ONLY if record strictly matches active slide ID or exact same CDN asset fingerprint
        const matchedPhotoRec = pickActiveFacebookStorySlide(allRecords, {
          fiberIds,
          urlTokens,
          bucketId: probe?.bucketId || route.bucketId,
          activeSlideIndex: effectiveSlideIndex,
          activeAuthor: cardAuthor,
          preferredKind: 'photo',
          visiblePhotoUrl,
        });

        if (matchedPhotoRec?.url && matchedPhotoRec.kind === 'photo') {
          return {
            source: 'index_photo',
            format: 'photo',
            url: matchedPhotoRec.url,
            author: sanitizePathSegment(matchedPhotoRec.author) || cardAuthor || detectAuthorFromDom(),
            shortcode: sanitizePathSegment(\`\${matchedPhotoRec.id || route.storyId || route.bucketId || 'story'}\${slideTag}\`),
            width: matchedPhotoRec.width || imgEl?.naturalWidth || 0,
            height: matchedPhotoRec.height || imgEl?.naturalHeight || 0,
          };
        }

        if (visiblePhotoUrl) {
          const fpId = extractFacebookAssetFingerprint(visiblePhotoUrl, route.storyId || route.bucketId, 'photo')
            .replace(/^photo:(?:asset|path|id|raw):/i, '')
            .slice(0, 28);
          return {
            source: 'dom_photo',
            format: 'photo',
            url: visiblePhotoUrl,
            author: cardAuthor || detectAuthorFromDom(),
            shortcode: sanitizePathSegment(\`\${fiberIds[0] || route.storyId || fpId || 'story'}\${slideTag}\`),
            width: imgEl?.naturalWidth || 0,
            height: imgEl?.naturalHeight || 0,
          };
        }

        if (allRecords.length > 0) {
          return { error: 'slide_not_synced' };
        }
        return { error: 'not_found' };
      }

      // 2. Video Story:
      // Layer A — Direct progressive URL found right on the active <video>'s nearest React Fiber!
      if (probe?.kind === 'video' && (probe.hdUrl || probe.sdUrl)) {
        const primaryUrl = probe.hdUrl || probe.sdUrl;
        const fallbackUrl = probe.sdUrl && probe.sdUrl !== primaryUrl ? probe.sdUrl : '';
        if (primaryUrl && primaryUrl.startsWith('https://')) {
          return {
            source: 'fiber_video',
            format: 'video',
            url: primaryUrl,
            fallbackUrl,
            author: cardAuthor || detectAuthorFromDom(),
            shortcode: sanitizePathSegment(\`\${fiberIds[0] || route.storyId || route.bucketId || 'story'}\${slideTag}\`),
            width: activeVideo?.videoWidth || 0,
            height: activeVideo?.videoHeight || 0,
          };
        }
      }

      // Layer B — Strict slide/person match against mediaIndex (+ inline scripts ONLY on slide 0 when no Fiber IDs)
      const inlineMatches =
        route.storyId && effectiveSlideIndex <= 0 && fiberIds.length === 0
          ? scanInlineScriptsForId(route.storyId)
          : [];
      const strictVid = pickActiveFacebookStorySlide([...allRecords, ...inlineMatches], {
        fiberIds,
        urlTokens,
        bucketId: probe?.bucketId || route.bucketId,
        activeSlideIndex: effectiveSlideIndex,
        activeAuthor: cardAuthor,
        preferredKind: 'video',
      });

      if (strictVid?.url) {
        const fallbackUrl = strictVid.sdUrl && strictVid.sdUrl !== strictVid.url ? strictVid.sdUrl : '';
        return {
          source: 'index_video',
          format: 'video',
          url: strictVid.url,
          fallbackUrl,
          author: sanitizePathSegment(strictVid.author) || cardAuthor || detectAuthorFromDom(),
          shortcode: sanitizePathSegment(\`\${strictVid.id || fiberIds[0] || route.storyId || 'story'}\${slideTag}\`),
          width: strictVid.width || activeVideo?.videoWidth || 0,
          height: strictVid.height || activeVideo?.videoHeight || 0,
        };
      }

      // Layer C — Direct non-blob <video src="https://...">
      const directSrc = activeVideo?.currentSrc || activeVideo?.src || '';
      if (directSrc.startsWith('https://') && !directSrc.startsWith('blob:')) {
        return {
          source: 'dom_video',
          format: 'video',
          url: directSrc,
          fallbackUrl: '',
          author: cardAuthor || detectAuthorFromDom(),
          shortcode: sanitizePathSegment(\`\${fiberIds[0] || route.storyId || route.bucketId || 'story'}\${slideTag}\`),
          width: activeVideo?.videoWidth || 0,
          height: activeVideo?.videoHeight || 0,
        };
      }

      if (strictVid?.hasDashOnly) {
        return { error: 'dash_only' };
      }

      // If mediaIndex holds records from OTHER slides/people, refuse to download stale media!
      if (allRecords.length > 0) {
        return { error: 'slide_not_synced' };
      }
      return { error: 'not_found' };
    }

    // Reel mode (/reel/<id>, /reels/, /share/r/, /watch/reels/)
    let reelId = route.reelId;
    if (!reelId && probeFiberIds.length > 0) {
      reelId = probeFiberIds[0];
    }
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

    if (probe?.kind === 'video' && (probe.hdUrl || probe.sdUrl)) {
      const primaryUrl = probe.hdUrl || probe.sdUrl;
      const fallbackUrl = probe.sdUrl && probe.sdUrl !== primaryUrl ? probe.sdUrl : '';
      return {
        source: 'fiber_reel',
        format: 'video',
        url: primaryUrl,
        fallbackUrl,
        author: sanitizePathSegment(probe.author || '') || detectAuthorFromDom(),
        shortcode: sanitizePathSegment(reelId || probeFiberIds[0] || \`reel_\${Date.now().toString(36)}\`),
        width: activeVideo?.videoWidth || 0,
        height: activeVideo?.videoHeight || 0,
      };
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

  function clampFbDockIntoViewport(dock) {
    if (!dock || dock.style.left === 'auto' || !dock.style.left) return;
    const rect = dock.getBoundingClientRect();
    const maxLeft = Math.max(8, (window.innerWidth || 1280) - Math.max(rect.width, 44) - 8);
    const maxTop = Math.max(8, (window.innerHeight || 800) - Math.max(rect.height, 44) - 8);
    dock.style.left = \`\${Math.round(Math.max(8, Math.min(maxLeft, rect.left)))}px\`;
    dock.style.top = \`\${Math.round(Math.max(8, Math.min(maxTop, rect.top)))}px\`;
  }

  function enableDrag(handle, dock, mode, options = {}) {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    const idleCursor = options.idleCursor || 'grab';
    handle.style.cursor = idleCursor;
    handle.style.touchAction = 'none';
    if (!options.preserveTitle) {
      handle.title = t('dragTitle');
    }
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      const rect = dock.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      handle.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    const onPointerMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) >= 5) {
        moved = true;
        handle.style.cursor = 'grabbing';
        dock.style.left = \`\${origLeft}px\`;
        dock.style.top = \`\${origTop}px\`;
        dock.style.right = 'auto';
        dock.style.bottom = 'auto';
      }
      if (!moved) return;
      const nextLeft = Math.max(8, Math.min(window.innerWidth - dock.offsetWidth - 8, origLeft + dx));
      const nextTop = Math.max(8, Math.min(window.innerHeight - dock.offsetHeight - 8, origTop + dy));
      dock.style.left = \`\${nextLeft}px\`;
      dock.style.top = \`\${nextTop}px\`;
    };
    const onPointerEnd = (e) => {
      if (!dragging) return;
      dragging = false;
      handle.style.cursor = idleCursor;
      try {
        handle.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore release errors
      }
      if (moved) {
        const rect = dock.getBoundingClientRect();
        try {
          localStorage.setItem(DOCK_POS_PREFIX + mode, JSON.stringify({ left: Math.round(rect.left), top: Math.round(rect.top) }));
        } catch {
          // Ignore
        }
      } else if (typeof options.onTap === 'function') {
        options.onTap();
      }
    };
    handle.addEventListener('pointermove', onPointerMove);
    handle.addEventListener('pointerup', onPointerEnd);
    handle.addEventListener('pointercancel', onPointerEnd);
  }

  function ensureFbDockResetStyle() {
    if (document.getElementById(DOCK_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = DOCK_STYLE_ID;
    style.textContent =
      \`#\${DOCK_ID},#\${DOCK_ID} *,#\${DOCK_ID} *::before,#\${DOCK_ID} *::after{box-sizing:border-box !important;}#\${DOCK_ID} *{max-width:100%;}\`;
    (document.head || document.documentElement).appendChild(style);
  }

  function unlockFbStashOnTransition(reasonNote) {
    if (activeFbStashWatchdog) {
      clearTimeout(activeFbStashWatchdog);
      activeFbStashWatchdog = null;
    }
    activeFbStashRunId = ++fbStashRunSeq;
    activeFbStashPhase = '';
    activeFbStashSig = '';
    stashBusy = false;
    activeFbDockResetBtn?.(reasonNote || '');
  }

  function updateLiveStoryContextUi(route) {
    if (!activeDockContextEl || route?.mode !== 'story') return;
    const author = detectActiveStoryAuthor('');
    const progress = detectStoryProgressBarState();
    const parts = [];
    if (author) parts.push(author);
    if (progress.totalSlides > 0 && progress.activeIndex >= 0) {
      parts.push(t('slideLabel', { cur: progress.activeIndex + 1, total: progress.totalSlides }));
    }
    const label = parts.join(' · ');
    const sig = \`\${route.bucketId}|\${route.storyId}|\${author}|\${progress.activeIndex}/\${progress.totalSlides}\`;
    const dockEl = document.getElementById(DOCK_ID);
    const dockCollapsed = dockEl?.dataset?.collapsed === '1';
    if (label) {
      activeDockContextEl.textContent = label;
      activeDockContextEl.style.display = dockCollapsed ? 'none' : 'block';
    } else {
      activeDockContextEl.textContent = '';
      activeDockContextEl.style.display = 'none';
    }
    // If Story advanced to another slide or profile while previous slide is saving in background.js,
    // unlock immediately so the Stash button NEVER gets stuck on "Stashing..."!
    if (stashBusy && activeFbStashPhase === 'save' && activeFbStashSig && sig !== activeFbStashSig) {
      addFbLog('INFO', 'fb_slide_advanced', \`Slide changed while saving; unlocking Stash button\`);
      unlockFbStashOnTransition(t('bgContinuing'));
    } else if (lastStoryContextSig && sig !== lastStoryContextSig && !stashBusy) {
      // Clear stale status banner automatically whenever the user moves to a new slide or person
      activeDockSetStatus?.('');
    }
    lastStoryContextSig = sig;
  }

  function renderDock(mode) {
    const existing = document.getElementById(DOCK_ID);
    if (existing && currentDockMode === mode) return existing;
    if (existing) {
      if (stashBusy) unlockFbStashOnTransition('');
      existing.remove();
    }
    currentDockMode = mode;
    lastStoryContextSig = '';

    ensureFbDockResetStyle();
    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.dataset.rustyFbDock = mode;
    dock.style.cssText =
      'position:fixed;z-index:2147483640;display:flex;flex-direction:column;gap:6px;padding:7px 9px;border-radius:16px;background:rgba(15,17,24,0.92);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,0.16);box-shadow:0 14px 36px rgba(0,0,0,0.48);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;user-select:none;max-width:min(360px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:hidden;box-sizing:border-box;';
    applySavedPos(dock, mode);

    const storedCollapsed = safeStorageGet(DOCK_COLLAPSED_PREFIX + mode);
    const isCollapsedInit = storedCollapsed === '0' ? false : true;

    const expandedWrap = document.createElement('div');
    expandedWrap.dataset.rustyFbExpanded = '1';
    expandedWrap.style.cssText =
      'display:flex;flex-direction:column;gap:6px;width:100%;min-width:0;max-width:100%;max-height:calc(100vh - 40px);overflow-y:auto;overflow-x:hidden;box-sizing:border-box;';

    const mainRow = document.createElement('div');
    mainRow.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 8px;width:100%;min-width:0;max-width:100%;box-sizing:border-box;';

    const brand = document.createElement('div');
    brand.style.cssText =
      'display:inline-flex;align-items:center;gap:6px;padding-right:6px;border-right:1px solid rgba(255,255,255,0.14);min-width:0;max-width:100%;overflow:hidden;flex-shrink:1;';
    const iconImg = document.createElement('img');
    iconImg.src = RUSTY_ICON_DATA_URL;
    iconImg.alt = 'Rusty Squirrel';
    iconImg.style.cssText = 'width:18px;height:18px;border-radius:5px;flex-shrink:0;pointer-events:none;';
    const titleSpan = document.createElement('span');
    titleSpan.textContent = mode === 'story' ? t('dockStory') : t('dockReel');
    titleSpan.style.cssText =
      'font-size:11.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    brand.appendChild(iconImg);
    brand.appendChild(titleSpan);
    enableDrag(brand, dock, mode);

    const stashBtn = document.createElement('button');
    stashBtn.type = 'button';
    stashBtn.title = mode === 'story' ? t('stashStoryTitle') : t('stashReelTitle');
    stashBtn.innerHTML = \`\${createDownloadSvg()}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">\${t('stashBtn')}</span>\`;
    stashBtn.style.cssText =
      'height:28px;padding:0 11px;border-radius:999px;border:none;background:linear-gradient(135deg,#e1306c,#f56040);color:#fff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:5px;cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;flex-shrink:0;box-sizing:border-box;';

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.title = t('collapseTitle');
    collapseBtn.setAttribute('aria-label', t('collapseTitle'));
    collapseBtn.innerHTML = createCollapseSvg();
    collapseBtn.style.cssText =
      'width:28px;height:28px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.08);color:#cbd5e1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;margin-left:auto;box-sizing:border-box;';

    const acornBtn = document.createElement('button');
    acornBtn.type = 'button';
    acornBtn.title = t('expandTitle');
    acornBtn.setAttribute('aria-label', t('expandTitle'));
    acornBtn.innerHTML = createAcornSvg(20);
    acornBtn.style.cssText =
      'width:38px;height:38px;border-radius:999px;border:none;background:transparent;display:none;align-items:center;justify-content:center;cursor:grab;padding:0;touch-action:none;flex-shrink:0;';

    const contextLine = document.createElement('div');
    contextLine.style.cssText =
      'display:none;width:100%;max-width:100%;font-size:10.5px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 2px;box-sizing:border-box;';
    activeDockContextEl = contextLine;

    const statusRow = document.createElement('div');
    statusRow.style.cssText =
      'width:100%;min-width:0;max-width:100%;display:none;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:6px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.1);box-sizing:border-box;';

    const statusLine = document.createElement('div');
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.style.cssText =
      'flex:1 1 160px;min-width:0;max-width:100%;font-size:11px;color:#6ee7b7;line-height:1.35;overflow-wrap:anywhere;word-break:break-word;';

    const logActions = document.createElement('div');
    logActions.style.cssText = 'display:inline-flex;align-items:center;gap:4px;flex-shrink:0;margin-left:auto;';

    const toggleLogBtn = document.createElement('button');
    toggleLogBtn.type = 'button';
    toggleLogBtn.style.cssText =
      'display:none;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.07);color:#cbd5e1;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.textContent = '×';
    dismissBtn.title = t('clearLog');
    dismissBtn.setAttribute('aria-label', t('clearLog'));
    dismissBtn.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#94a3b8;font-size:12px;line-height:1;cursor:pointer;flex-shrink:0;box-sizing:border-box;';

    logActions.appendChild(toggleLogBtn);
    logActions.appendChild(dismissBtn);
    statusRow.appendChild(statusLine);
    statusRow.appendChild(logActions);

    const logDrawerWrap = document.createElement('div');
    logDrawerWrap.style.cssText =
      'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:5px;padding-top:4px;box-sizing:border-box;';

    const logHeaderRow = document.createElement('div');
    logHeaderRow.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;width:100%;min-width:0;box-sizing:border-box;';

    const logHeaderTitle = document.createElement('span');
    logHeaderTitle.textContent = t('diagLogTitle');
    logHeaderTitle.style.cssText = 'font-size:10.5px;font-weight:700;color:#94a3b8;';

    const logHeaderBtns = document.createElement('div');
    logHeaderBtns.style.cssText = 'display:inline-flex;align-items:center;flex-wrap:wrap;gap:4px;';

    const copyLogBtn = document.createElement('button');
    copyLogBtn.type = 'button';
    copyLogBtn.textContent = t('copyLog');
    copyLogBtn.style.cssText =
      'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(56,189,248,0.38);background:rgba(56,189,248,0.14);color:#7dd3fc;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

    const sendLogBtn = document.createElement('button');
    sendLogBtn.type = 'button';
    sendLogBtn.textContent = t('sendLog');
    sendLogBtn.style.cssText =
      'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(52,211,153,0.42);background:rgba(16,185,129,0.16);color:#6ee7b7;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

    const clearLogBtn = document.createElement('button');
    clearLogBtn.type = 'button';
    clearLogBtn.textContent = t('clearLog');
    clearLogBtn.style.cssText =
      'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#cbd5e1;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

    const logBox = document.createElement('pre');
    logBox.style.cssText =
      'width:100%;max-width:100%;max-height:145px;overflow:auto;margin:0;padding:7px 8px;border-radius:10px;background:rgba(5,7,11,0.92);border:1px solid rgba(255,255,255,0.12);color:#cbd5e1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box;';

    sendLogBtn.addEventListener('click', async () => {
      if (diagLogs.length === 0) return;
      sendLogBtn.disabled = true;
      sendLogBtn.textContent = t('sendingLog');
      const res = await dispatchFbDiagnosticLog('manual', diagLogs.slice(-30));
      sendLogBtn.textContent = res?.ok ? t('sentLog') : t('sendLogFail');
      setTimeout(() => {
        sendLogBtn.disabled = false;
        sendLogBtn.textContent = t('sendLog');
      }, 2200);
    });

    logHeaderBtns.appendChild(sendLogBtn);
    logHeaderBtns.appendChild(copyLogBtn);
    logHeaderBtns.appendChild(clearLogBtn);
    logHeaderRow.appendChild(logHeaderTitle);
    logHeaderRow.appendChild(logHeaderBtns);
    logDrawerWrap.appendChild(logHeaderRow);
    logDrawerWrap.appendChild(logBox);

    let isCollapsed = isCollapsedInit;
    let logVisible = false;
    let currentMsg = '';

    const renderLogs = (lines) => {
      const count = lines.length;
      toggleLogBtn.style.display = count > 0 ? 'inline-flex' : 'none';
      toggleLogBtn.textContent = logVisible ? t('logHideShort') : t('logShort', { count });
      const hasErr = lines.some((l) => /\\[FB:(ERR|FAIL)\\]/.test(l));
      toggleLogBtn.style.borderColor = hasErr ? 'rgba(251,113,133,0.48)' : 'rgba(255,255,255,0.16)';
      toggleLogBtn.style.color = hasErr ? '#fda4af' : '#cbd5e1';
      logBox.textContent = lines.join('\\n');
      if (isCollapsed) {
        statusRow.style.display = 'none';
        logDrawerWrap.style.display = 'none';
        return;
      }
      logDrawerWrap.style.display = logVisible && count > 0 ? 'flex' : 'none';
      statusRow.style.display = currentMsg || count > 0 ? 'flex' : 'none';
      if (logVisible) logBox.scrollTop = logBox.scrollHeight;
    };
    onDiagLogUpdate = renderLogs;

    const setStatus = (msg, tone = 'ok', withFolderShortcut = false) => {
      currentMsg = String(msg || '');
      statusLine.textContent = currentMsg;
      statusLine.style.color = tone === 'error' ? '#fda4af' : tone === 'warn' ? '#fcd34d' : '#6ee7b7';
      if (currentMsg && withFolderShortcut) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = t('reconfirmFolderBtn');
        btn.style.cssText =
          'display:inline-block;margin-top:5px;padding:3px 9px;border-radius:999px;border:1px solid rgba(251,191,36,0.45);background:rgba(251,191,36,0.14);color:#fde68a;font-size:10.5px;font-weight:700;cursor:pointer;';
        btn.addEventListener('click', () => {
          sendRuntimeMessageSafe({ type: 'RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER' }, 5000).catch(() => {});
        });
        statusLine.appendChild(document.createElement('br'));
        statusLine.appendChild(btn);
      }
      renderLogs(diagLogs);
    };
    activeDockSetStatus = setStatus;

    toggleLogBtn.addEventListener('click', () => {
      logVisible = !logVisible;
      renderLogs(diagLogs);
      requestAnimationFrame(() => clampFbDockIntoViewport(dock));
    });

    dismissBtn.addEventListener('click', () => {
      currentMsg = '';
      logVisible = false;
      statusLine.textContent = '';
      statusRow.style.display = 'none';
      logDrawerWrap.style.display = 'none';
    });

    copyLogBtn.addEventListener('click', async () => {
      const text = diagLogs.join('\\n');
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
        } catch {
          // Ignore fallback error
        }
        ta.remove();
      }
      copyLogBtn.textContent = t('copiedLog');
      setTimeout(() => {
        copyLogBtn.textContent = t('copyLog');
      }, 1500);
    });

    clearLogBtn.addEventListener('click', () => {
      diagLogs.length = 0;
      logVisible = false;
      renderLogs(diagLogs);
    });

    const setCollapsed = (collapsed, persist = true) => {
      isCollapsed = Boolean(collapsed);
      dock.dataset.collapsed = isCollapsed ? '1' : '0';
      expandedWrap.style.display = isCollapsed ? 'none' : 'flex';
      if (isCollapsed) {
        contextLine.style.display = 'none';
      } else if (mode === 'story' && contextLine.textContent) {
        contextLine.style.display = 'block';
      }
      acornBtn.style.display = isCollapsed ? 'inline-flex' : 'none';
      dock.style.width = isCollapsed ? '38px' : 'auto';
      dock.style.height = isCollapsed ? '38px' : 'auto';
      dock.style.padding = isCollapsed ? '0' : '7px 9px';
      dock.style.borderRadius = isCollapsed ? '999px' : '16px';
      dock.style.borderColor = isCollapsed ? 'rgba(251,191,36,0.45)' : 'rgba(255,255,255,0.16)';
      dock.style.alignItems = isCollapsed ? 'center' : 'stretch';
      dock.style.justifyContent = isCollapsed ? 'center' : 'flex-start';
      if (persist) safeStorageSet(DOCK_COLLAPSED_PREFIX + mode, isCollapsed ? '1' : '0');
      renderLogs(diagLogs);
      requestAnimationFrame(() => clampFbDockIntoViewport(dock));
    };

    collapseBtn.addEventListener('click', () => setCollapsed(true, true));
    enableDrag(acornBtn, dock, mode, {
      idleCursor: 'grab',
      preserveTitle: true,
      onTap: () => setCollapsed(false, true),
    });
    acornBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setCollapsed(false, true);
      }
    });

    const dispatchSingleFbItem = async (itemObj, sourceTag) => {
      const useDirect = activeConfig.downloadMode === 'direct_folder';
      let fallbackFromDirect = false;
      if (useDirect) {
        const extCheck = await sendRuntimeMessageSafe({ type: 'RUSTY_SQUIRREL_CHECK_EXT_DIR_HANDLE' }, 8000);
        if (extCheck?.code === 'context_invalidated') return extCheck;
        if (extCheck?.granted) {
          addFbLog('INFO', 'fb_direct_write', \`file=\${itemObj.shortcode} format=\${itemObj.format}\`);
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
            addFbLog('WARN', 'fb_direct_needs_perm', 'Unified Direct Folder permission needs renewal');
            fallbackFromDirect = true;
          } else {
            const firstErr = directRes?.results?.[0]?.error || directRes?.error || 'write_error';
            return { ok: false, error: firstErr };
          }
        } else {
          addFbLog('WARN', 'fb_direct_not_granted', 'Unified Direct Folder handle not granted; using browser fallback');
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

    activeFbDockResetBtn = (noteMsg) => {
      stashBtn.style.opacity = '1';
      stashBtn.style.background = 'linear-gradient(135deg,#e1306c,#f56040)';
      const sp = stashBtn.querySelector('span');
      if (sp) sp.textContent = t('stashBtn');
      if (noteMsg) setStatus(noteMsg, 'ok');
    };

    stashBtn.addEventListener('click', async () => {
      if (stashBusy) return;
      const route = parseFacebookMediaUrl(window.location.href);
      if (!route) return;

      const runId = ++fbStashRunSeq;
      activeFbStashRunId = runId;
      activeFbStashPhase = 'resolve';
      const startAuthor = route.mode === 'story' ? detectActiveStoryAuthor('') : '';
      const startProg = route.mode === 'story' ? detectStoryProgressBarState() : { activeIndex: -1, totalSlides: 0 };
      const startSig = route.mode === 'story'
        ? \`\${route.bucketId}|\${route.storyId}|\${startAuthor}|\${startProg.activeIndex}/\${startProg.totalSlides}\`
        : \`reel|\${route.reelId}\`;
      activeFbStashSig = startSig;
      stashBusy = true;
      const labelSpan = stashBtn.querySelector('span');
      if (labelSpan) labelSpan.textContent = t('stashing');
      stashBtn.style.opacity = '0.75';

      if (activeFbStashWatchdog) clearTimeout(activeFbStashWatchdog);
      activeFbStashWatchdog = setTimeout(() => {
        if (activeFbStashRunId !== runId) return;
        addFbLog('WARN', 'fb_stash_watchdog', 'Unlocked stuck Stash button after 55s');
        unlockFbStashOnTransition(t('bgContinuing'));
      }, 55000);

      const isCurrentRun = () => activeFbStashRunId === runId && document.body.contains(dock);

      try {
        addFbLog(
          'INFO',
          'fb_stash_start',
          \`mode=\${route.mode} bucket=\${route.bucketId || '-'} id=\${route.storyId || route.reelId || '-'} indexed=\${mediaIndex.size} dlMode=\${activeConfig.downloadMode || 'browser'}\`
        );
        const resolved = await resolveCurrentFacebookMedia(route);
        if (resolved?.error === 'slide_not_synced') {
          addFbLog('WARN', 'fb_slide_not_synced', \`mode=\${route.mode} bucket=\${route.bucketId || '-'} story=\${route.storyId || '-'}\`);
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('failed');
            setStatus(t('slideNotSyncedErr'), 'warn');
          }
          return;
        }
        if (resolved?.error === 'dash_only') {
          addFbLog('WARN', 'fb_dash_only', \`mode=\${route.mode} id=\${route.storyId || route.reelId || 'feed'}\`);
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('failed');
            setStatus(t('dashOnlyErr'), 'error');
          }
          return;
        }
        if (!resolved?.url) {
          addFbLog('WARN', 'fb_not_indexed', \`mode=\${route.mode} id=\${route.storyId || route.reelId || 'feed'} indexed=\${mediaIndex.size}\`);
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('failed');
            setStatus(t('notFoundErr'), 'error');
          }
          return;
        }

        // 10-second duplicate Stash safeguard (prevents accidental double-download or stale-slide re-stash)
        pruneRecentStashes();
        const assetFp = extractFacebookAssetFingerprint(resolved.url, resolved.shortcode, resolved.format);
        addFbLog(
          'INFO',
          'fb_resolved',
          \`src=\${resolved.source || 'index'} format=\${resolved.format} author=\${resolved.author || 'facebook_user'} code=\${resolved.shortcode} fp=\${assetFp.slice(0, 48)}\`
        );
        const cooldown = checkRecentStashCooldown(recentStashes, assetFp, Date.now(), DUPLICATE_COOLDOWN_MS);
        if (cooldown.blocked) {
          addFbLog('WARN', 'fb_duplicate_cooldown', \`fp=\${assetFp} wait=\${cooldown.remainingSeconds}s\`);
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('cooldownBtn', { sec: cooldown.remainingSeconds });
            stashBtn.style.background = 'linear-gradient(135deg,#b45309,#d97706)';
            setStatus(t('duplicateCooldownErr', { sec: cooldown.remainingSeconds }), 'warn');
          }
          return;
        }

        if (isCurrentRun()) {
          activeFbStashPhase = 'save';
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
          addFbLog('WARN', 'fb_retry_sd', \`Primary URL failed (\${res?.error || 'err'}), retrying SD fallback\`);
          const sdRes = await dispatchSingleFbItem({ ...baseItem, url: resolved.fallbackUrl }, sourceTag);
          if (sdRes?.ok) {
            res = sdRes;
            usedSdFallback = true;
          }
        }

        if (res?.ok) {
          recentStashes.set(assetFp, Date.now());
          const kindLabel = route.mode === 'story' ? 'Story' : 'Reel';
          addFbLog(
            'INFO',
            'fb_stash_ok',
            \`kind=\${kindLabel} author=\${baseItem.username} target=\${res.folderName ? 'direct:' + res.folderName : res.fallbackFromDirect ? 'browser_fallback' : 'browser'}\${usedSdFallback ? ' (SD)' : ''}\`
          );
          const doneMsg = res.fallbackFromDirect
            ? t('stashedFallbackDirect')
            : usedSdFallback
              ? t('stashedSdFallback', { kind: kindLabel, author: baseItem.username })
              : res.folderName
                ? t('stashedDirect', { kind: kindLabel, author: baseItem.username, folder: res.folderName })
                : t('stashedOk', { kind: kindLabel, author: baseItem.username });
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('stashed');
            stashBtn.style.background = 'linear-gradient(135deg,#059669,#10b981)';
            setStatus(doneMsg, res.fallbackFromDirect ? 'warn' : 'ok', Boolean(res.fallbackFromDirect));
          } else if (!stashBusy && document.body.contains(dock)) {
            setStatus(doneMsg, res.fallbackFromDirect ? 'warn' : 'ok', Boolean(res.fallbackFromDirect));
          }
        } else {
          const errDetail = res?.error || res?.code || 'download_failed';
          addFbLog('ERR', 'fb_stash_fail', errDetail);
          if (isCurrentRun()) {
            if (labelSpan) labelSpan.textContent = t('failed');
            setStatus(formatFbError(errDetail), 'error');
          }
        }
      } catch (err) {
        addFbLog('ERR', 'fb_stash_exc', err?.message || 'unknown');
        if (isCurrentRun()) {
          if (labelSpan) labelSpan.textContent = t('failed');
          setStatus(formatFbError(err), 'error');
        }
      } finally {
        if (activeFbStashRunId === runId) {
          if (activeFbStashWatchdog) {
            clearTimeout(activeFbStashWatchdog);
            activeFbStashWatchdog = null;
          }
          activeFbStashPhase = '';
          activeFbStashSig = '';
          stashBusy = false;
          stashBtn.style.opacity = '1';
          setTimeout(() => {
            if (activeFbStashRunId !== runId || stashBusy) return;
            const sp = stashBtn.querySelector('span');
            if (sp) sp.textContent = t('stashBtn');
            stashBtn.style.background = 'linear-gradient(135deg,#e1306c,#f56040)';
          }, 2600);
        }
      }
    });

    mainRow.appendChild(brand);
    mainRow.appendChild(stashBtn);
    mainRow.appendChild(collapseBtn);
    expandedWrap.appendChild(mainRow);
    if (mode === 'story') {
      expandedWrap.appendChild(contextLine);
    }
    expandedWrap.appendChild(statusRow);
    expandedWrap.appendChild(logDrawerWrap);
    dock.appendChild(expandedWrap);
    dock.appendChild(acornBtn);
    setCollapsed(isCollapsedInit, false);
    document.body.appendChild(dock);
    requestAnimationFrame(() => clampFbDockIntoViewport(dock));
    return dock;
  }

  function syncRouteDock() {
    try {
      const route = parseFacebookMediaUrl(window.location.href);
      const existing = document.getElementById(DOCK_ID);
      if (route) {
        renderDock(route.mode);
        if (route.mode === 'story') {
          updateLiveStoryContextUi(route);
        }
      } else if (existing) {
        // Leaving Stories/Reels cleanly unlocks UI & removes dock; in-flight background.js save continues!
        if (stashBusy) {
          unlockFbStashOnTransition('');
        }
        existing.remove();
        currentDockMode = '';
        activeDockContextEl = null;
        activeDockSetStatus = null;
        activeFbDockResetBtn = null;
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
          activeDockContextEl = null;
          activeDockSetStatus = null;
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
  }, 700);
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
