import pkg from '../../package.json';

export type SemverBumpLevel = 'patch' | 'minor' | 'major';

const FALLBACK_BASE_VERSION = '1.8.1';
const MAX_CHROME_VERSION_PART = 65535;

/**
 * Normalizes a SemVer triplet (MAJOR.MINOR.PATCH) into a valid Chrome-safe 3-part string.
 * Falls back safely if package.json is still on placeholder 0.0.0 or malformed.
 */
export function normalizeSemverTriplet(raw: string | null | undefined): string {
  const match = String(raw || '')
    .trim()
    .match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return FALLBACK_BASE_VERSION;
  const parts = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > MAX_CHROME_VERSION_PART)) {
    return FALLBACK_BASE_VERSION;
  }
  if (parts[0] === 0 && parts[1] === 0 && parts[2] === 0) {
    return FALLBACK_BASE_VERSION;
  }
  return parts.join('.');
}

/**
 * Validates Chrome Manifest V3 `manifest.version` syntax:
 * 1 to 4 dot-separated integers, each between 0 and 65535, no leading zeros on multi-digit segments.
 */
export function isValidChromeExtensionVersion(version: string | null | undefined): boolean {
  const trimmed = String(version || '').trim();
  if (!trimmed) return false;
  const segments = trimmed.split('.');
  if (segments.length < 1 || segments.length > 4) return false;
  return segments.every((seg) => {
    if (!/^(0|[1-9]\d*)$/.test(seg)) return false;
    const num = Number(seg);
    return Number.isInteger(num) && num >= 0 && num <= MAX_CHROME_VERSION_PART;
  });
}

/**
 * Increments a MAJOR.MINOR.PATCH version cleanly.
 */
export function bumpSemverVersion(
  version: string,
  level: SemverBumpLevel = 'patch'
): string {
  const [major, minor, patch] = normalizeSemverTriplet(version).split('.').map(Number);
  if (level === 'major') return `${Math.min(MAX_CHROME_VERSION_PART, major + 1)}.0.0`;
  if (level === 'minor') return `${major}.${Math.min(MAX_CHROME_VERSION_PART, minor + 1)}.0`;
  return `${major}.${minor}.${Math.min(MAX_CHROME_VERSION_PART, patch + 1)}`;
}

/**
 * Resolves the final Chrome Manifest V3 version string.
 * - Locally (no buildNumber): returns base `MAJOR.MINOR.PATCH` (e.g. `1.8.1`).
 * - In CI (e.g. `GITHUB_RUN_NUMBER=42`): appends a valid 4th integer segment -> `1.8.1.42`,
 *   guaranteeing Chrome & Brave always see a strictly newer version on every automated build.
 */
export function resolveChromeExtensionVersion(
  baseVersion: string,
  buildNumber?: string | number | null
): string {
  const base = normalizeSemverTriplet(baseVersion);
  if (buildNumber === undefined || buildNumber === null || String(buildNumber).trim() === '') {
    return base;
  }
  const parsed = Number.parseInt(String(buildNumber).trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return base;
  }
  // Keep within Chrome's 16-bit unsigned integer segment ceiling (<= 65535)
  const bounded = parsed <= MAX_CHROME_VERSION_PART ? parsed : ((parsed - 1) % MAX_CHROME_VERSION_PART) + 1;
  return `${base}.${bounded}`;
}

export const EXTENSION_BASE_VERSION: string = normalizeSemverTriplet(pkg.version);

/**
 * Returns the active extension version for the current runtime:
 * 1. Explicit `EXTENSION_VERSION` override (if valid Chrome MV3 version)
 * 2. `EXTENSION_BASE_VERSION` + `EXTENSION_BUILD_NUMBER` or `GITHUB_RUN_NUMBER` (CI auto-increment)
 * 3. `EXTENSION_BASE_VERSION` (local & browser web studio)
 */
export function getActiveExtensionVersion(
  env?: Record<string, string | undefined>
): string {
  const runtimeEnv =
    env ??
    (typeof process !== 'undefined' && process && typeof process.env === 'object'
      ? process.env
      : undefined);

  const explicit = runtimeEnv?.EXTENSION_VERSION;
  if (explicit && isValidChromeExtensionVersion(explicit)) {
    return explicit.trim();
  }

  const buildNumber = runtimeEnv?.EXTENSION_BUILD_NUMBER || runtimeEnv?.GITHUB_RUN_NUMBER;
  return resolveChromeExtensionVersion(EXTENSION_BASE_VERSION, buildNumber);
}

/**
 * Promotes content under `## [Unreleased]` in a Keep a Changelog file into
 * a new dated Semantic Versioning section `## [<nextVersion>] - <YYYY-MM-DD>`,
 * leaving a fresh empty `## [Unreleased]` section at the top.
 */
export function promoteUnreleasedChangelog(
  changelog: string,
  nextVersion: string,
  releaseDate: string
): string {
  const version = normalizeSemverTriplet(nextVersion);
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(releaseDate.trim())
    ? releaseDate.trim()
    : new Date().toISOString().slice(0, 10);

  const normalized = changelog.replace(/\r\n/g, '\n');
  const unreleasedRe = /^## \[Unreleased\]\s*$/m;
  const match = unreleasedRe.exec(normalized);

  if (!match) {
    const header =
      '# Changelog\n\nAll notable changes to this project will be documented in this file.\n\n' +
      'The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),\n' +
      'and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).\n\n';
    return `${header}## [Unreleased]\n\n## [${version}] - ${dateStr}\n\n### Changed\n- Bump version to \`${version}\`.\n`;
  }

  const afterHeaderIdx = match.index + match[0].length;
  const rest = normalized.slice(afterHeaderIdx);
  const nextHeadingMatch = /\n(?=## \[)/m.exec(rest);
  const unreleasedBody = (nextHeadingMatch ? rest.slice(0, nextHeadingMatch.index) : rest).trim();
  const remainingReleases = nextHeadingMatch ? rest.slice(nextHeadingMatch.index).trimStart() : '';

  const promotedBody =
    unreleasedBody.length > 0
      ? unreleasedBody
      : `### Changed\n- Bump version to \`${version}\`.`;

  const prefix = normalized.slice(0, match.index);
  const suffix = remainingReleases ? `\n\n${remainingReleases}` : '\n';
  return `${prefix}## [Unreleased]\n\n## [${version}] - ${dateStr}\n\n${promotedBody}${suffix}`;
}

/**
 * Extracts the Keep a Changelog entry body for a given SemVer or 4-part Chrome version
 * (e.g. `1.8.1` or `1.8.1.42` both resolve to the `## [1.8.1]` section).
 */
export function extractChangelogSection(changelog: string, version: string): string {
  const triplet = normalizeSemverTriplet(version);
  const escaped = triplet.replace(/\./g, '\\.');
  const normalized = changelog.replace(/\r\n/g, '\n');
  const headingRe = new RegExp(`^## \\[${escaped}\\][^\\n]*$`, 'm');
  const match = headingRe.exec(normalized);
  if (!match) return '';

  const afterHeadingIdx = match.index + match[0].length;
  const rest = normalized.slice(afterHeadingIdx);
  const nextHeadingMatch = /\n(?=## \[)/m.exec(rest);
  return (nextHeadingMatch ? rest.slice(0, nextHeadingMatch.index) : rest).trim();
}

