import { buildExtensionRedactorSnippet } from "../logRedactor.ts";
import type { TelemetryRuntimeConfig } from "../logApiCore.ts";

export interface BuildBackgroundScriptParams {
  defaultConfigJson: string;
  resolvedTelemetry: TelemetryRuntimeConfig;
  extensionVersion: string;
}

export function buildBackgroundScript({
  defaultConfigJson,
  resolvedTelemetry,
  extensionVersion,
}: BuildBackgroundScriptParams): string {
  const backgroundJs = `// Rusty Squirrel Manifest V3 Service Worker
// 100% lokal: hanya menggunakan chrome.downloads & chrome.storage.local.
// Antrean berjeda 350ms untuk keamanan rate-limit anti HTTP 429.

const DEFAULT_CONFIG = ${defaultConfigJson};
const WA_HOST_ORIGINS = ['https://web.whatsapp.com/*'];
const FB_HOST_ORIGINS = ['https://*.facebook.com/*'];
const THREADS_HOST_ORIGINS = ['https://*.threads.com/*', 'https://*.threads.net/*'];
const X_PAGE_ORIGINS = ['https://*.x.com/*', 'https://*.twitter.com/*'];
const X_HOST_ORIGINS = ['https://*.x.com/*', 'https://*.twitter.com/*', 'https://*.twimg.com/*'];
const TIKTOK_PAGE_ORIGINS = ['https://*.tiktok.com/*'];
const TIKTOK_HOST_ORIGINS = [
  'https://*.tiktok.com/*',
  'https://*.tiktokcdn.com/*',
  'https://*.tiktokcdn-us.com/*',
  'https://*.tiktokcdn-eu.com/*',
  'https://*.tiktokv.com/*',
  'https://*.tiktokv.us/*',
];
const BG_DIAG_LOG_KEY = 'rustySquirrelDiagLogs';
const MAX_BG_DIAG_LOGS = 1500;
const TELEMETRY_RUNTIME = ${JSON.stringify(resolvedTelemetry)};
const EXTENSION_VERSION = ${JSON.stringify(extensionVersion)};
let extraPlatformSyncChain = Promise.resolve();
const rsTelemetrySessionId = 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
const rsTelemetryCooldownMap = new Map();
let bgAutoReportTimer = null;

${buildExtensionRedactorSnippet()}

function detectBrowserMajor() {
  try {
    const ua = String(navigator?.userAgent || '');
    const edg = ua.match(/Edg\\/(\\d+)/i);
    if (edg) return 'Edge/' + edg[1];
    const chr = ua.match(/Chrome\\/(\\d+)/i);
    if (chr) return 'Chrome/' + chr[1];
    const ff = ua.match(/Firefox\\/(\\d+)/i);
    if (ff) return 'Firefox/' + ff[1];
    return 'Chromium';
  } catch {
    return 'Chromium';
  }
}

async function sendDiagnosticLogBatch(payload) {
  try {
    const endpoint = String(TELEMETRY_RUNTIME?.endpointUrl || '').trim();
    const token = String(TELEMETRY_RUNTIME?.ingestToken || '').trim();
    if (!endpoint || !token) {
      return { ok: false, error: 'telemetry_not_configured' };
    }
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const cfg = stored?.rustySquirrelConfig || DEFAULT_CONFIG;
    const trigger = ['auto_error', 'manual', 'test'].includes(String(payload?.trigger || ''))
      ? String(payload.trigger)
      : 'manual';
    if (trigger === 'auto_error' && cfg?.autoReportErrors === false) {
      return { ok: false, skipped: true, reason: 'auto_report_disabled' };
    }
    const platform = String(payload?.platform || 'extension').toLowerCase().trim() || 'extension';
    const rawEntries = Array.isArray(payload?.entries) ? payload.entries : [];
    const redactedEntries = rawEntries
      .slice(-40)
      .map((line) => rsRedactText(typeof line === 'string' ? line : JSON.stringify(line), rsTelemetrySessionId))
      .filter(Boolean);
    if (redactedEntries.length === 0) {
      redactedEntries.push('[INFO] [' + platform + '] ' + (trigger === 'test' ? 'Diagnostic connectivity test ping' : 'Manual diagnostic snapshot'));
    }
    const summaryText = rsRedactText(
      String(payload?.summary || redactedEntries[redactedEntries.length - 1] || (platform + ' diagnostic log')),
      rsTelemetrySessionId
    ).slice(0, 500);

    if (trigger === 'auto_error') {
      const sig = platform + ':' + rsShortHash(summaryText, 'dedup');
      const prevTs = rsTelemetryCooldownMap.get(sig) || 0;
      const now = Date.now();
      if (now - prevTs < 30000) {
        return { ok: false, skipped: true, reason: 'cooldown_active' };
      }
      rsTelemetryCooldownMap.set(sig, now);
      if (rsTelemetryCooldownMap.size > 60) {
        for (const [k, v] of rsTelemetryCooldownMap.entries()) {
          if (now - v > 120000) rsTelemetryCooldownMap.delete(k);
        }
      }
    }

    const rawMode = String(cfg?.downloadMode || 'browser');
    const downloadMode = rawMode === 'direct_folder' ? 'direct' : rawMode === 'browser' ? 'browser' : 'unknown';
    const hasErr = redactedEntries.some((l) => /\\[(?:ERR|ERROR|FAIL)\\]/i.test(l));
    const hasWarn = redactedEntries.some((l) => /\\[(?:WARN|WARNING)\\]/i.test(l));
    const severity = hasErr ? 'error' : hasWarn ? 'warn' : (payload?.severity === 'error' || payload?.severity === 'warn' ? payload.severity : 'info');

    const body = {
      platform,
      extensionVersion: EXTENSION_VERSION,
      browser: detectBrowserMajor(),
      downloadMode,
      severity,
      trigger,
      sessionId: rsTelemetrySessionId,
      pageRoute: rsRedactUrl(String(payload?.pageRoute || (platform + '.local/')), rsTelemetrySessionId),
      summary: summaryText,
      entries: redactedEntries,
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Rusty-Ingest-Token': token,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: json?.error || ('HTTP ' + res.status) };
      }
      return { ok: true, batchId: json?.batchId || '', entryCount: redactedEntries.length };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError' ? 'timeout' : (err?.message || 'network_error') };
  }
}

function isTabMatchingExtraPlatform(tabUrl, platform) {
  try {
    const parsed = new URL(String(tabUrl || ''));
    const host = parsed.hostname.toLowerCase();
    if (platform === 'whatsapp') return host === 'web.whatsapp.com';
    if (platform === 'facebook') return host === 'facebook.com' || host.endsWith('.facebook.com');
    if (platform === 'threads') {
      return (
        host === 'threads.com' ||
        host.endsWith('.threads.com') ||
        host === 'threads.net' ||
        host.endsWith('.threads.net')
      );
    }
    if (platform === 'x') {
      return (
        host === 'x.com' ||
        host.endsWith('.x.com') ||
        host === 'twitter.com' ||
        host.endsWith('.twitter.com')
      );
    }
    if (platform === 'tiktok') {
      return host === 'tiktok.com' || host.endsWith('.tiktok.com');
    }
    return false;
  } catch {
    return false;
  }
}

async function appendExtraDiagLog(platform, level, code, detail) {
  try {
    const tag = String(platform || 'EXT').toUpperCase().slice(0, 12);
    const lvl = String(level || 'INFO').toUpperCase().slice(0, 8);
    const errCode = String(code || 'event').replace(/\\s+/g, '_').slice(0, 40);
    const msg = String(detail || '').replace(/\\s+/g, ' ').trim().slice(0, 220);
    const time = new Date().toTimeString().slice(0, 8);
    const line = \`[\${time}] [\${lvl}] [\${tag}:\${errCode}]\${msg ? ' ' + msg : ''}\`;
    const stored = await chrome.storage.local.get(BG_DIAG_LOG_KEY);
    const prev = Array.isArray(stored?.[BG_DIAG_LOG_KEY]) ? stored[BG_DIAG_LOG_KEY] : [];
    const next = [...prev, line].slice(-MAX_BG_DIAG_LOGS);
    await chrome.storage.local.set({ [BG_DIAG_LOG_KEY]: next });
    if (/^(ERR|ERROR|FAIL|WARN)$/.test(lvl)) {
      clearTimeout(bgAutoReportTimer);
      bgAutoReportTimer = setTimeout(() => {
        sendDiagnosticLogBatch({
          platform: String(platform || 'extension').toLowerCase(),
          trigger: 'auto_error',
          pageRoute: String(platform || 'extension').toLowerCase() + '.background/',
          summary: line,
          entries: next.slice(-15),
        }).catch(() => {});
      }, 3000);
    }
  } catch {
    // Never break downloads or UI on diagnostic storage errors
  }
}

async function hasOriginsPermission(origins) {
  try {
    if (!chrome.permissions?.contains) return false;
    return await chrome.permissions.contains({ origins });
  } catch {
    return false;
  }
}

async function injectScriptsIntoMatchingTabs(origins, hookFile, contentFile, platform) {
  if (!chrome.tabs?.query || !chrome.scripting?.executeScript) return 0;
  let injected = 0;
  try {
    const tabMap = new Map();
    try {
      const queried = await chrome.tabs.query({ url: origins });
      for (const tab of queried || []) {
        if (typeof tab?.id === 'number') tabMap.set(tab.id, tab);
      }
    } catch {
      // Fall through to general tabs scan
    }
    try {
      const allTabs = await chrome.tabs.query({});
      for (const tab of allTabs || []) {
        if (typeof tab?.id === 'number' && !tabMap.has(tab.id) && isTabMatchingExtraPlatform(tab.url, platform)) {
          tabMap.set(tab.id, tab);
        }
      }
    } catch {
      // Ignore fallback scan errors
    }

    const diagTag =
      platform === 'whatsapp'
        ? 'WA'
        : platform === 'facebook'
          ? 'FB'
          : platform === 'threads'
            ? 'TH'
            : platform === 'x'
              ? 'X'
              : platform === 'tiktok'
                ? 'TT'
                : 'EXT';
    for (const tab of tabMap.values()) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: [hookFile],
          world: 'MAIN',
        });
      } catch (err) {
        await appendExtraDiagLog(diagTag, 'WARN', 'inject_hook_failed', err?.message || 'hook_failed');
      }
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: [contentFile],
          world: 'ISOLATED',
        });
        injected++;
        chrome.tabs.sendMessage(tab.id, { type: 'RUSTY_SQUIRREL_PING_DOCK' }).catch?.(() => {});
      } catch (err) {
        await appendExtraDiagLog(diagTag, 'WARN', 'inject_content_failed', err?.message || 'content_failed');
      }
    }
  } catch {
    // Ignore tabs query errors
  }
  return injected;
}

function sameMatchesList(scriptEntry, desiredMatches) {
  const current = Array.isArray(scriptEntry?.matches) ? [...scriptEntry.matches].sort() : [];
  const target = Array.isArray(desiredMatches) ? [...desiredMatches].sort() : [];
  if (current.length !== target.length) return false;
  return current.every((item, idx) => item === target[idx]);
}

async function syncExtraPlatformScriptsInternal(options = {}) {
  const waGranted = await hasOriginsPermission(WA_HOST_ORIGINS);
  const fbGranted = await hasOriginsPermission(FB_HOST_ORIGINS);
  const thGranted = await hasOriginsPermission(THREADS_HOST_ORIGINS);
  const xGranted = await hasOriginsPermission(X_HOST_ORIGINS);
  const ttGranted = await hasOriginsPermission(TIKTOK_HOST_ORIGINS);

  if (!chrome.scripting?.registerContentScripts) {
    await appendExtraDiagLog('SYS', 'ERR', 'scripting_unavailable', 'chrome.scripting API unavailable');
    return { ok: false, waGranted, fbGranted, thGranted, xGranted, ttGranted, error: 'scripting_unavailable' };
  }

  const managedIds = [
    'rusty-wa-hook',
    'rusty-wa-content',
    'rusty-fb-hook',
    'rusty-fb-content',
    'rusty-th-hook',
    'rusty-th-content',
    'rusty-x-hook',
    'rusty-x-content',
    'rusty-tt-hook',
    'rusty-tt-content',
  ];

  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: managedIds });
    const existingMap = new Map((existing || []).map((s) => [s.id, s]));
    const toUnregister = [];
    const toRegister = [];

    const ensureScript = (enabled, def) => {
      const current = existingMap.get(def.id);
      if (enabled) {
        if (!current) {
          toRegister.push(def);
        } else if (!sameMatchesList(current, def.matches)) {
          toUnregister.push(def.id);
          toRegister.push(def);
        }
      } else if (current) {
        toUnregister.push(def.id);
      }
    };

    ensureScript(waGranted, {
      id: 'rusty-wa-hook',
      matches: WA_HOST_ORIGINS,
      js: ['wa_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(waGranted, {
      id: 'rusty-wa-content',
      matches: WA_HOST_ORIGINS,
      js: ['wa_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });
    ensureScript(fbGranted, {
      id: 'rusty-fb-hook',
      matches: FB_HOST_ORIGINS,
      js: ['fb_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(fbGranted, {
      id: 'rusty-fb-content',
      matches: FB_HOST_ORIGINS,
      js: ['fb_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });
    ensureScript(thGranted, {
      id: 'rusty-th-hook',
      matches: THREADS_HOST_ORIGINS,
      js: ['th_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(thGranted, {
      id: 'rusty-th-content',
      matches: THREADS_HOST_ORIGINS,
      js: ['th_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });
    ensureScript(xGranted, {
      id: 'rusty-x-hook',
      matches: X_PAGE_ORIGINS,
      js: ['x_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(xGranted, {
      id: 'rusty-x-content',
      matches: X_PAGE_ORIGINS,
      js: ['x_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });
    ensureScript(ttGranted, {
      id: 'rusty-tt-hook',
      matches: TIKTOK_PAGE_ORIGINS,
      js: ['tt_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(ttGranted, {
      id: 'rusty-tt-content',
      matches: TIKTOK_PAGE_ORIGINS,
      js: ['tt_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });

    if (toUnregister.length > 0) {
      await chrome.scripting.unregisterContentScripts({ ids: toUnregister });
    }
    if (toRegister.length > 0) {
      await chrome.scripting.registerContentScripts(toRegister);
    }

    let injectedTabs = 0;
    if (options.injectExistingTabs) {
      if (waGranted && (!options.platform || options.platform === 'whatsapp')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          WA_HOST_ORIGINS,
          'wa_hook.js',
          'wa_content.js',
          'whatsapp'
        );
      }
      if (fbGranted && (!options.platform || options.platform === 'facebook')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          FB_HOST_ORIGINS,
          'fb_hook.js',
          'fb_content.js',
          'facebook'
        );
      }
      if (thGranted && (!options.platform || options.platform === 'threads')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          THREADS_HOST_ORIGINS,
          'th_hook.js',
          'th_content.js',
          'threads'
        );
      }
      if (xGranted && (!options.platform || options.platform === 'x')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          X_PAGE_ORIGINS,
          'x_hook.js',
          'x_content.js',
          'x'
        );
      }
      if (ttGranted && (!options.platform || options.platform === 'tiktok')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          TIKTOK_PAGE_ORIGINS,
          'tt_hook.js',
          'tt_content.js',
          'tiktok'
        );
      }
    }

    return { ok: true, waGranted, fbGranted, thGranted, xGranted, ttGranted, injectedTabs };
  } catch (err) {
    const errMsg = err?.message || 'sync_failed';
    await appendExtraDiagLog('SYS', 'ERR', 'script_sync', errMsg);
    return { ok: false, waGranted, fbGranted, thGranted, xGranted, ttGranted, error: errMsg };
  }
}

function syncExtraPlatformScripts(options = {}) {
  const run = extraPlatformSyncChain.then(() => syncExtraPlatformScriptsInternal(options));
  extraPlatformSyncChain = run.catch(() => {});
  return run;
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const existing = await chrome.storage.local.get('rustySquirrelConfig');
    if (!existing.rustySquirrelConfig) {
      await chrome.storage.local.set({ rustySquirrelConfig: DEFAULT_CONFIG });
    } else if (existing.rustySquirrelConfig.baseFolder === 'Rusty Squirrel') {
      await chrome.storage.local.set({
        rustySquirrelConfig: { ...existing.rustySquirrelConfig, baseFolder: 'RustySquirrel' },
      });
    }
  } catch (err) {
    await appendExtraDiagLog('SYS', 'ERR', 'init_config', err?.message || 'config_init_failed');
  }
  await syncExtraPlatformScripts({ injectExistingTabs: true });
});

chrome.runtime.onStartup?.addListener(() => {
  syncExtraPlatformScripts().catch(() => {});
});

chrome.permissions?.onAdded?.addListener(() => {
  syncExtraPlatformScripts({ injectExistingTabs: true }).catch(() => {});
});

chrome.permissions?.onRemoved?.addListener(() => {
  syncExtraPlatformScripts().catch(() => {});
});

function sanitizeSegment(input) {
  return String(input || '')
    .replace(/\\.\\./g, '')
    .replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_')
    .replace(/\\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 64);
}

function sanitizeFolderSegment(input) {
  return String(input || '')
    .replace(/\\.\\./g, '')
    .replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_')
    .replace(/\\s+/g, ' ')
    .replace(/^[\\s.]+|[\\s.]+$/g, '')
    .slice(0, 64);
}

function resolveCategoryFolder(category, format) {
  const cat = String(category || '').toLowerCase();
  if (cat === 'profile_photo' || cat === 'profile') return 'ProfilePhotos';
  if (cat === 'status') return 'Status';
  if (cat === 'reel' || cat === 'reels') return 'Reels';
  if (cat === 'story' || cat === 'stories') return 'Stories';
  if (cat === 'highlight' || cat === 'highlights') return 'Highlights';
  if (cat === 'saved') return String(format || '').toLowerCase() === 'video' ? 'Reels' : 'Posts';
  return 'Posts';
}

function buildPath(item, config) {
  const folders = String(config.baseFolder || 'RustySquirrel')
    .split(/[\\\\/]/)
    .map(sanitizeFolderSegment)
    .filter(Boolean);

  if (folders.length === 0) folders.push('RustySquirrel');

  const platform = String(item.platform || '').toLowerCase();
  if (platform === 'whatsapp') folders.push('WhatsApp');
  else if (platform === 'facebook') folders.push('Facebook');
  else if (platform === 'threads') folders.push('Threads');
  else if (platform === 'x') folders.push('X');
  else if (platform === 'tiktok') folders.push('TikTok');

  const fallbackUser =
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

  if (config.groupByUsername) folders.push(sanitizeSegment(item.username) || fallbackUser);
  if (config.groupByCategory) folders.push(resolveCategoryFolder(item.category, item.format));
  if (item.category === 'highlight' && config.groupHighlightSubfolder && item.highlightName) {
    const cleanHl = sanitizeSegment(item.highlightName);
    if (cleanHl) folders.push(cleanHl);
  }

  const rawExt = String(item.ext || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ext = rawExt || (item.format === 'video' ? 'mp4' : 'jpg');
  const date = sanitizeSegment(item.takenAt || new Date().toISOString().slice(0, 10));
  const code = sanitizeSegment(item.shortcode || item.id || 'media');
  const slideSuffix = item.slideIndex ? \`_\${String(item.slideIndex).padStart(2, '0')}\` : '';
  const userPrefixFallback =
    platform === 'whatsapp'
      ? 'wa'
      : platform === 'facebook'
        ? 'fb'
        : platform === 'threads'
          ? 'th'
          : platform === 'x'
            ? 'x'
            : platform === 'tiktok'
              ? 'tt'
              : 'ig';
  const user = sanitizeSegment(item.username || userPrefixFallback);
  const res = item.width && item.height ? \`\${item.width}x\${item.height}\` : 'HD';

  let filename = \`\${user}_\${date}_\${code}\${slideSuffix}.\${ext}\`;
  if (config.filenameTemplate === 'date_shortcode') {
    filename = \`\${date}_\${code}\${slideSuffix}_\${res}.\${ext}\`;
  } else if (config.filenameTemplate === 'username_shortcode') {
    filename = \`\${user}_\${code}\${slideSuffix}_\${res}.\${ext}\`;
  } else if (config.filenameTemplate === 'shortcode_only') {
    filename = \`\${code}\${slideSuffix}_\${res}.\${ext}\`;
  }

  return \`\${folders.join('/')}/\${filename}\`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function emitFileProgress(tabId, payload) {
  const msg = { type: 'RUSTY_SQUIRREL_FILE_PROGRESS', ...payload };
  if (typeof tabId === 'number' && tabId >= 0) {
    try {
      chrome.tabs?.sendMessage?.(tabId, msg, () => {
        // Swallow lastError if tab navigated or closed
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore tab messaging errors
    }
  }
  if (payload?.source === 'popup' || typeof tabId !== 'number' || tabId < 0) {
    try {
      chrome.runtime?.sendMessage?.(msg, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore runtime messaging errors when popup is closed
    }
  }
}

function waitForDownloadComplete(downloadId, timeoutMs = 45000, onProgress = null) {
  return new Promise((resolve) => {
    let settled = false;
    let lastBytes = -1;
    let lastTotal = -1;
    const finish = (ok, bytesReceived = 0, totalBytes = 0) => {
      if (settled) return;
      settled = true;
      chrome.downloads.onChanged.removeListener(onChanged);
      clearTimeout(timer);
      clearInterval(poller);
      resolve({ ok, bytesReceived, totalBytes });
    };
    const checkState = () => {
      chrome.downloads.search({ id: downloadId }, (found) => {
        const dl = found?.[0];
        if (!dl) return;
        const br = Number(dl.bytesReceived) || 0;
        const tb = Number(dl.totalBytes) > 0 ? Number(dl.totalBytes) : 0;
        if (typeof onProgress === 'function' && (br !== lastBytes || tb !== lastTotal)) {
          lastBytes = br;
          lastTotal = tb;
          try {
            onProgress({ bytesReceived: br, totalBytes: tb, state: dl.state });
          } catch {
            // Ignore
          }
        }
        if (dl.state === 'complete') finish(true, br || tb, tb || br);
        else if (dl.state === 'interrupted') finish(false, br, tb);
      });
    };
    const onChanged = (delta) => {
      if (delta.id !== downloadId || !delta.state) return;
      if (delta.state.current === 'complete' || delta.state.current === 'interrupted') {
        checkState();
      }
    };
    const timer = setTimeout(() => finish(false, Math.max(0, lastBytes), Math.max(0, lastTotal)), timeoutMs);
    const poller = setInterval(checkState, 280);
    chrome.downloads.onChanged.addListener(onChanged);
    checkState();
  });
}

const HISTORY_KEY = 'rustySquirrelDownloadHistory';
const STATS_KEY = 'rustySquirrelStats';
const MAX_HISTORY_ENTRIES = 2000;

async function recordDownloadHistoryAndStats(additions) {
  if (!Array.isArray(additions) || additions.length === 0) return;
  try {
    const stored = await chrome.storage.local.get([HISTORY_KEY, STATS_KEY]);
    const existing = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    const prevStats = stored[STATS_KEY] || {};

    const seen = new Set();
    const merged = [];
    for (const item of [...additions, ...existing]) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
      if (merged.length >= MAX_HISTORY_ENTRIES) break;
    }

    const nextStats = {
      totalFiles: Number(prevStats.totalFiles) || 0,
      totalPhotos: Number(prevStats.totalPhotos) || 0,
      totalVideos: Number(prevStats.totalVideos) || 0,
      totalUnsaved: Number(prevStats.totalUnsaved) || 0,
      byCategory: { ...(prevStats.byCategory || {}) },
      byUsername: { ...(prevStats.byUsername || {}) },
      lastDownloadAt: prevStats.lastDownloadAt || null,
    };

    for (const entry of additions) {
      nextStats.totalFiles += 1;
      if (entry.format === 'video') nextStats.totalVideos += 1;
      else nextStats.totalPhotos += 1;
      if (entry.unsaved) nextStats.totalUnsaved += 1;
      const cat = entry.category || 'media';
      nextStats.byCategory[cat] = (nextStats.byCategory[cat] || 0) + 1;
      const user = entry.username || 'instagram';
      nextStats.byUsername[user] = (nextStats.byUsername[user] || 0) + 1;
      if (!nextStats.lastDownloadAt || entry.timestamp > nextStats.lastDownloadAt) {
        nextStats.lastDownloadAt = entry.timestamp;
      }
    }

    await chrome.storage.local.set({
      [HISTORY_KEY]: merged,
      [STATS_KEY]: nextStats,
    });
  } catch {
    // Ignore local storage quota errors
  }
}

async function recordUnsaveInHistory(parentMediaId, shortcode) {
  try {
    const stored = await chrome.storage.local.get([HISTORY_KEY, STATS_KEY]);
    const existing = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    const prevStats = stored[STATS_KEY] || {
      totalFiles: 0,
      totalPhotos: 0,
      totalVideos: 0,
      totalUnsaved: 0,
      byCategory: {},
      byUsername: {},
      lastDownloadAt: null,
    };

    const pid = String(parentMediaId || '').trim();
    const sc = String(shortcode || '').trim();
    let updated = false;
    const nextHistory = existing.map((entry) => {
      if (
        !entry.unsaved &&
        ((pid && entry.parentMediaId === pid) || (sc && entry.shortcode === sc))
      ) {
        updated = true;
        return { ...entry, unsaved: true };
      }
      return entry;
    });

    const nextStats = {
      ...prevStats,
      totalUnsaved: (Number(prevStats.totalUnsaved) || 0) + 1,
    };

    await chrome.storage.local.set({
      ...(updated ? { [HISTORY_KEY]: nextHistory } : {}),
      [STATS_KEY]: nextStats,
    });
  } catch {
    // Ignore local storage errors
  }
}

const MAX_ZIP_PART_BYTES = 40 * 1024 * 1024;

const ZIP_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = ZIP_CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function uint8ToBase64(bytes) {
  const chunkSize = 0x8000;
  const chunks = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    chunks.push(String.fromCharCode.apply(null, slice));
  }
  return btoa(chunks.join(''));
}

function buildZipArchiveBytes(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  const usedNames = new Set();
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    (Math.floor(now.getSeconds() / 2) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    let cleanPath = String(entry.path || 'media.jpg').replace(/\\\\/g, '/').replace(/^\\/+/, '');
    if (usedNames.has(cleanPath)) {
      const dotIdx = cleanPath.lastIndexOf('.');
      const stem = dotIdx > 0 ? cleanPath.slice(0, dotIdx) : cleanPath;
      const ext = dotIdx > 0 ? cleanPath.slice(dotIdx) : '';
      let n = 2;
      while (usedNames.has(\`\${stem}_\${n}\${ext}\`)) n++;
      cleanPath = \`\${stem}_\${n}\${ext}\`;
    }
    usedNames.add(cleanPath);

    const nameBytes = encoder.encode(cleanPath);
    const dataBytes = entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes || 0);
    const checksum = crc32Bytes(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralDirectorySize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const centralDirectoryOffset = offset;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, centralParts.length, true);
  ev.setUint16(10, centralParts.length, true);
  ev.setUint32(12, centralDirectorySize, true);
  ev.setUint32(16, centralDirectoryOffset, true);
  ev.setUint16(20, 0, true);

  const output = new Uint8Array(offset + centralDirectorySize + eocd.length);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

function buildZipBundleFilename(source, username, itemCount, dateStr, partIndex = 1, totalParts = 1) {
  const safeSource = sanitizeSegment(source || 'batch') || 'batch';
  const safeUser = sanitizeSegment(username || 'instagram') || 'instagram';
  const safeDate = sanitizeSegment(dateStr || new Date().toISOString().slice(0, 10)) || '2026-12-12';
  const count = Math.max(1, Math.floor(itemCount || 1));
  const partSuffix = totalParts > 1 ? \`_part\${partIndex}\` : '';
  return \`rusty_squirrel_\${safeSource}_\${safeUser}_\${safeDate}_\${count}files\${partSuffix}.zip\`;
}

function isTikTokCdnUrl(rawUrl) {
  try {
    const host = new URL(String(rawUrl || '')).hostname.toLowerCase();
    return /(?:^|\\.)(?:tiktok\\.com|tiktokcdn(?:-us|-eu)?\\.com|tiktokv\\.(?:com|us))$/.test(host);
  } catch {
    return false;
  }
}

async function fetchMediaAsBytes(url, onProgress = null) {
  const CONNECT_TIMEOUT_MS = 25000;
  const STALL_TIMEOUT_MS = 20000;
  const TOTAL_TIMEOUT_MS = 90000;
  const controller = new AbortController();
  let abortReason = '';
  let connectTimer = null;
  let stallTimer = null;
  let totalTimer = null;

  const armAbort = (reason, ms) =>
    setTimeout(() => {
      abortReason = reason;
      try {
        controller.abort();
      } catch {
        // Ignore abort errors
      }
    }, ms);

  const resetStallTimer = () => {
    if (stallTimer) clearTimeout(stallTimer);
    stallTimer = armAbort('Stream stalled while downloading media', STALL_TIMEOUT_MS);
  };

  connectTimer = armAbort('Connection timed out while fetching media', CONNECT_TIMEOUT_MS);
  totalTimer = armAbort('Download exceeded maximum timeout', TOTAL_TIMEOUT_MS);

  try {
    const creds = isTikTokCdnUrl(url) ? 'include' : 'omit';
    const res = await fetch(url, { credentials: creds, signal: controller.signal });
    if (connectTimer) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
    if (!res.ok) {
      throw new Error(\`HTTP \${res.status}\`);
    }
    const contentLen = parseInt(res.headers.get('content-length') || '0', 10) || 0;
    if (typeof onProgress === 'function' && res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks = [];
      let loaded = 0;
      let lastEmit = 0;
      onProgress(0, contentLen);
      resetStallTimer();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        resetStallTimer();
        if (value && value.byteLength > 0) {
          chunks.push(value);
          loaded += value.byteLength;
          const now = Date.now();
          if (now - lastEmit >= 140) {
            lastEmit = now;
            onProgress(loaded, contentLen);
          }
        }
      }
      const merged = new Uint8Array(loaded);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      onProgress(loaded, contentLen || loaded);
      return merged;
    }
    resetStallTimer();
    const buf = await res.arrayBuffer();
    const out = new Uint8Array(buf);
    if (typeof onProgress === 'function') {
      onProgress(out.byteLength, contentLen || out.byteLength);
    }
    return out;
  } catch (err) {
    if (abortReason) {
      throw new Error(\`timeout: \${abortReason}\`);
    }
    throw err;
  } finally {
    if (connectTimer) clearTimeout(connectTimer);
    if (stallTimer) clearTimeout(stallTimer);
    if (totalTimer) clearTimeout(totalTimer);
  }
}

async function downloadMediaAsZipBundle(items, config, options = {}, tabId = null) {
  const verifyCompletion = Boolean(options.verifyCompletion);
  const source = String(options.source || 'batch');
  const validItems = (items || []).filter((item) => item?.url && !item.url.startsWith('blob:'));
  const parentTotals = new Map();
  const parentSuccess = new Map();
  const liveParentSuccess = new Map();
  const liveCompletedParents = new Set();

  for (const item of validItems) {
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (pid) parentTotals.set(pid, (parentTotals.get(pid) || 0) + 1);
  }

  const fetched = [];
  const results = [];
  const baseFolders = String(config.baseFolder || 'RustySquirrel')
    .split(/[\\\\/]/)
    .map(sanitizeFolderSegment)
    .filter(Boolean);
  const basePrefix = (baseFolders.length > 0 ? baseFolders : ['RustySquirrel']).join('/');
  let completedCount = 0;
  let processedCount = 0;

  for (let i = 0; i < validItems.length; i++) {
    const item = validItems[i];
    const relPath = buildPath(item, config);
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    try {
      const bytes = await fetchMediaAsBytesWithRetry(
        item.url,
        (loaded, total) => {
          emitFileProgress(tabId, {
            source,
            phase: 'zip_fetch',
            fileIndex: i + 1,
            totalFiles: validItems.length,
            completedCount,
            processedCount,
            completedParentsCount: liveCompletedParents.size,
            parentMediaId: pid,
            filename: relPath,
            bytesReceived: loaded,
            totalBytes: total,
          });
        },
        item.backupUrls
      );
      fetched.push({ item, pid, relPath, bytes });
      completedCount++;
      processedCount++;
      let parentCompleted = false;
      if (pid) {
        const nextParentDone = (liveParentSuccess.get(pid) || 0) + 1;
        liveParentSuccess.set(pid, nextParentDone);
        if (nextParentDone === (parentTotals.get(pid) || 0)) {
          liveCompletedParents.add(pid);
          parentCompleted = true;
        }
      }
      emitFileProgress(tabId, {
        source,
        phase: 'complete',
        fileIndex: i + 1,
        totalFiles: validItems.length,
        completedCount,
        processedCount,
        completedParentsCount: liveCompletedParents.size,
        parentMediaId: pid,
        parentCompleted,
        filename: relPath,
        bytesReceived: bytes.byteLength,
        totalBytes: bytes.byteLength,
      });
    } catch (err) {
      processedCount++;
      results.push({ id: item.id, parentMediaId: pid, filename: relPath, completed: false, error: err?.message });
      emitFileProgress(tabId, {
        source,
        phase: 'error',
        fileIndex: i + 1,
        totalFiles: validItems.length,
        completedCount,
        processedCount,
        completedParentsCount: liveCompletedParents.size,
        parentMediaId: pid,
        parentCompleted: false,
        filename: relPath,
        bytesReceived: 0,
        totalBytes: 0,
        error: err?.message || 'fetch error',
      });
    }
    if (i < validItems.length - 1) {
      await sleep(120);
    }
  }

  // Split into ~40 MB ZIP chunks so huge video batches stay safely within MV3 data-URL limits
  const chunks = [];
  let currentChunk = [];
  let currentBytes = 0;
  for (const entry of fetched) {
    if (currentChunk.length > 0 && currentBytes + entry.bytes.length > MAX_ZIP_PART_BYTES) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentBytes = 0;
    }
    currentChunk.push(entry);
    currentBytes += entry.bytes.length;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);

  const completedHistoryEntries = [];
  const zipFiles = [];
  const todayStr = new Date().toISOString().slice(0, 10);
  const uniqueUsers = new Set(fetched.map((f) => f.item.username).filter(Boolean));
  const bundleUser = uniqueUsers.size === 1 ? [...uniqueUsers][0] : 'multi_akun';

  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    const chunk = chunks[cIdx];
    const zipEntries = chunk.map((entry) => {
      let innerPath = entry.relPath;
      if (innerPath.toLowerCase().startsWith(basePrefix.toLowerCase() + '/')) {
        innerPath = innerPath.slice(basePrefix.length + 1);
      }
      return { path: innerPath || entry.relPath, bytes: entry.bytes };
    });

    const zipName = buildZipBundleFilename(
      source,
      bundleUser,
      chunk.length,
      todayStr,
      cIdx + 1,
      chunks.length
    );
    const zipRelativePath = \`\${basePrefix}/\${zipName}\`;

    try {
      emitFileProgress(tabId, {
        source,
        phase: 'zip_pack',
        fileIndex: validItems.length,
        totalFiles: validItems.length,
        completedCount,
        processedCount,
        completedParentsCount: liveCompletedParents.size,
        filename: zipName,
        bytesReceived: 0,
        totalBytes: 0,
      });
      const zipBytes = buildZipArchiveBytes(zipEntries);
      const dataUrl = \`data:application/zip;base64,\${uint8ToBase64(zipBytes)}\`;
      const downloadId = await chrome.downloads.download({
        url: dataUrl,
        filename: zipRelativePath,
        conflictAction: config.conflictAction || 'uniquify',
        saveAs: false,
      });
      const waitRes = verifyCompletion ? await waitForDownloadComplete(downloadId, 60000) : { ok: true };
      const completed = Boolean(waitRes?.ok);
      if (completed) zipFiles.push(zipRelativePath);

      for (let k = 0; k < chunk.length; k++) {
        const entry = chunk[k];
        results.push({
          id: entry.item.id,
          parentMediaId: entry.pid,
          downloadId,
          filename: \`\${zipName} -> \${entry.relPath}\`,
          completed,
        });
        if (completed) {
          if (entry.pid) parentSuccess.set(entry.pid, (parentSuccess.get(entry.pid) || 0) + 1);
          completedHistoryEntries.push({
            id: \`\${Date.now()}_\${downloadId}_\${cIdx}_\${k}\`,
            timestamp: new Date().toISOString(),
            username: String(entry.item.username || 'instagram'),
            category: String(entry.item.category || 'media'),
            shortcode: String(entry.item.shortcode || ''),
            parentMediaId: String(entry.pid),
            format: entry.item.format === 'video' ? 'video' : 'photo',
            filename: \`\${zipRelativePath} (\${entry.relPath})\`,
            source: \`\${source}:zip\`,
            unsaved: false,
          });
        }
      }
    } catch (err) {
      for (const entry of chunk) {
        results.push({
          id: entry.item.id,
          parentMediaId: entry.pid,
          filename: zipRelativePath,
          completed: false,
          error: err?.message,
        });
      }
    }
  }

  if (completedHistoryEntries.length > 0) {
    await recordDownloadHistoryAndStats(completedHistoryEntries);
  }

  const completedParentIds = [];
  for (const [pid, total] of parentTotals.entries()) {
    if ((parentSuccess.get(pid) || 0) === total) {
      completedParentIds.push(pid);
    }
  }

  const succeededCount = results.filter((r) => r.completed).length;
  return {
    results,
    succeededCount,
    failedCount: results.length - succeededCount,
    completedParentIds,
    mode: 'zip_bundle',
    zipFiles,
  };
}

async function downloadMediaList(items, options = {}, tabId = null) {
  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const config = { ...DEFAULT_CONFIG, ...(stored.rustySquirrelConfig || {}) };
  const effectiveMode = options.downloadMode || config.downloadMode || 'browser';
  const validCount = (items || []).filter((it) => it?.url && !it.url.startsWith('blob:')).length;

  // Opsi 3: Bundel 1 file .zip saat batch berisi >1 file (atau forceZip pada batch Tersimpan)
  if (effectiveMode === 'zip_bundle' && (validCount > 1 || Boolean(options.forceZip))) {
    return downloadMediaAsZipBundle(items, config, options, tabId);
  }

  const verifyCompletion = Boolean(options.verifyCompletion);
  const trackProgress = verifyCompletion || Boolean(options.trackProgress);
  const fileOffset = Math.max(0, Number(options.fileOffset) || 0);
  const batchTotalFiles = Math.max(validCount, Number(options.batchTotalFiles) || validCount);
  const source = String(options.source || 'extension');
  const results = [];
  const completedHistoryEntries = [];
  const parentTotals = new Map();
  const parentSuccess = new Map();
  const completedParentSet = new Set();

  for (const item of items) {
    if (!item?.url || item.url.startsWith('blob:')) continue;
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (pid) parentTotals.set(pid, (parentTotals.get(pid) || 0) + 1);
  }

  let validIdx = 0;
  let completedCount = 0;
  let processedCount = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item?.url || item.url.startsWith('blob:')) continue;
    validIdx++;
    const globalFileIdx = fileOffset + validIdx;
    const filename = buildPath(item, config);
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    emitFileProgress(tabId, {
      source,
      phase: 'downloading',
      fileIndex: globalFileIdx,
      totalFiles: batchTotalFiles,
      completedCount,
      processedCount,
      completedParentsCount: completedParentSet.size,
      parentMediaId: pid,
      filename,
      bytesReceived: 0,
      totalBytes: 0,
    });
    try {
      const downloadId = await chrome.downloads.download({
        url: item.url,
        filename,
        conflictAction: config.conflictAction || 'uniquify',
        saveAs: false,
      });
      const waitRes = trackProgress
        ? await waitForDownloadComplete(downloadId, 45000, (prog) => {
            emitFileProgress(tabId, {
              source,
              phase: 'downloading',
              fileIndex: globalFileIdx,
              totalFiles: batchTotalFiles,
              completedCount,
              processedCount,
              completedParentsCount: completedParentSet.size,
              parentMediaId: pid,
              filename,
              bytesReceived: prog.bytesReceived,
              totalBytes: prog.totalBytes,
            });
          })
        : { ok: true, bytesReceived: 0, totalBytes: 0 };
      const completed = Boolean(waitRes?.ok);
      processedCount++;
      let parentCompleted = false;
      results.push({ id: item.id, parentMediaId: pid, downloadId, filename, completed });
      if (completed) {
        completedCount++;
        if (pid) {
          const nextParentDone = (parentSuccess.get(pid) || 0) + 1;
          parentSuccess.set(pid, nextParentDone);
          if (nextParentDone === (parentTotals.get(pid) || 0)) {
            completedParentSet.add(pid);
            parentCompleted = true;
          }
        }
        completedHistoryEntries.push({
          id: \`\${Date.now()}_\${downloadId}_\${i}\`,
          timestamp: new Date().toISOString(),
          username: String(item.username || 'instagram'),
          category: String(item.category || 'media'),
          shortcode: String(item.shortcode || ''),
          parentMediaId: String(pid),
          format: item.format === 'video' ? 'video' : 'photo',
          filename,
          source,
          unsaved: false,
        });
      }
      emitFileProgress(tabId, {
        source,
        phase: completed ? 'complete' : 'error',
        fileIndex: globalFileIdx,
        totalFiles: batchTotalFiles,
        completedCount,
        processedCount,
        completedParentsCount: completedParentSet.size,
        parentMediaId: pid,
        parentCompleted,
        filename,
        bytesReceived: waitRes?.bytesReceived || 0,
        totalBytes: waitRes?.totalBytes || waitRes?.bytesReceived || 0,
      });
    } catch (err) {
      processedCount++;
      emitFileProgress(tabId, {
        source,
        phase: 'error',
        fileIndex: globalFileIdx,
        totalFiles: batchTotalFiles,
        completedCount,
        processedCount,
        completedParentsCount: completedParentSet.size,
        parentMediaId: pid,
        parentCompleted: false,
        filename,
        bytesReceived: 0,
        totalBytes: 0,
        error: err?.message || 'download error',
      });
      results.push({ id: item.id, parentMediaId: pid, filename, completed: false, error: err?.message });
    }
    if (i < items.length - 1) {
      await sleep(350);
    }
  }

  if (completedHistoryEntries.length > 0) {
    await recordDownloadHistoryAndStats(completedHistoryEntries);
  }

  // Hanya tandai parentMediaId siap di-unsave jika SELURUH slide postingannya benar-benar selesai diunduh
  const completedParentIds = [];
  for (const [pid, total] of parentTotals.entries()) {
    if ((parentSuccess.get(pid) || 0) === total) {
      completedParentIds.push(pid);
    }
  }

  const succeededCount = results.filter((r) => r.completed).length;
  return {
    results,
    succeededCount,
    failedCount: results.length - succeededCount,
    completedParentIds,
    mode: 'browser',
  };
}

const EXT_FS_DB_NAME = 'rusty_squirrel_ext_fs_v1';
const EXT_FS_STORE_NAME = 'handles';
const EXT_FS_HANDLE_KEY = 'targetDir';
const DIRECT_FOLDER_META_KEY = 'rustySquirrelDirectFolderMeta';

function openExtFsDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(EXT_FS_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(EXT_FS_STORE_NAME)) {
        db.createObjectStore(EXT_FS_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB unavailable'));
  });
}

async function loadExtensionDirHandle() {
  try {
    const db = await openExtFsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(EXT_FS_STORE_NAME, 'readonly');
      const req = tx.objectStore(EXT_FS_STORE_NAME).get(EXT_FS_HANDLE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function checkExtensionDirectFolderStatus() {
  try {
    const handle = await loadExtensionDirHandle();
    if (!handle) return { ok: true, granted: false, name: '' };
    const perm = await handle.queryPermission?.({ mode: 'readwrite' });
    return { ok: true, granted: perm === 'granted', name: handle.name || '' };
  } catch (err) {
    return { ok: false, granted: false, name: '', error: err?.message || 'handle check failed' };
  }
}

function normalizeRelativeFolderPartsBg(fullRelativePath, chosenFolderName) {
  const parts = String(fullRelativePath || '')
    .split(/[\\\\/]/)
    .map((seg) => seg.trim())
    .filter((seg) => Boolean(seg) && seg !== '.' && seg !== '..');
  if (parts.length === 0) return { dirs: [], filename: 'media.jpg' };
  const filename = parts.pop();
  const dirs = [...parts];
  if (
    chosenFolderName &&
    dirs.length > 0 &&
    dirs[0].toLowerCase() === String(chosenFolderName).trim().toLowerCase()
  ) {
    dirs.shift();
  }
  return { dirs, filename };
}

async function resolveUniqueFileHandleBg(dirHandle, filename, conflictAction) {
  if (conflictAction === 'overwrite') {
    return {
      fileHandle: await dirHandle.getFileHandle(filename, { create: true }),
      finalName: filename,
    };
  }
  const dotIdx = filename.lastIndexOf('.');
  const stem = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const ext = dotIdx > 0 ? filename.slice(dotIdx) : '';
  let candidate = filename;
  for (let attempt = 0; attempt < 200; attempt++) {
    try {
      await dirHandle.getFileHandle(candidate, { create: false });
      candidate = \`\${stem}_\${attempt + 1}\${ext}\`;
    } catch {
      break;
    }
  }
  return {
    fileHandle: await dirHandle.getFileHandle(candidate, { create: true }),
    finalName: candidate,
  };
}

async function fetchMediaAsBytesWithRetry(url, onProgress = null, backupUrls = []) {
  const candidates = [
    url,
    ...(Array.isArray(backupUrls)
      ? backupUrls.filter((u) => typeof u === 'string' && u && u !== url && !u.startsWith('blob:'))
      : []),
  ];
  let lastErr = null;
  for (let c = 0; c < candidates.length; c++) {
    const targetUrl = candidates[c];
    const maxAttempts = c === 0 ? 2 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fetchMediaAsBytes(targetUrl, onProgress);
      } catch (err) {
        lastErr = err;
        if (attempt < maxAttempts) await sleep(650);
      }
    }
  }
  throw lastErr || new Error('media fetch failed');
}

async function writeItemsToExtensionDirHandle(items, options = {}, tabId = null) {
  const handle = await loadExtensionDirHandle();
  if (!handle) {
    return { ok: false, needsPermission: true, error: 'No direct folder configured in Settings' };
  }
  const perm = await handle.queryPermission?.({ mode: 'readwrite' });
  if (perm !== 'granted') {
    return { ok: false, needsPermission: true, folderName: handle.name || '', error: 'Direct folder permission expired' };
  }

  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const config = { ...DEFAULT_CONFIG, ...(stored.rustySquirrelConfig || {}) };
  const source = options.source || 'direct';
  const validItems = (items || []).filter((it) => it?.url && !it.url.startsWith('blob:'));
  const fileOffset = Math.max(0, Number(options.fileOffset) || 0);
  const batchTotalFiles = Math.max(
    fileOffset + validItems.length,
    Number(options.batchTotalFiles) || validItems.length
  );

  const parentTotals = new Map();
  const parentSuccess = new Map();
  const completedParentSet = new Set();
  for (const item of validItems) {
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (pid) parentTotals.set(pid, (parentTotals.get(pid) || 0) + 1);
  }

  const results = [];
  const historyEntries = [];
  let completedCount = 0;
  let processedCount = 0;

  for (let i = 0; i < validItems.length; i++) {
    const item = validItems[i];
    const globalIdx = fileOffset + i + 1;
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    const relPath = buildPath(item, config);
    const { dirs, filename } = normalizeRelativeFolderPartsBg(relPath, handle.name);

    emitFileProgress(tabId, {
      source,
      phase: 'downloading',
      fileIndex: globalIdx,
      totalFiles: batchTotalFiles,
      completedCount,
      processedCount,
      completedParentsCount: completedParentSet.size,
      parentMediaId: pid,
      filename,
      bytesReceived: 0,
      totalBytes: 0,
    });

    try {
      const bytes = await fetchMediaAsBytesWithRetry(
        item.url,
        (loaded, total) => {
          emitFileProgress(tabId, {
            source,
            phase: 'downloading',
            fileIndex: globalIdx,
            totalFiles: batchTotalFiles,
            completedCount,
            processedCount,
            completedParentsCount: completedParentSet.size,
            parentMediaId: pid,
            filename,
            bytesReceived: loaded,
            totalBytes: total,
          });
        },
        item.backupUrls
      );

      let curDir = handle;
      for (const seg of dirs) {
        curDir = await curDir.getDirectoryHandle(seg, { create: true });
      }
      const { fileHandle, finalName } = await resolveUniqueFileHandleBg(
        curDir,
        filename,
        config.conflictAction || 'uniquify'
      );
      const writable = await fileHandle.createWritable();
      await writable.write(bytes);
      await writable.close();

      const displayPath = [handle.name, ...dirs, finalName].filter(Boolean).join('/');
      results.push({ id: item.id, parentMediaId: pid, filename: displayPath, completed: true });
      completedCount++;
      processedCount++;
      let parentCompleted = false;
      if (pid) {
        const nextParentDone = (parentSuccess.get(pid) || 0) + 1;
        parentSuccess.set(pid, nextParentDone);
        if (nextParentDone === (parentTotals.get(pid) || 0)) {
          completedParentSet.add(pid);
          parentCompleted = true;
        }
      }
      historyEntries.push({
        id: \`extdirect_\${Date.now()}_\${i}\`,
        timestamp: new Date().toISOString(),
        username: String(item.username || 'instagram'),
        category: String(item.category || 'media'),
        shortcode: String(item.shortcode || ''),
        parentMediaId: String(pid),
        format: item.format === 'video' ? 'video' : 'photo',
        filename: displayPath,
        source: \`\${source}:direct\`,
        unsaved: false,
      });
      emitFileProgress(tabId, {
        source,
        phase: 'complete',
        fileIndex: globalIdx,
        totalFiles: batchTotalFiles,
        completedCount,
        processedCount,
        completedParentsCount: completedParentSet.size,
        parentMediaId: pid,
        parentCompleted,
        filename: finalName,
        bytesReceived: bytes.byteLength,
        totalBytes: bytes.byteLength,
      });
    } catch (err) {
      processedCount++;
      const errMsg = err?.message || 'write error';
      results.push({
        id: item.id,
        parentMediaId: pid,
        filename: relPath,
        completed: false,
        error: errMsg,
      });
      emitFileProgress(tabId, {
        source,
        phase: 'error',
        fileIndex: globalIdx,
        totalFiles: batchTotalFiles,
        completedCount,
        processedCount,
        completedParentsCount: completedParentSet.size,
        parentMediaId: pid,
        parentCompleted: false,
        filename,
        bytesReceived: 0,
        totalBytes: 0,
        error: errMsg,
      });
    }
    if (i < validItems.length - 1) await sleep(160);
  }

  if (historyEntries.length > 0) {
    await recordDownloadHistoryAndStats(historyEntries);
  }

  const completedParentIds = [];
  for (const [pid, total] of parentTotals.entries()) {
    if ((parentSuccess.get(pid) || 0) === total) {
      completedParentIds.push(pid);
    }
  }

  const succeededCount = results.filter((r) => r.completed).length;
  const failedErrors = results.filter((r) => !r.completed && r.error).map((r) => r.error);
  return {
    ok: succeededCount > 0,
    results,
    succeededCount,
    failedCount: results.length - succeededCount,
    error: failedErrors.length > 0 ? failedErrors[0] : '',
    completedParentIds,
    folderName: handle.name || '',
    mode: 'direct_folder',
  };
}

function decodeDataUrlToUint8Array(dataUrl) {
  const raw = String(dataUrl || '');
  const commaIdx = raw.indexOf(',');
  if (!raw.startsWith('data:') || commaIdx < 0) {
    throw new Error('Invalid media data URL');
  }
  const meta = raw.slice(5, commaIdx);
  const body = raw.slice(commaIdx + 1);
  if (!body) {
    throw new Error('Invalid media data: empty payload');
  }
  let bytes;
  if (meta.includes(';base64')) {
    const binary = atob(body);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  } else {
    const decoded = decodeURIComponent(body);
    bytes = new TextEncoder().encode(decoded);
  }
  if (!bytes || bytes.byteLength === 0) {
    throw new Error('Invalid media data: 0 bytes');
  }
  return bytes;
}

async function saveDataUrlItem(item, dataUrl, source = 'wa_status') {
  const rawUrl = String(dataUrl || '');
  const logTag = String(source || '').startsWith('tt_') || item?.platform === 'tiktok' ? 'TT' : 'WA';
  const defaultUser = item?.platform === 'tiktok' ? 'tiktok_user' : 'whatsapp_contact';
  const defaultCat = item?.platform === 'tiktok' ? 'post' : 'status';
  if (!rawUrl.startsWith('data:') || rawUrl.indexOf(',') < 0 || rawUrl.length < 20) {
    await appendExtraDiagLog(logTag, 'ERR', 'invalid_data_url', 'Missing or empty media data URL');
    return { ok: false, code: 'invalid_data', error: 'Invalid media data' };
  }
  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const config = { ...DEFAULT_CONFIG, ...(stored.rustySquirrelConfig || {}) };
  const relPath = buildPath(item || {}, config);
  let fallbackFromDirect = false;

  if (config.downloadMode === 'direct_folder') {
    try {
      const handle = await loadExtensionDirHandle();
      const perm = await handle?.queryPermission?.({ mode: 'readwrite' });
      if (handle && perm === 'granted') {
        const bytes = decodeDataUrlToUint8Array(rawUrl);
        const { dirs, filename } = normalizeRelativeFolderPartsBg(relPath, handle.name);
        let curDir = handle;
        for (const seg of dirs) {
          curDir = await curDir.getDirectoryHandle(seg, { create: true });
        }
        const { fileHandle, finalName } = await resolveUniqueFileHandleBg(
          curDir,
          filename,
          config.conflictAction || 'uniquify'
        );
        const writable = await fileHandle.createWritable();
        try {
          await writable.write(bytes);
          await writable.close();
        } catch (writeErr) {
          try {
            await writable.abort?.();
          } catch {
            // Ignore abort errors
          }
          throw writeErr;
        }
        const displayPath = [handle.name, ...dirs, finalName].filter(Boolean).join('/');
        await recordDownloadHistoryAndStats([
          {
            id: \`data_direct_\${Date.now()}\`,
            timestamp: new Date().toISOString(),
            username: String(item?.username || defaultUser),
            category: String(item?.category || defaultCat),
            shortcode: String(item?.shortcode || ''),
            parentMediaId: String(item?.parentMediaId || item?.id || ''),
            format: item?.format === 'video' ? 'video' : 'photo',
            filename: displayPath,
            source: \`\${source}:direct\`,
            unsaved: false,
          },
        ]);
        return {
          ok: true,
          filename: displayPath,
          folderName: handle.name || '',
          mode: 'direct_folder',
          fallbackFromDirect: false,
        };
      }
      fallbackFromDirect = true;
    } catch (err) {
      fallbackFromDirect = true;
      await appendExtraDiagLog(
        logTag,
        'WARN',
        'direct_write_fallback',
        err?.message || 'Direct folder write failed, falling back to browser download'
      );
    }
  }

  try {
    const downloadId = await chrome.downloads.download({
      url: rawUrl,
      filename: relPath,
      conflictAction: config.conflictAction || 'uniquify',
      saveAs: false,
    });
    if (typeof downloadId !== 'number') {
      await appendExtraDiagLog(logTag, 'ERR', 'download_no_id', 'chrome.downloads.download returned no ID');
      return {
        ok: false,
        code: 'download_failed',
        filename: relPath,
        mode: 'browser',
        fallbackFromDirect,
        error: 'download_failed',
      };
    }
    const waitRes = await waitForDownloadComplete(downloadId, 45000);
    const completed = Boolean(waitRes?.ok);
    if (completed) {
      await recordDownloadHistoryAndStats([
        {
          id: \`data_\${Date.now()}_\${downloadId}\`,
          timestamp: new Date().toISOString(),
          username: String(item?.username || defaultUser),
          category: String(item?.category || defaultCat),
          shortcode: String(item?.shortcode || ''),
          parentMediaId: String(item?.parentMediaId || item?.id || ''),
          format: item?.format === 'video' ? 'video' : 'photo',
          filename: relPath,
          source,
          unsaved: false,
        },
      ]);
    } else {
      await appendExtraDiagLog(
        logTag,
        'ERR',
        'download_interrupted',
        waitRes?.error || 'Download did not complete'
      );
    }
    return {
      ok: completed,
      downloadId,
      filename: relPath,
      mode: 'browser',
      fallbackFromDirect,
      error: completed ? '' : waitRes?.error || 'download_failed',
    };
  } catch (err) {
    const errMsg = err?.message || 'download_failed';
    await appendExtraDiagLog('WA', 'ERR', 'download_exception', errMsg);
    return {
      ok: false,
      code: 'download_failed',
      filename: relPath,
      mode: 'browser',
      fallbackFromDirect,
      error: errMsg,
    };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender?.tab?.id ?? null;
  if (message?.type === 'RUSTY_SQUIRREL_LOG_PLATFORM_EVENT') {
    appendExtraDiagLog(message.platform, message.level, message.code, message.detail)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS') {
    syncExtraPlatformScripts({
      injectExistingTabs: Boolean(message.injectExistingTabs),
      platform: message.platform || '',
    })
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_SAVE_DATA_ITEM') {
    saveDataUrlItem(message.item, message.dataUrl, message.source || 'wa_status')
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_DOWNLOAD_BATCH') {
    downloadMediaList(message.items || [], message.options || {}, tabId)
      .then((payload) => sendResponse({ ok: true, ...payload }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_CHECK_EXT_DIR_HANDLE') {
    checkExtensionDirectFolderStatus()
      .then((status) => sendResponse(status))
      .catch((error) => sendResponse({ ok: false, granted: false, name: '', error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER') {
    (async () => {
      const baseUrl = chrome.runtime.getURL('options.html');
      const targetUrl = \`\${baseUrl}#direct-folder\`;
      try {
        const tabs = await chrome.tabs.query({ url: \`\${baseUrl}*\` });
        if (Array.isArray(tabs) && tabs.length > 0 && tabs[0]?.id != null) {
          const existingTab = tabs[0];
          await chrome.tabs.update(existingTab.id, { url: targetUrl, active: true });
          if (existingTab.windowId != null) {
            await chrome.windows.update(existingTab.windowId, { focused: true }).catch(() => {});
          }
          return { ok: true, reusedTab: true };
        }
        await chrome.tabs.create({ url: targetUrl, active: true });
        return { ok: true, reusedTab: false };
      } catch (err) {
        return { ok: false, error: err?.message || 'open_options_failed' };
      }
    })()
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH') {
    writeItemsToExtensionDirHandle(message.items || [], message.options || {}, tabId)
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_FETCH_MEDIA_BASE64') {
    const meta = message.progressMeta || null;
    const onChunk = meta
      ? (loaded, total) => {
          emitFileProgress(tabId, {
            source: meta.source || 'direct',
            phase: 'downloading',
            fileIndex: meta.fileIndex || 1,
            totalFiles: meta.totalFiles || 1,
            filename: meta.filename || 'media',
            bytesReceived: loaded,
            totalBytes: total,
          });
        }
      : null;
    fetchMediaAsBytes(message.url, onChunk)
      .then((bytes) => sendResponse({ ok: true, base64: uint8ToBase64(bytes), size: bytes.length }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_FETCH_X_TWEET') {
    (async () => {
      const tweetId = String(message.tweetId || '').trim();
      if (!/^\\d{6,24}$/.test(tweetId)) return { ok: false, error: 'invalid_tweet_id' };
      const xGranted = await hasOriginsPermission(X_HOST_ORIGINS);
      if (!xGranted) return { ok: false, error: 'x_permission_not_granted' };
      const token = ((Number(tweetId) / 1e15) * Math.PI).toString(36).replace(/(0+|\\.)/g, '').slice(0, 12) || '4';
      const url = \`https://cdn.syndication.twimg.com/tweet-result?id=\${encodeURIComponent(tweetId)}&lang=en&token=\${encodeURIComponent(token)}\`;
      const controller = new AbortController();
      const timer = setTimeout(() => {
        try { controller.abort(); } catch {}
      }, 10000);
      try {
        const res = await fetch(url, { credentials: 'omit', signal: controller.signal });
        if (!res.ok) return { ok: false, error: \`HTTP \${res.status}\` };
        const data = await res.json();
        const rawList = Array.isArray(data?.mediaDetails) ? data.mediaDetails : [];
        const media = [];
        for (let i = 0; i < rawList.length; i++) {
          const m = rawList[i];
          if (!m || typeof m !== 'object') continue;
          const mType = String(m.type || 'photo').toLowerCase();
          const width = Number(m.original_info?.width || m.width) || 0;
          const height = Number(m.original_info?.height || m.height) || 0;
          const mediaId = String(m.id_str || \`\${tweetId}_\${i + 1}\`);
          if (mType === 'video' || mType === 'animated_gif') {
            const variants = Array.isArray(m.video_info?.variants) ? m.video_info.variants : [];
            let best = null;
            for (const v of variants) {
              if (!v || String(v.content_type || '').toLowerCase() !== 'video/mp4' || !v.url) continue;
              const br = Number(v.bitrate) || 0;
              if (!best || br > best.bitrate) best = { url: String(v.url), bitrate: br };
            }
            if (best) {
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
          } else if (m.media_url_https || m.media_url) {
            try {
              const u = new URL(String(m.media_url_https || m.media_url));
              let pathname = u.pathname.replace(/:[a-z0-9_]+$/i, '');
              const extMatch = pathname.match(/\\.([a-z0-9]{2,5})$/i);
              let fmt = u.searchParams.get('format') || '';
              if (extMatch) {
                if (!fmt) fmt = extMatch[1].toLowerCase();
                pathname = pathname.slice(0, -extMatch[0].length);
              }
              if (!fmt || fmt === 'jpeg') fmt = 'jpg';
              u.pathname = pathname;
              u.searchParams.set('format', fmt);
              u.searchParams.set('name', 'orig');
              media.push({
                id: mediaId,
                format: 'photo',
                mediaType: 'photo',
                url: u.toString(),
                width,
                height,
                ext: fmt,
              });
            } catch {
              // ignore malformed media URL
            }
          }
        }
        if (media.length === 0) return { ok: false, error: 'no_media_in_syndication' };
        const user = sanitizeSegment(data?.user?.screen_name || '') || 'x_user';
        const ts = Date.parse(String(data?.created_at || ''));
        const takenAt = Number.isFinite(ts) ? new Date(ts).toISOString().slice(0, 10) : '';
        return { ok: true, tweet: { tweetId, username: user, takenAt, media } };
      } catch (err) {
        return { ok: false, error: err?.message || 'syndication_failed' };
      } finally {
        clearTimeout(timer);
      }
    })()
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_RECORD_LOCAL_DOWNLOAD') {
    recordDownloadHistoryAndStats(message.entries || [])
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_RECORD_UNSAVE') {
    recordUnsaveInHistory(message.parentMediaId, message.shortcode)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_SEND_DEBUG_LOG') {
    sendDiagnosticLogBatch(message)
      .then((res) => sendResponse(res))
      .catch((error) => sendResponse({ ok: false, error: error?.message || 'send_failed' }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_GET_TELEMETRY_STATUS') {
    sendResponse({
      ok: true,
      configured: Boolean(TELEMETRY_RUNTIME?.endpointUrl && TELEMETRY_RUNTIME?.ingestToken),
    });
    return true;
  }
  return false;
});
`;


  return backgroundJs;
}
