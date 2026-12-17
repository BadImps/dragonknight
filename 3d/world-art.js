'use strict';
// Decorative layers only. All dimensions are in arena units (Aeloria = 2.05).
// Keep the art random stream independent of map layout and simulation.
window.WorldArt = (() => {
  const TAU = Math.PI * 2;
  const palettes = {
    grass:  ['#354b53', '#778e8b', '#e2b768', '#1c716d', '#62e6bb'],
    ember:  ['#291f27', '#674843', '#ef9a49', '#822e1a', '#ffb851'],
    snow:   ['#334f6e', '#aabed2', '#f5e4bd', '#426eae', '#aafaff'],
    city:   ['#253849', '#718598', '#cfa366', '#22496f', '#74e6f3'],
    sand:   ['#614030', '#c99864', '#f6d683', '#167783', '#68f7dc'],
    gothic: ['#312740', '#766880', '#c4986c', '#603c64', '#eca5fa'],
  };

  function canvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c.getContext('2d');
  }

  function pigment(g) {
    const tex = new THREE.CanvasTexture(g.canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  // A separate atlas keeps the inlay crisp without allocating a 10K terrain map.
  function court(root, colors, random) {
    const [deep, stone, brass, enamel, crystal] = colors;
    const g = canvas(1024);
    g.translate(512, 512);
    g.lineJoin = 'round';
    function ring(r, width, color) {
      g.beginPath(); g.arc(0, 0, r, 0, TAU);
      g.strokeStyle = color; g.lineWidth = width; g.stroke();
    }
    function shape(points, fill, edge, width = 2) {
      g.beginPath();
      for (const [x, y] of points) g.lineTo(x, y);
      g.closePath(); g.fillStyle = fill; g.fill();
      if (edge) { g.strokeStyle = edge; g.lineWidth = width; g.stroke(); }
    }
    g.fillStyle = deep; g.fillRect(-512, -512, 1024, 1024);
    for (let k = 0; k < 7; k++) {
      const r = 81 + k * 61, count = 8 + k * 6;
      for (let i = 0; i < count; i++) {
        const a = TAU * (i + k * .5) / count, b = a + TAU / count;
        g.beginPath(); g.arc(0, 0, r, a, b); g.arc(0, 0, r + 59, b, a, true); g.closePath();
        g.fillStyle = stone; g.fill();
        g.fillStyle = random() < .5 ? '#e4e4cb' : deep;
        g.globalAlpha = .05 + random() * .22; g.fill(); g.globalAlpha = 1;
        g.strokeStyle = deep; g.lineWidth = 2; g.stroke();
        g.beginPath(); g.arc(0, 0, r + 3, a + .01, b - .015);
        g.strokeStyle = '#ffecc34c'; g.stroke();
      }
    }
    ring(472, 43, deep); ring(472, 34, enamel); ring(472, 29, '#152c405f');
    for (const r of [83, 183, 389, 442, 453, 491, 504]) {
      ring(r, 9, deep); ring(r, 5, brass); ring(r - 2, 1, '#fff0bb');
    }
    for (let i = 0; i < 96; i++) {
      g.rotate(TAU / 96);
      shape([[0, 458], [12, 472], [0, 486], [-12, 472]], i % 3 ? deep : brass, brass);
      shape([[0, 465], [5, 472], [0, 479], [-5, 472]], i % 3 ? brass : enamel);
    }
    for (let i = 0; i < 8; i++) {
      g.rotate(TAU / 8);
      const tip = i % 2 ? 376 : 325;
      shape([[-58, 88], [0, tip], [58, 88], [0, 52]], deep, deep, 9);
      shape([[-48, 93], [0, tip - 10], [48, 93], [0, 60]], brass, '#ffe1a2');
      shape([[0, 65], [0, tip - 16], [46, 94]], '#946637');
      shape([[0, 83], [16, 125], [0, tip * .66], [-16, 125]], enamel, deep, 4);
      shape([[0, 94], [8, 122], [0, 163], [-8, 122]], crystal);
      for (const sign of [-1, 1]) {
        g.save(); g.scale(sign, 1);
        shape([[16, 407], [132, 375], [67, 408], [9, 432]], deep, brass, 3);
        shape([[42, 271], [71, 200], [87, 250], [74, 239], [36, 313]], brass, deep, 3);
        g.restore();
      }
      shape([[0, 373], [24, 410], [0, 444], [-24, 410]], enamel, brass, 5);
      shape([[0, 388], [10, 410], [0, 431], [-10, 410]], crystal);
    }
    ring(67, 17, enamel); ring(59, 3, brass);
    // Pitting and fine, broken veins keep the cut stone from looking printed.
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = i % 3 ? '#08172a16' : '#fff5c82b';
      g.fillRect(random() * 1024 - 512, random() * 1024 - 512, 1 + random() * 5, 1.5);
    }
    for (let i = 0; i < 54; i++) {
      g.rotate(random() * TAU); g.beginPath();
      let x = 0, y = 80 + random() * 340; g.moveTo(x, y);
      for (let j = 0; j < 6; j++) g.lineTo(x += random() * 13 - 6, y += random() * 11);
      g.strokeStyle = '#14233460'; g.lineWidth = 1.4; g.stroke();
    }
    const disk = new THREE.Mesh(new THREE.CircleGeometry(9.34, 96),
      new THREE.MeshToonMaterial({ map: pigment(g), gradientMap: window.Toon.init() }));
    disk.rotation.x = -Math.PI / 2; disk.position.y = .014;
    disk.receiveShadow = true; disk.name = 'sun-court'; root.add(disk);
  }

  function water(pool, m, clock) {
    const lava = m.kind === 'ember';
    const mat = pool.material;
    mat.color.setHex(0xffffff); mat.emissive.setHex(0);
    mat.customProgramCacheKey = () => lava ? 'molten-pool' : 'tidal-pool';
    mat.onBeforeCompile = shader => {
      shader.uniforms.tide = clock;
      shader.uniforms.depthTint = { value: new THREE.Color(m.water).convertSRGBToLinear() };
      shader.uniforms.crest = { value: new THREE.Color(lava ? 0xffab29 : 0xb3faff) };
      shader.vertexShader = 'varying vec2 lake;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        lake = position.xy / 18.0;`);
      shader.fragmentShader = `varying vec2 lake;
        uniform float tide;
        uniform vec3 depthTint, crest;
      ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        float t = tide * ${lava ? '0.48' : '1.0'};
        vec2 p = lake * vec2(18.,11.);
        float wave = sin(1.7*p.x+t)*.35 + sin(3.2*p.y+t*1.3)*.3 + sin(p.x+p.y*2.3-t)*.35;
        float d = length(lake) + .017*wave;
        float band = smoothstep(.49,.53,d) + smoothstep(.74,.76,d) + smoothstep(.91,.93,d);
        float ripple = sin(p.y*8.+t*2.+wave*2.+.8*sin(p.x*2.1))* .5 + .5;
        float glint = smoothstep(.93,.99,ripple)*smoothstep(.35,.73,wave+.22*sin(p.x*3.6+t));
        float surf = smoothstep(.968,.982,d) + .62*(1.-smoothstep(.002,.009,abs(d-.933-.015*sin(t*2.))));
        float fresnel = pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
        diffuseColor.rgb = depthTint*(.47+band*.31+.17*wave) + crest*(.017*band+.15*fresnel);
        totalEmissiveRadiance += crest*(surf*.74+glint*.86+${lava ? '.15 + .18*wave' : '.015'});
      `);
    };
  }

  function avenues(root, m, random) {
    if (m.roads === false) return;
    const g = canvas(512), highland = m.kind === 'grass';
    const base = highland ? '#808679' : m.road;
    g.fillStyle = highland ? '#475451' : m.roadEdge; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) {
      for (let j = -1; j < 4; j++) {
        const x = i * 64, y = j * 128 + (i % 2) * 64;
        const chip = random() * 9 + 2;
        g.beginPath(); g.moveTo(x + chip, y + 1); g.lineTo(x + 62, y + 1);
        g.lineTo(x + 62, y + 119); g.lineTo(x + 55, y + 126);
        g.lineTo(x + 2, y + 126); g.lineTo(x + 2, y + chip); g.closePath();
        g.fillStyle = base; g.fill();
        g.fillStyle = random() > .5 ? '#ffdb9421' : '#19274421'; g.fill();
        g.strokeStyle = '#fff5cd6a'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x + 60, y + 116); g.lineTo(x + 60, y + 4); g.lineTo(x + chip, y + 4); g.stroke();
        if (random() < .4) {
          g.strokeStyle = '#15253566'; g.beginPath(); g.moveTo(x + 40, y + 126);
          g.lineTo(x + 31, y + 109); g.lineTo(x + 36, y + 101); g.lineTo(x + 18, y + 79); g.stroke();
        }
      }
    }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = i % 2 ? '#fffad01a' : '#15263c17';
      g.fillRect(random() * 512, random() * 512, 1 + random() * 3, 1 + random() * 6);
    }
    for (const x of [0, 480]) {
      g.fillStyle = '#25333878'; g.fillRect(x, 0, 32, 512);
      g.fillStyle = '#e1b770ba'; g.fillRect(x + 13, 0, 4, 512);
    }
    const map = pigment(g); map.wrapT = THREE.RepeatWrapping; map.repeat.y = highland ? 24 : 16;
    const material = new THREE.MeshToonMaterial({ map, gradientMap: window.Toon.init() });
    const geo = new THREE.PlaneGeometry(highland ? 7.3 : 11, 172);
    for (let i = 0; i < 2; i++) {
      const road = new THREE.Mesh(geo, material);
      road.rotation.set(-Math.PI / 2, 0, i * Math.PI / 2);
      road.position.y = .006; road.receiveShadow = true; root.add(road);
    }
  }

  function batch(root, geo, mat, items) {
    if (!items.length) { geo.dispose(); mat.dispose(); return; }
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    const temp = new THREE.Object3D();
    items.forEach(([x, y, z, width, height, depth, angle, tint], i) => {
      temp.position.set(x, y, z); temp.rotation.y = angle;
      temp.scale.set(width, height, depth); temp.updateMatrix();
      mesh.setMatrixAt(i, temp.matrix);
      if (tint !== undefined) mesh.setColorAt(i, new THREE.Color(tint).convertSRGBToLinear());
    });
    root.add(mesh);
    return mesh;
  }

  function shoreline(root, m, random) {
    const rocks = [], rushes = [];
    for (let i = 0; i < 120; i++) {
      const a = i * TAU / 120, x = 46 + 18 * Math.cos(a), z = -34 + 11 * Math.sin(a);
      if (m.kind === 'city' && x < 36 && z > -31) continue;
      const swell = .5 + .3 * Math.sin(a * 7) + .2 * Math.sin(a * 13);
      if (swell < .27) continue;
      const r = .22 + random() * .44;
      rocks.push([x, -.04, z, r * 1.5, r * swell, r, -a, m.peak[i % 2]]);
      if (m.kind === 'ember' || m.kind === 'snow' || swell < .55) continue;
      for (let k = 0; k < 7; k++) {
        rushes.push([x + random() - .5, .04, z + random() - .5, .035, random() * .74 + .34, .035,
          random() * TAU, k % 2 ? 0x7e9b54 : 0xabc15c]);
      }
    }
    const stone = batch(root, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshToonMaterial({ gradientMap: window.Toon.init() }), rocks);
    stone.receiveShadow = stone.castShadow = true;
    const stalk = new THREE.ConeGeometry(1, 1, 4).translate(0, .5, 0);
    const pos = stalk.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + pos.getY(i) * 4);
    batch(root, stalk, new THREE.MeshToonMaterial({ gradientMap: window.Toon.init() }), rushes);
  }

  function crowns(root, m, random, clock) {
    // Anchor cutout sprays to the authored crowns rather than surrounding the
    // trunk with a second, unrelated silhouette. One batch for the entire map.
    const leaves = [], matrix = new THREE.Matrix4(), v = new THREE.Vector3();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const winter = m.kind === 'snow';
    const shades = winter ? [0xc4dced, 0xe6f5ff, 0xabbfd4] :
      m.kind === 'grass' ? [0x72af42, 0x419448, 0x95be46, 0x48964e] : m.leaf;
    root.traverse(o => {
      if (!o.isGroup || !/^(tree[1-4]|pine)$/.test(o.userData.assetKey)) return;
      const mesh = o.children[0], pos = mesh.geometry.attributes.position;
      const h = window.GameMapAssets.info(o.userData.assetKey).height;
      const anchors = [], indices = mesh.geometry.index.array;
      for (let j = 0; j < indices.length; j += 3) {
        const k = indices[j];
        if (pos.getY(k) > h * .44 && mesh.geometry.attributes.normal.getY(k) > -.35) anchors.push(j);
      }
      if (!anchors.length) return;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        for (let j = 0; j < (winter ? 28 : 94); j++) {
          const k = anchors[Math.floor(random() * anchors.length)];
          a.fromBufferAttribute(pos, indices[k]); b.fromBufferAttribute(pos, indices[k + 1]);
          c.fromBufferAttribute(pos, indices[k + 2]);
          v.copy(a).lerp(b, random()).lerp(c, random() * .7).applyMatrix4(matrix);
          const r = (.99 + random() * .87) * h * matrix.getMaxScaleOnAxis() / 6;
          leaves.push([v.x, v.y, v.z, r, r * .84, 1, random() * TAU, shades[j % shades.length]]);
        }
      }
    });
    if (!leaves.length) return;
    const g = canvas(128);
    for (let i = 0; i < 48; i++) {
      const a = random() * TAU, r = Math.sqrt(random()) * 49;
      const x = 64 + Math.cos(a) * r, y = 70 + Math.sin(a) * r * .86;
      g.fillStyle = y < 46 ? '#fffdd5' : i % 3 ? '#d3eee1' : '#a4ceca';
      g.beginPath(); g.ellipse(x, y, 5 + random() * 5, 9 + random() * 6, a + 1.2, 0, TAU); g.fill();
    }
    const mat = new THREE.MeshBasicMaterial({ map: pigment(g), alphaTest: .48, side: THREE.DoubleSide });
    mat.onBeforeCompile = shader => {
      shader.uniforms.breeze = clock;
      shader.vertexShader = 'uniform float breeze;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        transformed.x += sin(breeze*2. + instanceMatrix[3].x*.4 + instanceMatrix[3].z)*.09*uv.y;
      `);
    };
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-.88);
    batch(root, geo, mat, leaves).name = 'leaf-sprays';
  }

  function firelight(root, clock, random) {
    const flames = [], sparks = [], matrix = new THREE.Matrix4(), p = new THREE.Vector3();
    root.traverse(o => {
      if (o.name !== 'map-asset-bonfire') return;
      const mesh = o.children[0];
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix); p.setFromMatrixPosition(matrix);
        flames.push([p.x, .69, p.z, 2.7, 2.7, 1, 0]);
        for (let j = 0; j < 14; j++) {
          sparks.push([p.x + random() * .55 - .275, random() * 2, p.z + random() * .55 - .275,
            .028,.054,.028,0, j % 2 ? 0xffce66 : 0xff8024]);
        }
      }
    });
    if (!flames.length) return;
    const g = canvas(64), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, '#ffeb8be6'); grad.addColorStop(.28, '#ff872aa6'); grad.addColorStop(1, '#ff440000');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const mat = new THREE.MeshBasicMaterial({ map: pigment(g), opacity: .68, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    mat.onBeforeCompile = shader => {
      shader.uniforms.flicker = clock;
      shader.vertexShader = 'uniform float flicker;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
        mvPosition.xy += position.xy * (2.45 + .24*sin(flicker*8.+instanceMatrix[3].x));
        gl_Position = projectionMatrix * mvPosition;
      `);
    };
    batch(root, new THREE.PlaneGeometry(1, 1), mat, flames).name = 'fire-glow';
    const ash = new THREE.MeshBasicMaterial();
    ash.onBeforeCompile = shader => {
      shader.uniforms.flicker = clock;
      shader.vertexShader = 'uniform float flicker;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        vec4 spark = instanceMatrix * vec4(transformed,1.);
        float age = fract(instanceMatrix[3].y + flicker*.49);
        spark.y += .55 + age*1.55 - instanceMatrix[3].y;
        spark.x += age*.45 + .16*sin(age*6. + spark.z*5.);
        vec4 mvPosition = modelViewMatrix * spark;
        gl_Position = projectionMatrix * mvPosition;
      `);
    };
    batch(root, new THREE.OctahedronGeometry(1), ash, sparks).name = 'fire-sparks';
  }

  // The GLB already has fabric and spars. Split those faces at the axle,
  // retaining the original woodwork and matching ink shell on the turning part.
  function mill(root) {
    const group = root.getObjectByName('map-asset-windmill');
    if (!group) return;
    const rotor = new THREE.Group(), base = new THREE.Group(), matrix = new THREE.Matrix4();
    group.children[0].getMatrixAt(0, matrix);
    matrix.decompose(base.position, base.quaternion, base.scale);
    rotor.position.y = 1.242526; rotor.name = 'mill-sails'; base.add(rotor);
    for (const mesh of group.children) {
      const geo = mesh.geometry, pos = geo.attributes.position, index = geo.index?.array;
      const fixed = [], moving = [];
      for (let i = 0; i < (index ? index.length : pos.count); i += 3) {
        const face = [0, 1, 2].map(k => index ? index[i + k] : i + k);
        (face.every(j => pos.getZ(j) > .244) ? moving : fixed).push(...face);
      }
      const blades = geo.clone(); blades.setIndex(moving); blades.translate(0, -rotor.position.y, 0);
      geo.setIndex(fixed);
      const part = new THREE.Mesh(blades, mesh.material.clone());
      part.userData.isInk = mesh.userData.isInk; part.castShadow = !part.userData.isInk;
      rotor.add(part);
    }
    group.add(base);
  }

  function groundShadows(root, floor) {
    const c = floor.material.map.image, g = c.getContext('2d');
    const matrix = new THREE.Matrix4(), p = new THREE.Vector3();
    g.save(); g.setTransform(c.width / 172, 0, 0, c.height / 172, c.width / 2, c.height / 2);
    root.traverse(group => {
      const key = group.userData.assetKey;
      if (!group.isGroup || !key || /mountain|dock|Boat|flower/.test(key)) return;
      const mesh = group.children[0], info = window.GameMapAssets.info(key);
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix); p.setFromMatrixPosition(matrix);
        const r = Math.min(6, info.radius * matrix.getMaxScaleOnAxis() * 1.55);
        const shade = g.createRadialGradient(p.x, p.z, 0, p.x, p.z, r);
        shade.addColorStop(0, '#10172ace'); shade.addColorStop(.55, '#121c334d');
        shade.addColorStop(1, '#141c3200');
        g.fillStyle = shade; g.fillRect(p.x - r, p.z - r, 2 * r, 2 * r);
      }
    });
    g.restore();
  }

  function stonework(root, colors) {
    const wall = root.getObjectByName('rampart');
    if (wall) wall.material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 brick;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        brick = vec2(position.x * length(instanceMatrix[0].xyz),
          position.y * length(instanceMatrix[1].xyz) + instanceMatrix[3].y);
      `);
      shader.fragmentShader = 'varying vec2 brick;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 row = vec2(brick.x*.68 + .5*mod(floor(brick.y*1.7),2.), brick.y*1.7);
        vec2 seam = abs(fract(row) - .5);
        float shade = .82 + .23*fract(sin(dot(floor(row),vec2(23.3,71.2)))*117.);
        diffuseColor.rgb *= shade * mix(.52,1.,smoothstep(.0,.05,.5-max(seam.x,seam.y)));
        diffuseColor.rgb *= .62 + .38*smoothstep(.0,1.75,brick.y);
      `);
    };
    const bands = [], gems = [];
    root.traverse(o => {
      if (o.name !== 'map-asset-column') return;
      const mesh = o.children[0], matrix = new THREE.Matrix4();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const { x, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
        for (const y of [.66, 3.21, 3.45]) bands.push([x, y, z, .43, .095, .43, 0, colors[2]]);
        gems.push([x, 3.96, z, .57, .63, .69, 0, colors[3]]);
      }
    });
    const trim = new THREE.MeshToonMaterial({ gradientMap: window.Toon.init() });
    batch(root, new THREE.OctahedronGeometry(), trim.clone(), gems);
    batch(root, new THREE.CylinderGeometry(1, 1, 1, 12), trim, bands);
  }

  function install(root, m, random, floor, pool) {
    const clock = { value: 0 };
    mill(root);
    court(root, palettes[m.kind], random);
    avenues(root, m, random);
    groundShadows(root, floor);
    water(pool, m, clock);
    stonework(root, palettes[m.kind]);
    shoreline(root, m, random);
    crowns(root, m, random, clock);
    firelight(root, clock, random);
    return t => { clock.value = t; };
  }
  return { install };
})();
