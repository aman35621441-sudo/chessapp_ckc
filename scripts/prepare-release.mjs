import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

console.log('Running pre-release validation (typecheck, lint, tests)...');
execSync(`${npmCmd} run typecheck`, { stdio: 'inherit' });
execSync(`${npmCmd} run lint`, { stdio: 'inherit' });
execSync(`${npmCmd} test`, { stdio: 'inherit' });

console.log('\n=== OFFICIAL RELEASE WORKFLOW ===');
console.log(`Current version: ${pkg.version}`);
console.log('Official APKs MUST be signed by GitHub Actions using CKC_UPLOAD_STORE_BASE64 (never debug-signed).');
console.log(`To publish an official release after merging to master:\n  git tag v${pkg.version} && git push origin v${pkg.version}`);
