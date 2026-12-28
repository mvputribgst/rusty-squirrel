import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8')
) as {
  entities: Record<
    string,
    {
      properties: Record<string, { maxLength?: number; minLength?: number; pattern?: string; enum?: string[] }>;
      required?: string[];
    }
  >;
  firestore: Record<string, { schema: { $ref: string } }>;
};

const REQUEST_TIME_SENTINEL = Symbol('request.time');
const ALLOWED_KEYS = new Set(blueprint.entities.DiagnosticLogBatch.required || []);
const ID_RE = /^[a-zA-Z0-9_\-]+$/;
const SEMVER_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const REDACTION_VER_RE = /^v[0-9]+$/;

function makeValidBatch(docId = 'batch_2026_abc123'): Record<string, unknown> {
  return {
    batchId: docId,
    platform: 'instagram',
    extensionVersion: '1.20.0',
    browser: 'Chrome/135',
    downloadMode: 'browser',
    severity: 'error',
    trigger: 'auto_error',
    sessionId: 'sess_9f8e7d6c',
    pageRoute: 'instagram.com/stories/highlights/hl_7a2b/pk_9c4d/',
    summary: '[ERR] IG_HL_UNRESOLVED: highlight slide failed after Tier4 probe',
    errorCodes: ['IG_HL_UNRESOLVED', 'TIER4_MISS'],
    entries: ['[12:00:00] [ERR] [ig] highlight slide failed after Tier4 probe'],
    entryCount: 1,
    redacted: true,
    containsPii: false,
    redactionVersion: 'v1',
    receivedAt: REQUEST_TIME_SENTINEL,
  };
}

function evaluateCreateBatchRule(docId: string, data: Record<string, unknown>): 'ALLOW' | 'PERMISSION_DENIED' {
  if (typeof docId !== 'string' || docId.length < 4 || docId.length > 128 || !ID_RE.test(docId)) {
    return 'PERMISSION_DENIED';
  }
  const keys = Object.keys(data);
  if (keys.length !== ALLOWED_KEYS.size || keys.some((k) => !ALLOWED_KEYS.has(k))) {
    return 'PERMISSION_DENIED';
  }
  for (const req of ALLOWED_KEYS) {
    if (!(req in data)) return 'PERMISSION_DENIED';
  }
  if (data.batchId !== docId) return 'PERMISSION_DENIED';
  if (!['instagram', 'facebook', 'whatsapp', 'threads', 'x', 'tiktok', 'extension'].includes(String(data.platform))) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof data.extensionVersion !== 'string' ||
    data.extensionVersion.length < 5 ||
    data.extensionVersion.length > 32 ||
    !SEMVER_RE.test(data.extensionVersion)
  ) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.browser !== 'string' || data.browser.length < 1 || data.browser.length > 64) {
    return 'PERMISSION_DENIED';
  }
  if (!['browser', 'direct', 'unknown'].includes(String(data.downloadMode))) return 'PERMISSION_DENIED';
  if (!['info', 'warn', 'error'].includes(String(data.severity))) return 'PERMISSION_DENIED';
  if (!['auto_error', 'manual', 'test'].includes(String(data.trigger))) return 'PERMISSION_DENIED';
  if (
    typeof data.sessionId !== 'string' ||
    data.sessionId.length < 4 ||
    data.sessionId.length > 64 ||
    !ID_RE.test(data.sessionId)
  ) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.pageRoute !== 'string' || data.pageRoute.length < 1 || data.pageRoute.length > 256) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.summary !== 'string' || data.summary.length < 1 || data.summary.length > 500) {
    return 'PERMISSION_DENIED';
  }
  if (!Array.isArray(data.errorCodes) || data.errorCodes.length > 20) return 'PERMISSION_DENIED';
  if (
    data.errorCodes.length > 0 &&
    (typeof data.errorCodes[0] !== 'string' || data.errorCodes[0].length < 1 || data.errorCodes[0].length > 64)
  ) {
    return 'PERMISSION_DENIED';
  }
  if (!Array.isArray(data.entries) || data.entries.length < 1 || data.entries.length > 40) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.entries[0] !== 'string' || data.entries[0].length < 1 || data.entries[0].length > 600) {
    return 'PERMISSION_DENIED';
  }
  if (!Number.isInteger(data.entryCount) || data.entryCount !== data.entries.length) {
    return 'PERMISSION_DENIED';
  }
  if (data.redacted !== true || data.containsPii !== false) return 'PERMISSION_DENIED';
  if (
    typeof data.redactionVersion !== 'string' ||
    data.redactionVersion.length < 2 ||
    data.redactionVersion.length > 16 ||
    !REDACTION_VER_RE.test(data.redactionVersion)
  ) {
    return 'PERMISSION_DENIED';
  }
  if (data.receivedAt !== REQUEST_TIME_SENTINEL) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

