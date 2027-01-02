import pkg from '../../package.json' with { type: 'json' };

export type SemverBumpLevel = 'patch' | 'minor' | 'major';

const FALLBACK_BASE_VERSION = '1.22.0';
const MAX_CHROME_VERSION_PART = 65535;

/**
 * Normalizes a SemVer triplet (MAJOR.MINOR.PATCH) into a strict 3-segment string.
 * Falls back safely if package.json is still on placeholder 0.0.0 or malformed.
 */
export function normalizeSemverTriplet(raw: string | null | undefined): string {
  const match = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .match(/^(\d+)\.(\d+)\.(\d+)$/);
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
 * Validates strict 3-segment Semantic Versioning (MAJOR.MINOR.PATCH) compatible with
 * Chrome Manifest V3 (each integer 0..65535, no leading zeros, no 4th segment or suffix).
 */
export function isValidSemverVersion(version: string | null | undefined): boolean {
  const trimmed = String(version || '').trim();
  if (!trimmed) return false;
  const segments = trimmed.split('.');
  if (segments.length !== 3) return false;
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
 * Resolves the next unused 3-segment SemVer release version given `baseVersion` and existing git tags.
 * - If `v<baseVersion>` does not exist yet (e.g. `v1.8.1`), returns `1.8.1`.
 * - If `v1.8.1` (and `v1.8.2`) already exist, auto-bumps the PATCH segment -> `1.8.3`
 *   so CI releases always stay clean 3-segment SemVer and strictly increase on every push.
 */
export function resolveNextUnusedSemver(
  baseVersion: string,
  existingTags: Iterable<string>
): string {
  const normalizedBase = normalizeSemverTriplet(baseVersion);
  const taken = new Set<string>();
  for (const rawTag of existingTags) {
    const cleaned = String(rawTag || '').trim().replace(/^v/i, '');
    if (isValidSemverVersion(cleaned)) {
      taken.add(cleaned);
    }
  }

  let candidate = normalizedBase;
  let guard = 0;
  while (taken.has(candidate) && guard < 10000) {
    candidate = bumpSemverVersion(candidate, 'patch');
    guard++;
  }
  return candidate;
}

export const EXTENSION_BASE_VERSION: string = normalizeSemverTriplet(pkg.version);

/**
 * Returns the active 3-segment SemVer extension version for the current runtime:
 * 1. Explicit `EXTENSION_VERSION` override (if valid 3-segment SemVer, e.g. from CI tag check)
 * 2. `EXTENSION_BASE_VERSION` from `package.json`
 */
export function getActiveExtensionVersion(
  env?: Record<string, string | undefined>
): string {
  const runtimeEnv =
    env ??
    (typeof process !== 'undefined' && process && typeof process.env === 'object'
      ? process.env
      : undefined);

  const explicit = runtimeEnv?.EXTENSION_VERSION?.trim().replace(/^v/i, '');
  if (explicit && isValidSemverVersion(explicit)) {
    return explicit;
  }

  return EXTENSION_BASE_VERSION;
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
 * Extracts the Keep a Changelog entry body for a given 3-segment SemVer version
 * (falls back cleanly to `## [Unreleased]` if the auto-bumped patch section isn't listed yet).
 */
export function extractChangelogSection(changelog: string, version: string): string {
  const triplet = normalizeSemverTriplet(version);
  const normalized = changelog.replace(/\r\n/g, '\n');

  const extractByHeading = (headingLabel: string): string => {
    const escaped = headingLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const headingRe = new RegExp(`^## \\[${escaped}\\][^\\n]*$`, 'm');
    const match = headingRe.exec(normalized);
    if (!match) return '';
    const afterHeadingIdx = match.index + match[0].length;
    const rest = normalized.slice(afterHeadingIdx);
    const nextHeadingMatch = /\n(?=## \[)/m.exec(rest);
    return (nextHeadingMatch ? rest.slice(0, nextHeadingMatch.index) : rest).trim();
  };

  return extractByHeading(triplet) || extractByHeading('Unreleased');
}
