const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

test('static asset references in 3d JS resolve to files on disk', () => {
  const jsFiles = walk(path.join(root, '3d')).filter(p => p.endsWith('.js'));
  const missing = [];
  const allow = new Set([
    // capital-world.js loads .json on packaged Android, .json.gz on web; only .gz is stored.
    '3d/models/capital/capital-scene.json',
  ]);
  for (const file of jsFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const re = /['"`]((?:\.{0,2}\/)?(?:(?:models|ui|textures|audio|fonts|assets)\/)[^'"`\r\n)\s]+?\.(?:glb|gltf|webp|png|jpe?g|gif|mp3|wav|ogg|m4a|bin|ktx2))(?:(?:\?[^'"`\r\n)\s]*)?)['"`]/g;
    let m;
    while ((m = re.exec(src))) {
      const ref = m[1].replace(/^\.\//, '');
      if (ref.includes('${') || ref.includes('*')) continue;
      const disk = path.normalize(path.join(root, '3d', ref));
      const rel = path.relative(root, disk).replace(/\\/g, '/');
      if (allow.has(rel)) continue;
      if (!fs.existsSync(disk)) missing.push({ file: path.relative(root, file).replace(/\\/g, '/'), ref, resolved: rel });
    }
  }
  assert.deepEqual(missing, []);
});

test('key HTML entrypoints reference existing local scripts/styles/assets', () => {
  const entrypoints = [
    '3d/index.html',
    '3d/online.html',
    '3d/battlefield.html',
    'character-select.html',
  ];
  const missing = [];
  for (const relFile of entrypoints) {
    const file = path.join(root, relFile);
    if (!fs.existsSync(file)) { missing.push({ file: relFile, ref: '(missing entrypoint)' }); continue; }
    const src = fs.readFileSync(file, 'utf8');
    const re = /\b(?:src|href)=["']([^"']+)["']/g;
    let m;
    while ((m = re.exec(src))) {
      const ref = m[1].trim();
      if (!ref || ref.startsWith('#') || /^(?:https?:|data:|mailto:|javascript:)/i.test(ref)) continue;
      if (ref.includes('${') || ref.includes('*')) continue;
      const clean = ref.split('#')[0].split('?')[0];
      if (!clean || clean.startsWith('/')) continue;
      const disk = path.normalize(path.join(path.dirname(file), clean));
      const rel = path.relative(root, disk).replace(/\\/g, '/');
      if (!fs.existsSync(disk)) missing.push({ file: relFile, ref, resolved: rel });
    }
  }
  assert.deepEqual(missing, []);
});
