export type DiagnosticPlatform =
  | 'instagram'
  | 'facebook'
  | 'whatsapp'
  | 'threads'
  | 'x'
  | 'tiktok'
  | 'extension';

export type DiagnosticSeverity = 'info' | 'warn' | 'error';
export type DiagnosticTrigger = 'auto_error' | 'manual' | 'test';
export type DiagnosticDownloadMode = 'browser' | 'direct' | 'unknown';

export interface DiagnosticLogBatchRecord {
  batchId: string;
  platform: DiagnosticPlatform;
  extensionVersion: string;
  browser: string;
  downloadMode: DiagnosticDownloadMode;
  severity: DiagnosticSeverity;
  trigger: DiagnosticTrigger;
  sessionId: string;
  pageRoute: string;
  summary: string;
  errorCodes: string[];
  entries: string[];
  entryCount: number;
  redacted: true;
  containsPii: false;
  redactionVersion: 'v1';
  receivedAt?: string;
}

export interface RawDiagnosticLogPayload {
  batchId?: unknown;
  platform?: unknown;
  extensionVersion?: unknown;
  browser?: unknown;
  downloadMode?: unknown;
  severity?: unknown;
  trigger?: unknown;
  sessionId?: unknown;
  pageRoute?: unknown;
  summary?: unknown;
  errorCodes?: unknown;
  entries?: unknown;
}

const VALID_PLATFORMS = new Set<DiagnosticPlatform>([
  'instagram',
  'facebook',
  'whatsapp',
  'threads',
  'x',
  'tiktok',
  'extension',
]);

const VALID_SEVERITIES = new Set<DiagnosticSeverity>(['info', 'warn', 'error']);
const VALID_TRIGGERS = new Set<DiagnosticTrigger>(['auto_error', 'manual', 'test']);
const VALID_DOWNLOAD_MODES = new Set<DiagnosticDownloadMode>(['browser', 'direct', 'unknown']);

const RESERVED_ROUTE_SEGMENTS = new Set([
  'stories',
  'highlights',
  'reels',
  'reel',
  'p',
  'tv',
  'explore',
  'direct',
  'accounts',
  'watch',
  'photo',
  'video',
  'videos',
  'status',
  'post',
  'posts',
  'home',
  'search',
  'i',
  'web',
  'api',
  'graphql',
  'v1',
  'v2',
  'media',
  'feed',
  'friends',
  'following',
  'foryou',
  'discover',
  'tag',
  'tags',
  'hashtag',
  'live',
]);

/**
 * Deterministic, non-reversible 32-bit FNV-1a short pseudonym (6 hex chars)
 * keyed by session salt so two log lines referencing the same account/item
 * in one session keep referential consistency without exposing real identity.
 */
