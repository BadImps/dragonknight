'use strict';
/* ============================================================
   Interiors & shops
   Enterable rooms built far outside the arena, plus the counter
   catalogue and purchase rules. The battlefield itself never moves:
   game.js swaps the player's collider set while they are inside.
   ============================================================ */
window.GameInteriors = (() => {
  const TAU = Math.PI * 2;
  const KINDS = ['tavern', 'smithy', 'merchant'];

  /* ---------------- shop catalogue ---------------- */
  const SHOPS = {
    guild: {name:'Wardens’ Hall',keeper:'Captain Tessa',items:[]},
    house: {name:'Lantern House',keeper:'Herbalist Fen',items:[]},
    tavern: {
      name: 'The Gilded Hearth',
      sub: 'Hot food, a warm fire and a full flask.',
      keeper: 'Innkeeper Mira',
      items: [
        { id: 'potion', name: 'Healing Potion', price: 18, effect: 'potion',
          desc: 'Refill one potion.' },
        { id: 'meal', name: 'Hot Meal', price: 12, effect: 'heal', amount: .35,
          desc: 'Recover 35% of your health.' },
        { id: 'rest', name: 'Full Rest', price: 26, effect: 'heal', amount: 1,
          desc: 'Recover all health.' },
      ],
    },
    smithy: {
      name: 'The Ember Forge',
      sub: 'Steel, sparks and honest prices.',
      keeper: 'Master Orin',
      items: [
        { id: 'whetstone', name: 'Whetstone', price: 45, effect: 'boon', stat: 'damage',
          step: .1, max: 2, desc: '+10% attack damage this run.' },
        { id: 'bracer', name: 'Iron Bracer', price: 40, effect: 'boon', stat: 'defence',
          step: .04, max: 2, desc: '+4% damage resistance this run.' },
        { id: 'potion', name: 'Healing Potion', price: 18, effect: 'potion',
          desc: 'Refill one potion.' },
      ],
    },
    merchant: {
      name: "The Wayfarer's Market",
      sub: 'Curios from every corner of the vale.',
      keeper: 'Sable the Wayfarer',
      items: [
        { id: 'potion', name: 'Healing Potion', price: 16, effect: 'potion',
          desc: 'Refill one potion.' },
        { id: 'flask', name: 'Extra Flask', price: 35, effect: 'maxPotion', max: 2,
          desc: 'Carry one more potion this run.' },
        { id: 'charm', name: 'Swift Charm', price: 30, effect: 'boon', stat: 'speed',
          step: .06, max: 2, desc: '+6% move speed this run.' },
      ],
    },
  };

  function shop(kind) { return SHOPS[kind] || SHOPS.merchant; }

  /* ---------------- which doors are shops ---------------- */
  function kindFor(key) {
    if (key === 'inn') return 'tavern';
    if (/blacksmith|sawmill/.test(key || '')) return 'smithy';
    return 'merchant';
  }

  /* Street lots already reserve their approach, so a shop door can sit just
     outside the facade without a second clearance pass. */
  function doors(plots, arenaR = 76) {
    if (!Array.isArray(plots)) return [];
    const candidates = [];
    plots.forEach((lot, i) => {
      if (!lot || !Number.isFinite(lot.door) || !Number.isFinite(lot.d)) return;
      const x = lot.x + lot.door * lot.cos + (lot.d / 2 + .62) * lot.sin;
      const z = lot.z - lot.door * lot.sin + (lot.d / 2 + .62) * lot.cos;
      if (Math.hypot(x, z) > arenaR - 1) return;
      candidates.push({ i, x, z, yaw: Math.atan2(lot.sin, lot.cos), kind: kindFor(lot.key) });
    });
    const chosen = [], taken = new Set(), used = new Set();
    for (const c of candidates) {
      if (chosen.length >= 3) break;
      if (taken.has(c.i) || used.has(c.kind)) continue;
      chosen.push(c); taken.add(c.i); used.add(c.kind);
    }
    for (const kind of KINDS) {
      if (chosen.length >= 3 || used.has(kind)) continue;
      let best = null, bestGap = -1;
      for (const c of candidates) {
        if (taken.has(c.i)) continue;
        const gap = chosen.length ? Math.min(...chosen.map(o => Math.hypot(o.x - c.x, o.z - c.z))) : 0;
        if (gap > bestGap) { bestGap = gap; best = c; }
      }
      if (!best) break;
      chosen.push({ ...best, kind }); taken.add(best.i); used.add(kind);
    }
    return chosen
      .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
      .map((c, index) => ({
        index, kind: c.kind, x: c.x, z: c.z, yaw: c.yaw, plot: c.i,
        name: shop(c.kind).name, prompt: 'Enter ' + shop(c.kind).name,
      }));
  }

  /* ---------------- geometry helpers ---------------- */
  function toonMat(color) {
    return new THREE.MeshToonMaterial({ color, gradientMap: window.Toon ? window.Toon.init() : null });
  }

  /* Soft round contact shadow, drawn once as an instanced transparent plane. */
  let aoMap = null;
  function aoTexture() {
    if (aoMap || typeof document === 'undefined') return aoMap;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,.62)');
    grad.addColorStop(.55, 'rgba(0,0,0,.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    aoMap = new THREE.CanvasTexture(canvas);
    return aoMap;
  }

  function makeBatch(root) {
    const sets = new Map();
    function part(geo, x, y, z, w, h, d, color, ry = 0, rz = 0) {
      const matrix = new THREE.Matrix4();
      matrix.compose(new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz, 'YXZ')),
        new THREE.Vector3(w, h, d));
      if (!sets.has(geo)) sets.set(geo, []);
      sets.get(geo).push({ matrix, color: new THREE.Color(color).convertSRGBToLinear() });
    }
    function flush() {
      for (const [geo, list] of sets) {
        const mesh = new THREE.InstancedMesh(geo, toonMat(0xffffff), list.length);
        list.forEach((it, i) => { mesh.setMatrixAt(i, it.matrix); mesh.setColorAt(i, it.color); });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = mesh.receiveShadow = true;
        root.add(mesh);
      }
    }
    return { part, flush };
  }

  /* ---------------- one interior room ---------------- */
  function build({ kind = 'merchant', palette = {}, origin = { x: 6000, z: 6000 } }) {
    const data = shop(kind);
    const root = new THREE.Group();
    root.name = 'interior-' + kind;
    root.position.set(origin.x, 0, origin.z);
    const colliders = [];
    const flames = [];
    const shadows = [];
    const ao = (x, z, w, d = w) => shadows.push({ x, z, w, d });
    const B = makeBatch(root);
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const drum = new THREE.CylinderGeometry(.5, .5, 1, 10);
    const ball = new THREE.IcosahedronGeometry(.5);
    const cone = new THREE.ConeGeometry(.5, 1, 8);

    // Each trade has its own shell mood; the map still tints the textiles.
    const look = {
      tavern: { plank: 0x86593a, plaster: 0xc3aa88, rug: 0x7a332c, cloth: 0x506b3a },
      smithy: { plank: 0x64462e, plaster: 0x9c8a76, rug: 0x4a3a33, cloth: 0x8a5a2e },
      merchant: { plank: 0x7d5537, plaster: 0xc0a98c, rug: 0x4a3a6b, cloth: 0x9a5638 },
      guild: { plank:0x503f39, plaster:0x8493a6, rug:0x193b74, cloth:0x24538a },
      house: { plank:0xa1653e, plaster:0xe4c794, rug:0x33604a, cloth:0x377459 },
    }[kind] || { plank: 0x7d5537, plaster: 0xb9a68d, rug: 0x6b4a3a, cloth: 0x8a5a3a };
    const wood = 0x5e3a24, dark = 0x2e1e16, plank = look.plank, plaster = look.plaster;
    const metal = 0x454a55, gold = 0xd8a24e;
    const rug = new THREE.Color(palette.roof || look.rug).lerp(new THREE.Color(look.rug), .5).getHex();
    const cloth = new THREE.Color(look.cloth).lerp(new THREE.Color(rug), .25).getHex();
    const stone = new THREE.Color(palette.wall || 0x7c7486).getHex();

    /* One small additive glow per flame, optionally with a pool on the floor. */
    function flame(x, y, z, color = 0xffb45e, size = .2, pool = false) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .75,
        blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(size, 0), mat);
      mesh.position.set(x, y, z);
      root.add(mesh);
      let poolMesh = null;
      if (pool) {
        const poolMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .14,
          blending: THREE.AdditiveBlending, depthWrite: false });
        poolMesh = new THREE.Mesh(new THREE.CircleGeometry(size * 3.2, 16), poolMat);
        poolMesh.rotation.x = -Math.PI / 2;
        poolMesh.position.set(x, .025, z);
        root.add(poolMesh);
      }
      flames.push({ mesh, base: .75, pool: poolMesh });
    }

    /* A dark apron grounds the room instead of leaving it floating in sky. */
    const groundApron = new THREE.Mesh(new THREE.PlaneGeometry(40, 36), toonMat(0x3a332b));
    groundApron.rotation.x = -Math.PI / 2;
    groundApron.position.set(0, -.22, .6);
    groundApron.receiveShadow = true;
    root.add(groundApron);

    /* floor */
    B.part(cube, 0, -.16, .6, 22, .32, 17.2, plank);
    for (let z = -7.6; z < 9; z += 1.1) B.part(cube, 0, .006, z, 21.6, .02, .05, dark);
    for (let x = -10; x <= 10; x += 2.6) B.part(cube, x, .012, .6, .05, .02, 16.8, dark);

    /* walls: the south side stays open toward the camera, like a cutaway */
    B.part(cube, 0, 2.3, -8.0, 22.4, 4.6, .5, plaster);
    B.part(cube, 0, .62, -7.72, 22.2, 1.24, .12, dark);
    B.part(cube, 0, 1.3, -7.7, 22.2, .12, .16, wood);
    B.part(cube, 0, 4.55, -7.7, 22.4, .14, .2, dark);
    for (const s of [-1, 1]) {
      B.part(cube, s * 11.0, 2.3, .6, .5, 4.6, 17.4, plaster);
      B.part(cube, s * 10.72, .62, .6, .12, 1.24, 17.4, dark);
      B.part(cube, s * 10.7, 1.3, .6, .16, .12, 17.4, wood);
      B.part(cube, s * 10.68, 4.55, .6, .2, .14, 17.4, dark);
      for (const z of [-7.4, -2.95, .15, 8.6]) B.part(cube, s * 10.66, 2.3, z, .2, 4.6, .26, dark);
      // deep-set window with mullions and side drapes
      B.part(cube, s * 10.64, 2.55, -1.4, .1, 1.55, 2.3, 0x1d2c3c);
      B.part(cube, s * 10.58, 2.55, -1.4, .06, 1.7, .08, dark);
      B.part(cube, s * 10.58, 2.55, -1.4, .06, .08, 2.45, dark);
      B.part(cube, s * 10.55, 2.55, -2.7, .08, 2.0, .4, cloth);
      B.part(cube, s * 10.55, 2.55, -.1, .08, 2.0, .4, cloth);
      B.part(cube, s * 10.55, 3.6, -1.4, .06, .08, 2.9, dark);
    }
    /* Only a beam along the far wall: the roof stays open toward the camera. */
    B.part(cube, 0, 4.72, -7.55, 22.4, .26, .34, dark);

    /* south doorway: frame only, the threshold is the way out */
    for (const s of [-1, 1]) {
      B.part(cube, s * 1.9, 1.9, 9.0, .34, 3.8, .34, dark);
      B.part(cube, s * 1.9, .2, 9.0, .54, .4, .54, stone);
    }
    B.part(cube, 0, 3.86, 9.0, 4.14, .34, .34, dark);
    B.part(cube, 0, 4.14, 9.0, 4.7, .22, .54, wood);
    B.part(cube, 0, .045, 8.9, 3.46, .09, .64, stone);
    B.part(cube, 0, .02, 7.7, 2.3, .04, 1.15, rug);

    /* centre rug with a woven border and medallion */
    B.part(cube, 0, .016, 1.3, 7.6, .03, 4.3, rug);
    B.part(cube, 0, .034, 1.3, 7.0, .02, 3.7, gold);
    B.part(cube, 0, .046, 1.3, 6.6, .02, 3.3, rug);
    B.part(cube, 0, .058, 1.3, 2.3, .02, 2.3, cloth, Math.PI / 4);
    B.part(cube, 0, .07, 1.3, 1.7, .02, 1.7, rug, Math.PI / 4);

    /* counter and back shelf */
    B.part(cube, 0, .55, -4.4, 5.2, 1.1, .85, wood);
    B.part(cube, 0, 1.17, -4.4, 5.7, .14, 1.05, dark);
    B.part(cube, 0, .18, -3.92, 5.2, .1, .12, dark);
    for (let x = -2.2; x <= 2.2; x += 1.1) B.part(cube, x, .55, -3.95, .07, .9, .05, gold);
    colliders.push({ x: 0, z: -4.4, hx: 2.85, hz: .55 });
    ao(0, -4.4, 6.3, 1.6);
    B.part(cube, 0, 1.55, -7.45, 7.4, 2.8, .42, dark);
    for (const y of [.5, 1.2, 1.9, 2.6]) B.part(cube, 0, y, -7.28, 7.2, .09, .34, wood);
    colliders.push({ x: 0, z: -7.45, hx: 3.7, hz: .35 });
    ao(0, -7.45, 7.9, 1.1);
    for (let i = 0; i < 12; i++) {
      const x = -3.2 + (i % 6) * 1.28, y = [.86, 1.56, 2.26][Math.floor(i / 6)],
        h = .34 + (i % 3) * .09;
      B.part(drum, x, y, -7.18, .16, h, .16,
        [0x8a2f35, 0x3c6b4f, 0x315a86, 0xc39a4a][i % 4]);
    }
    /* banner over the shelf */
    B.part(cube, 0, 3.7, -7.62, 3.2, 1.0, .06, cloth);
    B.part(cube, 0, 3.24, -7.58, 3.5, .1, .1, gold);
    B.part(ball, 0, 3.7, -7.52, .34, .4, .1, gold);

    /* wall hangings break up the plaster */
    function tapestry(x, y, z, w, h, color, ry = 0) {
      B.part(cube, x, y, z, w, h, .06, color, ry);
      B.part(cube, x, y + h / 2 + .1, z, w + .24, .12, .08, gold, ry);
      B.part(cube, x, y - h / 2 - .1, z, w + .24, .12, .08, gold, ry);
      B.part(ball, x, y - h / 2 - .26, z, .22, .3, .08, gold, ry);
    }
    tapestry(-8.1, 2.9, -7.68, 1.9, 2.3, cloth);
    tapestry(8.1, 2.9, -7.68, 1.9, 2.3, rug);
    tapestry(-10.55, 2.75, 4.2, 2.0, 2.4, rug, Math.PI / 2);
    tapestry(10.55, 2.75, 4.2, 2.0, 2.4, cloth, Math.PI / 2);

    /* a pair of painted shields and bundles of drying herbs */
    for (const [s, color] of [[-1, rug], [1, cloth]]) {
      B.part(cone, s * 10.5, 2.7, 2.0, 1.0, .55, .16, color, Math.PI / 2, Math.PI);
      B.part(cube, s * 10.42, 2.7, 2.0, .1, .5, .12, gold, Math.PI / 2);
    }
    for (let i = 0; i < 5; i++) {
      const x = -2.4 + i * 1.2;
      B.part(cone, x, 3.15, -7.3, .26, .55, .2, 0x5d7a3a);
      B.part(cube, x, 3.48, -7.3, .06, .2, .06, gold);
    }

    /* keeper behind the counter */
    const keeper = new THREE.Group();
    keeper.name = data.keeper;
    keeper.position.set(0, 0, -5.65);
    root.add(keeper);
    const robeColor = {smithy:0x5b3a26,tavern:0x3f5b3a,guild:0x204d86,house:0x237055}[kind] || 0x4b3a63;
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(.34, .48, 1.3, 10), toonMat(robeColor));
    robe.position.y = .68; robe.castShadow = true; keeper.add(robe);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(.41,.32,.6,8), toonMat(robeColor));
    torso.position.y = 1.36; torso.castShadow = true; keeper.add(torso);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(.33, .33, .1, 10), toonMat(gold));
    belt.position.y = .98; keeper.add(belt);
    const head = new THREE.Group();
    head.position.y = 1.79; keeper.add(head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(.29, 10, 8), toonMat(0xd9a06b));
    face.castShadow = true; head.add(face);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(.038, 6, 5), toonMat(0x241a14));
      eye.position.set(s * .102, .02, .26);eye.scale.y=1.5;head.add(eye);
    }
    const hood = new THREE.Mesh(new THREE.SphereGeometry(.335,10,5,0,Math.PI*2,0,1.76), toonMat(
      {smithy:0x3a2a20,tavern:0x6b4a2c,guild:0xad4828,house:0xcdb691}[kind] || 0x2f2740));
    hood.position.set(0,.126,-.04);hood.scale.y=.76;hood.rotation.x=-.19;head.add(hood);
    const collar=new THREE.Mesh(new THREE.CylinderGeometry(.24,.43,.16,10),toonMat(kind==='guild'?0x354567:cloth));
    collar.position.y=1.57;keeper.add(collar);
    const brooch=new THREE.Mesh(new THREE.OctahedronGeometry(.096),toonMat(gold));
    brooch.position.set(0,1.49,.414);keeper.add(brooch);
    for(const side of [-1,1]){
      const lock=new THREE.Mesh(new THREE.IcosahedronGeometry(.16),hood.material);
      lock.position.set(.268*side,.015,-.056);lock.scale.set(.66,kind==='smithy'?1:1.74,1.14);head.add(lock);
      const shoulder=new THREE.Mesh(new THREE.DodecahedronGeometry(.227),toonMat(kind==='guild'?0x506792:robeColor));
      shoulder.position.set(.383*side,1.47,0);keeper.add(shoulder);
      const trim=new THREE.Mesh(new THREE.CylinderGeometry(.18,.2,.055,8),toonMat(gold));
      trim.position.set(.398*side,1.38,0);keeper.add(trim);
    }
    if(kind==='smithy'){
      const beard=new THREE.Mesh(new THREE.CylinderGeometry(.265,.11,.32,7),hood.material);
      beard.position.set(0,-.22,.109);head.add(beard);
    }else{
      const knot=new THREE.Mesh(new THREE.DodecahedronGeometry(.199),hood.material);
      knot.position.set(0,.29,-.24);head.add(knot);
      const band=new THREE.Mesh(new THREE.CylinderGeometry(.328,.334,.054,10),toonMat(gold));
      band.position.set(0,.16,-.04);head.add(band);
    }
    const apron = new THREE.Mesh(new THREE.BoxGeometry(.5, .82, .06), toonMat(
      kind === 'smithy' ? 0x4a2f20 : 0xe6dcc4));
    apron.position.set(0, .92, .3); keeper.add(apron);
    const arms = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * .38, 1.55, 0);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(.11,.09,.52,8), toonMat(robeColor));
      arm.position.y = -.24; arm.castShadow = true; pivot.add(arm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), toonMat(0xd9a06b));
      hand.position.y = -.52; pivot.add(hand);
      pivot.rotation.z = s * .12;
      keeper.add(pivot); arms.push(pivot);
    }
    const tool = kind === 'smithy'
      ? new THREE.Group()
      : new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .13, 8), toonMat(gold));
    if (kind === 'smithy') {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(.05, .4, .05), toonMat(0x7a4a28));
      handle.rotation.z = .5; tool.add(handle);
      const headMesh = new THREE.Mesh(new THREE.BoxGeometry(.2, .1, .1), toonMat(metal));
      headMesh.position.set(-.15, .22, 0); headMesh.rotation.z = .5; tool.add(headMesh);
    }
    tool.position.set(0, -.52, .06); arms[1].add(tool);
    window.Toon?.addOutlines?.(keeper,.012);
    colliders.push({ x: keeper.position.x, z: keeper.position.z, r: .55 });
    ao(keeper.position.x, keeper.position.z, 1.5);

    /* ---- kind-specific room ---- */
    if (kind==='guild' || kind==='house') {
      fireplace(-9.9,-2.4,B,cube,dark,stone,metal,flames,root,colliders,flame);
      if(kind==='guild'){
        for(const x of [-2.35,2.35]){
          B.part(cube,x,2,-6.94,1.32,2.9,.1,cloth);
          B.part(cube,x,2,-6.84,.12,2.6,.06,gold);
          B.part(cube,x,2.25,-6.78,.83,.12,.06,gold);
        }
        B.part(cube,-.88,1.26,-4.4,1.42,.02,.78,0xe8c886);
        for(let i=0;i<4;i++)B.part(cone,-1.35+i*.32,1.39,-4.4+Math.sin(i*4)*.18,.18,.25,.18,i<2?cloth:0xbb422a);
        for(const x of [-5,5]){
          B.part(cube,x,.82,1,2.6,.16,5,wood);
          for(const dx of [-1,1])for(const z of [-1,3])B.part(cube,x+dx,.4,z,.18,.8,.18,dark);
          B.part(cube,x,.92,1,2,.04,3.6,0xe2c487);
          for(let n=0;n<6;n++)B.part(cone,x+Math.sin(n*7)*.7,1.1,n*.5-.3,.28,.38,.28,n%2?0x924239:0x31688a);
          colliders.push({x,z:1,hx:1.35,hz:2.55});ao(x,1,3,5.4);
        }
      }else{
        for(const x of [-1.55,1.65]){
          B.part(drum,x,1.43,-4.4,.46,.38,.46,0xaf5437);
          for(let i=0;i<6;i++){
            const a=i*Math.PI/3;
            B.part(ball,x+Math.cos(a)*.2,1.74,-4.4+Math.sin(a)*.2,.26,.4,.26,0x468642);
            B.part(ball,x+Math.cos(a)*.2,1.96,-4.4+Math.sin(a)*.2,.15,.15,.15,i%2?0xffcc57:0xff7798);
          }
        }
        B.part(cube,7,.35,.4,3,.7,4.6,wood);
        B.part(cube,7,.78,.4,2.9,.3,4.5,0xeac9a7);
        B.part(cube,7,1,-1,2.2,.38,.95,0xffe9bf);
        B.part(cube,7,1,.99,3,.24,3.4,0x436c66);
        colliders.push({x:7,z:.4,hx:1.55,hz:2.4});ao(7,.4,3.4,5);
        B.part(drum,-5,.55,3,2,1.1,2,wood);
        for(let i=0;i<5;i++)B.part(ball,-5+Math.sin(i)*.54,1.25,3+Math.cos(i)*.55,.38,.4,.38,0xc34539);
        colliders.push({x:-5,z:3,r:1.05});
      }
    } else if (kind === 'tavern') {
      fireplace(-9.9, -2.4, B, cube, dark, stone, metal, flames, root, colliders, flame);
      for (const [x, z] of [[-5.6, 1.6], [5.4, 2.6], [-1.4, 5.6]]) {
        B.part(drum, x, .82, z, 1.5, .09, 1.5, wood);
        B.part(drum, x, .4, z, .16, .8, .16, dark);
        B.part(drum, x, .04, z, .8, .08, .8, dark);
        for (let k = 0; k < 3; k++) {
          const a = k * TAU / 3 + .5;
          B.part(drum, x + Math.cos(a) * 1.05, .3, z + Math.sin(a) * 1.05, .42, .6, .42, dark);
        }
        colliders.push({ x, z, hx: 1.15, hz: 1.15 });
        ao(x, z, 2.7);
        B.part(drum, x - .38, .9, z + .22, .32, .04, .32, 0xe8e0cf);
        B.part(drum, x + .32, .93, z - .18, .13, .18, .13, gold);
        B.part(drum, x + .1, .9, z + .34, .22, .05, .22, 0x8a2f35);
        flame(x + .1, 1.0, z + .1, 0xffb45e, .16, true);
      }
      for (const [x, z] of [[8.7, -6.2], [9.35, -5.1], [8.9, 5.8]]) {
        B.part(drum, x, .42, z, .8, .84, .8, 0x6b4a2c);
        B.part(drum, x, .86, z, .84, .06, .84, metal);
        B.part(drum, x, .5, z, .86, .06, .86, dark);
        colliders.push({ x, z, r: .5 });
        ao(x, z, 1.2);
      }
      B.part(cube, -9.2, 2.0, 5.6, 1.2, 1.2, 1.0, 0x5a3a24); // cupboard
      colliders.push({ x: -9.2, z: 5.6, hx: .7, hz: .6 });
      ao(-9.2, 5.6, 1.8, 1.5);
      // a settle drawn up to the fire
      B.part(cube, -8.6, .52, 1.9, .6, .3, 2.3, wood);
      B.part(cube, -8.3, 1.05, 1.9, .18, .95, 2.3, dark);
      for (const z of [.9, 2.9]) B.part(cube, -8.6, .25, z, .5, .5, .16, dark);
      colliders.push({ x: -8.6, z: 1.9, hx: .4, hz: 1.2 });
      ao(-8.6, 1.9, 1.2, 2.9);
    } else if (kind === 'smithy') {
      /* forge */
      B.part(cube, -9.9, 1.0, -1.6, 2.2, 2.0, 1.7, stone);
      B.part(cube, -9.85, .35, -1.6, 2.5, .7, 2.0, dark);
      B.part(cube, -9.0, 1.05, -1.6, .5, 1.0, 1.1, 0x1a1412);
      B.part(cube, -9.05, .62, -1.6, .46, .3, .95, 0xff5a1e);
      B.part(cone, -9.9, 3.0, -1.6, 2.6, 1.6, 2.2, dark);
      colliders.push({ x: -9.8, z: -1.6, hx: 1.35, hz: 1.15 });
      ao(-9.6, -1.6, 3.1, 2.7);
      flame(-9.0, .85, -1.6, 0xff7a2a, .3, true);
      /* anvil */
      B.part(cube, -4.3, .3, .6, .8, .6, .8, dark);
      B.part(cube, -4.3, .72, .6, .5, .26, .5, metal);
      B.part(cube, -4.3, .9, .6, 1.15, .14, .42, metal);
      B.part(cone, -4.3, .78, .6, .4, .3, .4, metal);
      colliders.push({ x: -4.3, z: .6, hx: .65, hz: .5 });
      ao(-4.3, .6, 1.6);
      /* workbench */
      B.part(cube, 10.2, .5, -1.2, .9, .1, 3.4, wood);
      for (const z of [-2.6, -1.2, .2]) B.part(cube, 10.2, .25, z, .8, .5, .14, dark);
      B.part(cube, 9.9, .78, -2.0, .4, .5, .1, metal);
      colliders.push({ x: 10.2, z: -1.2, hx: .55, hz: 1.8 });
      ao(10.2, -1.2, 1.4, 4.1);
      /* weapon rack */
      B.part(cube, 4.2, .9, -7.2, 2.8, .12, .2, dark);
      for (let i = 0; i < 4; i++) {
        const x = 3.1 + i * .74;
        B.part(cube, x, 1.6, -7.15, .07, 1.7, .07, metal, 0, (i - 1.5) * .08);
        B.part(cube, x, 2.42, -7.15, .3, .08, .1, i % 2 ? gold : metal);
      }
      colliders.push({ x: 4.2, z: -7.2, hx: 1.5, hz: .25 });
      ao(4.2, -7.2, 3.4, .9);
      /* quench barrel and grindstone */
      B.part(drum, 7.8, .42, 4.6, .85, .84, .85, 0x5c3e26);
      B.part(drum, 7.8, .88, 4.6, .9, .06, .9, metal);
      colliders.push({ x: 7.8, z: 4.6, r: .52 });
      ao(7.8, 4.6, 1.3);
      B.part(drum, 6.6, .55, -2.4, .8, .12, .8, stone, Math.PI / 2);
      B.part(cube, 6.6, .28, -2.4, .5, .5, .6, dark);
      colliders.push({ x: 6.6, z: -2.4, hx: .45, hz: .5 });
      ao(6.6, -2.4, 1.2);
      // central assembly bench
      B.part(cube, 0, .95, 2.3, 3.2, .12, 1.5, wood);
      for (const [x, z] of [[-1.4, 1.7], [1.4, 1.7], [-1.4, 2.9], [1.4, 2.9]]) B.part(cube, x, .45, z, .16, .9, .16, dark);
      for (let i = 0; i < 4; i++) B.part(cube, -1.1 + i * .7, 1.1, 2.3, .36, .14, .5, [metal, gold, dark, metal][i]);
      colliders.push({ x: 0, z: 2.3, hx: 1.7, hz: .85 });
      ao(0, 2.3, 3.7, 1.9);
    } else {
      /* merchant shelves, crates and wares */
      B.part(cube, 10.3, 1.2, -.6, .7, 2.4, 4.4, dark);
      for (const y of [.5, 1.15, 1.8, 2.35]) B.part(cube, 10.05, y, -.6, .3, .08, 4.2, wood);
      colliders.push({ x: 10.3, z: -.6, hx: .45, hz: 2.3 });
      ao(10.3, -.6, 1.2, 5.1);
      for (let i = 0; i < 10; i++) {
        const y = [.7, 1.35, 2.0][i % 3], z = -2.3 + (i >> 1) * .82;
        B.part(ball, 9.98, y, z, .22, .3, .22, [0x8a2f35, 0x3c6b4f, 0xc39a4a, 0x315a86][i % 4]);
      }
      for (const [x, z, s] of [[8.6, 5.6, 1], [9.15, 4.7, .85], [8.9, 6.4, .7]]) {
        B.part(cube, x, .3 * s, z, .8 * s, .6 * s, .8 * s, 0x7a5230);
        B.part(cube, x, .62 * s, z, .84 * s, .05 * s, .84 * s, dark);
        colliders.push({ x, z, hx: .45 * s, hz: .45 * s });
        ao(x, z, 1.2 * s + .4);
      }
      for (let i = 0; i < 3; i++) {
        B.part(drum, -9.7, .35, 3.4 - i * .9, .5, .7, .5, [0x7a2e35, 0x315a86, 0xc39a4a][i]);
        B.part(drum, -9.7, .72, 3.4 - i * .9, .52, .06, .52, dark);
        colliders.push({ x: -9.7, z: 3.4 - i * .9, r: .34 });
        ao(-9.7, 3.4 - i * .9, 1.1);
      }
      B.part(cube, -5.8, .5, 1.8, 2.4, .1, 1.4, wood);
      for (const x of [-6.9, -4.7]) B.part(cube, x, .25, 1.8, .12, .5, 1.2, dark);
      for (let i = 0; i < 4; i++) B.part(cube, -6.7 + i * .6, .62, 1.8, .42, .18, .9, [cloth, rug, gold, 0x3c6b4f][i]);
      colliders.push({ x: -5.8, z: 1.8, hx: 1.25, hz: .75 });
      ao(-5.8, 1.8, 2.8, 1.8);
      // central display table with folded wares
      B.part(cube, 0, .92, 2.6, 3.0, .12, 1.4, wood);
      for (const [x, z] of [[-1.25, 2.1], [1.25, 2.1], [-1.25, 3.1], [1.25, 3.1]]) B.part(cube, x, .44, z, .16, .88, .16, dark);
      for (let i = 0; i < 5; i++) B.part(cube, -1.0 + i * .5, 1.06, 2.6, .4, .16, 1.0, [cloth, rug, gold, 0x3c6b4f, 0x315a86][i]);
      colliders.push({ x: 0, z: 2.6, hx: 1.6, hz: .8 });
      ao(0, 2.6, 3.5, 1.8);
      /* potted plant */
      B.part(drum, 7.4, .3, 7.0, .5, .6, .5, 0x8a4a2e);
      for (let i = 0; i < 5; i++) {
        const a = i * TAU / 5;
        B.part(ball, 7.4 + Math.cos(a) * .25, .85 + (i % 2) * .2, 7.0 + Math.sin(a) * .25, .5, .35, .5, 0x587e30);
      }
      colliders.push({ x: 7.4, z: 7.0, r: .4 });
      ao(7.4, 7.0, 1.2);
    }

    /* counter dressing */
    B.part(cube, 2.2, 1.28, -4.35, .5, .1, .4, 0xe6dcc4);   // ledger
    B.part(cube, 2.2, 1.34, -4.3, .44, .03, .34, dark);
    B.part(ball, -2.1, 1.3, -4.35, .18, .12, .18, gold);     // bell
    B.part(cube, -2.1, 1.22, -4.35, .24, .06, .24, dark);
    if (kind !== 'smithy') {
      B.part(drum, 1.1, 1.3, -4.5, .12, .2, .12, 0x8a2f35);
      flame(1.1, 1.5, -4.5, 0xffc46a, .09, false);
    }

    /* hanging lamps */
    for (const [x, z] of [[-5.4, -2.6], [5.4, -2.6], [0, 4.4]]) {
      B.part(cube, x, 3.7, z, .07, 1.7, .07, dark);
      B.part(cube, x, 2.9, z, .4, .18, .4, metal);
      B.part(cone, x, 2.72, z, .5, .22, .5, dark);
      flame(x, 2.72, z, 0xffb45e, .18, true);
    }

    /* wall trim that hides the floor/wall seam */
    for (const s of [-1, 1]) B.part(cube, s * 10.55, .09, .6, .3, .18, 17.2, dark);

    B.flush();

    /* Contact shadows give the flat toon light some depth to sit on. */
    ao(0, -7.4, 21.6, 1.6);
    ao(-10.6, .6, 1.6, 17);
    ao(10.6, .6, 1.6, 17);
    ao(0, 8.75, 4.2, 1.5);
    const aoTex = aoTexture();
    if (aoTex && shadows.length) {
      const plane = new THREE.PlaneGeometry(1, 1);
      const material = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true,
        opacity: .75, depthWrite: false });
      const mesh = new THREE.InstancedMesh(plane, material, shadows.length);
      const matrix = new THREE.Matrix4();
      const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
      shadows.forEach((s, i) => {
        matrix.compose(new THREE.Vector3(s.x, .05, s.z), flat, new THREE.Vector3(s.w, s.d, 1));
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.renderOrder = 1;
      root.add(mesh);
    }

    // Geometry is parented to the room; collision tests use world coordinates.
    for (const c of colliders) { c.x += origin.x; c.z += origin.z; }

    /* animated flames share their own materials so each can flicker */
    function update(time) {
      keeper.position.y = Math.sin(time * 1.5) * .018;
      head.rotation.y = Math.sin(time * .45) * .24;
      head.rotation.x = -.28 + Math.sin(time * .7 + 1) * .05;
      arms[0].rotation.x = -1.24 + Math.sin(time * 1.2) * .06;
      arms[1].rotation.x = -1.36 + Math.sin(time * 1.2 + .8) * .06;
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const k = .72 + .22 * Math.sin(time * 9 + i * 2.17) + .06 * Math.sin(time * 23 + i);
        f.mesh.material.opacity = f.base * k;
        f.mesh.scale.setScalar(.9 + .14 * k);
        if (f.pool) f.pool.material.opacity = .12 + .08 * k;
      }
    }

    return {
      kind, origin: { x: origin.x, z: origin.z }, root, colliders,
      shop: data, spawn: { x: 0, z: 6.4, yaw: Math.PI },
      exit: { x: 0, z: 8.1 }, counter: { x: 0, z: -3.2 },
      update,
      dispose() {
        root.traverse(o => {
          if (!o.isMesh) return;
          if (o.geometry) o.geometry.dispose();
          const list = Array.isArray(o.material) ? o.material : [o.material];
          for (const mat of list) if (mat) mat.dispose();
        });
      },
    };
  }

  /* Fireplace shared by the tavern shell. */
  function fireplace(x, z, B, cube, dark, stone, metal, flames, root, colliders, flame) {
    B.part(cube, x, 1.3, z, 1.5, 2.6, 3.2, stone);
    B.part(cube, x + .5, 1.1, z, .5, 1.5, 2.2, 0x1a1412);
    B.part(cube, x + .58, .45, z, .4, .3, 1.9, 0xff5a1e);
    B.part(cube, x + .2, 2.75, z, 2.0, .3, 3.5, dark);
    B.part(cube, x + .1, .12, z, 2.3, .24, 3.8, dark);
    colliders.push({ x: x + .4, z, hx: .9, hz: 1.7 });
    flame(x + .7, .7, z, 0xff7a2a, .32, true);
    flame(x + .7, .55, z + .5, 0xffb45e, .2, false);
  }

  /* A hanging sign at every shop door makes the entrance findable. */
  function markers(root, doors, palette = {}) {
    if (!root || !doors.length) return null;
    const group = new THREE.Group();
    group.name = 'shop-markers';
    const boardMat = toonMat(0x3a2718), trimMat = toonMat(0xe0aa55);
    for (const door of doors) {
      const g = new THREE.Group();
      g.position.set(door.x, 0, door.z);
      g.rotation.y = door.yaw;
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.45, .8, .12), boardMat);
      board.position.set(0, 3.1, .2); board.castShadow = true; g.add(board);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.6, .1, .14), trimMat);
      trim.position.set(0, 3.55, .2); g.add(trim);
      const rod = new THREE.Mesh(new THREE.BoxGeometry(.08, .55, .08), boardMat);
      rod.position.set(0, 3.85, .2); g.add(rod);
      const iconMat = toonMat(door.kind === 'tavern' ? 0xffd27a : door.kind === 'smithy' ? 0xd8dde6 : 0x9fe6c4);
      if (door.kind === 'tavern') {
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .26, 8), iconMat);
        mug.position.set(-.1, 3.05, .28); g.add(mug);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(.11, .035, 6, 10), iconMat);
        handle.position.set(.09, 3.05, .28); g.add(handle);
      } else if (door.kind === 'smithy') {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(.07, .42, .07), iconMat);
        handle.position.set(-.08, 3.05, .28); handle.rotation.z = .6; g.add(handle);
        const head = new THREE.Mesh(new THREE.BoxGeometry(.3, .14, .1), iconMat);
        head.position.set(.08, 3.22, .28); head.rotation.z = .6; g.add(head);
      } else {
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .06, 10), iconMat);
        coin.position.set(0, 3.07, .28); coin.rotation.x = Math.PI / 2; g.add(coin);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.07), iconMat);
        gem.position.set(0, 3.07, .34); g.add(gem);
      }
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb45e, transparent: true,
        opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false });
      const glow = new THREE.Mesh(new THREE.OctahedronGeometry(.15), glowMat);
      glow.position.set(0, 2.45, .42); g.add(glow);
      const poolMat = new THREE.MeshBasicMaterial({ color: 0xffb45e, transparent: true,
        opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false });
      const pool = new THREE.Mesh(new THREE.CircleGeometry(.85, 14), poolMat);
      pool.rotation.x = -Math.PI / 2; pool.position.set(0, .03, .55); g.add(pool);
      group.add(g);
    }
    root.add(group);
    return group;
  }

  /* ---------------- purchases ---------------- */
  function availability(item, player, state) {
    if (!item) return { ok: false, reason: 'Unavailable' };
    if ((state.gold || 0) < item.price) return { ok: false, reason: 'Need ' + item.price + 'g' };
    if (item.effect === 'potion') {
      if (player.potions >= player.maxPotions) return { ok: false, reason: 'Potions full' };
    } else if (item.effect === 'heal') {
      if (player.hp >= player.maxHp) return { ok: false, reason: 'Already rested' };
    } else if (item.effect === 'boon') {
      const have = state.boons && state.boons[item.stat] || 0;
      if (have >= item.max * item.step - 1e-6) return { ok: false, reason: 'Mastered' };
    } else if (item.effect === 'maxPotion') {
      const bought = state.bought && state.bought.flask || 0;
      if (bought >= item.max || player.maxPotions >= 5) return { ok: false, reason: 'Carrying enough' };
    }
    return { ok: true };
  }

  function buy(kind, id, player, state) {
    const item = shop(kind).items.find(entry => entry.id === id);
    const status = availability(item, player, state);
    if (!status.ok) return { ok: false, reason: status.reason };
    state.gold -= item.price;
    if (item.effect === 'potion') player.potions = Math.min(player.maxPotions, player.potions + 1);
    else if (item.effect === 'heal') player.hp = Math.min(player.maxHp, player.hp + player.maxHp * item.amount);
    else if (item.effect === 'boon') {
      state.boons = state.boons || {};
      state.boons[item.stat] = (state.boons[item.stat] || 0) + item.step;
    } else if (item.effect === 'maxPotion') {
      player.maxPotions = Math.min(5, player.maxPotions + 1);
      state.bought = state.bought || {};
      state.bought.flask = (state.bought.flask || 0) + 1;
    }
    return { ok: true, item };
  }

  return { SHOPS, KINDS, doors, build, markers, shop, availability, buy };
})();
