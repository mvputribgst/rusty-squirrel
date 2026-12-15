import fs from 'node:fs';
import path from 'node:path';
import {
  bumpSemverVersion,
  normalizeSemverTriplet,
  promoteUnreleasedChangelog,
  type SemverBumpLevel,
} from '../src/utils/extensionVersion.ts';

const arg = (process.argv[2] || 'patch').replace(/^--/, '').toLowerCase();
const pkgPath = path.resolve(process.cwd(), 'package.json');
const changelogPath = path.resolve(process.cwd(), 'CHANGELOG.md');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
const current = normalizeSemverTriplet(pkg.version);

let nextVersion: string;
if (arg === 'patch' || arg === 'minor' || arg === 'major') {
  nextVersion = bumpSemverVersion(current, arg as SemverBumpLevel);
} else if (/^\d+\.\d+\.\d+$/.test(arg)) {
  nextVersion = normalizeSemverTriplet(arg);
} else {
  console.error('Usage: npm run version:bump [-- patch|minor|major|X.Y.Z]');
  process.exit(1);
}

pkg.version = nextVersion;
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

const today = new Date().toISOString().slice(0, 10);
const existingChangelog = fs.existsSync(changelogPath)
  ? fs.readFileSync(changelogPath, 'utf8')
  : '';
const updatedChangelog = promoteUnreleasedChangelog(existingChangelog, nextVersion, today);
fs.writeFileSync(changelogPath, updatedChangelog, 'utf8');

console.log(`[Rusty Squirrel] Version bumped (SemVer): ${current} -> ${nextVersion}`);
console.log(`[Rusty Squirrel] Updated CHANGELOG.md with Keep a Changelog entry [${nextVersion}] - ${today}`);
