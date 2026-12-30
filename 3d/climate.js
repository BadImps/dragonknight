'use strict';
// Weather is visual only. No wall clock, layout RNG or network events.
window.GameClimate = (() => {
  const profiles = {
    grass:  ['Rain',   0x267fc6, 0x8597ac, 0,   0,   .84],
    ember:  ['Embers', 0x762e36, 0x713d36, 1.2, .2,  .92],
    sand:   ['Dust',   0x418dc4, 0xca965d, .5,  .06, .94],
    city:   ['Rain',   0x43769e, 0x667b94, 2.5, .04, 1],
    snow:   ['Snow',   0x558fc6, 0xb6c8de, 1.8, .16, 1],
    gothic: ['Mist',   0x59496e, 0x80748d, 1.6, .14, .98],
  };
  const clamp = x => Math.max(0,Math.min(1,x));
  const smooth = x => { x = clamp(x); return x*x*(3-2*x); };
  function forecast(kind,seconds) {
    const [,,,phase,min,max] = profiles[kind];
    const front = .5-.38*Math.cos(seconds*.058+phase)-.12*Math.cos(seconds*.099+phase);
    return min+(max-min)*smooth((front-.18)/.64);
  }

  // A camera-relative sky drawn at far depth, after opaque surfaces.
  function skyDome(uniforms) {
    const dome = new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.ShaderMaterial({
      side:THREE.BackSide, depthWrite:false, uniforms,
      vertexShader:`varying vec3 ray;
        void main(){
          ray=position;
          vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_Position=clip.xyww;
        }`,
      fragmentShader:`varying vec3 ray;
        uniform vec3 zenith,horizon,solar;
        uniform float day,storm,clock,twilight;
        float hash(vec2 p){
          vec3 a=fract(p.xyx*.1031);
          a+=dot(a,a.yzx+33.33);
          return fract((a.x+a.y)*a.z);
        }
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
            mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        void main(){
          vec3 d=normalize(ray);
          float h=max(d.y,0.);
          vec3 col=mix(horizon,zenith,smoothstep(0.,.84,pow(h,.68)));
          if(h>.001){
            float sun=length(d-solar),moon=length(d+solar);
            float stars=step(.9975,hash(floor(d.xy*370.+d.z*73.)));
            col+=stars*(1.-day)*h*(.8+.2*sin(clock*2.+d.x*90.));
            col+=vec3(1.,.74,.36)*(.4*exp(-3.*sun)+.75*exp(-15.*sun)+1.-smoothstep(.046,.05,sun))*(1.-storm);
            col+=vec3(.65,.8,1.)*(.31*exp(-8.*moon)+.9*(1.-smoothstep(.034,.038,moon)))*(1.-storm);
            vec2 p=d.xz/(.1+h)*vec2(1.65,3.1)+clock*vec2(.016,.006);
            float n=.57*noise(p)+.29*noise(2.3*p+clock*.005)+.14*noise(5.4*p);
            float wisps=noise(p*vec2(1.6,6.)-vec2(clock*.041,.0));
            col=mix(col,horizon,.19*smoothstep(.48,.81,wisps)*(1.-storm));
            float cover=n+.26*storm;
            vec3 light=mix(vec3(.21,.27,.45),vec3(1.,.98,.93),day);
            light=mix(light,vec3(1.,.66,.42),twilight*.84);
            vec3 bank=mix(horizon*.84,light,.38+.62*smoothstep(.57,.6,cover));
            bank=mix(bank,horizon*(.62+.35*n),storm*.91);
            float lining=smoothstep(.49,.52,cover)*(1.-smoothstep(.52,.57,cover));
            bank+=lining*light*(.12+.72*exp(-3.5*sun))*(1.-storm);
            bank+=vec3(.16,.24,.46)*lining*exp(-2.8*moon)*(1.-day);
            col=mix(col,bank,smoothstep(.49,.52,cover)*smoothstep(.01,.22,h)*.96);
          }
          float mist=noise(d.xz*5.+clock*.013);
          col=mix(col,horizon,(.1+.33*storm)*mist*(1.-smoothstep(0.,.2,h)));
          gl_FragColor=vec4(col,1.);
        }`
    }));
    dome.name='moving-sky';
    dome.frustumCulled=false;
    dome.renderOrder=900;
    return dome;
  }

  // One static buffer. Both ends of each streak share the same drifting seed.
  const particles = {
    Rain:   [1050, 3,-18,.09,-.51,0xb9dafa,.56],
    Snow:   [850,.65,-1.7,.055,-.07,0xffffff,.94],
    Dust:   [540,2.2,.18,.14,.025,0xffd38b,.69],
    Embers: [380,.85,1.5,.035,.12,0xff8a39,.96],
    Wind:   [68,6,.02,1.3,.025,0xfffae2,.32],
  };
  function precipitation(clock,low) {
    const geometry = new THREE.BufferGeometry();
    const data = new Float32Array(1050*6);
    for(let i=0;i<1050;i++){
      const j=i*6;
      data[j]=data[j+3]=i*13.352%42;
      data[j+1]=data[j+4]=i*8.673%24;
      data[j+2]=data[j+5]=i*31.455%42;
    }
    geometry.setAttribute('position',new THREE.BufferAttribute(data,3));
    const tip = new Float32Array(2100);
    for(let i=1;i<tip.length;i+=2) tip[i]=1;
    geometry.setAttribute('tip',new THREE.BufferAttribute(tip,1));
    const u={clock, motion:{value:new THREE.Vector4()}, tint:{value:new THREE.Color()}, alpha:{value:0}};
    const streaks = new THREE.LineSegments(geometry,new THREE.ShaderMaterial({
      uniforms:u, transparent:true, depthWrite:false,
      vertexShader:`uniform vec4 motion; uniform float clock; attribute float tip;
        varying float fade;
        void main(){
          float t=clock*(.77+.45*fract(position.z*.73));
          vec3 p=position+vec3(motion.xy*t,.27*sin(t+position.x));
          vec3 span=vec3(42.,24.,42.);
          vec3 center=vec3(cameraPosition.x,max(10.,cameraPosition.y-6.),cameraPosition.z);
          p=mod(p-center,span)-span*.5+center;
          fade=smoothstep(0.,.6,p.y)*(1.-smoothstep(15.,21.,length(p.xz-center.xz)));
          p.xy+=motion.zw*tip;
          vec4 mv=viewMatrix*vec4(p,1.);
          fade*=smoothstep(.8,3.,-mv.z);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`uniform vec3 tint; uniform float alpha; varying float fade;
        void main(){gl_FragColor=vec4(tint,alpha*fade);}`
    }));
    streaks.name='weather-streaks';
    streaks.frustumCulled=false;
    streaks.userData.setWeather=(kind,strength,tier=0)=>{
      const spec=particles[kind];
      streaks.visible=!!spec && strength>.02;
      if(!streaks.visible) return;
      const [count,x,y,w,h,color,alpha]=spec;
      geometry.setDrawRange(0,2*Math.ceil(count*(low?.56:1)*strength*(1-.12*tier)));
      u.motion.value.set(x,y,w,h);
      u.tint.value.setHex(color);
      u.alpha.value=alpha*smooth(strength*3);
    };
    return streaks;
  }

  function install(map,scene,sun,hemi,renderer,explorer=false) {
    const m=map.palette, [local,blue,overcast]=profiles[m.kind];
    const color=hex=>new THREE.Color(hex);
    const top=color(blue), cloud=color(overcast), fog=color(m.fog);
    const sunlight=color(m.sun), skyFill=color(m.hemiSky), bounce=color(m.hemiGround);
    const amber=color(0xff914d), rose=color(0x915883), gold=color(0xffad79);
    const u={zenith:{value:color(blue)},horizon:{value:color(m.fog)},solar:{value:new THREE.Vector3()},
      clock:{value:0},day:{value:1},storm:{value:0},twilight:{value:0}};
    const low=!renderer.capabilities.isWebGL2 || window.navigator?.deviceMemory<=4;
    // Network snapshots drive cloud positions; streaks need a smooth frame clock.
    const particleClock={value:0};
    const sky=skyDome(u), rain=precipitation(particleClock,low);
    map.root.add(sky,rain);
    scene.background=null;
    if(!scene.fog) scene.fog=new THREE.Fog(m.fog,m.fogNear,m.fogFar);
    const direction=new THREE.Vector3();
    let shadowHour=-100;
    function update(seconds,hour=(15.5+seconds/20)%24,weather='Auto',animation=seconds,amount) {
      const auto=weather==='Auto', kind=auto?local:weather==='Storm'?'Rain':weather;
      const strength=amount??(auto?forecast(m.kind,seconds):kind==='Clear'?0:1);
      const storm=strength*(kind==='Wind'?0:kind==='Embers'?.45:kind==='Rain'?.85:.72);
      const a=(hour-6)*Math.PI/12, height=Math.sin(a);
      const day=smooth((height+.15)/.49), dusk=1-smooth(Math.abs(height)/.45);
      u.day.value=day; u.twilight.value=dusk; u.clock.value=seconds; u.storm.value=storm;
      particleClock.value=animation;
      u.solar.value.set(-Math.cos(a),height,.44).normalize();
      u.zenith.value.setHex(0x08112d).lerp(top,day).lerp(rose,dusk).lerp(cloud,.64*storm);
      u.horizon.value.setHex(0x253556).lerp(fog,day).lerp(gold,dusk).lerp(cloud,storm);
      const dim=1-storm*(1-day)*.63;
      u.zenith.value.multiplyScalar(dim);
      scene.fog.color.copy(u.horizon.value.multiplyScalar(dim));
      scene.fog.near=m.fogNear*(1-storm*.57);
      scene.fog.far=m.fogFar*(1-storm*.45);
      if(kind==='Mist' && amount!==undefined){
        scene.fog.near=m.fogNear*(1-strength*.96);
        scene.fog.far=m.fogFar*(1-strength*.88);
      }
      // Rotate the key light through twilight without flipping the shadow map.
      const arc=2*smooth((height+.24)/.24)-1;
      direction.set(-Math.cos(a)*arc,.26+.74*Math.abs(height),.44*arc).normalize();
      sun.position.copy(sun.target.position).addScaledVector(direction,explorer?120:52);
      sun.color.setHex(0x819fff).lerp(sunlight,day).lerp(amber,dusk).convertSRGBToLinear();
      const cloudBreak=Math.sin(seconds*.18)*Math.sin(seconds*.073);
      sun.intensity=m.sunI*(.35+.77*day)*(1-.72*storm+.13*storm*cloudBreak);
      hemi.color.setHex(0x7595ef).lerp(skyFill,day);
      hemi.groundColor.setHex(0x433867).lerp(bounce,day).convertSRGBToLinear();
      hemi.intensity=m.hemiI*(.58+.31*day)+.12+.09*storm;
      if(weather==='Storm'){
        const pulse=Math.pow(Math.max(0,Math.cos(seconds*.9)),120)*strength;
        hemi.intensity+=pulse*.85;
        sun.intensity+=pulse*1.6;
      }
      map.root.userData.setLight?.(day,storm,direction);
      map.root.userData.gust=kind==='Mist'?0:strength;
      map.root.userData.dkStorm=storm;
      map.root.userData.skyLight=day*(1-.65*storm);
      map.root.userData.wetness=kind==='Rain'?strength:0;
      rain.userData.setWeather(kind,strength,map.root.userData.renderTier);
      if(explorer && Math.abs(hour-shadowHour)>.055){
        renderer.shadowMap.needsUpdate=true;
        shadowHour=hour;
      }
      return strength;
    }
    map.climate={update};
    update(0);
  }
  return {install,forecast};
})();
