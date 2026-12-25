'use strict';
/* ============================================================
   Toon — cel-shaded material conversion for the whole game.
   Keeps textures/normal maps but swaps PBR lighting for stepped
   gradient lighting, plus optional inverted-hull ink outlines.
   ============================================================ */
window.Toon = (() => {
  let gradient = null;
  const converted = new WeakMap();

  function init() {
    if (gradient) return gradient;
    const steps = [32, 86, 166, 255];
    const data = new Uint8Array(steps.length * 4);
    steps.forEach((v, i) => { data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v; data[i * 4 + 3] = 255; });
    gradient = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
    gradient.magFilter = gradient.minFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
    return gradient;
  }

  // A narrow, stepped edge light keeps silhouettes readable in shadow.
  function edgeLight(shader) {
    shader.fragmentShader = shader.fragmentShader.replace('gl_FragColor = vec4( outgoingLight,', `
      float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      float rim = smoothstep(.63,.7,edge) + .65*smoothstep(.88,.93,edge);
      float skyFacing = smoothstep(-.4,.8,normal.y);
      vec3 bounce = mix(vec3(.024,.034,.068),vec3(.115,.083,.046),skyFacing);
      outgoingLight += rim * (.24*outgoingLight + bounce);
      #if NUM_DIR_LIGHTS > 0
        float keyFacing = smoothstep(.12,.78,dot(normal,directionalLights[0].direction));
        outgoingLight += smoothstep(.38,.82,edge)*keyFacing*directionalLights[0].color*.115;
      #endif
      gl_FragColor = vec4( outgoingLight,`);
  }

  // KayKit's capes share a local pattern space, including the hooded rogue.
  // Draw the embroidery before skinning so it follows the cloth through poses.
  function heraldry(root) {
    const hooded = !!root.getObjectByName('Rogue_Head_Hooded');
    const colors = {
      Knight_Cape: [0x08595c, 0xffcc70],
      Barbarian_Cape: [0x8f2819, 0xff9b46],
      Rogue_Cape: hooded ? [0x251739, 0xcc98fe] : [0x274273, 0xb2ebff],
      Mage_Cape: [0x135342, 0x94ffd0],
    };
    root.traverse(o => {
      const palette = colors[o.name];
      if (!palette || !o.isMesh || !o.material.isMeshToonMaterial) return;
      const [cloth, thread] = palette.map(hex => new THREE.Color(hex).convertSRGBToLinear());
      o.material.onBeforeCompile = shader => {
        edgeLight(shader);
        shader.uniforms.cloth = { value: cloth };
        shader.uniforms.thread = { value: thread };
        shader.vertexShader = 'varying vec2 stitch;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          stitch = vec2(abs(position.x),-position.y);
        `);
        shader.fragmentShader = 'varying vec2 stitch; uniform vec3 cloth, thread;\n' +
          shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          float fold = .84 + .16*cos(stitch.x*29.);
          float diamond = stitch.x*1.55 + abs(stitch.y-.58);
          float hem = stitch.y + stitch.x*.085;
          float gold = 1.-smoothstep(.022,.033,abs(diamond-.275));
          gold = max(gold,1.-smoothstep(.075,.09,diamond));
          gold = max(gold,1.-smoothstep(.016,.024,abs(hem-1.035)));
          gold = max(gold,1.-smoothstep(.012,.018,abs(hem-.974)));
          diffuseColor.rgb = mix(cloth*fold,thread,gold);
        `);
      };
    });
  }

  function toonMaterial(mat) {
    if (!mat || converted.has(mat)) return converted.get(mat);
    // Basic/unlit and custom GLSL shader materials (smoke, fire, glow, projectiles) stay unlit.
    if (mat.isMeshBasicMaterial || mat.isMeshToonMaterial || mat.isShaderMaterial || mat.isRawShaderMaterial) {
      if (mat.isMeshToonMaterial && mat.onBeforeCompile === THREE.Material.prototype.onBeforeCompile)
        mat.onBeforeCompile = edgeLight;
      converted.set(mat, mat); return mat;
    }
    const m = new THREE.MeshToonMaterial({
      color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
      map: mat.map || null,
      gradientMap: init(),
      lightMap: mat.lightMap || null,
      aoMap: mat.aoMap || null,
      emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
      emissiveIntensity: mat.emissiveIntensity !== undefined ? mat.emissiveIntensity : 1,
      emissiveMap: mat.emissiveMap || null,
      bumpMap: mat.bumpMap || null,
      bumpScale: mat.bumpScale !== undefined ? mat.bumpScale : 1,
      normalMap: mat.normalMap || null,
      normalScale: mat.normalScale ? mat.normalScale.clone() : new THREE.Vector2(1, 1),
      transparent: !!mat.transparent,
      opacity: mat.opacity !== undefined ? mat.opacity : 1,
      side: mat.side || THREE.FrontSide,
      depthWrite: mat.depthWrite !== false,
      vertexColors: !!mat.vertexColors,
      skinning: !!mat.skinning,
      morphTargets: !!mat.morphTargets,
      morphNormals: !!mat.morphNormals,
      alphaTest: mat.alphaTest || 0,
      fog: mat.fog !== false,
    });
    m.onBeforeCompile = edgeLight;
    if (mat.userData && mat.userData.shader) m.userData.shader = mat.userData.shader;
    converted.set(mat, m);
    return m;
  }

  /* Recolour the Rogue_Hooded clothing texels, not the whole character:
     multiply-tinting a textured material barely changes saturated green,
     while removing the atlas also removes the face and painted details. */
  function blackUniform(map) {
    if (!map || !map.image) return null;
    const image = map.image;
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (g > 45 && g > r * 1.17 && g > b * 1.08) {
        const shade = Math.max(12, Math.min(48, Math.round(g * 0.23)));
        d[i] = shade; d[i + 1] = shade + 1; d[i + 2] = shade + 5;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = map.encoding;
    tex.flipY = map.flipY;
    tex.wrapS = map.wrapS; tex.wrapT = map.wrapT;
    tex.repeat.copy(map.repeat);
    tex.magFilter = map.magFilter; tex.minFilter = map.minFilter;
    tex.needsUpdate = true;
    return tex;
  }

  function forgedGeometry([vertices, faces], palette) {
    const positions = [], colors = [];
    const dyes = palette.map(hex => new THREE.Color(hex).convertSRGBToLinear());
    for (const [dye, a, b, c] of faces) {
      for (const i of [a, b, c]) {
        positions.push(vertices[i*3], vertices[i*3+1], vertices[i*3+2]);
        dyes[dye].toArray(colors, colors.length);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  let dawnblade;
  function equipKnight(root) {
    const blade = root.getObjectByName('1H_Sword');
    if (!window.Regalia || !blade?.isMesh || !root.getObjectByName('Knight_Helmet')) return;
    if (!dawnblade) dawnblade = forgedGeometry(window.Regalia.sword,
      [0x35233c, 0xffbd50, 0xd5f4ff, 0x156076, 0x61ffe4]);
    blade.geometry = dawnblade;
    const mat = new THREE.MeshToonMaterial({ gradientMap: init(), vertexColors: true });
    blade.material = mat;
    mat.onBeforeCompile = shader => {
      edgeLight(shader);
      shader.fragmentShader = shader.fragmentShader.replace('float edge =', `
          float glint = max(0.,dot(normal,normalize(normalize(vViewPosition)+vec3(-.5,.7,.4))));
          outgoingLight += vec3(.45,.53,.58)*smoothstep(.92,.98,glint);
          outgoingLight += .46*diffuseColor.rgb*step(.8,diffuseColor.g)*step(diffuseColor.r,.3);
          float edge =`);
    };
  }

  /* Convert every material under a root to toon materials. */
  function applyToObject(root) {
    if (!root) return root;
    root.traverse(o => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      if (Array.isArray(o.material)) o.material = o.material.map(toonMaterial);
      else o.material = toonMaterial(o.material);
      if (o.isSkinnedMesh) {
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
          mat.skinning = true; mat.needsUpdate = true;
        }
      }
    });
    equipKnight(root);
    heraldry(root);
    return root;
  }

  /* Inverted-hull outline. Skinned meshes share the original skeleton so
     the ink follows every animation. Used for the hero and dragon bosses. */
  function addOutlines(root, thickness) {
    const ink = new THREE.MeshBasicMaterial({
      color: 0x0a0810, side: THREE.BackSide, depthWrite: true, fog: true
    });
    const skinnedInk = ink.clone();
    skinnedInk.skinning = true;
    const t = thickness || 0.025;
    const outlines = [];
    const originals = [];
    root.traverse(o => { if (o.isMesh || o.isSkinnedMesh) originals.push(o); });
    for (const o of originals) {
      if (!o.geometry || !o.visible || (o.material && o.material.transparent)) continue;
      let shell;
      if (o.isSkinnedMesh) {
        shell = new THREE.SkinnedMesh(o.geometry, skinnedInk);
        shell.bind(o.skeleton, o.bindMatrix);
      } else {
        shell = new THREE.Mesh(o.geometry, ink);
      }
      shell.position.copy(o.position);
      shell.rotation.copy(o.rotation);
      shell.quaternion.copy(o.quaternion);
      shell.scale.copy(o.scale).multiplyScalar(1 + t);
      shell.renderOrder = -1;
      shell.castShadow = false;
      shell.receiveShadow = false;
      shell.userData.isInk = true;
      o.userData.dkOutline = shell;
      (o.parent || root).add(shell);
      outlines.push(shell);
    }
    return outlines;
  }

  return { init, toonMaterial, applyToObject, addOutlines, blackUniform, heraldry, equipKnight, forgedGeometry, get gradient() { return gradient; } };
})();
