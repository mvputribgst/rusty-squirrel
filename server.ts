import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import {
  filterAndSortDiagnosticBatches,
  fromFirestoreRestDocument,
  SlidingWindowRateLimiter,
  summarizeDiagnosticBatches,
  toFirestoreLogBatchFields,
  verifyIngestToken,
  type FirestoreRestDocument,
} from './src/utils/logApiCore.ts';
import {
  sanitizeDiagnosticBatchInput,
  type DiagnosticLogBatchRecord,
} from './src/utils/logRedactor.ts';
import {
  DEFAULT_FOLDER_SETTINGS,
  type FolderSettings,
} from './src/utils/rustEngine.ts';
import { buildExtensionZipEntries } from './src/utils/extensionGenerator.ts';
import { getActiveExtensionVersion } from './src/utils/extensionVersion.ts';
import { createZipArchive } from './src/utils/zipBuilder.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const ROOT = process.cwd();
const SECRET_FALLBACK_FILE = path.join(ROOT, '.rusty-ingest-secret');

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const raw = fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    if (!parsed.projectId || !parsed.apiKey || !parsed.firestoreDatabaseId) {
      return null;
    }
    return {
      projectId: parsed.projectId,
      apiKey: parsed.apiKey,
      firestoreDatabaseId: parsed.firestoreDatabaseId,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves the server-side write-only ingest secret:
 * 1. Uses LOG_INGEST_SECRET env var when configured (recommended for production/CI).
 * 2. Otherwise generates a cryptographically random 32-byte hex secret once and stores
 *    it in a gitignored 0600 local file so downloaded extensions work zero-config.
 */
function resolveServerIngestSecret(): string {
  const fromEnv = String(process.env.LOG_INGEST_SECRET || '').trim();
  if (fromEnv.length >= 16) return fromEnv;

  try {
    if (fs.existsSync(SECRET_FALLBACK_FILE)) {
      const existing = fs.readFileSync(SECRET_FALLBACK_FILE, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = `rs_ing_${crypto.randomBytes(24).toString('hex')}`;
    fs.writeFileSync(SECRET_FALLBACK_FILE, `${generated}\n`, { mode: 0o600, encoding: 'utf8' });
    return generated;
  } catch {
    return `rs_ing_${crypto.randomBytes(24).toString('hex')}`;
  }
}

const SERVER_INGEST_SECRET = resolveServerIngestSecret();
const ingestRateLimiter = new SlidingWindowRateLimiter(25, 60_000);

function getFirestoreBaseUrl(cfg: FirebaseAppletConfig): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents`;
}

async function persistLogBatchToFirestore(
  cfg: FirebaseAppletConfig,
  batch: DiagnosticLogBatchRecord
): Promise<void> {
  const docName = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/extension_log_batches/${batch.batchId}`;
  const commitUrl = `${getFirestoreBaseUrl(cfg)}:commit?key=${encodeURIComponent(cfg.apiKey)}`;
  const body = {
    writes: [
      {
        update: {
          name: docName,
          fields: toFirestoreLogBatchFields(batch),
        },
        currentDocument: { exists: false },
        updateTransforms: [
          {
            fieldPath: 'receivedAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      },
    ],
  };

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firestore write failed (HTTP ${res.status}): ${errText.slice(0, 240)}`);
  }
}

async function fetchRedactedLogBatchesFromFirestore(
  cfg: FirebaseAppletConfig,
  maxFetch = 120
): Promise<DiagnosticLogBatchRecord[]> {
  const queryUrl = `${getFirestoreBaseUrl(cfg)}:runQuery?key=${encodeURIComponent(cfg.apiKey)}`;
  const structuredQuery = {
    from: [{ collectionId: 'extension_log_batches' }],
    where: {
      compositeFilter: {
        op: 'AND',
        filters: [
          {
            fieldFilter: {
              field: { fieldPath: 'redacted' },
              op: 'EQUAL',
              value: { booleanValue: true },
            },
          },
          {
            fieldFilter: {
              field: { fieldPath: 'containsPii' },
              op: 'EQUAL',
              value: { booleanValue: false },
            },
          },
        ],
      },
    },
    limit: Math.min(200, Math.max(1, maxFetch)),
  };

  const res = await fetch(queryUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firestore read failed (HTTP ${res.status}): ${errText.slice(0, 240)}`);
  }

  const rows = (await res.json()) as { document?: FirestoreRestDocument }[];
  const batches: DiagnosticLogBatchRecord[] = [];
  for (const row of rows) {
    if (!row?.document) continue;
    const parsed = fromFirestoreRestDocument(row.document);
    if (parsed) batches.push(parsed);
  }
  return batches;
}

function resolvePublicBaseUrl(req: express.Request): string {
  const explicit = String(process.env.LOG_API_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (explicit && /^https?:\/\//i.test(explicit)) return explicit;

  const originHeader = String(req.headers.origin || '').trim().replace(/\/+$/, '');
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = forwardedHost || req.get('host') || `localhost:${PORT}`;
  const proto = forwardedProto || (host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https');
  const reqBase = `${proto}://${host}`;

  const isCustomPublicDomain = (urlStr: string): boolean => {
    try {
      const u = new URL(urlStr);
      const h = u.hostname.toLowerCase();
      return (
        u.protocol === 'https:' &&
        h !== 'localhost' &&
        !h.startsWith('127.') &&
        !h.endsWith('.run.app') &&
        !h.startsWith('ais-dev-')
      );
    } catch {
      return false;
    }
  };

  if (isCustomPublicDomain(originHeader)) return originHeader;
  if (isCustomPublicDomain(reqBase)) return reqBase;

  const appUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl && /^https?:\/\//i.test(appUrl) && !appUrl.includes('MY_APP_URL')) {
    return appUrl;
  }

  return reqBase;
}

function sanitizeIncomingFolderSettings(raw: unknown): FolderSettings {
  const input = raw && typeof raw === 'object' ? (raw as Partial<FolderSettings>) : {};
  const validModes = new Set(['browser', 'direct_folder', 'zip_bundle']);
  const validTemplates = new Set([
    'username_date_shortcode',
    'date_shortcode_res',
    'username_shortcode_res',
    'shortcode_res',
  ]);
  const baseFolder = String(input.baseFolder || DEFAULT_FOLDER_SETTINGS.baseFolder)
    .replace(/[\\:*?"<>|]/g, '')
    .replace(/\.\./g, '')
    .trim()
    .slice(0, 64);

  return {
    ...DEFAULT_FOLDER_SETTINGS,
    baseFolder: baseFolder || DEFAULT_FOLDER_SETTINGS.baseFolder,
    groupByUsername:
      typeof input.groupByUsername === 'boolean'
        ? input.groupByUsername
        : DEFAULT_FOLDER_SETTINGS.groupByUsername,
    groupByCategory:
      typeof input.groupByCategory === 'boolean'
        ? input.groupByCategory
        : DEFAULT_FOLDER_SETTINGS.groupByCategory,
    groupHighlightSubfolder:
      typeof input.groupHighlightSubfolder === 'boolean'
        ? input.groupHighlightSubfolder
        : DEFAULT_FOLDER_SETTINGS.groupHighlightSubfolder,
    filenameTemplate: validTemplates.has(String(input.filenameTemplate))
      ? (input.filenameTemplate as FolderSettings['filenameTemplate'])
      : DEFAULT_FOLDER_SETTINGS.filenameTemplate,
    conflictAction:
      input.conflictAction === 'overwrite' ? 'overwrite' : DEFAULT_FOLDER_SETTINGS.conflictAction,
    downloadMode: validModes.has(String(input.downloadMode))
      ? (input.downloadMode as FolderSettings['downloadMode'])
      : DEFAULT_FOLDER_SETTINGS.downloadMode,
    alwaysSelectHighestHd:
      typeof input.alwaysSelectHighestHd === 'boolean'
        ? input.alwaysSelectHighestHd
        : DEFAULT_FOLDER_SETTINGS.alwaysSelectHighestHd,
    skipVideoOnlyPosts:
      typeof input.skipVideoOnlyPosts === 'boolean'
        ? input.skipVideoOnlyPosts
        : DEFAULT_FOLDER_SETTINGS.skipVideoOnlyPosts,
    skipCollectionUnsave:
      typeof input.skipCollectionUnsave === 'boolean'
        ? input.skipCollectionUnsave
        : DEFAULT_FOLDER_SETTINGS.skipCollectionUnsave,
    wheelSlideNavigation:
      typeof input.wheelSlideNavigation === 'boolean'
        ? input.wheelSlideNavigation
        : DEFAULT_FOLDER_SETTINGS.wheelSlideNavigation,
    defaultDarkMode:
      typeof input.defaultDarkMode === 'boolean'
        ? input.defaultDarkMode
        : DEFAULT_FOLDER_SETTINGS.defaultDarkMode,
    language: input.language === 'en' ? 'en' : 'id',
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // CORS for Chrome extension service worker & read-only API clients
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Rusty-Ingest-Token, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use('/api/debug-logs/ingest', express.json({ limit: '64kb' }));
  app.use('/api', express.json({ limit: '128kb' }));

  app.get('/api/health', (req, res) => {
    const cfg = loadFirebaseConfig();
    res.json({
      ok: true,
      firestoreConfigured: Boolean(cfg),
      publicApiBase: resolvePublicBaseUrl(req),
      version: getActiveExtensionVersion(),
    });
  });

  // Extension write-only ingest endpoint (constant-time secret verification + double-layer redaction)
  app.post('/api/debug-logs/ingest', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rl = ingestRateLimiter.check(clientIp);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ ok: false, error: 'rate_limited', retryAfterSec: rl.retryAfterSec });
      return;
    }

    const tokenHeader = req.get('x-rusty-ingest-token');
    if (!verifyIngestToken(tokenHeader, SERVER_INGEST_SECRET)) {
      res.status(401).json({ ok: false, error: 'invalid_ingest_token' });
      return;
    }

    const cfg = loadFirebaseConfig();
    if (!cfg) {
      res.status(503).json({ ok: false, error: 'firestore_not_configured' });
      return;
    }

    try {
      const sanitized = sanitizeDiagnosticBatchInput(req.body || {});
      await persistLogBatchToFirestore(cfg, sanitized);
      res.status(201).json({
        ok: true,
        batchId: sanitized.batchId,
        platform: sanitized.platform,
        severity: sanitized.severity,
        entryCount: sanitized.entryCount,
        redacted: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ingest_failed';
      console.error('[Rusty Log API] Ingest error:', msg);
      res.status(500).json({ ok: false, error: 'persist_failed' });
    }
  });

  // Direct read-only redacted diagnostic logs (no login/token needed for analysis)
  app.get('/api/debug-logs', async (req, res) => {
    const cfg = loadFirebaseConfig();
    if (!cfg) {
      res.status(503).json({ ok: false, error: 'firestore_not_configured', batches: [] });
      return;
    }

    try {
      const allBatches = await fetchRedactedLogBatchesFromFirestore(cfg, 160);
      const filtered = filterAndSortDiagnosticBatches(allBatches, {
        platform: typeof req.query.platform === 'string' ? req.query.platform : undefined,
        severity: typeof req.query.severity === 'string' ? req.query.severity : undefined,
        version: typeof req.query.version === 'string' ? req.query.version : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : 50,
      });
      res.json({
        ok: true,
        count: filtered.length,
        batches: filtered,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'read_failed';
      console.error('[Rusty Log API] Read error:', msg);
      res.status(500).json({ ok: false, error: 'read_failed', batches: [] });
    }
  });

  // Direct read-only aggregated summary (for quick triage & AI diagnostics)
  app.get('/api/debug-logs/summary', async (_req, res) => {
    const cfg = loadFirebaseConfig();
    if (!cfg) {
      res.status(503).json({ ok: false, error: 'firestore_not_configured' });
      return;
    }

    try {
      const allBatches = await fetchRedactedLogBatchesFromFirestore(cfg, 160);
      res.json({
        ok: true,
        summary: summarizeDiagnosticBatches(allBatches),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'summary_failed';
      console.error('[Rusty Log API] Summary error:', msg);
      res.status(500).json({ ok: false, error: 'summary_failed' });
    }
  });

  // Admin-only deletion (forwards caller's Firebase ID token; Firestore rules enforce isAdmin())
  app.delete('/api/debug-logs/:batchId', async (req, res) => {
    const batchId = String(req.params.batchId || '').trim();
    if (!/^[a-zA-Z0-9_\-]{4,128}$/.test(batchId)) {
      res.status(400).json({ ok: false, error: 'invalid_batch_id' });
      return;
    }

    const authHeader = String(req.get('authorization') || '').trim();
    if (!/^Bearer\s+[A-Za-z0-9._\-]+$/i.test(authHeader)) {
      res.status(401).json({ ok: false, error: 'admin_auth_required' });
      return;
    }

    const cfg = loadFirebaseConfig();
    if (!cfg) {
      res.status(503).json({ ok: false, error: 'firestore_not_configured' });
      return;
    }

    try {
      const deleteUrl = `${getFirestoreBaseUrl(cfg)}/extension_log_batches/${encodeURIComponent(batchId)}?key=${encodeURIComponent(cfg.apiKey)}`;
      const upstream = await fetch(deleteUrl, {
        method: 'DELETE',
        headers: { Authorization: authHeader },
      });
      if (!upstream.ok) {
        res.status(upstream.status === 403 ? 403 : upstream.status).json({
          ok: false,
          error: upstream.status === 403 ? 'admin_forbidden' : 'delete_failed',
        });
        return;
      }
      res.json({ ok: true, deleted: batchId });
    } catch (err) {
      console.error('[Rusty Log API] Delete error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'delete_failed' });
    }
  });

  // Zero-config Extension ZIP Packager (embeds public API endpoint + write-only secret server-side)
  app.post('/api/extension/package', (req, res) => {
    try {
      const settings = sanitizeIncomingFolderSettings(req.body?.settings ?? req.body);
      const version = getActiveExtensionVersion();
      const baseUrl = resolvePublicBaseUrl(req);
      const zipEntries = buildExtensionZipEntries(settings, version, {
        endpointUrl: `${baseUrl}/api/debug-logs/ingest`,
        ingestToken: SERVER_INGEST_SECRET,
      });
      const zipBytes = createZipArchive(zipEntries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="rusty-squirrel-chrome-brave-extension.zip"'
      );
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(zipBytes));
    } catch (err) {
      console.error('[Rusty Packager] Error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'package_failed' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Rusty Squirrel] Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
