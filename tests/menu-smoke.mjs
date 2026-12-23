import { chromium } from 'playwright';

const url = process.env.DK_URL || 'http://localhost:8766/3d/index.html';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

async function sampleCenter() {
  return await page.evaluate(() => new Promise(resolve => {
    const r = window.__dk3?.lobbyContext?.renderer || window.__dk3?.renderer;
    if (!r) return resolve({ err: 'no-renderer' });
    const orig = r.render.bind(r);
    let done = false;
    r.render = function(scene, cam) {
      const out = orig(scene, cam);
      if (!done && scene && scene.isScene) {
        done = true;
        const gl = r.getContext();
        const p = new Uint8Array(4);
        gl.readPixels(Math.floor(r.domElement.width/2), Math.floor(r.domElement.height/2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p);
        r.render = orig;
        resolve({ rgba: Array.from(p), size: [r.domElement.width, r.domElement.height] });
      }
      return out;
    };
    setTimeout(() => { try { r.render = orig; } catch {} resolve({ err: 'timeout' }); }, 1000);
  }));
}

const before = await sampleCenter();
console.log('before', JSON.stringify(before));

await page.setViewportSize({ width: 900, height: 700 });
await page.waitForTimeout(800);
const afterResize = await sampleCenter();
console.log('afterResize', JSON.stringify(afterResize));

const bad = [before, afterResize].filter(s => !s?.rgba || (s.rgba[0]===0 && s.rgba[1]===0 && s.rgba[2]===0));
if (bad.length) {
  console.error('BLACK_FRAME', JSON.stringify(bad));
  process.exit(1);
}
const fatal = errors.filter(e => /TypeError|ReferenceError|SyntaxError/.test(e));
if (fatal.length) {
  console.error('PAGE_ERRORS', fatal.join('\n'));
  process.exit(1);
}
console.log('ok');
await browser.close();
