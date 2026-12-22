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
  const provider = read('android/src/main/java/com/dragonknight/offline/UpdateProvider.java');
  assert.match(provider, /ParcelFileDescriptor\.open/);
  const manifest = read('android/src/main/AndroidManifest.xml');
  assert.ok(manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES'));
  assert.ok(manifest.includes('UpdateProvider'));
});

test('the server publishes update metadata and the APK', () => {
  const server = read('server/index.js');
  assert.match(server, /url === '\/update\.json'/);
  assert.match(server, /url === '\/Dragonknight\.apk'/);
  assert.match(server, /application\/vnd\.android\.package-archive/);
  assert.match(server, /sha256/);
});
