'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createGameServer } = require('../index.js');

test('the update endpoint describes and serves the APK', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dk-update-'));
  const apk = path.join(dir, 'fake.apk');
  const bytes = Buffer.from('fake apk payload for the updater test');
  fs.writeFileSync(apk, bytes);
  const server = createGameServer({ apkPath: apk });
  const port = await server.listen(0);
  t.after(async () => {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const update = await (await fetch(`http://127.0.0.1:${port}/update.json`)).json();
  assert.ok(update.versionCode > 0, 'version comes from android/build.gradle');
  assert.match(update.versionName, /^\d+\.\d+\.\d+$/);
  assert.equal(update.apk, 'Dragonknight.apk');
  assert.equal(update.size, bytes.length);
  assert.equal(update.sha256, crypto.createHash('sha256').update(bytes).digest('hex'));

  const download = await fetch(`http://127.0.0.1:${port}/Dragonknight.apk`);
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('content-type'), 'application/vnd.android.package-archive');
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes);
});
