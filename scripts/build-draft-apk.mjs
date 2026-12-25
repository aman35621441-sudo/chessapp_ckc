import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

const env = {
  ...process.env,
  EXPO_PUBLIC_APP_CHANNEL: 'preview',
  EXPO_PUBLIC_API_BASE_URL: 'https://api.chessknightclub.in',
  ANDROID_HOME:
    process.env.ANDROID_HOME ||
    (isWin && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
      : undefined),
};

console.log('1/4 Running TypeScript, lint, and automated tests...');
execSync(`${npmCmd} run typecheck`, { stdio: 'inherit', env });
execSync(`${npmCmd} run lint`, { stdio: 'inherit', env });
execSync(`${npmCmd} test`, { stdio: 'inherit', env });

console.log('2/4 Prebuilding Android project with preview package (in.chessknightclub.app.preview)...');
execSync(`${npxCmd} expo prebuild --platform android --clean`, { stdio: 'inherit', env });

if (isWin) {
  const sdk = env.ANDROID_HOME;
  if (sdk) {
    fs.writeFileSync(path.join(root, 'android', 'local.properties'), `sdk.dir=${sdk.replace(/\\/g, '\\\\')}\n`);
  }
  const rootGradle = path.join(root, 'android', 'build.gradle');
  let rg = fs.readFileSync(rootGradle, 'utf8');
  if (!rg.includes('C:/ckc-cxx/')) {
    rg += `\nsubprojects { project ->\n  project.plugins.withId('com.android.library') {\n    project.android.externalNativeBuild.cmake.buildStagingDirectory = file("C:/ckc-cxx/\${project.name}")\n  }\n}\n`;
    fs.writeFileSync(rootGradle, rg);
  }
  const appGradle = path.join(root, 'android', 'app', 'build.gradle');
  let ag = fs.readFileSync(appGradle, 'utf8');
  if (!ag.includes('C:/x/a')) {
    ag = ag.replace(
      /namespace 'in\.chessknightclub\.app[^']*'/,
      (m) => `${m}\n    externalNativeBuild { cmake { buildStagingDirectory = file("C:/x/a") } }`,
    );
    ag = ag.replace(
      /defaultConfig \{/,
      `defaultConfig {\n        externalNativeBuild { cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=240" } }`,
    );
    fs.writeFileSync(appGradle, ag);
  }
}

console.log('3/4 Compiling preview APK via Gradle...');
const androidDir = path.join(root, 'android');
const gradlew = isWin ? 'gradlew.bat' : './gradlew';
execSync(`${gradlew} assembleRelease -PreactNativeArchitectures=arm64-v8a`, { cwd: androidDir, stdio: 'inherit', env });

const builtApk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
if (!fs.existsSync(builtApk)) {
  throw new Error(`Expected APK not found at ${builtApk}`);
}

const outDir = path.join(root, 'dist-draft');
fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outApk = path.join(outDir, `ckc-draft-${pkg.version}-${stamp}.apk`);
fs.copyFileSync(builtApk, outApk);

const buf = fs.readFileSync(outApk);
const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
const sizeMb = (buf.length / (1024 * 1024)).toFixed(2);

console.log('\n=== PRIVATE DRAFT APK READY (NOT PUBLISHED) ===');
console.log(`Version:     ${pkg.version} (preview)`);
console.log('Package ID:  in.chessknightclub.app.preview');
console.log(`File Size:   ${sizeMb} MB (${buf.length} bytes)`);
console.log(`SHA-256:     ${sha256}`);
console.log(`Location:    ${outApk}`);