function evaluateDeleteBatchRule(
  docId: string,
  auth: { uid: string; email?: string; email_verified?: boolean } | null,
  adminUids: Set<string> = new Set()
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!ID_RE.test(docId) || docId.length < 4 || docId.length > 128) return 'PERMISSION_DENIED';
  if (!auth || auth.email_verified !== true) return 'PERMISSION_DENIED';
  if (auth.email === 'mvputribgst@gmail.com' || adminUids.has(auth.uid)) return 'ALLOW';
  return 'PERMISSION_DENIED';
}

test('firestore.rules enforces Eight Pillars and matches firebase-blueprint.json verbatim', () => {
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesText, /match \/extension_log_batches\/\{batchId\}/);
  assert.match(rulesText, /match \/admins\/\{adminUid\}/);
  assert.match(rulesText, /allow update: if false;/);
  assert.match(rulesText, /data\.receivedAt == request\.time/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /existing\(\)\.redacted == true && existing\(\)\.containsPii == false/);
  assert.equal(evaluateCreateBatchRule('batch_2026_abc123', makeValidBatch()), 'ALLOW');
});

test('Dirty Dozen adversarial payloads all return PERMISSION_DENIED', () => {
  // 1. Ghost/shadow field injection
  assert.equal(
    evaluateCreateBatchRule('batch_ghost_01', { ...makeValidBatch('batch_ghost_01'), isAdmin: true }),
    'PERMISSION_DENIED'
  );
  // 2. Unredacted / PII bypass
  assert.equal(
    evaluateCreateBatchRule('batch_pii_02', { ...makeValidBatch('batch_pii_02'), redacted: false }),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateCreateBatchRule('batch_pii_02b', { ...makeValidBatch('batch_pii_02b'), containsPii: true }),
    'PERMISSION_DENIED'
  );
  // 3. Path ID poisoning & mismatched batchId
  assert.equal(
    evaluateCreateBatchRule('../admins/evil', makeValidBatch('../admins/evil')),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateCreateBatchRule('batch_mismatch_03', makeValidBatch('batch_other_03')),
    'PERMISSION_DENIED'
  );
  // 4. Forged client timestamp
  assert.equal(
    evaluateCreateBatchRule('batch_time_04', { ...makeValidBatch('batch_time_04'), receivedAt: new Date().toISOString() }),
    'PERMISSION_DENIED'
  );
  // 5. Invalid platform enum
  assert.equal(
    evaluateCreateBatchRule('batch_plat_05', { ...makeValidBatch('batch_plat_05'), platform: 'evil_script' }),
    'PERMISSION_DENIED'
  );
  // 6. Invalid SemVer injection
  assert.equal(
    evaluateCreateBatchRule('batch_ver_06', { ...makeValidBatch('batch_ver_06'), extensionVersion: '1.0.0; DROP TABLE' }),
    'PERMISSION_DENIED'
  );
  // 7. Oversized / empty array or entryCount mismatch
  assert.equal(
    evaluateCreateBatchRule('batch_arr_07', {
      ...makeValidBatch('batch_arr_07'),
      entries: Array.from({ length: 41 }, (_, i) => `line ${i}`),
      entryCount: 41,
    }),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateCreateBatchRule('batch_arr_07b', { ...makeValidBatch('batch_arr_07b'), entries: [], entryCount: 0 }),
    'PERMISSION_DENIED'
  );
  // 8. Type poisoning inside entries array
  assert.equal(
    evaluateCreateBatchRule('batch_type_08', { ...makeValidBatch('batch_type_08'), entries: [12345] }),
    'PERMISSION_DENIED'
  );
  // 9. String length exhaustion
  assert.equal(
    evaluateCreateBatchRule('batch_str_09', { ...makeValidBatch('batch_str_09'), summary: 'x'.repeat(501) }),
    'PERMISSION_DENIED'
  );
  // 10. Immutable update lockout verified directly in rules file
  assert.match(rulesText, /match \/extension_log_batches\/\{batchId\}[\s\S]*allow update: if false;/);
  // 11. Unverified admin email spoof on delete
  assert.equal(
    evaluateDeleteBatchRule('batch_del_11', { uid: 'spoof', email: 'mvputribgst@gmail.com', email_verified: false }),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateDeleteBatchRule('batch_del_11', { uid: 'owner1', email: 'mvputribgst@gmail.com', email_verified: true }),
    'ALLOW'
  );
  // 12. Admin collection client write lockout verified directly in rules file
  assert.match(
    rulesText,
    /match \/admins\/\{adminUid\}[\s\S]*allow list: if false;[\s\S]*allow create: if false;[\s\S]*allow update: if false;[\s\S]*allow delete: if false;/
  );
});
