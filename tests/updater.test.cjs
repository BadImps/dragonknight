'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('options offers an in-app update check wired to the native bridge', () => {
  const html = read('3d/index.html');
  assert.ok(html.includes('id="checkUpdatesBtn"'), 'options has the update button');
  assert.ok(html.includes('id="updateStatus"'), 'options shows update status');
  assert.match(html, /bridge\.checkForUpdates\(url\)/);
  assert.match(html, /dk3_server_url/, 'reuses the co-op server host');
  const activity = read('android/src/main/java/com/dragonknight/offline/MainActivity.java');
  assert.match(activity, /public void checkForUpdates\(String manifestUrl\)/);
  assert.match(activity, /Updater\.check\(MainActivity\.this, manifestUrl\)/);
});

test('the updater downloads, verifies and hands the APK to Android', () => {
  const updater = read('android/src/main/java/com/dragonknight/offline/Updater.java');
  assert.match(updater, /versionCode/);
  assert.match(updater, /token\.isEmpty\(\)\?null:token/,'public release assets download without a private token');
  assert.doesNotMatch(updater,/requestAccess\(activity\)/,'a public release does not request private repository access');
  assert.match(updater, /checksum/);
  assert.match(updater, /canRequestPackageInstalls/);
  assert.match(updater, /Intent\.ACTION_VIEW/);
  assert.match(updater, /UpdateProvider\.AUTHORITY/);
  assert.match(updater, /FLAG_GRANT_READ_URI_PERMISSION/);
  assert.match(updater, /getPackageArchiveInfo/, 'updater checks the downloaded APK signer');
  assert.match(updater, /getApkContentsSigners/, 'updater compares signing certificates');
  assert.match(updater, /showSignerMismatch/, 'signer mismatch gets a clear explanation');
  const provider = read('android/src/main/java/com/dragonknight/offline/UpdateProvider.java');
  assert.match(provider, /ParcelFileDescriptor\.open/);
  const manifest = read('android/src/main/AndroidManifest.xml');
  assert.ok(manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES'));
  assert.ok(manifest.includes('UpdateProvider'));
});

test('release builds use one configured signing key instead of ephemeral debug keys', () => {
  const gradle = read('android/build.gradle');
  assert.match(gradle, /signingConfigs\s*\{\s*release\s*\{/, 'declares a release signing config');
  assert.match(gradle, /signingConfig signingConfigs\.release/, 'release build type uses the release key');
  assert.match(gradle, /requireReleaseSigning/, 'CI can require configured signing');
  assert.match(gradle, /keystore\.properties/);
  assert.doesNotMatch(gradle, /buildTypes\s*\{\s*release\s*\{\s*signingConfig signingConfigs\.debug/,
    'release build is not unconditionally debug-signed');
  const workflow = read('.github/workflows/build-apk.yml');
  assert.match(workflow, /secrets\.ANDROID_KEYSTORE_BASE64/);
  assert.match(workflow, /secrets\.ANDROID_CERT_SHA256/);
  assert.match(workflow, /-PrequireReleaseSigning/);
  assert.match(workflow, /apksigner/);
  assert.match(workflow, /verify --print-certs/);
  assert.match(workflow, /grep -i 'certificate SHA-256 digest'/, 'parses both apksigner certificate output formats');
  const ignore = read('.gitignore');
  assert.match(ignore, /android\/keystore\.properties/);
  assert.match(ignore, /android\/\*\.jks/);
});

test('the server publishes update metadata and the APK', () => {
  const server = read('server/index.js');
  assert.match(server, /url === '\/update\.json'/);
  assert.match(server, /url === '\/Dragonknight\.apk'/);
  assert.match(server, /application\/vnd\.android\.package-archive/);
  assert.match(server, /sha256/);
});
