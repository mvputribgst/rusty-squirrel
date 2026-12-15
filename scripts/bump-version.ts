import fs from 'node:fs';
import path from 'node:path';
import {
  bumpSemverVersion,
  normalizeSemverTriplet,
  type SemverBumpLevel,
} from '../src/utils/extensionVersion.ts';

const arg = (process.argv[2] || 'patch').replace(/^--/, '').toLowerCase();
const pkgPath = path.resolve(process.cwd(), 'package.json');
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
console.log(`[Rusty Squirrel] Version bumped: ${current} -> ${nextVersion}`);
