import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildExtensionZipEntries,
  generateExtensionFiles,
} from '../src/utils/extensionGenerator.ts';
import {
  EXTENSION_BASE_VERSION,
  getActiveExtensionVersion,
} from '../src/utils/extensionVersion.ts';
import { DEFAULT_FOLDER_SETTINGS } from '../src/utils/rustEngine.ts';
import { createZipArchive } from '../src/utils/zipBuilder.ts';

const outDir = path.resolve(process.cwd(), 'release-dist');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const resolvedVersion = getActiveExtensionVersion(process.env);
const rawPublicApiBase = (process.env.LOG_API_PUBLIC_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
const telemetryConfig =
  rawPublicApiBase && process.env.LOG_INGEST_SECRET?.trim()
    ? {
        endpointUrl: `${rawPublicApiBase}/api/debug-logs/ingest`,
        ingestToken: process.env.LOG_INGEST_SECRET.trim(),
      }
    : undefined;
const sourceFiles = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS, resolvedVersion, telemetryConfig);
const manifestEntry = sourceFiles.find((file) => file.path === 'manifest.json');
if (!manifestEntry) {
  throw new Error('manifest.json tidak ditemukan pada generator ekstensi.');
}

const manifest = JSON.parse(manifestEntry.content) as { version?: string; name?: string };
const version = manifest.version || resolvedVersion;
const shortSha = (process.env.GITHUB_SHA || '').slice(0, 7);

const zipEntries = buildExtensionZipEntries(DEFAULT_FOLDER_SETTINGS, version, telemetryConfig);

// Tulis folder unpacked ke release-dist/rusty-squirrel-extension/
for (const entry of zipEntries) {
  const fullPath = path.join(outDir, entry.path);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  if (typeof entry.content === 'string') {
    fs.writeFileSync(fullPath, entry.content, 'utf8');
  } else {
    fs.writeFileSync(fullPath, entry.content);
  }
}

const zipBytes = createZipArchive(zipEntries);
const stableZipName = 'rusty-squirrel-chrome-brave-extension.zip';
const versionedZipName = shortSha
  ? `rusty-squirrel-v${version}-${shortSha}.zip`
  : `rusty-squirrel-v${version}.zip`;

const stableZipPath = path.join(outDir, stableZipName);
const versionedZipPath = path.join(outDir, versionedZipName);

fs.writeFileSync(stableZipPath, zipBytes);
fs.writeFileSync(versionedZipPath, zipBytes);

const sha256 = crypto.createHash('sha256').update(zipBytes).digest('hex');
const checksumContent = `${sha256}  ${stableZipName}\n${sha256}  ${versionedZipName}\n`;
fs.writeFileSync(path.join(outDir, 'SHA256SUMS.txt'), checksumContent, 'utf8');

const buildMeta = {
  name: manifest.name || 'Rusty Squirrel',
  baseVersion: EXTENSION_BASE_VERSION,
  version,
  shortSha: shortSha || 'local',
  fileCount: zipEntries.length,
  zipBytes: zipBytes.byteLength,
  stableZipName,
  versionedZipName,
  sha256,
  builtAt: new Date().toISOString(),
};
fs.writeFileSync(path.join(outDir, 'build-meta.json'), `${JSON.stringify(buildMeta, null, 2)}\n`, 'utf8');

console.log(
  `[Rusty Squirrel] Paket ekstensi v${version} berhasil dibuat (${zipEntries.length} file, ${zipBytes.byteLength} byte).`
);
console.log(`- ${stableZipPath}`);
console.log(`- ${versionedZipPath}`);
console.log(`- SHA256: ${sha256}`);
console.log(
  telemetryConfig
    ? `- Telemetry: embedded (${rawPublicApiBase}/api/debug-logs/ingest)`
    : '- Telemetry: NOT embedded (set LOG_INGEST_SECRET & LOG_API_PUBLIC_URL to embed)'
);
