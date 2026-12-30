'use strict';
// Presentation only. Presets never change simulation time or world geometry used for navigation.
window.WorldVisuals=(()=>{
  const T=THREE, names=['Automatic','Low','Medium','High','Ultra'];
  let choice='Automatic',level=2;
  try{const saved=localStorage.getItem('dk3_graphics');if(names.includes(saved))choice=saved}catch{}
  function select(value){
    if(!names.includes(value))return;
    choice=value;
    try{localStorage.setItem('dk3_graphics',choice)}catch{}
    document.querySelectorAll('[data-graphics]').forEach(el=>el.value=value);
  }
  const control='<label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;color:#ffe2a6">Graphics<select data-graphics style="background:#211810;color:#ffe2a6;border:1px solid #ab8547;padding:8px;border-radius:4px">'+names.map(n=>'<option>'+n+'</option>').join('')+'</select></label>';
  const options={bloom:'Highlight glow',focus:'Boss intro focus',mirror:'Lake reflections (Ultra)'};
  let disabled=[];
  try{
    const stored=JSON.parse(localStorage.getItem('dk3_disabled_effects'));
    if(Array.isArray(stored))disabled=stored.filter(k=>Object.hasOwn(options,k));
  }catch{}
  const switches=Object.entries(options).map(([name,label])=>
    '<label class="toggle"><input type="checkbox" data-effect="'+name+'"><span class="track"></span><span>'+label+'</span></label>'
  ).join('');
  function settings(form,save=false){
    const fields=form.querySelectorAll('[data-effect]');
    if(save){
      disabled=Array.from(fields).filter(f=>!f.checked).map(f=>f.dataset.effect);
      try{localStorage.setItem('dk3_disabled_effects',JSON.stringify(disabled))}catch{}
    }else for(const f of fields)f.checked=!disabled.includes(f.dataset.effect);
  }
  const time={value:0},weather={value:0},quality={value:2},motion={value:1};
  const uniforms={dkTime:time,dkStorm:weather,dkQuality:quality,dkMotion:motion};
  function tune(budget){
    const requested=choice==='Automatic'?(budget.low?1:2):names.indexOf(choice)-1;
    level=Math.max(0,requested-Math.floor(budget.tier/2));
    quality.value=level;
    return level;
  }
  function cloth(mat,length,top){
    const base=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=> 'cloth-'+top+'-'+length;
    mat.onBeforeCompile=(s,renderer)=>{
      base.call(mat,s,renderer);
      Object.assign(s.uniforms,uniforms,{dkTop:{value:top},dkSize:{value:length}});
      s.vertexShader='uniform float dkTime,dkStorm,dkTop,dkSize,dkMotion;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float loose=smoothstep(0.,1.,(dkTop-position.y)/dkSize);
        transformed.z+=dkMotion*dkSize*loose*(.034+.024*dkStorm)*sin(dkTime*3.3+position.x*3.+loose*2.);
      `);
    };
    mat.needsUpdate=true;
  }
  // Bake the occlusion and reflected earth colour into the existing albedo once per map.
  function ground(tex,solids,region){
    const g=tex.image?.getContext?.('2d');
    if(!g)return;
    g.save();
    const k=tex.image.width/172;
    g.setTransform(k,0,0,k,86*k,86*k);
    for(const o of solids){
      const a=o.hx||o.r,b=o.hz||o.r;
      if(!a||!b||a>12||b>12||!Number.isFinite(o.x+o.z))continue;
      g.save();g.translate(o.x,o.z);g.rotate(-(o.az||0));g.scale(a+.85,b+.85);
      const shade=g.createRadialGradient(0,0,.12,0,0,1.25);
      shade.addColorStop(0,'rgba(28,19,37,.53)');shade.addColorStop(.65,'rgba(44,29,39,.28)');
      shade.addColorStop(.87,region==='forge'?'rgba(252,94,26,.11)':'rgba(115,76,43,.07)');
      shade.addColorStop(1,'rgba(75,50,50,0)');
      g.fillStyle=shade;g.fillRect(-1.25,-1.25,2.5,2.5);g.restore();
    }
    g.restore();tex.needsUpdate=true;
  }
  // Four independent bands of directional swell. Displacement is pinned at the shore.
  const mirror={value:null},project={value:new T.Matrix4()},reflection={value:0};
  function water(mat,region,canal=false){
    const lava=region==='forge',ice=region==='winterfell';
    const strength=({forge:.32,winterfell:.07,desert:.42,stormwall:1.18,castleville:.72})[region]||.65;
    mat.customProgramCacheKey=()=> 'waves-'+region+canal;
    const original=mat.onBeforeCompile;
    mat.onBeforeCompile=(s,renderer)=>{
      if(!canal)original.call(mat,s,renderer);
      Object.assign(s.uniforms,uniforms,{dkMirror:mirror,dkProject:project,dkReflect:reflection});
      const head='uniform float dkTime,dkStorm,dkQuality,dkMotion; varying vec3 dkWorld; varying float dkEdge;\n';
      s.vertexShader=head+`
      vec3 swell(vec2 p,vec2 dir,float wavelength,float amplitude){
        float k=6.283185/wavelength;
        float phase=k*dot(p,dir)-dkTime*sqrt(9.81*k)*${lava?'.36':'1.'};
        return amplitude*vec3(dir.x*.48*cos(phase),sin(phase),dir.y*.48*cos(phase));
      }
      `+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 wp=(modelMatrix*vec4(position,1.)).xyz;
        dkEdge=${canal?'0.':'length(position.xy)/18.'};
        vec3 d=swell(wp.xz,vec2(.8,.6),6.4,.049);
        if(dkQuality>.5)d+=swell(wp.xz,vec2(-.6,.8),3.5,.021);
        if(dkQuality>1.5)d+=swell(wp.xz,vec2(.96,-.28),2.4,.011)+swell(wp.xz,vec2(0.,1.),4.7,.015);
        if(dkQuality>2.5)d+=swell(wp.xz,vec2(1.,0.),1.45,.005)+swell(wp.xz,vec2(-.8,.6),1.8,.007);
        d*=dkMotion*(1.-smoothstep(.82,1.,dkEdge))*${strength.toFixed(2)}*(1.+dkStorm*.65);
        ${canal?'':'transformed+=vec3(d.x,-d.z,d.y); '}
        ${canal?'':'transformed.z=max(transformed.z,-.042);'}
        dkWorld=wp+d;
      `);
      s.fragmentShader=head+'uniform sampler2D dkMirror;uniform mat4 dkProject;uniform float dkReflect;\n'+s.fragmentShader.replace('#include <lights_fragment_begin>',`
        {
        vec2 q=dkWorld.xz;
        float t=dkMotion*dkTime*${lava?'.25':'1.'};
        vec2 flow=sin(q*vec2(2.2,1.6)+vec2(t,-t)+sin(q.yx*.91+t*.72));
        float caustic=pow(max(0.,1.-abs(flow.x+flow.y)*.93),7.);
        float foam=smoothstep(.82,.98,dkEdge+.038*flow.x)*(.52+.48*flow.y);
        float ripple=sin(q.x*4.+q.y*3.+t*3.+flow.y*3.);
        normal=normalize(normal+dkMotion*vec3(flow.x,.35*ripple,flow.y)*.042);
        vec3 eye=normalize(cameraPosition-dkWorld);
        float rim=pow(1.-abs(eye.y),3.);
        ${lava?`diffuseColor.rgb+=vec3(1.,.28,.018)*(.33+.5*caustic+.16*ripple);`:`
        diffuseColor.rgb*=.84+dkEdge*.34+.11*flow.x+.06*ripple;
        diffuseColor.rgb+=vec3(.13,.33,.34)*caustic*.62+vec3(.7,.91,1.)*(foam*.8+rim*.6);
        diffuseColor.rgb+=vec3(.7,.91,1.)*smoothstep(.94,1.,ripple)*max(0.,flow.x)*.32;
        if(dkReflect>.5){
          vec4 uvp=dkProject*vec4(dkWorld,1.);
          vec2 coord=uvp.xy/uvp.w*.5+.5+flow*.008;
          diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(dkMirror,clamp(coord,.002,.998)).rgb,.19+rim*.29);
        }
        ${ice?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.85,1.),.42);':''}`}
        }
        #include <lights_fragment_begin>
      `);
    };
    mat.needsUpdate=true;
  }
  // A fixed pool of GPU ballistic sparks. Reuse one draw call across the entire wave.
  let sparks,marks,cursor=0,stamp=0,normal;
  function effects(scene){
    const g=new T.BufferGeometry();
    for(const [key,n] of [['position',3],['velocity',3],['birth',1],['tint',3]]){
      const data=new Float32Array(256*n);
      if(key==='birth')data.fill(-100);
      g.setAttribute(key,new T.BufferAttribute(data,n).setUsage(T.DynamicDrawUsage));
    }
    sparks=new T.Points(g,new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`attribute vec3 velocity,tint;attribute float birth;uniform float dkTime;
        varying vec3 col;void main(){
          float age=dkTime-birth;
          if(age<0.||age>.48){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
          vec3 p=position+age*velocity;p.y-=age*age*10.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          col=tint*(1.-age/.48);gl_PointSize=clamp(120./gl_Position.w,2.,11.);
        }`,
      fragmentShader:`varying vec3 col;void main(){gl_FragColor=vec4(col,1.-smoothstep(.05,.5,length(gl_PointCoord-.5)));}`
    }));
    sparks.frustumCulled=false;scene.add(sparks);
    const geometry=new T.PlaneGeometry(1,1);
    marks=Array.from({length:10},()=>{
      const obj=new T.Mesh(geometry,new T.ShaderMaterial({
        uniforms:{fade:{value:0}},transparent:true,depthWrite:false,
        vertexShader:'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`varying vec2 v;uniform float fade;void main(){
          float a=atan(v.y,v.x);float r=length(v)+.035*sin(13.*a)+.03*cos(7.*a);
          gl_FragColor=vec4(.115,.055,.035,fade*(1.-smoothstep(.1,.42,r)));
        }`
      }));obj.rotation.x=-Math.PI/2;obj.visible=false;scene.add(obj);return obj;
    });
  }
  function impact(e,angle,color,heavy){
    if(!sparks||!motion.value)return;
    const c=new T.Color(color),a=sparks.geometry.attributes;
    for(let j=0;j<([2,4,7,10][level])*(heavy?2:1);j++){
      const i=cursor++%256,v=angle+Math.random()*2.8-1.4,k=2+Math.random()*4;
      a.position.setXYZ(i,e.x,e.boss?2:1,e.z);
      a.velocity.setXYZ(i,k*Math.sin(v),1+Math.random()*4,k*Math.cos(v));
      a.birth.setX(i,time.value);a.tint.setXYZ(i,c.r,c.g,c.b);
    }
    for(const key in a)a[key].needsUpdate=true;
    if(heavy){
      const obj=marks[stamp++%marks.length];obj.visible=true;obj.position.set(e.x,.035,e.z);
      obj.scale.setScalar(e.boss?5:2.7);obj.userData.born=time.value;
    }
  }
  function gear(mesh,anchor,tier){
    const m=mesh.material;
    if(!m)return;
    if(anchor==='cape'){
      // The Blender atlas is shared with rigid armour. Only the cape may bend.
      mesh.material=m.clone();
      mesh.geometry.computeBoundingBox();
      const box=mesh.geometry.boundingBox;
      cloth(mesh.material,Math.max(.01,box.max.y-box.min.y),box.max.y);
      return;
    }
    if(!m.isMeshStandardMaterial||!m.map||!mesh.geometry.attributes.uv)return;
    const metal=/blade|shield|left|right/.test(anchor);
    m.roughness=metal?.4:.63;m.metalness=metal?.38:.16;
    if(!normal){
      const d=new Uint8Array(128*128*4);
      for(let i=0;i<128*128;i++){
        const x=(i%128)*Math.PI/64,y=(i>>7)*Math.PI/64;
        d.set([128+8*Math.sin(15*x+7*y),128+17*Math.cos(41*y+Math.sin(x*3)),253,255],i*4);
      }
      normal=new T.DataTexture(d,128,128,T.RGBAFormat);
      normal.wrapS=normal.wrapT=T.RepeatWrapping;normal.repeat.set(4,4);
      normal.magFilter=T.LinearFilter;normal.minFilter=T.LinearMipmapLinearFilter;
      normal.generateMipmaps=true;normal.needsUpdate=true;
    }
    if(choice!=='Low'){m.normalMap=normal;m.normalScale.set(.52,.52);m.bumpMap=null;}
    if(metal && tier>=3){
      m.emissive.setHex(tier>=5?0xffb55c:0xb69aff);
      m.emissiveIntensity=.42;
    }
  }
  // Render bright neighbours and the colour curve in a single pass. Keep the HUD in CSS.
  let target,quad,post,screen,mirrorTarget,mirrorCamera,lastReflection=-1,lastFrame=-1,active,activeLake;
  const grades={highland:0xfffcf2,forge:0xffe5d2,desert:0xffefd6,stormwall:0xe4f2ff,winterfell:0xe1f5ff,castleville:0xf1e2ff};
  function createPass(renderer){
    target=new T.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false});
    if(renderer.capabilities.isWebGL2)target.depthTexture=new T.DepthTexture(1,1);
    screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
    post=new T.Scene();
    quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:{depthMap:{value:target.depthTexture||null},clip:{value:new T.Vector2()},tex:{value:target.texture},pixel:{value:new T.Vector2()},grade:{value:new T.Color()},focus:{value:0},glow:{value:0}},
      depthTest:false,depthWrite:false,
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`uniform sampler2D tex,depthMap;uniform vec2 pixel,clip;uniform vec3 grade;uniform float focus,glow;varying vec2 v;
      void main(){
        vec3 c=texture2D(tex,v).rgb;
        if(glow+focus>0.){
          vec2 d=pixel*(2.2+step(1.,focus)*2.);
          vec3 blur=(texture2D(tex,v+d).rgb+texture2D(tex,v-d).rgb+texture2D(tex,v+vec2(d.x,-d.y)).rgb+texture2D(tex,v-vec2(d.x,-d.y)).rgb)*.25;
          if(focus>0.){
            float z=texture2D(depthMap,v).x;
            float meters=clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
            c=mix(c,blur,smoothstep(4.,13.,abs(meters-focus))*.84);
          }
          c+=glow*max(blur-.63,vec3(0.))*.34;
        }
        c*=mix(vec3(1.),grade,.44);
        c=c*1.11/(1.+.14*c);
        gl_FragColor=vec4(c,1.);
        #include <encodings_fragment>
      }`
    }));quad.frustumCulled=false;post.add(quad);
  }
  function render(renderer,scene,camera,map,budget,seconds,reduced,intro){
    const previous=renderer.info.autoReset;
    renderer.info.autoReset=false;
    renderer.info.reset();
    try{draw(renderer,scene,camera,map,budget,seconds,reduced,intro);}
    finally{renderer.setRenderTarget(null);renderer.info.autoReset=previous;}
  }
  function draw(renderer,scene,camera,map,budget,seconds,reduced,intro){
    const q=tune(budget);
    if(!sparks)effects(scene);
    if(active!==map||seconds<lastFrame){
      active=map;lastReflection=-1;sparks.geometry.attributes.birth.array.fill(-100);
      sparks.geometry.attributes.birth.needsUpdate=true;
      for(const m of marks)m.visible=false;
      activeLake=map?.pond?map.root.getObjectByName('lake'):null;
    }
    lastFrame=seconds;time.value=seconds;motion.value=reduced?0:1;
    weather.value=map?.root.userData.dkStorm||0;
    for(const m of marks)if(m.visible){
      const age=seconds-m.userData.born;
      m.visible=age>=0&&age<3;m.material.uniforms.fade.value=.48*(1-age/3);
    }
    const side=Math.min([512,1024,1024,2048][q],renderer.capabilities.maxTextureSize||2048);
    const lamp=scene.children.find(o=>o.isDirectionalLight&&o.castShadow);
    if(lamp&&lamp.shadow.mapSize.x!==side){
      const sh=lamp.shadow;sh.mapSize.set(side,side);sh.map?.dispose();sh.map=null;renderer.shadowMap.needsUpdate=true;
    }
    reflection.value=0;
    const lake=map?.pond;
    if(q===3&&!disabled.includes('mirror')&&lake&&map.id!=='forge'&&Math.hypot(camera.position.x-lake.x,camera.position.z-lake.z)<43){
      const mesh=activeLake;
      if(mesh){
        if(!mirrorTarget){
          mirrorTarget=new T.WebGLRenderTarget(384,256);
          mirrorCamera=new T.PerspectiveCamera();
        }
        if(lastReflection<0||seconds<lastReflection||seconds-lastReflection>.1){
          lastReflection=seconds;
          const h=mesh.position.y,eye=camera.position,aim=camera.getWorldDirection(new T.Vector3());
          mirrorCamera.copy(camera);mirrorCamera.position.y=2*h-eye.y;
          mirrorCamera.up.set(0,-1,0);aim.y*=-1;
          mirrorCamera.lookAt(aim.add(mirrorCamera.position));mirrorCamera.updateMatrixWorld();
          project.value.multiplyMatrices(mirrorCamera.projectionMatrix,mirrorCamera.matrixWorldInverse);
          const visible=mesh.visible,dirty=renderer.shadowMap.needsUpdate;
          mesh.visible=false;renderer.shadowMap.needsUpdate=false;
          try{renderer.setRenderTarget(mirrorTarget);renderer.render(scene,mirrorCamera);}
          finally{renderer.setRenderTarget(null);mesh.visible=visible;renderer.shadowMap.needsUpdate=dirty;}
        }
        mirror.value=mirrorTarget.texture;reflection.value=1;
      }
    }
    if(q<1||Math.max(renderer.domElement.width,renderer.domElement.height)>renderer.capabilities.maxTextureSize){
      if(target&&target.width>1)target.setSize(1,1);
      renderer.render(scene,camera);return;
    }
    if(!target)createPass(renderer);
    target.setSize(renderer.domElement.width,renderer.domElement.height);
    const u=quad.material.uniforms;
    u.grade.value.setHex(map?.capital?0xfff4df:grades[map?.id]||0xffffff);
    u.pixel.value.set(1/target.width,1/target.height);
    u.clip.value.set(camera.near,camera.far);
    u.focus.value=intro&&!reduced&&q>1&&target.depthTexture&&!disabled.includes('focus')?Math.hypot(13+intro*2,3):0;
    u.glow.value=q>=2&&!disabled.includes('bloom')?1:0;
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    renderer.setRenderTarget(null);renderer.render(post,screen);
  }
  function preview(seconds,reduced){
    time.value=seconds;motion.value=reduced?0:1;weather.value=0;
  }
  return {control,switches,settings,select,preview,get choice(){return choice},water,cloth,ground,gear,impact,render,tune};
})();
