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

  function water(pool, m, clock, skyLight, wetness) {
    const lava = m.kind === 'ember';
    const mat = pool.material;
    mat.color.setHex(0xffffff); mat.emissive.setHex(0);
    mat.customProgramCacheKey = () => lava ? 'molten-pool' : 'tidal-pool';
    mat.onBeforeCompile = shader => {
      shader.uniforms.tide = clock;
      shader.uniforms.skyLight = skyLight;
      shader.uniforms.rainOnLake = wetness;
      shader.uniforms.depthTint = { value: new THREE.Color(m.water).convertSRGBToLinear() };
      shader.uniforms.crest = { value: new THREE.Color(lava ? 0xffab29 : 0xb3faff) };
      shader.vertexShader = 'varying vec2 lake;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        lake = position.xy / 18.0;`);
      shader.fragmentShader = `varying vec2 lake;
        uniform float tide, skyLight, rainOnLake;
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
        normal = normalize(normal+vec3(.055*wave,.07*(ripple-.5),.03*wave));
        float fresnel = pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),3.);
        ${lava ? `
          float crust = abs(sin(p.x*.9+wave)+cos(p.y*1.3-t+wave));
          totalEmissiveRadiance += vec3(1.,.29,.035)*(1.-smoothstep(.018,.105,crust));
        ` : `
          if(rainOnLake>.01){
            vec2 cell=p*1.6;
            float phase=fract(t*1.65+fract(sin(dot(floor(cell),vec2(41.7,13.1)))*927.3));
            float ring=abs(length(fract(cell)-.5)-phase*.47);
            glint+=rainOnLake*(1.-phase)*.73*(1.-smoothstep(.009,.052,ring));
          }
          totalEmissiveRadiance+=mix(vec3(.045,.08,.21),vec3(.32,.64,.86),skyLight)*fresnel;
        `}
        diffuseColor.rgb = depthTint*(.47+band*.31+.17*wave) + crest*(.017*band+.15*fresnel);
        totalEmissiveRadiance += crest*(surf*.74+glint*.86+${lava ? '.15 + .18*wave' : '.015'})*${lava ? '1.' : '(.25+.75*skyLight)'};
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
      if(highland){
        g.fillStyle='#424c40';g.fillRect(x,0,32,512);
        for(let i=0;i<8;i++){
          const y=i*64,chip=2+(i*7)%5;
          g.fillStyle=['#827c65','#9b947b','#8e8c75'][i%3];
          g.beginPath();g.moveTo(x+chip,y+2);g.lineTo(x+30,y+2);
          g.lineTo(x+30,y+60-chip);g.lineTo(x+27,y+62);g.lineTo(x+2,y+62);
          g.lineTo(x+2,y+chip);g.fill();
          g.fillStyle='#efe0b779';g.fillRect(x+chip,y+2,29-chip,2);
          g.fillRect(x+27,y+5,2,51-chip);
          g.fillStyle='#58602f99';g.fillRect(x+(x?25:0),y+56,7,chip+3);
        }
        continue;
      }
      g.fillStyle = '#25333878'; g.fillRect(x, 0, 32, 512);
      g.fillStyle = '#e1b770ba'; g.fillRect(x + 13, 0, 4, 512);
    }
    const map = pigment(g); map.wrapT = THREE.RepeatWrapping; map.repeat.y = highland ? 24 : 16;
    const material = new THREE.MeshToonMaterial({ map, gradientMap: window.Toon.init() });
    const geo = new THREE.PlaneGeometry(highland ? 7.3 : 11, 172);
    for (let i = 0; i < 2; i++) {
      const road = new THREE.Mesh(geo, material);
      road.name = 'flagstone-lane';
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

  function meadow(root,m,clock){
    // Keep the low flowers outside the wheel tracks and gate approaches.
    const petals=[],leaves=[],pads=[];
    const gates=root.userData.plots.map(p=>({
      x:p.x+p.door*p.cos+p.front*p.sin,
      z:p.z-p.door*p.sin+p.front*p.cos
    }));
    let seed=481;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(const lane of m.lanes) for(const vertical of [false,true]) for(const s of [-1,1]){
      for(let t=-70;t<70;t+=2+rand()*4){
        const side=lane+s*(m.laneHalf+1.02+rand()*.3);
        const x=vertical?side:t,z=vertical?t:side;
        if(Math.hypot(x,z)>71 || Math.abs(t)<5 || m.lanes.some(l=>Math.abs(t-l)<4) ||
          gates.some(p=>Math.hypot(x-p.x,z-p.z)<3) || Math.hypot((x-46)/20,(z+34)/13)<1) continue;
        const color=rand()<.45?0xffca44:rand()<.5?0xfff6cd:0xc0a0f5;
        const count=3+Math.floor(rand()*6);
        for(let i=0;i<count;i++){
          const u=x+(rand()-.5)*(vertical?.53:1.6),v=z+(rand()-.5)*(vertical?1.6:.53);
          const h=.14+rand()*.29;
          leaves.push([u,h*.46,v,.09,h*.67,.08,rand()*TAU,i%2?0x46732e:0x779433]);
          petals.push([u,h,v,.095,.066,.095,rand()*TAU,color]);
        }
      }
    }
    // Small, broken rafts of lilies in the shallows.
    for(const angle of [.62,1.53,2.57,3.6,4.45,5.7]){
      for(let i=0;i<17;i++){
        const a=angle+rand()*.34,r=.72+rand()*.19;
        const x=46+18*Math.cos(a)*r,z=-34+11*Math.sin(a)*r,w=.19+rand()*.29;
        pads.push([x,.079+i*.001,z,w,.024,w*.87,rand()*TAU,i%2?0x4c9254:0x8db954]);
        if(i%5===0){
          for(let j=0;j<6;j++){
            const b=j*TAU/6;
            petals.push([x+.11*Math.cos(b),.17,z+.11*Math.sin(b),.089,.117,.089,b,0xffb5c9]);
          }
          petals.push([x,.239,z,.081,.068,.081,0,0xffcb49]);
        }
      }
    }
    const flowers=batch(root,new THREE.OctahedronGeometry(1),new THREE.MeshToonMaterial(),leaves.concat(petals));
    flowers.name='meadow-flowers';
    flowers.material.onBeforeCompile=shader=>{
      shader.uniforms.breeze=clock;
      shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        transformed.x+=.23*sin(breeze*2.2+instanceMatrix[3].x*.78+instanceMatrix[3].z);
      `);
    };
    batch(root,new THREE.CylinderGeometry(1,1,1,9,1,false,.3,5.77),new THREE.MeshToonMaterial(),pads).name='lily-pads';
  }

  function shoreline(root, m, random) {
    const rocks = [], rushes = [];
    for (let i = 0; i < 120; i++) {
      const a = i * TAU / 120, x = 46 + 18 * Math.cos(a), z = -34 + 11 * Math.sin(a);
      if (m.kind === 'city' && ((x < 36 && z > -31) || Math.abs(x-45)<3.5)) continue;
      const swell = .5 + .3 * Math.sin(a * 7) + .2 * Math.sin(a * 13);
      if (swell < .27) continue;
      const r = .22 + random() * .44;
      const scale=m.kind==='grass' ? .65+swell*1.45 : 1;
      rocks.push([x, -.04, z, r * 1.5*scale, r * swell*scale, r*scale, -a, m.peak[i % 2]]);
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

  function crowns(root, m, random, clock, gustStrength) {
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
      shader.uniforms.gustStrength = gustStrength;
      shader.vertexShader = 'uniform float breeze,gustStrength;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float gust=sin(breeze*1.65+dot(instanceMatrix[3].xz,vec2(.39,.21)));
        transformed.x += sin(breeze*2. + instanceMatrix[3].x*.4 + instanceMatrix[3].z)*.09*uv.y;
        transformed.x+=(.09+.17*gustStrength)*gust;
        transformed.y+=.055*gust*uv.y;
      `);
    };
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-.88);
    batch(root, geo, mat, leaves).name = 'leaf-sprays';
  }

  function firelight(root, clock, random) {
    const flames = [], sparks = [], matrix = new THREE.Matrix4(), p = new THREE.Vector3();
    root.traverse(o => {
      if (!o.isGroup || !/^(hearth|brand|bonfire)$/.test(o.userData.assetKey)) return;
      const height=o.userData.assetKey==='brand'?2.05:o.userData.assetKey==='hearth'?1.02:.69;
      for(const part of o.children){
        if(!part.material.isMeshBasicMaterial || part.userData.isInk) continue;
        part.material.onBeforeCompile=shader=>{
          shader.uniforms.flicker=clock;
          shader.vertexShader='uniform float flicker;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            float t=flicker*8.+instanceMatrix[3].x;
            float tip=max(0.,position.y-${(height*.78).toFixed(3)}/length(instanceMatrix[1].xyz));
            transformed.y+=tip*.25*sin(t);
            transformed.x+=tip*.14*sin(t*1.7);`);
        };
        part.material.customProgramCacheKey=()=>`fire-${height}`;
      }
      const mesh = o.children[0];
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix); p.setFromMatrixPosition(matrix);
        flames.push([p.x, height, p.z, 2.7, 2.7, 1, 0]);
        if(o.userData.assetKey==='brand') continue;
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
      if(group.name.startsWith('animal-')){
        const {x,z}=group.position;
        g.save();g.translate(x,z);g.rotate(-group.rotation.y);g.scale(.81,1.62);
        const shade=g.createRadialGradient(0,0,0,0,0,1);
        shade.addColorStop(0,'#18212d99');shade.addColorStop(1,'#18212d00');
        g.fillStyle=shade;g.fillRect(-1,-1,2,2);g.restore();
      }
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

  let grain;
  function surfaces(root, floor, m, clock, wetness) {
    if (!window.SurfaceGrain) return;
    if (!grain) {
      const bytes = Uint8Array.from(atob(window.SurfaceGrain), c => c.charCodeAt(0));
      grain = new THREE.DataTexture(bytes, 256, 256, THREE.RGBAFormat);
      grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
      grain.generateMipmaps = true;
      grain.minFilter = THREE.LinearMipmapLinearFilter;
      grain.magFilter = THREE.LinearFilter;
      grain.needsUpdate = true;
    }
    const seen = new Set();
    for (const o of root.children) {
      if (o !== floor && o.name !== 'sun-court' && o.name !== 'flagstone-lane') continue;
      const mat = o.material;
      if (seen.has(mat)) continue;
      seen.add(mat);
      const channel = o !== floor || m.kind === 'sand' ? 'b' : m.kind === 'grass' ? 'r' : 'g';
      const previous = mat.onBeforeCompile;
      mat.customProgramCacheKey = () => `ground-${channel}-${o === floor}`;
      mat.onBeforeCompile = shader => {
        previous.call(mat, shader);
        shader.uniforms.grain = { value: grain };
        shader.uniforms.day = clock;
        shader.uniforms.wetness = wetness;
        shader.vertexShader = 'varying vec2 terrain;\n' + shader.vertexShader.replace('#include <project_vertex>', `
          terrain = (modelMatrix * vec4(transformed,1.)).xz;
          #include <project_vertex>`);
        shader.fragmentShader = 'varying vec2 terrain; uniform sampler2D grain; uniform float day,wetness;\n' +
          shader.fragmentShader.replace('#include <color_fragment>', `
            #include <color_fragment>
            float detail = texture2D(grain,terrain*.148).${channel};
            float cloud = texture2D(grain,terrain*.009 + day*vec2(.003,.001)).g;
            diffuseColor.rgb *= (1. + (detail-.5)*${o === floor ? '.51' : '.29'})
              * mix(vec3(.79,.85,.94),vec3(1.08,1.055,1.),smoothstep(.19,.68,cloud));
            if(wetness>.01){
              float sheen=smoothstep(.28,.78,detail*.65+.35*cloud);
              float grazing=1.-abs(normalize(vViewPosition).z);
              diffuseColor.rgb*=1.-wetness*.26;
              float pool=smoothstep(.55,.7,cloud*.62+detail*.38);
              float drift=sin(terrain.y*16.+day*2.+detail*3.);
              diffuseColor.rgb+=vec3(.14,.22,.29)*wetness*sheen*(.5+grazing+pool*(.72+.18*drift));
            }
          `);
      };
    }
  }

  function stonework(root, colors, clock) {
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
    const bands = [], gems = [], banners = [];
    root.traverse(o => {
      if (o.name !== 'map-asset-column') return;
      const mesh = o.children[0], matrix = new THREE.Matrix4();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const { x, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
        for (const y of [.66, 3.21, 3.45]) bands.push([x, y, z, .43, .095, .43, 0, colors[2]]);
        gems.push([x, 3.96, z, .57, .63, .69, 0, colors[3]]);
        const angle = Math.atan2(-x, -z);
        banners.push([x + .52*Math.sin(angle), 1.29, z + .52*Math.cos(angle), 1, 1, 1, angle]);
      }
    });
    const trim = new THREE.MeshToonMaterial({ gradientMap: window.Toon.init() });
    batch(root, new THREE.OctahedronGeometry(), trim.clone(), gems);
    batch(root, new THREE.CylinderGeometry(1, 1, 1, 12), trim, bands);
    if (!window.Regalia || !grain || !banners.length) return;
    const cloth = window.Toon.forgedGeometry(window.Regalia.banner, [colors[3], colors[2], '#73402a']);
    const silk = new THREE.MeshToonMaterial({ gradientMap: window.Toon.init(), vertexColors: true, side: THREE.DoubleSide });
    silk.onBeforeCompile = shader => {
      shader.uniforms.wind = clock;
      shader.uniforms.grain = { value: grain };
      shader.vertexShader = 'varying vec2 seam; uniform float wind;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          seam = position.xy;
          float loose = clamp(1.-position.y/2.11,0.,1.);
          transformed.z += loose*(.15+.12*sin(wind*3.+position.y*4.+instanceMatrix[3].x)+.06*cos(position.x*12.));
        `);
      shader.fragmentShader = 'varying vec2 seam; uniform sampler2D grain;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          if(seam.y>2.11) diffuseColor.rgb *= .58 + texture2D(grain,seam*.55).a;
          else {
            float d = abs(seam.x)*1.65 + abs(seam.y-1.19);
            float stitch = min(abs(d-.47),abs(abs(seam.x)-.415));
            stitch = min(stitch,abs(seam.y-abs(seam.x)*.54-.105));
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.98,.62,.18),1.-smoothstep(.012,.028,stitch));
            diffuseColor.rgb *= .88+.12*cos(seam.x*18.);
          }
        `);
    };
    batch(root, cloth, silk, banners).name = 'oath-banners';
  }

  // Highland light and wildlife share a clock. No per-particle CPU updates or
  // additional shadow maps: the lanterns project soft pools onto the paths.
  function settlementAir(root,clock,random,m){
    const air=new THREE.Group();
    air.name='highland-air';
    root.add(air);
    const daylight={value:1}, clear={value:1}, sunDir={value:new THREE.Vector3(26,40,16).normalize()};
    const beams=[],motes=[],wings=[],frames=[],glass=[],halos=[],pools=[],shade=[];
    const matrix=new THREE.Matrix4(), p=new THREE.Vector3();
    const windows=[];
    root.traverse(group=>{
      if(!group.isGroup) return;
      const key=group.userData.assetKey;
      if(/^(house\d|inn|blacksmith|sawmill|stable|city\d|desertHouse[AB]|bellTower)$/.test(key)){
        for(const o of group.children) if(o.material?.isMeshBasicMaterial&&!o.userData.isInk) windows.push(o.material);
      }
      if(m.kind!=='grass'||!/^(tree[1-4]|oak|orchard)$/.test(key)) return;
      const h=window.GameMapAssets.info(key).height;
      const mesh=group.children[0];
      for(const o of group.children){
        if(!o.isInstancedMesh) continue;
        const mat=o.material;
        o.userData.wind=true;
        mat.customProgramCacheKey=()=>`highland-wind-${h}`;
        mat.onBeforeCompile=shader=>{
          shader.uniforms.windTime=clock;
          shader.vertexShader='uniform float windTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            float sway=sin(windTime*1.65+dot(instanceMatrix[3].xz,vec2(.39,.21)));
            transformed.x+=${h.toFixed(6)}*.022*sway*smoothstep(.25,.98,position.y/${h.toFixed(6)});
          `);
        };
      }
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);
        const height=h*matrix.getMaxScaleOnAxis();
        shade.push([p.x,.023,p.z,height*.48,height*.63,1,0]);
        if(i%3===0 || key==='orchard'){
          for(let j=0;j<3;j++) beams.push([p.x+j*.65-.6,height*.8,p.z+random()-.5,
            (.38+random()*.88),height*.8,1,0]);
        }
        for(let j=0;j<6;j++) motes.push([p.x+random()*6-3,.5+random()*3,p.z+random()*6-3,.12+random()*.14,1,1,0]);
      }
    });
    for(const lot of root.userData.plots){
      const u=lot.door+1.75;
      const x=lot.x+u*lot.cos+lot.front*lot.sin,z=lot.z-u*lot.sin+lot.front*lot.cos;
      for(const y of [1.54,1.99]) frames.push([x,y,z,.46,.09,.46,0,0x46352f]);
      frames.push([x,2.08,z,.28,.11,.28,0,0x856130]);
      for(const a of [-.16,.16]) for(const b of [-.16,.16]) frames.push([x+a,1.76,z+b,.045,.44,.045,0,0x352627]);
      glass.push([x,1.76,z,.31,.41,.31,0]);
      halos.push([x,1.76,z,1.85,1,1,0]);
      pools.push([x-.65*lot.cos,.029,z+.65*lot.sin,4.7,1,4.7,0]);
    }
    batch(air,new THREE.BoxGeometry(),new THREE.MeshToonMaterial(),frames);
    const lamp=new THREE.MeshBasicMaterial({color:0xffda83});
    batch(air,new THREE.BoxGeometry(),lamp,glass);
    const flowers=root.getObjectByName('meadow-flowers');
    for(let i=0;flowers && i<flowers.count/2;i+=17){
      flowers.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);
      wings.push([p.x,.75+random()*.6,p.z,.14+random()*.09,1,1,0]);
    }
    for(let i=0;m.kind==='grass' && i<130;i++){
      const a=i*2.4;
      motes.push([46+18*Math.cos(a),.5+random()*1.8,-34+11*Math.sin(a),.26,1,1,0]);
    }
    // Each effect is one batch. The planes are transformed in the vertex
    // shader so the light shafts follow the sun, including in the explorer.
    function layer(name,items,vertex,fragment,opaque=false){
      const mat=new THREE.ShaderMaterial({
        uniforms:{clock,daylight,clear,sunDir},transparent:true,depthWrite:false,
        blending:opaque?THREE.NormalBlending:THREE.AdditiveBlending,side:THREE.DoubleSide,
        vertexShader:`uniform float clock,daylight,clear;uniform vec3 sunDir;
          varying vec2 st;varying float fade,seed;
          void main(){
            vec3 anchor=instanceMatrix[3].xyz;
            seed=dot(anchor.xz,vec2(1.74,7.23));
            float t=clock+seed;
            float w=instanceMatrix[0].x;
            st=uv*2.-1.;
            vec4 mv=viewMatrix*vec4(anchor,1.);
            fade=smoothstep(1.,3.,-mv.z)*(1.-smoothstep(24.,50.,-mv.z));
            ${vertex}
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader:`uniform float clock,daylight,clear;varying vec2 st;varying float fade,seed;
          void main(){
            float r=clamp(1.-length(st),0.,1.);
            ${fragment}
          }`
      });
      const mesh=batch(air,new THREE.PlaneGeometry(1,1,2,1),mat,items);
      if(mesh) mesh.name=name;
      return mesh;
    }
    layer('canopy-shade',shade,`
      anchor.xz-=sunDir.xz*instanceMatrix[1].y/max(.45,sunDir.y);
      mv=viewMatrix*vec4(anchor+vec3(st.x,0.,st.y)*w,1.);`,`
      float speckle=sin(st.x*21.+seed+clock)*sin(st.y*16.+sin(clock+seed));
      gl_FragColor=vec4(.075,.115,.18,fade*daylight*clear*smoothstep(0.,.72,r)*(.26+.075*speckle));`,true);
    const rays=layer('sun-shafts',beams,`
      float drop=(1.-uv.y)*instanceMatrix[1].y;
      mv.xyz-=(mat3(viewMatrix)*sunDir)*drop/max(.36,sunDir.y);
      mv.x+=st.x*w*(1.35-uv.y);
      fade*=smoothstep(.12,.5,sunDir.y)*(.8+.2*sin(t));`,`
      float beam=pow(max(0.,1.-abs(st.x)),2.)*(1.-st.y*st.y);
      gl_FragColor=vec4(1.,.84,.47,beam*fade*daylight*clear*.18);`);
    layer('gate-halos',halos,'mv.xy+=position.xy*w;',`
      gl_FragColor=vec4(1.,.51,.13,r*r*fade*(.75-.48*daylight));`);
    layer('gate-spill',pools,'mv=viewMatrix*vec4(anchor+vec3(position.x,0.,position.y)*w,1.);',`
      gl_FragColor=vec4(1.,.54,.16,r*r*fade*(.63-.51*daylight));`);
    layer('pollen-fireflies',motes,`
      mv.xyz+=mat3(viewMatrix)*vec3(sin(t*.68),.32*sin(t*1.3),cos(t*.43));
      mv.xy+=position.xy*w*(1.35-.88*daylight);
      fade*=.2+.8*pow(.5+.5*sin(t*2.6),2.);`,`
      gl_FragColor=vec4(1.,.94,.44,fade*clear*(r*r+pow(r,8.)*2.));`);
    const butterflies=layer('butterflies',wings,`
      mv.xyz+=mat3(viewMatrix)*vec3(1.1*sin(t),.36*sin(2.3*t),.7*cos(t*.75));
      float flap=sin(t*19.);
      float a=.66*sin(t*1.35);
      mv.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*w*vec2(st.x*(.6+.38*flap),st.y*.69+abs(st.x)*.5*flap);
      fade*=clear*daylight;`,`
      vec2 q=vec2(abs(st.x),st.y);
      float edge=min(length((q-vec2(.52,.32))*vec2(1.,.76)),length(q-vec2(.39,-.35))+.12);
      if(edge>.45)discard;
      vec3 color=sin(seed)>.1?vec3(1.,.52,.08):vec3(.55,.86,1.);
      if(edge>.35||q.x<.12)color=vec3(.17,.12,.18);
      gl_FragColor=vec4(color,fade);`,true);
    const leaves=root.getObjectByName('leaf-sprays');
    const district=root.getObjectByName('district-light');
    root.userData.setLight=(day,rain,dir)=>{
      daylight.value=day;
      clear.value=1-rain;
      if(dir) sunDir.value.copy(dir);
      if(rays) rays.visible=day>.35&&sunDir.value.y>.12&&rain<.5;
      if(butterflies) butterflies.visible=day>.4&&rain<.5;
      const sky=day*(1-rain*.66);
      if(leaves) leaves.material.color.setRGB(.09+.91*sky,.13+.87*sky,.24+.76*sky);
      const lit=1-sky;
      lamp.color.setRGB(.64+.36*lit,.5+.27*lit,.32+.06*lit);
      if(district && m.kind!=='ember') district.material.color.setScalar(.58+.52*lit);
      for(const mat of windows) mat.color.setRGB(.5+.65*lit,.48+.24*lit,.42-.14*lit);
    };
    root.userData.setLight(1,0);
  }

  function install(root, m, random, floor, pool) {
    const clock = { value: 0 };
    mill(root);
    court(root, palettes[m.kind], random);
    avenues(root, m, random);
    groundShadows(root, floor);
    const skyLight = {value:1}, wetness = {value:0};
    const gustStrength={value:0};
    water(pool, m, clock, skyLight, wetness);
    window.WorldVisuals?.water(pool.material,m.id);
    surfaces(root, floor, m, clock, wetness);
    stonework(root, palettes[m.kind], clock);
    shoreline(root, m, random);
    if(m.kind==='grass') meadow(root,m,clock);
    crowns(root, m, random, clock, gustStrength);
    firelight(root, clock, random);
    settlementAir(root,clock,random,m);
    return t => {
      clock.value = t;
      skyLight.value = root.userData.skyLight ?? 1;
      wetness.value = root.userData.wetness || 0;
      gustStrength.value = root.userData.gust || 0;
    };
  }
  // One two-sided mesh for all the small folded leaves, blooms and mineral fans.
  // Paint their shadows and surrounding soil directly into the existing floor.
  function borders(root,m,texture,beds,rng) {
    const [soil,leaf,tip,accent] = {
      grass: ['#587628',0x30652d,0x95bf3e,0xffbb24],
      ember: ['#28181c',0x3b2530,0x995147,0xff8243],
      sand: ['#b76826',0x287665,0x91b451,0xfb6451],
      city: ['#4b5754',0x285448,0x76a052,0xeee2ff],
      snow: ['#7396b9',0x265361,0x7ab9ba,0xff5042],
      gothic: ['#342337',0x25403b,0x54895b,0xd28bff],
    }[m.kind];
    const colors=[leaf,tip,accent].map(c=>new THREE.Color(c).convertSRGBToLinear());
    const pos=[],rgb=[];
    function tri(a,b,c,color) {
      pos.push(...a,...b,...c);
      for(let i=0;i<3;i++) rgb.push(color.r,color.g,color.b);
    }
    function rosette(x,y,z,size,flower) {
      const shard=m.kind==='ember', wide=m.kind==='sand';
      for(let i=0;i<8;i++){
        const a=i*2.4+x, dx=Math.sin(a), dz=Math.cos(a);
        const span=size*(shard?.36:.65)*(1-i*.08), w=size*(wide?.21:.14);
        const h=size*(.35+i*.086)*(shard?1.25:1);
        const base=[x,y,z], point=[x+span*dx,y+h,z+span*dz];
        const bend=[x+span*.36*dx,y+h*.62,z+span*.36*dz];
        for(const s of [-1,1]){
          const edge=[bend[0]+s*w*dz,y+h*.4,bend[2]-s*w*dx];
          tri(base,bend,edge,colors[0]);
          tri(bend,point,edge,colors[+(s>0)]);
        }
      }
      if(!flower)return;
      const top=y+size*1.22;
      tri([x-size*.055,y,z],[x+size*.055,y,z],[x,top,z],colors[0]);
      tri([x,y,z-size*.055],[x,y,z+size*.055],[x,top,z],colors[0]);
      for(let j=0;j<5;j++){
        const a=j*Math.PI*.4, dx=Math.sin(a)*size, dz=Math.cos(a)*size;
        tri([x,top-.17*size,z],[x+dx*.28+dz*.15,top,z+dz*.28-dx*.15],
          [x+dx*.27-dz*.15,top+.09*size,z+dz*.27+dx*.15],colors[2]);
      }
    }
    const g=texture.image.getContext('2d'), scale=texture.image.width/172;
    g.save();
    g.setTransform(scale,0,0,scale,86*scale,86*scale);
    for(const {x,z} of beds){
      g.save();
      g.translate(x,z);
      const angle=rng()*Math.PI;
      g.rotate(angle);
      const wash=g.createRadialGradient(0,0,0,0,0,1.52);
      wash.addColorStop(0,soil+'bf');wash.addColorStop(1,soil+'00');
      g.fillStyle=wash;g.fillRect(-1.55,-1.55,3.1,3.1);
      for(let i=0;i<12;i++){
        g.fillStyle=i%3?soil+'77':'#ffedbd69';
        g.beginPath();
        g.ellipse(rng()*2.3-1.15,rng()*1.6-.8,.09+rng()*.24,.09,rng(),0,Math.PI*2);
        g.fill();
      }
      g.restore();
      for(const u of [-.61,0,.61]){
        const v=(rng()-.5)*.48;
        rosette(x+u*Math.cos(angle)-v*Math.sin(angle),0,z+u*Math.sin(angle)+v*Math.cos(angle),
          u===0?.54+rng()*.24:.28+rng()*.23,u===0);
      }
    }
    g.restore();
    texture.needsUpdate=true;
    for(const lot of root.userData.plots){
      for(const s of [-1,1]){
        const width=lot.half-s*lot.door-1.75;
        for(let u=.61;u<width-.32;u+=.56){
          const across=lot.door+s*(1.75+u), forward=lot.front-.37;
          rosette(lot.x+across*lot.cos+forward*lot.sin,.01,
            lot.z-across*lot.sin+forward*lot.cos,.38+rng()*.32,rng()>.3);
        }
      }
    }
    if(!pos.length)return;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,new THREE.MeshToonMaterial({
      side:THREE.DoubleSide,vertexColors:true,gradientMap:window.Toon.init()
    }));
    mesh.name='verge-plants';
    mesh.receiveShadow=true;
    root.add(mesh);
  }
  return { install, borders };
})();
