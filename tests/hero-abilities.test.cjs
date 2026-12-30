const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const game = fs.readFileSync(path.join(root, '3d/game.js'), 'utf8');

function extractFn(name) {
  const start = game.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' exists');
  const brace = game.indexOf('{', start);
  let end = brace, depth = 0;
  do {
    if (game[end] === '{') depth++;
    if (game[end] === '}') depth--;
    end++;
  } while (depth && end < game.length);
  return game.slice(start, end);
}

test('the five heroes each have one ability with key, duration and cooldown', () => {
  const block = game.match(/const ABILITIES = \[[\s\S]*?\n\];/);
  assert.ok(block, 'ABILITIES table exists');
  const context = {};
  vm.runInNewContext(block[0] + '\nthis.ABILITIES = ABILITIES;', context);
  const abilities = context.ABILITIES;
  assert.equal(abilities.length, 5);
  const expected = [
    ['classic', 'Aeloria', 'Divine Shield', '1', 10, 30],
    ['auric', 'Tharok', 'Stone Berserker', '2', 15, 45],
    ['auricf', 'Sylvara', 'Vanish', '3', 12, 40],
    ['scout', 'Vexmourn', 'Hunter & Prey', '4', 8.4, 45],
    ['sentinel', 'Zephyrax', 'Life Barrier', '5', 10, 45],
  ];
  expected.forEach(([id, , name, key, duration, cooldown], i) => {
    assert.equal(abilities[i].id, id);
    assert.equal(abilities[i].key, key);
    assert.equal(abilities[i].name, name);
    assert.equal(abilities[i].duration, duration);
    assert.equal(abilities[i].cooldown, cooldown);
  });
});

test('currentStats applies Stone Berserker scaling while it is active', () => {
  const code = 'let ability = { id: "auric" };\n' + extractFn('currentStats') + '\nthis.out = currentStats();';
  const ctx = { state: { boons: {} }, getLoadout: () => ({ stats: { moveSpeed: 7.8, attackCooldown: 0.46, attackDamage: 16, defence: 0.2 } }) };
  vm.runInNewContext(code, ctx);
  const s = ctx.out;
  assert.equal(s.moveSpeed, 7.8, 'Stone Berserker does not slow the hero');
  assert.equal(s.attackCooldown, 0.46 * 1.15);
  assert.equal(s.attackDamage, 16 * 1.15);
  assert.equal(s.defence, 0.2);
});

test('shop boons scale damage, defence and speed without mutating the loadout', () => {
  const code = 'let ability = null;\n' + extractFn('currentStats') + '\nthis.out = currentStats();';
  const stats = { moveSpeed: 7.8, attackCooldown: 0.46, attackDamage: 16, defence: 0.2 };
  const ctx = { state: { boons: { damage: 0.2, defence: 0.08, speed: 0.12 } },
    getLoadout: () => ({ stats }) };
  vm.runInNewContext(code, ctx);
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≈ ' + b);
  close(ctx.out.attackDamage, 19.2);
  close(ctx.out.defence, 0.28);
  close(ctx.out.moveSpeed, 8.736);
  assert.equal(stats.attackDamage, 16, 'base loadout untouched');
});

test('Divine Shield blocks damage and Stone Berserker halves received damage', () => {
  assert.match(game, /if \(ability && ability\.id === 'classic'\) return; \/\/ Divine Shield: no damage while active/);
  assert.match(game, /let reduced = dmg \* \(1 - currentDefence\(\)\);/);
  assert.match(game, /if \(ability && ability\.id === 'auric'\) reduced \*= 0\.5;/);
});

