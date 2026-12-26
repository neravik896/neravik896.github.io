/* Один внутрішній блок, одне джерело світла для потоку в усіх розділах. */
(() => {
  'use strict';
  const T = window.THREE;
  const stage = document.querySelector('.stage');
  const screen = document.querySelector('#bg-canvas');
  const wind = document.querySelector('#wind');
  const ctx = wind.getContext('2d');
  const backup = stage.querySelector('.backup');
  const aura = stage.querySelector('.aura');
  const mobile = matchMedia('(max-width:859px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min,x));
  const mix = (a,b,t) => a + t * (b-a);
  const state = {x:0,y:0,w:0,rx:0,ry:0,rz:0,alpha:1,air:1,glow:1};
  const cold = 0x0ea5e9, hot = 0xf97316;
  let scene, camera, renderer, unit, blade, led, trim, ventLight, points, active3d = false;
  let width, height, dpr, windDpr, start, last = 0, target = 0, warmth = 0, displayMode = -1;
  let dirty = true, frame = 0, mouseX = 0, mouseY = 0, aimX = 0, aimY = 0;
  let randomSeed = 3141;
  function random() {
    randomSeed = (1664525 * randomSeed + 1013904223) >>> 0;
    return randomSeed / 4294967296;
  }
  const dust = Array.from({length: 220}, () => [random(), random(), random(), random()]);
  const ribbons = Array.from({length: 175}, (_,i) => [random(), random(), random(), random(), i % 7]);
  const cameraDistance = 13.6;
  const toColor = t => 'rgb(' + [mix(14,249,t),mix(165,115,t),mix(233,22,t)].map(Math.round).join(',') + ')';

  // Розподіляємо сегменти коробки вздовж фасок. Площина передньої панелі трохи опукла.
  function shellGeometry(w,h,d,r,curve) {
    const n = mobile.matches ? 7 : 11;
    const geom = new T.BoxGeometry(w,h,d,n,curve ? n + 12 : n,n);
    const pos = geom.attributes.position, norm = geom.attributes.normal;
    const sizes = [w/2,h/2,d/2];
    const v = new T.Vector3(), core = new T.Vector3(), normal = new T.Vector3();
    const center = new T.Vector3();
    for(let i=0;i<pos.count;i++) {
      v.fromBufferAttribute(pos,i);
      for(let j=0;j<3;j++) {
        const extent = sizes[j], amount = v.getComponent(j)/extent;
        const edge = j === 1 && curve ? .56 : 1/n;
        const a = Math.abs(amount);
        const p = a < edge ? (extent-r)*a/edge : extent-r+(a-edge)*r/(1-edge);
        v.setComponent(j,Math.sign(amount)*p);
        core.setComponent(j,clamp(v.getComponent(j),-extent+r,extent-r));
      }
      normal.subVectors(v,core).normalize();
      center.copy(core).addScaledVector(normal,r);
      if(curve) {
        const y = center.y / sizes[1];
        center.z += curve*(1-y*y);
        normal.y += normal.z*2*curve*y/sizes[1];
        normal.normalize();
      }
      pos.setXYZ(i,center.x,center.y,center.z);
      norm.setXYZ(i,normal.x,normal.y,normal.z);
    }
    return geom;
  }
  function add(geometry, material, x=0,y=0,z=0,parent=unit) {
    const obj = new T.Mesh(geometry, material);
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function box(w,h,d,r,material,x,y,z,curve=0,parent=unit) {
    return add(r ? shellGeometry(w,h,d,r,curve) : new T.BoxGeometry(w,h,d),material,x,y,z,parent);
  }
  function finish(color, roughness=.37, metalness=.07) {
    return new T.MeshStandardMaterial({color,roughness,metalness});
  }
  function texture(w,h,draw) {
    const canvas = document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    if(draw) draw(canvas.getContext('2d'));
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  function decal(w,h,x,y,z,tex) {
    return add(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}),x,y,z);
  }
  function display(heat) {
    const c = led.image.getContext('2d');
    c.clearRect(0,0,768,256);
    c.save();
    c.shadowBlur = 18;
    c.shadowColor = heat ? '#ff7123' : '#13bcff';
    c.strokeStyle = heat ? '#ffdeb5' : '#c4f5ff';
    c.fillStyle = c.strokeStyle;
    c.lineCap='round'; c.lineJoin='round';
    const segments=[[0,0,64,0],[70,6,70,60],[70,73,70,126],[64,132,0,132],[-6,126,-6,73],[-6,60,-6,6],[0,66,64,66]];
    const digits={1:'12',8:'0123456',2:'01643',6:'065432'};
    function digit(n,x){
      c.save();
      c.translate(x,61);
      c.transform(1,0,-.055,1,5,0);
      c.lineWidth=11;
      for(const i of digits[n]) {
        const [a,b,d,e]=segments[i];
        c.beginPath(); c.moveTo(a,b); c.lineTo(d,e); c.stroke();
      }
      c.restore();
    }
    digit(heat?2:1,76);digit(heat?6:8,196);
    c.lineWidth=9;
    c.beginPath();c.arc(321,74,16,0,Math.PI*2);c.stroke();
    c.font='500 106px Arial'; c.fillText('C',352,166);
    c.lineWidth=10;
    for(let i=0;i<3;i++) {
      c.beginPath(); c.arc(609,165,31+i*24,Math.PI*1.26,Math.PI*1.74); c.stroke();
    }
    c.beginPath(); c.arc(609,167,9,0,Math.PI*2); c.fill();
    c.restore();
    led.needsUpdate=true;
    displayMode=heat;
  }
  function studio() {
    const map=texture(1024,512,c=>{
      const g=c.createLinearGradient(0,0,0,512);
      [[0,'#f7fcff'],[.32,'#ecf4ff'],[.42,'#243752'],[.53,'#748ea7'],[.68,'#8bb1d7'],[1,'#3b6398']].forEach(([p,col])=>g.addColorStop(p,col));
      c.fillStyle=g; c.fillRect(0,0,1024,512);
      c.fillStyle='#ffffff';
      c.fillRect(88,135,314,66); c.fillRect(815,54,90,372); c.fillRect(465,192,265,18);
      c.fillStyle='#b4eeff'; c.fillRect(20,355,570,24);
    });
    map.mapping=T.EquirectangularReflectionMapping;
    scene.environment=map;
    scene.add(new T.HemisphereLight(0xf6fbff,0x80afda,.92));
    function soft(col,intensity,x,y,z) {
      const light = new T.DirectionalLight(col,intensity);
      light.position.set(x,y,z); scene.add(light);
    }
    soft(0xffffff,1.16,-2,5,4);
    soft(0x9acfff,1.7,2,3,-4);
    soft(0xd1eaff,.46,3,-1,2);
    ventLight = new T.PointLight(cold,4.5,3.8,1.5);
    ventLight.position.set(.1,-1.37,1.28);
    unit.add(ventLight);
  }
  function buildUnit(){
    const ivory=finish(0xe3ebfa,.29,.13), shell=finish(0xd6dfe9,.35,.16);
    const ceramic=finish(0xe7ecf1,.245,.15), silver=finish(0xbfcfdf,.24,.57);
    const edge=finish(0x74869b,.29,.56), seam=finish(0x384452,.44,.21);
    const black=finish(0x02050b,.48,.17), fin=finish(0x0c1625,.42,.24);
    const glass=finish(0x03101e,.23,.17);
    const dark=new T.MeshBasicMaterial({color:0x061322});
    trim=new T.MeshBasicMaterial({color:0xaeeeff});
    // Задня кришка, нижній піддон, торці та пази для повітря.
    box(5.96,1.84,1.45,.235,shell,0,0,-.135);
    box(5.89,1.74,.27,.115,seam,0,.015,-.769);
    box(5.85,1.69,.25,.109,shell,0,.015,-.793);
    box(5.92,.52,1.04,.195,shell,0,-.708,-.173);
    box(5.96,.19,1.12,.09,ivory,0,-.898,-.038);
    for(const sign of [-1,1]){
      box(.28,1.9,1.525,.135,ivory,2.882*sign,-.008,-.073);
      box(.27,.61,1.13,.113,ivory,2.877*sign,-.672,.223);
      box(.06,1.5,.56,.029,shell,2.999*sign,.014,-.325);
      for(let j=0;j<(mobile.matches ? 6 : 9);j++) {
        const y=.56-j*.088;
        box(.017,.037,.386,.008,seam,3.027*sign,y,-.352);
        box(.018,.009,.367,0,ivory,3.027*sign,y-.02,-.348);
      }
      box(.015,.017,.74,0,edge,3.016*sign,-.43,-.08);
    }
    box(5.38,.07,.92,.03,black,0,.897,-.148);
    for(let j=0;j<8;j++) box(5.43,.033,.037,0,edge,0,.937,-.58+j*.113);
    for(let j=-3;j<=3;j++) box(.045,.036,.97,0,shell,j*.762,.946,-.18);
    // Порожнина виходу, напрямні, осі повороту та довга рухома стулка.
    box(5.59,.573,.37,.105,black,0,-.686,.456);
    box(5.52,.43,.075,.034,dark,0,-.703,.648);
    for(let i=-1;i<=1;i++)box(5.52,.027,.16,0,fin,0,-.7+.1*i,.666);
    const finCount = mobile.matches ? 13 : 23;
    const slatGeo=new T.BoxGeometry(.026,.36,.196);
    const fins=new T.InstancedMesh(slatGeo,fin,finCount);
    const tab=new T.Object3D();
    for(let j=0;j<finCount;j++) {
      tab.position.set(5.34*(j/(finCount-1)-.5),-.685,.693);
      tab.rotation.y=-.29; tab.updateMatrix(); fins.setMatrixAt(j,tab.matrix);
    }
    unit.add(fins);
    box(5.49,.014,.024,0,trim,0,-.539,.82);
    box(5.44,.021,.214,0,edge,0,-.657,.775).rotation.x=.22;
    blade=new T.Group();
    blade.position.set(0,-.886,.65);
    unit.add(blade);
    box(5.5,.052,.405,.025,silver,0,0,.188,0,blade);
    box(5.505,.031,.384,.015,ceramic,0,-.022,.19,0,blade);
    box(5.46,.01,.045,0,trim,0,.023,.352,0,blade);
    box(5.47,.012,.014,0,trim,0,-.008,.392,0,blade);
    // Подвійний контур панелі та металевий кант.
    box(6.058,1.433,.286,.139,seam,0,.227,.574,.065);
    box(6.084,1.44,.32,.146,silver,0,.233,.592,.073);
    box(6.1,1.44,.418,.181,ceramic,0,.25,.657,.097);
    box(5.82,.025,.098,.012,silver,0,-.462,.702);
    box(5.658,.016,.031,0,trim,0,-.488,.768);
    box(5.755,.029,.067,.01,silver,0,-.463,.79);
    // Скляна панель LED з полотном, яке оновлюється лише під час зміни режиму.
    box(1.066,.357,.087,.043,edge,2.112,.173,.934);
    box(1.041,.336,.093,.046,glass,2.112,.173,.94);
    box(1.008,.305,.025,.012,dark,2.112,.172,.98);
    led=texture(768,256);
    display(0);
    decal(1.014,.335,2.112,.171,.997,led);
    const brand=texture(1024,160,c=>{
      c.fillStyle='#54657a';
      c.font='bold 104px Arial';
      c.textAlign='center';
      c.fillText('PRO КЛІМАТ',581,119);
      c.translate(139,82);
      for(let i=0;i<6;i++){
        c.beginPath();c.moveTo(-5,-9);c.bezierCurveTo(-27,-25,-19,-54,6,-62);
        c.lineTo(31,-55);c.quadraticCurveTo(-6,-48,-5,-9);c.fill();c.rotate(Math.PI/3);
      }
    });
    decal(1,.156,0,.195,.967,brand);
  }
  // Швидкість та розкид кожної частинки зберігаються в координатах самого блока.
  function buildParticles() {
    const count=mobile.matches ? 460 : 1550;
    const particleGeometry=new T.BufferGeometry();
    const values=new Float32Array(count*3);
    const seeds=new Float32Array(count*2);
    for(let i=0;i<count;i++) {
      values.set([(random()-.5)*5.38,random(),random()],3*i);
      seeds.set([random(),random()],2*i);
    }
    particleGeometry.setAttribute('position',new T.BufferAttribute(values,3));
    particleGeometry.setAttribute('seed',new T.BufferAttribute(seeds,2));
    const material=new T.ShaderMaterial({
      uniforms:{uTime:{value:0}, uColor:{value:new T.Color(cold)}, uSize:{value:1}, uAir:{value:1}},
      transparent:true, depthWrite:false, blending:T.AdditiveBlending,
      vertexShader:`
        uniform float uTime;
        uniform float uSize;
        attribute vec2 seed;
        varying float opacity;
        void main(){
          float p = fract(position.y + uTime*(.11 + .16*seed.x));
          float len = p*(3.0 + 2.1*seed.y);
          float swing = sin(p*5.0+position.x*.82+uTime*.73)*.12;
          vec3 v=vec3(position.x + len*(position.x*.115 + swing + .09) + (seed.x-.5)*p,
                      -.8-len, .86 + len*(.55+.47*position.z));
          vec4 mv=modelViewMatrix*vec4(v,1.);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=max(1.35,uSize*(1.1+pow(position.z,5.)*4.9)*13.6/-mv.z);
          opacity=(1.-smoothstep(.03,.93,p))*(.19+seed.y*.72);
        }`,
      fragmentShader:`
        uniform vec3 uColor;
        uniform float uAir;
        varying float opacity;
        void main(){
          float r=length(gl_PointCoord-.5)*2.;
          float dotGlow=(1.-smoothstep(.0,.96,r))*.5+(1.-smoothstep(.0,.36,r))*.8;
          gl_FragColor=vec4(mix(uColor,vec3(1.),.48),opacity*dotGlow*uAir);
        }`
    });
    points = new T.Points(particleGeometry,material);
    points.frustumCulled=false;
    unit.add(points);
  }
  function init(){
    if(!T) return;
    const opts={alpha:true,antialias:true,powerPreference:'high-performance',premultipliedAlpha:true};
    const gl=screen.getContext('webgl2',opts)||screen.getContext('webgl',opts);
    if(!gl) return;
    renderer=new T.WebGLRenderer({canvas:screen,context:gl,...opts});
    renderer.setClearColor(0,0);
    scene = new T.Scene();
    unit = new T.Group();scene.add(unit);
    camera=new T.PerspectiveCamera(35,1,.1,65);
    camera.position.z=cameraDistance;
    studio();buildUnit();buildParticles();
    active3d=true;
  }
  try {init()} catch(error) {console.warn('Спрощений режим сцени',error)}
  stage.classList.toggle('fallback',!active3d);
  screen.addEventListener('webglcontextlost',e=>{
    e.preventDefault();active3d=false;stage.classList.add('fallback');screen.hidden=true;resize();
  });
  screen.addEventListener('webglcontextrestored',()=>{
    if(!renderer || !points)return;
    active3d=true;stage.classList.remove('fallback');screen.hidden=false;resize();
  });
  function resize() {
    width=innerWidth; height=innerHeight;
    dpr=Math.min(devicePixelRatio||1,mobile.matches?1.35:1.85);
    windDpr=Math.min(dpr,1.25);
    wind.width=Math.round(width*windDpr);wind.height=Math.round(height*windDpr);
    if(active3d) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width,height,false);
    }
    dirty=true;
    request();
  }
  const projected = T ? new T.Vector3() : null;
  function outlet(x) {
    if(active3d) {
      projected.set(x,-.83,.875).applyMatrix4(unit.matrixWorld).project(camera);
      return [(1+projected.x)*width*.5,(1-projected.y)*height*.5];
    }
    return [state.x+state.w*(x*.143-.044), state.y+state.w*(.127-x*.031)];
  }
  // М'які шлейфи позаду частинок. Початок кожної кривої проєктується з отвору жалюзі.
  function flow(time,opacity) {
    ctx.setTransform(windDpr,0,0,windDpr,0,0);
    ctx.clearRect(0,0,width,height);
    if(opacity<.01) return;
    const w=state.w, center=outlet(0);
    const angle=active3d?state.ry:-.42;
    const vector=Math.sin(angle)*(angle>0?.56:.82);
    const airColor=toColor(warmth);
    const light = 'rgb('+[mix(111,255,warmth),mix(228,183,warmth),mix(255,91,warmth)].map(Math.round).join(',')+')';
    ctx.globalCompositeOperation='lighter';
    for (const [x,y,a,speed] of dust) {
      const px=state.x+(x-.5)*w*1.6;
      const py=state.y+(y-.45)*w*1.32+Math.sin(time*.3+speed*50)*11;
      ctx.fillStyle=a>.6?light:airColor;
      ctx.globalAlpha=opacity*(.07+.62*speed**3);
      const r=mix(.34,1.45,a**4);
      ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fill();
    }
    const bloom=(x,y,rx,ry,alpha)=>{
      ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,airColor);g.addColorStop(1,'transparent');
      ctx.globalAlpha=alpha*opacity;
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    };
    bloom(center[0],center[1],w*.71,w*.33,.48);
    bloom(center[0]+vector*w*.43,center[1]+w*.24,w*.59,w*.38,.22);
    for(let u=-2.45;u<=2.5;u+=.3){
      const [x,y]=outlet(u);
      bloom(x+vector*w*.095,y+w*.045,w*.118,w*.18,.061);
    }
    const count=mobile.matches?88:ribbons.length;
    for(let i=0;i<count;i++) {
      const [across,length,fade,phase,bundle]=ribbons[i];
      const f=across-.5;
      const [x,y]=outlet(f*5.34);
      const size=w*(.33+length*.48);
      const sway=Math.sin(time*.47+f*7+phase*.5);
      const drift=(vector+f*.28+sway*.11+(phase-.5)*.15);
      const end=x+drift*size;
      const g=ctx.createLinearGradient(x,y,x,y+size);
      g.addColorStop(0,light);g.addColorStop(.28,airColor);g.addColorStop(1,'transparent');
      ctx.globalAlpha=opacity*(bundle<4?.023+fade*.032:.08+fade*.26);
      ctx.strokeStyle=g;
      ctx.lineWidth=bundle<4?(4+phase*30)*w/700:(.42+phase*.73)*w/700;
      ctx.beginPath();ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+size*(vector*.68+f*.15),y+size*.3,
        end+size*(.08+sway*.12),y+size*.58,end,y+size);
      ctx.stroke();
    }
    if(!active3d) {
      ctx.fillStyle=light;
      dust.forEach(([x,y,a,r])=>{
        const t=(y+time*(.12+.13*a))%1;
        const p=outlet((x-.5)*5.32);
        ctx.globalAlpha=opacity*(1-t)*.9;
        ctx.fillRect(p[0]+(vector+(x-.5)*.44)*w*t*.55,p[1]+w*t*.55,1+r,1+r);
      });
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  }
  function paint(now) {
    frame=0;
    if(document.hidden || !state.w)return;
    const reduced=reduce.matches;
    const moving=state.alpha>.24 && !reduced;
    const dt=Math.min(.1,(now-last)*.001);
    if(dt < (mobile.matches? .031 : .015) && !dirty){request();return}
    last=now;
    if(start===undefined)start=now;
    const elapsed = (now-start)*.001;
    const time = reduced?1.9:elapsed;
    const open = 1-Math.pow(1-clamp((time-.08)*.78),3);
    const ease=reduced?1:1-Math.exp(-dt*5.4);
    warmth=mix(warmth,target,ease);
    if(Math.abs(warmth-target)<.003)warmth=target;
    mouseX=mix(mouseX,reduced?0:aimX,ease);
    mouseY=mix(mouseY,reduced?0:aimY,ease);
    const y=state.y+(moving?Math.sin(time*.82)*state.w*.006:0);
    const opening=state.air*open;
    screen.style.opacity=state.alpha;
    aura.style.opacity=state.glow;
    aura.style.left=state.x+'px';aura.style.top=y+'px';
    wind.style.opacity=state.alpha;
    if(mobile.matches)stage.style.setProperty('--air-end',(state.y+state.w*.365)+'px');
    if(active3d){
      camera.fov=T.MathUtils.radToDeg(2*Math.atan((height*3.05)/(state.w*cameraDistance)));
      camera.setViewOffset(width,height,width*.5-state.x,height*.5-y,width,height);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const intro = reduced ? 0 : (1-clamp(time/1.45))**3;
      unit.rotation.set(state.rx+mouseY*.036+.085*intro,state.ry+mouseX*.069-.275*intro,state.rz-.105*intro,'ZXY');
      blade.rotation.x=-1.47+open*1.22+(moving?.045*Math.sin(time*.88):0);
      unit.updateMatrixWorld();
      if(displayMode!==Number(warmth>=.5)) display(Number(warmth>=.5));
      ventLight.color.setHex(cold).lerp(new T.Color(hot),warmth);
      ventLight.intensity=.45+opening*1.45;
      trim.color.copy(ventLight.color).lerp(new T.Color(0xffffff),.5);
      const uniforms=points.material.uniforms;
      uniforms.uTime.value=time;
      uniforms.uAir.value=opening;
      uniforms.uColor.value.copy(ventLight.color);
      uniforms.uSize.value=dpr*clamp(state.w/620,.7,1.8);
      points.visible=opening>.02;
      renderer.render(scene,camera);
    } else {
      backup.style.width=state.w*1.2+'px';
      backup.style.height=state.w*.7+'px';
      backup.style.opacity=state.alpha;
      backup.style.transform='translate(-50%,-50%) translate('+state.x+'px,'+y+'px) rotate('+(.14-state.rz)+'rad) perspective(1300px) rotateY('+((state.ry+.42)*.72)+'rad)';
    }
    if(dirty||moving||warmth!==target)flow(time,opening);
    dirty=false;
    if(moving || warmth!==target)request();
  }
  function request() {if(!frame && !document.hidden)frame=requestAnimationFrame(paint)}
  window.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse' || reduce.matches)return;
    aimX=e.clientX/width-.5;aimY=e.clientY/height-.5;
  },{passive:true});
  document.addEventListener('visibilitychange',request);
  window.ClimateScene={
    place(pose){Object.assign(state,pose);dirty=true;request()},
    mode(warm){target=Number(warm);dirty=true;request()},
    resize
  };
  resize();
})();