export function shortPseudonym(value: string, salt = 'rs-v1'): string {
  const input = `${salt}:${value.trim().toLowerCase()}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0').slice(0, 6);
}

/**
 * Redacts a URL while preserving high-value diagnostic structure:
 * - Hostname (e.g. instagram.com, scontent.cdninstagram.com, video.twimg.com)
 * - Route shape (stories/highlights/hl_xxx/pk_yyy, @user_xxx/video/id_yyy)
 * - Media filename extension (.mp4, .jpg, .webp, .m4a, .m3u8)
 * - Strips ALL query parameters (signed CDN tokens, oh, oe, sig, msToken, X-Bogus, etc.)
 *   and hash fragments.
 */
export function redactDiagnosticUrl(rawUrl: string, sessionSalt = 'rs-v1'): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return 'unknown';

  if (/^blob:/i.test(trimmed)) {
    const originMatch = trimmed.match(/^blob:https?:\/\/([^/\s]+)/i);
    return `blob:${originMatch ? originMatch[1].toLowerCase() : 'origin'}/<blob_id>`;
  }

  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return redactDiagnosticText(trimmed, sessionSalt).slice(0, 200);
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);
  const isCdnHost =
    /(cdn|fbcdn|cdninstagram|twimg|tiktokcdn|whatsapp\.net|scontent|akamaized|cloudfront|byteoversea|ibytedtos)/i.test(
      host
    );

  const redactedSegments: string[] = [];

  if (isCdnHost) {
    // Keep at most first structural bucket + media file extension
    const lastSeg = segments[segments.length - 1] || '';
    const extMatch = lastSeg.match(/(\.(?:mp4|m4a|mp3|mov|webm|jpg|jpeg|png|webp|heic|gif|m3u8|mpd))$/i);
    if (segments.length > 1) {
      redactedSegments.push('<cdn_path>');
    }
    if (extMatch) {
      redactedSegments.push(`media_${shortPseudonym(lastSeg, sessionSalt)}${extMatch[1].toLowerCase()}`);
    } else if (lastSeg) {
      redactedSegments.push(`asset_${shortPseudonym(lastSeg, sessionSalt)}`);
    }
  } else {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const lower = seg.toLowerCase();
      const prev = (segments[i - 1] || '').toLowerCase();

      if (RESERVED_ROUTE_SEGMENTS.has(lower)) {
        redactedSegments.push(lower);
        continue;
      }

      if (seg.startsWith('@')) {
        redactedSegments.push(`@user_${shortPseudonym(seg.slice(1), sessionSalt)}`);
        continue;
      }

      if (prev === 'highlights') {
        redactedSegments.push(`hl_${shortPseudonym(seg, sessionSalt)}`);
        continue;
      }

      if (prev === 'p' || prev === 'reel' || prev === 'reels' || prev === 'post') {
        redactedSegments.push(`code_${shortPseudonym(seg, sessionSalt)}`);
        continue;
      }

      if (prev === 'status' || prev === 'video' || prev === 'photo') {
        redactedSegments.push(`id_${shortPseudonym(seg, sessionSalt)}`);
        continue;
      }

      if (prev === 'stories') {
        if (/^\d{5,}$/.test(seg)) {
          redactedSegments.push(`id_${shortPseudonym(seg, sessionSalt)}`);
        } else {
          redactedSegments.push(`@user_${shortPseudonym(seg, sessionSalt)}`);
        }
        continue;
      }

      if (
        i >= 2 &&
        ((segments[i - 2] || '').toLowerCase() === 'stories' ||
          (segments[i - 2] || '').toLowerCase() === 'highlights')
      ) {
        redactedSegments.push(`pk_${shortPseudonym(seg, sessionSalt)}`);
        continue;
      }

      if (i === 0 && (host.includes('instagram.com') || host === 'x.com' || host.includes('twitter.com') || host.includes('facebook.com'))) {
        redactedSegments.push(`@user_${shortPseudonym(seg, sessionSalt)}`);
        continue;
      }

      if (/^\d{6,}$/.test(seg)) {
        redactedSegments.push(`id_${shortPseudonym(seg, sessionSalt)}`);
        continue;
      }

      if (seg.length > 18) {
        redactedSegments.push(`seg_${shortPseudonym(seg, sessionSalt)}`);
        continue;
      }

      redactedSegments.push(`id_${shortPseudonym(seg, sessionSalt)}`);
    }
  }

  const queryFlag = parsed.search ? '?<q_redacted>' : '';
  const pathStr = redactedSegments.length ? `/${redactedSegments.join('/')}` : '/';
  return `${host}${pathStr}${queryFlag}`.slice(0, 256);
}

/**
 * Redacts PII, secrets, cookies, tokens, local filesystem paths, captions,
 * and raw usernames from a diagnostic log string while keeping diagnostic clues
 * (error codes, HTTP statuses, resolver tiers, slide counts, CDN hostnames, extensions).
 */
export function redactDiagnosticText(rawText: string, sessionSalt = 'rs-v1'): string {
  let text = String(rawText ?? '');
  if (!text) return '';

  // Normalize line breaks to single-line entry
  text = text.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();

  // 1. Authorization headers, Bearer tokens, JWTs, API keys, ingest tokens
  text = text.replace(
    /\b(authorization|x-rusty-ingest-token|x-ig-app-id|x-csrftoken|x-fb-lsd|x-guest-token|cookie|set-cookie)\s*[:=]\s*(?:bearer\s+)?[^\s,;}"']+/gi,
    '$1=<REDACTED_SECRET>'
  );
  text = text.replace(/\bBearer\s+[A-Za-z0-9._\-~+/]+=*/gi, 'Bearer <REDACTED_TOKEN>');
  text = text.replace(/\beyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\b/g, '<REDACTED_JWT>');
  text = text.replace(/\b(?:AIza[0-9A-Za-z\-_]{25,}|ghp_[0-9A-Za-z]{20,}|sk-[0-9A-Za-z]{20,})\b/g, '<REDACTED_KEY>');

  // 2. Named secret/cookie/token key=value pairs
  text = text.replace(
    /\b(sessionid|ds_user_id|csrftoken|c_user|xs|datr|sb|fr|auth_token|ct0|twid|ttwid|msToken|X-Bogus|a_bogus|verifyFp|s_v_web_id|access_token|refresh_token|id_token|password|passwd|secret|ingestToken|api_key|apikey)\s*[:=]\s*["']?[^"'\s,;}\]]+["']?/gi,
    '$1=<REDACTED_SECRET>'
  );

  // 3. Captions / private messages / custom direct folder names
  text = text.replace(
    /\b(caption|message_text|dm_text|bio|comment_text|note_text)\s*[:=]\s*"[^"]*"/gi,
    '$1="<CAPTION_REDACTED>"'
  );
  text = text.replace(
    /\b(caption|message_text|dm_text|bio|comment_text|note_text)\s*[:=]\s*'[^']*'/gi,
    "$1='<CAPTION_REDACTED>'"
  );
  text = text.replace(
    /\b(directFolder|folderName|targetFolder|customFolder|subFolder)\s*[:=]\s*["']?[^"'\s,;}\]]+["']?/gi,
    '$1=<DIRECT_FOLDER>'
  );

  // 4. Redact URLs (both http(s) and blob:) while preserving route/CDN diagnostics
  text = text.replace(/\b(?:blob:)?https?:\/\/[^\s"'<>)\]]+/gi, (match) =>
    redactDiagnosticUrl(match, sessionSalt)
  );

  // 5. Local OS filesystem paths (Windows & macOS/Linux)
  text = text.replace(/[A-Za-z]:\\(?:Users|Documents and Settings)\\[^\s"'<>|]+/gi, '<LOCAL_PATH>');
  text = text.replace(/\/(?:Users|home)\/[A-Za-z0-9._\-]+(?:\/[^\s"'<>|]*)?/g, '<LOCAL_PATH>');

  // 6. WhatsApp JIDs, emails, phone numbers, IPs
  text = text.replace(/\b\d{6,20}@(?:s\.whatsapp\.net|c\.us|lid|g\.us)\b/gi, '<WA_JID>');
  text = text.replace(/\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g, '<EMAIL>');
  text = text.replace(/(?:\+\d{1,3}[\s\-]?)?(?:\(\d{2,4}\)[\s\-]?)?\b\d{3,4}[\s\-]\d{3,4}[\s\-]\d{3,5}\b/g, '<PHONE>');
  text = text.replace(/\b(?:\+?62|0)8\d{7,11}\b/g, '<PHONE>');
  text = text.replace(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, '<IP>');

  // 7. Standalone @usernames (avoid already-pseudonymized @user_xxxxxx)
  text = text.replace(/(^|[\s([{"'])@([A-Za-z0-9._]{2,32})\b/g, (full, lead, handle) => {
    if (/^user_[0-9a-f]{6}$/i.test(handle)) return full;
    return `${lead}@user_${shortPseudonym(handle, sessionSalt)}`;
  });

  // 8. Redact raw user/author labels like author=alice_123 or username: bob
  text = text.replace(
    /\b(username|author|handle|owner|sender|contact|profileName)\s*[:=]\s*["']?@?([A-Za-z0-9._\-]{2,40})["']?/gi,
    (_full, key, val) => {
      if (/^@?user_[0-9a-f]{6}$/i.test(val) || val === 'unknown' || val === 'none') {
        return `${key}=${val}`;
      }
      return `${key}=@user_${shortPseudonym(val, sessionSalt)}`;
    }
  );

  return text;
}

/**
 * Extracts structured diagnostic codes (e.g., IG_HL_UNRESOLVED, HTTP_403, TIER2, WATCHDOG_UNLOCK)
 * from redacted log entries for fast grouping & summary analytics.
 */
export function extractDiagnosticCodes(entries: string[]): string[] {
  const found = new Set<string>();
  for (const line of entries) {
    const upperCodes = line.match(/\b[A-Z]{2,6}_[A-Z0-9_]{2,28}\b/g) || [];
    for (const code of upperCodes) {
      if (!code.startsWith('REDACTED') && !code.startsWith('LOCAL_') && !code.startsWith('CAPTION_')) {
        found.add(code.slice(0, 64));
      }
    }
    const httpMatches = line.match(/\bHTTP[\s/:=]*([45]\d{2})\b/gi) || [];
    for (const hm of httpMatches) {
      const status = hm.match(/([45]\d{2})/)?.[1];
      if (status) found.add(`HTTP_${status}`);
    }
    const tierMatches = line.match(/\bTier\s*([0-5])\b/gi) || [];
    for (const tm of tierMatches) {
      const n = tm.match(/([0-5])/)?.[1];
      if (n) found.add(`TIER_${n}`);
    }
    if (found.size >= 20) break;
  }
  return Array.from(found).slice(0, 20);
}

/**
 * Sanitizes browser string to just family + major version (e.g. "Chrome/135", "Brave/135").
 */
export function sanitizeBrowserInfo(rawBrowser: unknown): string {
  const s = String(rawBrowser || '').trim();
  if (!s) return 'Unknown';
  const brave = s.match(/Brave\/(\d+)/i);
  if (brave) return `Brave/${brave[1]}`;
  const edg = s.match(/Edg\/(\d+)/i);
  if (edg) return `Edge/${edg[1]}`;
  const chrome = s.match(/Chrome\/(\d+)/i);
  if (chrome) return `Chrome/${chrome[1]}`;
  const firefox = s.match(/Firefox\/(\d+)/i);
  if (firefox) return `Firefox/${firefox[1]}`;
  const clean = s.replace(/[^A-Za-z0-9._/\-\s]/g, '').trim().slice(0, 32);
  return clean || 'Unknown';
}

function generateSafeId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
}

/**
 * Validates, double-redacts, and truncates any raw telemetry payload so it strictly
 * satisfies both firebase-blueprint.json and firestore.rules volumetric bounds.
 */
export function sanitizeDiagnosticBatchInput(
  raw: RawDiagnosticLogPayload
): DiagnosticLogBatchRecord {
  const rawSession =
    typeof raw.sessionId === 'string' && /^[a-zA-Z0-9_\-]{4,64}$/.test(raw.sessionId.trim())
      ? raw.sessionId.trim()
      : generateSafeId('sess');

  const rawBatchId =
    typeof raw.batchId === 'string' && /^[a-zA-Z0-9_\-]{4,128}$/.test(raw.batchId.trim())
      ? raw.batchId.trim()
      : generateSafeId('log');

  const rawPlatform = String(raw.platform || 'extension').toLowerCase().trim() as DiagnosticPlatform;
  const platform: DiagnosticPlatform = VALID_PLATFORMS.has(rawPlatform) ? rawPlatform : 'extension';

  const rawVer = String(raw.extensionVersion || '0.0.0').trim().replace(/^v/i, '');
  const extensionVersion = /^[0-9]+\.[0-9]+\.[0-9]+$/.test(rawVer) ? rawVer.slice(0, 32) : '0.0.0';

  const browser = sanitizeBrowserInfo(raw.browser).slice(0, 64);

  const rawMode = String(raw.downloadMode || 'unknown').toLowerCase().trim() as DiagnosticDownloadMode;
  const downloadMode: DiagnosticDownloadMode = VALID_DOWNLOAD_MODES.has(rawMode) ? rawMode : 'unknown';

  const rawTrigger = String(raw.trigger || 'manual').toLowerCase().trim() as DiagnosticTrigger;
  const trigger: DiagnosticTrigger = VALID_TRIGGERS.has(rawTrigger) ? rawTrigger : 'manual';

  const rawEntries = Array.isArray(raw.entries) ? raw.entries : [];
  const entries = rawEntries
    .slice(-40)
    .map((item) => {
      if (typeof item === 'string') return redactDiagnosticText(item, rawSession).slice(0, 600);
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const ts = typeof obj.ts === 'string' ? obj.ts.slice(0, 24) : '';
        const lv = typeof obj.level === 'string' ? obj.level.toUpperCase().slice(0, 8) : 'INFO';
        const msg = typeof obj.message === 'string' ? obj.message : JSON.stringify(obj);
        return redactDiagnosticText(`${ts ? `[${ts}] ` : ''}[${lv}] ${msg}`, rawSession).slice(0, 600);
      }
      return '';
    })
    .filter((line) => line.length > 0);

  if (entries.length === 0) {
    entries.push(`[INFO] [${platform}] Manual diagnostic ping (empty buffer)`);
  }

  // Derive severity from explicit input OR entries content
  const rawSeverity = String(raw.severity || '').toLowerCase().trim() as DiagnosticSeverity;
  let severity: DiagnosticSeverity = VALID_SEVERITIES.has(rawSeverity) ? rawSeverity : 'info';
  if (entries.some((e) => /\[(?:ERR|ERROR|FAIL)\]/i.test(e))) {
    severity = 'error';
  } else if (severity !== 'error' && entries.some((e) => /\[(?:WARN|WARNING)\]/i.test(e))) {
    severity = 'warn';
  }

  const pageRoute =
    typeof raw.pageRoute === 'string' && raw.pageRoute.trim()
      ? redactDiagnosticUrl(raw.pageRoute.trim(), rawSession).slice(0, 256)
      : `${platform}.local/`;

  const rawSummary =
    typeof raw.summary === 'string' && raw.summary.trim()
      ? redactDiagnosticText(raw.summary.trim(), rawSession)
      : entries[entries.length - 1];
  const summary = (rawSummary || `[${severity.toUpperCase()}] ${platform} diagnostic batch`).slice(0, 500);

  const rawCodes = Array.isArray(raw.errorCodes)
    ? raw.errorCodes
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim().replace(/[^A-Za-z0-9_\-:]/g, '').slice(0, 64))
        .filter(Boolean)
    : [];
  const mergedCodes = Array.from(new Set([...rawCodes, ...extractDiagnosticCodes(entries)])).slice(0, 20);

  return {
    batchId: rawBatchId,
    platform,
    extensionVersion,
    browser,
    downloadMode,
    severity,
    trigger,
    sessionId: rawSession,
    pageRoute,
    summary,
    errorCodes: mergedCodes,
    entries,
    entryCount: entries.length,
    redacted: true,
    containsPii: false,
    redactionVersion: 'v1',
  };
}

/**
 * Returns a self-contained browser/extension JavaScript helper string that mirrors
 * client-side redaction so sensitive tokens/PII are stripped BEFORE leaving the browser.
 */
export function buildExtensionRedactorSnippet(): string {
  return `
function rsShortHash(val, salt) {
  var input = String(salt || 'rs-v1') + ':' + String(val || '').trim().toLowerCase();
  var h = 0x811c9dc5;
  for (var i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0').slice(0, 6);
}
function rsRedactUrl(rawUrl, salt) {
  var s = String(rawUrl || '').trim();
  if (!s) return 'unknown';
  if (/^blob:/i.test(s)) {
    var om = s.match(/^blob:https?:\\/\\/([^\\/\\s]+)/i);
    return 'blob:' + (om ? om[1].toLowerCase() : 'origin') + '/<blob_id>';
  }
  try {
    var u = new URL(/^https?:\\/\\//i.test(s) ? s : 'https://' + s);
    var host = u.hostname.toLowerCase().replace(/^www\\./, '');
    var segs = u.pathname.split('/').filter(Boolean);
    var isCdn = /(cdn|fbcdn|cdninstagram|twimg|tiktokcdn|whatsapp\\.net|scontent|akamaized|cloudfront|byteoversea|ibytedtos)/i.test(host);
    var out = [];
    if (isCdn) {
      var last = segs[segs.length - 1] || '';
      var extM = last.match(/(\\.(?:mp4|m4a|mp3|mov|webm|jpg|jpeg|png|webp|heic|gif|m3u8|mpd))$/i);
      if (segs.length > 1) out.push('<cdn_path>');
      if (extM) out.push('media_' + rsShortHash(last, salt) + extM[1].toLowerCase());
      else if (last) out.push('asset_' + rsShortHash(last, salt));
    } else {
      var keep = { stories:1, highlights:1, reels:1, reel:1, p:1, tv:1, explore:1, direct:1, accounts:1, watch:1, photo:1, video:1, videos:1, status:1, post:1, posts:1, home:1, search:1, i:1, web:1, api:1, graphql:1, v1:1, v2:1, media:1, feed:1 };
      for (var i = 0; i < segs.length; i++) {
        var seg = segs[i];
        var low = seg.toLowerCase();
        var prev = (segs[i - 1] || '').toLowerCase();
        if (keep[low]) out.push(low);
        else if (seg.charAt(0) === '@') out.push('@user_' + rsShortHash(seg.slice(1), salt));
        else if (prev === 'highlights') out.push('hl_' + rsShortHash(seg, salt));
        else if (prev === 'p' || prev === 'reel' || prev === 'reels' || prev === 'post') out.push('code_' + rsShortHash(seg, salt));
        else if (prev === 'status' || prev === 'video' || prev === 'photo') out.push('id_' + rsShortHash(seg, salt));
        else if (prev === 'stories') out.push(/^\\d{5,}$/.test(seg) ? ('id_' + rsShortHash(seg, salt)) : ('@user_' + rsShortHash(seg, salt)));
        else if (i >= 2 && ((segs[i - 2] || '').toLowerCase() === 'stories' || (segs[i - 2] || '').toLowerCase() === 'highlights')) out.push('pk_' + rsShortHash(seg, salt));
        else if (i === 0 && (host.indexOf('instagram.com') >= 0 || host === 'x.com' || host.indexOf('twitter.com') >= 0 || host.indexOf('facebook.com') >= 0)) out.push('@user_' + rsShortHash(seg, salt));
        else out.push('id_' + rsShortHash(seg, salt));
      }
    }
    return (host + (out.length ? '/' + out.join('/') : '/') + (u.search ? '?<q_redacted>' : '')).slice(0, 256);
  } catch (e) {
    return s.slice(0, 120);
  }
}
function rsRedactText(raw, salt) {
  var t = String(raw || '').replace(/[\\r\\n\\t]+/g, ' ').replace(/\\s{2,}/g, ' ').trim();
  if (!t) return '';
  t = t.replace(/\\b(authorization|x-rusty-ingest-token|x-ig-app-id|x-csrftoken|x-fb-lsd|x-guest-token|cookie|set-cookie)\\s*[:=]\\s*(?:bearer\\s+)?[^\\s,;}"']+/gi, '$1=<REDACTED_SECRET>');
  t = t.replace(/\\bBearer\\s+[A-Za-z0-9._\\-~+\\/]+=*/gi, 'Bearer <REDACTED_TOKEN>');
  t = t.replace(/\\beyJ[A-Za-z0-9_\\-]{8,}\\.[A-Za-z0-9_\\-]{8,}\\.[A-Za-z0-9_\\-]{8,}\\b/g, '<REDACTED_JWT>');
  t = t.replace(/\\b(sessionid|ds_user_id|csrftoken|c_user|xs|datr|sb|fr|auth_token|ct0|twid|ttwid|msToken|X-Bogus|a_bogus|verifyFp|s_v_web_id|access_token|refresh_token|id_token|password|secret|ingestToken|api_key)\\s*[:=]\\s*["']?[^"'\\s,;}\\]]+["']?/gi, '$1=<REDACTED_SECRET>');
  t = t.replace(/\\b(caption|message_text|dm_text|bio|comment_text|note_text)\\s*[:=]\\s*"[^"]*"/gi, '$1="<CAPTION_REDACTED>"');
  t = t.replace(/\\b(directFolder|folderName|targetFolder|customFolder|subFolder)\\s*[:=]\\s*["']?[^"'\\s,;}\\]]+["']?/gi, '$1=<DIRECT_FOLDER>');
  t = t.replace(/\\b(?:blob:)?https?:\\/\\/[^\\s"'<>\\)\\]]+/gi, function(m) { return rsRedactUrl(m, salt); });
  t = t.replace(/[A-Za-z]:\\\\(?:Users|Documents and Settings)\\\\[^\\s"'<>|]+/gi, '<LOCAL_PATH>');
  t = t.replace(/\\/(?:Users|home)\\/[A-Za-z0-9._\\-]+(?:\\/[^\\s"'<>|]*)?/g, '<LOCAL_PATH>');
  t = t.replace(/\\b\\d{6,20}@(?:s\\.whatsapp\\.net|c\\.us|lid|g\\.us)\\b/gi, '<WA_JID>');
  t = t.replace(/\\b[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}\\b/g, '<EMAIL>');
  t = t.replace(/(?:\\+\\d{1,3}[\\s\\-]?)?(?:\\(\\d{2,4}\\)[\\s\\-]?)?\\b\\d{3,4}[\\s\\-]\\d{3,4}[\\s\\-]\\d{3,5}\\b/g, '<PHONE>');
  t = t.replace(/\\b(?:\\+?62|0)8\\d{7,11}\\b/g, '<PHONE>');
  t = t.replace(/\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b/g, '<IP>');
  t = t.replace(/(^|[\\s(\\[{"'])@([A-Za-z0-9._]{2,32})\\b/g, function(full, lead, h) {
    if (/^user_[0-9a-f]{6}$/i.test(h)) return full;
    return lead + '@user_' + rsShortHash(h, salt);
  });
  return t.slice(0, 600);
}
`.trim();
}