test('currentDefence drops to 3% for four seconds after Vanish breaks', () => {
  assert.match(game, /function currentDefence\(\) \{[\s\S]*if \(abilityState\.breakDefence > 0\) return 0\.03;/);
  assert.match(game, /abilityState\.breakDefence = 4;/);
  assert.match(game, /if \(ability && ability\.id === 'auricf'\) breakVanish\(\);/);
});

test('Vanish fades the hero to 3% and enemies neither move nor attack', () => {
  assert.match(game, /ghost\.opacity = 0\.03; \/\/ Vanish: the hero fades to 3% opacity/);
  assert.match(game, /if \(ability && ability\.id === 'auricf'\) return; \/\/ Vanish: enemies cannot see or reach the hero/);
  assert.match(game, /const vanishActive = ability && ability\.id === 'auricf';/);
  assert.match(game, /if \(advancing && !vanishActive && \(!sight \|\| e\.retreat>0 \|\| d > e\.r \+ player\.r \+ 0\.25\)\) \{/);
  assert.match(game, /if\(e\.elite && !vanishActive && d<16/);
  assert.match(game, /const dir = focusHold \|\| vanishActive \? 0 :/);
  assert.match(game, /if \(sight && e\.fireCd <= 0 && d < 40 && !vanishActive && !focusHold && \(!dash \|\| dash\.phase === 'waiting'\)\)/);
  assert.match(game, /if \(sight && d < e\.r \+ player\.r \+ 0\.65 && e\.attackCd <= 0 && \(e\.veteran \|\| e\.hitFlash <= 0\) && !vanishActive\) \{/);
  assert.match(game, /player\.hp = Math\.min\(player\.maxHp, player\.hp \+ 2\);/);
  assert.match(game, /abilityState\.vanishRegen -= 1;/);
});

test('breaking Vanish with an attack doubles that hit', () => {
  assert.match(game, /abilityState\.stealthStrike = true; \/\/ the breaking hit deals double damage/);
  assert.match(game, /const stealthMult = abilityState\.stealthStrike \? 2 : 1;/);
  assert.match(game, /abilityState\.stealthStrike = false;/);
  assert.match(game, /\(currentStats\(\)\.attackDamage \+ \(player\.level - 1\) \* 5\) \* stealthMult/);
});

test('Stone Berserker grows the hero 8% and turns it grey while it lasts', () => {
  assert.match(game, /ch\.root\.scale\.multiplyScalar\(1\.08\); \/\/ Stone Berserker: 8% bigger/);
  assert.match(game, /stone\.color\.set\(0x8d9297\); \/\/ overall stone-grey tint/);
  assert.match(game, /ch\.root\.scale\.setScalar\(abilityState\.berserkScale\)/);
});

test('Hunter & Prey summons grey wolves that detect infinitely and move 5% faster', () => {
  assert.match(game, /const SUMMON_WOLF_SPEED = 4\.5 \* 1\.05 \* 1\.05 \* 1\.05;/);
  assert.match(game, /let best = null, bd = Infinity;/);
  assert.match(game, /const ch = imported \? makeCharacter\(imported, t\.height, t\.tint, null\) : null;/);
  assert.match(game, /speed: SUMMON_WOLF_SPEED/);
  assert.match(game, /if \(w\.char\.mixer\) w\.char\.mixer\.update\(dt\);/);
});

test('barriers are visible bubbles that follow the hero; Life Barrier turns damage into healing', () => {
  assert.match(game, /const geo = new THREE\.SphereGeometry\(radius, 32, 20\);/);
  assert.match(game, /makeBarrierMesh\(2\.6, 0xffe066\)/);
  assert.match(game, /makeBarrierMesh\(3\.4, 0x7dffb0\)/);
  assert.match(game, /abilityState\.divineShield\.mesh\.position\.set\(player\.x, (?:combatGround\(player\.x,player\.z\)\+)?1\.1, player\.z\)/);
  assert.match(game, /abilityState\.lifeBarrier\.mesh\.position\.set\(player\.x, (?:combatGround\(player\.x,player\.z\)\+)?1\.1, player\.z\)/);
  assert.match(game, /if \(ability && ability\.id === 'sentinel'\) \{[\s\S]*?player\.hp = Math\.min\(player\.maxHp, player\.hp \+ amount\);/);
});

test('Hunter & Prey summons two wolves, hits for 30 and restores 2 per kill', () => {
  assert.match(game, /for \(let i = 0; i < 2; i\+\+\)/);
  assert.match(game, /const SUMMON_WOLF_DAMAGE = 30 \* 1\.02;/);
  assert.match(game, /damageEnemy\(best, SUMMON_WOLF_DAMAGE,/);
  assert.match(game, /player\.hp = Math\.min\(player\.maxHp, player\.hp \+ 2\);/);
  assert.match(game, /ability && ability\.id === 'scout'/);
});

test('Life Barrier ticks 5 damage/s for touching enemies and heals 5/s', () => {
  assert.match(game, /damageEnemy\(e, 5,/);
  assert.match(game, /player\.hp = Math\.min\(player\.maxHp, player\.hp \+ 5\);/);
});

test('Divine Shield barrier damages enemies that touch it by 10% of attack hit', () => {
  assert.match(game, /if \(Math\.hypot\(e\.x - player\.x, e\.z - player\.z\) < b\.radius\) \{[\s\S]*damageEnemy\(e, currentStats\(\)\.attackDamage \* 0\.1,/);
});

test('ability keys 1-5 are wired to the current hero only', () => {
  assert.match(game, /} else if \(event\.key >= '1' && event\.key <= '5'\) \{/);
  assert.match(game, /const id = abilityByKey\[event\.key\];/);
  assert.match(game, /if \(id && id === getLoadout\(\)\.id\) tryAbility\(id\);/);
});

test('an on-screen ability button casts the current hero ability', () => {
  const html = fs.readFileSync(path.join(root, '3d/index.html'), 'utf8');
  assert.match(html, /<div id="btnAbility" class="tbtn"[^>]*><img id="abilityImg" class="btn-medallion"[^>]*><span id="abilityTimer"><\/span><\/div>/);
  assert.match(html, /bindControl\('btnAbility', dk => dk\.tryAbility\(\)\);/);
  assert.match(html, /\.tbtn\{width:var\(--key\);height:var\(--key\)/);
  assert.match(game, /const abilityBtn = \(\) => btnZone\('btnAbility'\);/);
  assert.match(game, /if \(inCircle\(p, abilityBtn\(\)\)\) \{ tryAbility\(\); continue; \}/);
});

test('each hero HUD theme maps to its named ability glyph', () => {
  for (const [id, glyph, name] of [
    ['classic', 'g-divine-shield', 'Divine Shield'],
    ['auric', 'g-stone-berserker', 'Stone Berserker'],
    ['auricf', 'g-vanish', 'Vanish'],
    ['scout', 'g-hunter-prey', 'Hunter & Prey'],
    ['sentinel', 'g-life-barrier', 'Life Barrier'],
  ]) {
    assert.match(game, new RegExp(id + ':\\s*\\{[^}]*ability: \\x27' + glyph + '\\x27,\\s*name: \\x27' + name + '\\x27'));
  }
  assert.match(game, /buildPlayerCharacter\(\);\r?\n  applyHudTheme\(\);/);
  assert.match(game, /glyph\.setAttribute\('href', '#' \+ theme\.ability\);/);
});

test('the ability button counts down the duration, then the greyed-out cooldown', () => {
  const html = fs.readFileSync(path.join(root, '3d/index.html'), 'utf8');
  assert.match(html, /<span id="abilityTimer"><\/span>/);
  assert.match(html, /#btnAbility\.cooling \{ opacity: 0\.12; filter: grayscale\(1\); \}/);
  assert.match(game, /abilityBtnEl\.classList\.toggle\('cooling', cooling\);/);
  assert.match(game, /const text = ability \? String\(Math\.ceil\(ability\.left\)\)/);
  assert.match(game, /: abilityCd > 0 \? String\(Math\.ceil\(abilityCd\)\) : '';/);
  assert.match(game, /abilityCd = Math\.max\(0, abilityCd - dt\);\r?\n  refreshAbilityButton\(\);/);
});

test('the ability cooldown ticks down so an ability can be cast again', () => {
  assert.match(game, /abilityCd = Math\.max\(0, abilityCd - dt\);/);
});
