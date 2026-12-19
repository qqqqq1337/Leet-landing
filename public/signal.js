(() => {
  const hero = document.querySelector('.hero');
  const canvas = document.getElementById('signal');
  const bonus = hero.querySelector('.bonus');
  const pause = document.getElementById('pause');
  const type = document.getElementById('type');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const phrases = [type.textContent,'Від охоплення до заявки','Воронка в Telegram-боті','Аналітика й тест креативів'];

  // Each point carries a fixed pair of ribbon coordinates. The GPU projects
  // them each frame, including the travelling highlight and pointer deflection.
  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 particle;
    uniform vec2 view;
    uniform vec3 pointer;
    uniform float baseline, clockMs, ratio;
    uniform bool bloom;
    out vec4 color;
    out float diameter;
    out float sprite;
    const vec3 palette[7] = vec3[7](
      vec3(0,85,191),vec3(3,99,223),vec3(4,120,255),vec3(6,150,255),
      vec3(17,167,255),vec3(81,197,255),vec3(139,220,255)
    );
    void main() {
      float u = particle.x, v = particle.y;
      bool small = view.x < 850.;
      float t = clockMs * .00055;
      float edge = abs(u);
      float sweep = sin(7.*u-.93+t*.72)*.042 + sin(10.*u+1.3+t*.44)*.026;
      float reserve = min(.9,490./view.x);
      float focus = small ? 1. : 1.-smoothstep(reserve,reserve+.39,edge);
      float center = mix((.844-.355*edge*edge+sweep)*view.y,
                         baseline+(view.y-baseline)*(.415+.070*sin(4.*u+t)),focus);
      float depth = mix((.096+.132*edge*edge)*view.y,(view.y-baseline)*.237,focus);
      float phase = 6.35*u+.5+t*.47+2.65*v;
      float z = cos(phase);
      float turn = sin(phase)+.29*v+.22*sin(11.*u+v*2.3+t*.8);
      float pulse = mod(clockMs*.00024+.98,2.9)-1.45;
      float brush = max(0.,1.-abs(pulse-u)*3.);
      vec2 point = vec2((u+.042*v+.049*z+1.)*view.x*.5, center+depth*turn);
      vec2 delta = (point-pointer.xy);
      float radius = min(195.,view.x*.2);
      float strength = max(0.,1.-dot(delta,delta)/(radius*radius));
      float glow = strength*strength*pointer.z;
      point += (delta*.68-vec2(0.,15.))*glow;
      float size = (.9+(z+1.)*.49+glow*1.7+brush*.5)*(small?.85:1.);
      float intensity = min(1.,(.53+.39*z+.2*brush+glow)*(.46+.54*sin((v+1.)*1.57079633)));
      int band = int(clamp(intensity*5.+glow*3.+brush*1.5,0.,6.));
      float alpha = min(1.,.18+intensity*.91);
      if (particle.z != 0.) {
        float seed = particle.z;
        float spread = (.4+sin(seed+t*.72))*(small?21.:62.);
        point += vec2(cos(seed),sin(seed*11.))*spread;
        size = 1.25;
        alpha = .3+.23*sin(seed+t*3.);
      }
      color = vec4(palette[band]/255.,1.)*alpha;
      diameter = size*ratio;
      sprite = bloom ? 3. : ceil(diameter)+1.;
      gl_PointSize = sprite;
      gl_Position = vec4((point/view-.5)*vec2(2.,-2.),0.,1.);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform bool bloom;
    in vec4 color;
    in float diameter;
    in float sprite;
    out vec4 pixel;
    void main() {
      vec2 p = (gl_PointCoord-.5)*sprite;
      if (bloom) {
        float weight = max(0.,1.-abs(p.x))*max(0.,1.-abs(p.y));
        pixel = color*(diameter*diameter*weight);
      } else {
        vec2 coverage = clamp(.5*(diameter+1.)-abs(p),0.,1.);
        pixel = color*(coverage.x*coverage.y);
      }
    }`;
  const glowVertex = `#version 300 es
    out vec2 uv;
    void main(){
      uv = vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position = vec4(uv*2.-1.,0.,1.);
    }`;
  const glowFragment = `#version 300 es
    precision highp float;
    uniform sampler2D light;
    uniform vec2 spread;
    in vec2 uv;
    out vec4 pixel;
    void main() {
      pixel = texture(light,uv)*.68 + texture(light,(uv-.5)*spread+.5)*.40;
    }`;

  function makeRenderer() {
    const gl = canvas.getContext('webgl2', {
      alpha:true,antialias:false,powerPreference:'low-power',
      depth:false,stencil:false,premultipliedAlpha:true
    });
    if (!gl) return null;
    function program(vs,fs) {
      const result = gl.createProgram();
      for (const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader,source);
        gl.compileShader(shader);
        gl.attachShader(result,shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(result);
      if (!gl.getProgramParameter(result,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result));
      return result;
    }
    const points = program(vertex,fragment);
    const mix = program(glowVertex,glowFragment);
    const params = Object.fromEntries(['view','pointer','baseline','clockMs','ratio','bloom'].map(key=>[key,gl.getUniformLocation(points,key)]));
    const spread = gl.getUniformLocation(mix,'spread');
    const geometry = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,geometry);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    // Accumulate soft light in a tiny texture instead of reading pixels back
    // from the full-size canvas and resizing them every frame.
    const light = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,light);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const buffer = gl.createFramebuffer();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    let count=0, lw, lh, scale, lastWidth=0, lastHeight=0;
    function fit(width,height,floor) {
      const small = width<850;
      scale = Math.min(devicePixelRatio || 1,2,2400/width);
      const w = Math.round(width*scale), h = Math.round(height*scale);
      if (canvas.width!==w || canvas.height!==h) {
        canvas.width=w;
        canvas.height=h;
      }
      if (width!==lastWidth) {
        const cols = Math.ceil(width/(small?3.2:4.35));
        const rows = small ? 55 : 76;
        const coords = [];
        for(let col=Math.trunc(-cols*.1); col<cols*1.1; col++) {
          const u = 2*col/cols-1;
          for(let row=0;row<rows;row++) {
            const v = 2*row/(rows-1)-1;
            coords.push(u,v,0);
            if((row*37+col*19)%11===0)coords.push(u,v,col*1.13+row*5.673 || .0001);
          }
        }
        count=coords.length/3;
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(coords),gl.STATIC_DRAW);
      }
      if (lastHeight!==height || lastWidth!==width) {
        lw=Math.ceil(width/10);
        lh=Math.ceil(height/10);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,lw,lh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,light,0);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Light buffer unavailable');
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.useProgram(mix);
        gl.uniform2f(spread,width/(width+22),height/(height+30));
      }
      gl.useProgram(points);
      gl.uniform2f(params.view,width,height);
      gl.uniform1f(params.baseline,floor+(small?14:28));
      lastWidth=width;lastHeight=height;
    }
    function draw(ms,pointer) {
      gl.useProgram(points);
      gl.uniform1f(params.clockMs,ms);
      gl.uniform3f(params.pointer,pointer.x,pointer.y,pointer.power);
      gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
      gl.viewport(0,0,lw,lh);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1i(params.bloom,1);
      gl.uniform1f(params.ratio,.105);
      gl.drawArrays(gl.POINTS,0,count);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1i(params.bloom,0);
      gl.uniform1f(params.ratio,scale);
      gl.drawArrays(gl.POINTS,0,count);
      gl.useProgram(mix);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    return {fit,draw};
  }

  let renderer,visible=false,paused=false,frame=0,previous=0,time=0;
  const pointer={x:0,y:0,power:0,target:0};
  let text=type.textContent;
  function typeLine() {
    const duration=6150,local=time%duration;
    const index=Math.floor(time/duration)%phrases.length;
    let shown=phrases[index];
    if(local>=3200)shown=local<4170 ?
      shown.slice(0,Math.max(0,shown.length-Math.floor((local-3200)/30))) :
      phrases[(index+1)%phrases.length].slice(0,Math.floor((local-4170)/58));
    if(text!==shown)type.textContent=text=shown;
  }
  function animate(now) {
    const dt=Math.max(0,Math.min(66,now-previous));
    time+=dt;
    previous=now;
    pointer.power+=(pointer.target-pointer.power)*(1-Math.exp(-dt/80));
    renderer.draw(time,pointer);
    typeLine();
    frame=requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(frame);
    const still=!renderer || motion.matches;
    pause.hidden=still;
    pause.setAttribute('aria-label',paused?'Відтворити анімацію':'Зупинити анімацію');
    pause.setAttribute('aria-pressed',String(paused));
    hero.classList.toggle('stopped',still || paused || !visible || document.hidden);
    hero.classList.toggle('still',!renderer);
    if(still){
      type.textContent=text=phrases[0];
      time=0;
      pointer.power=pointer.target=0;
      renderer?.draw(0,pointer);
    } else if(visible && !paused && !document.hidden) {
      previous=performance.now();
      frame=requestAnimationFrame(animate);
    }
  }
  function fit() {
    const floor=bonus.offsetTop+bonus.offsetHeight;
    hero.style.setProperty('--wave-start',floor+'px');
    if(!renderer)return;
    try {
      renderer.fit(hero.clientWidth,hero.clientHeight,floor);
      renderer.draw(time,pointer);
    } catch {
      renderer=null;
      sync();
    }
  }
  function init() {
    try { renderer=makeRenderer(); } catch { renderer=null; }
    fit();
    sync();
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    renderer=null;
    sync();
  });
  canvas.addEventListener('webglcontextrestored',init);
  hero.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch' || !renderer || motion.matches || paused)return;
    pointer.x=event.clientX;
    pointer.y=event.pageY-hero.offsetTop;
    pointer.target=1;
  },{passive:true});
  hero.addEventListener('pointerleave',()=>{pointer.target=0;});
  pause.addEventListener('click',()=>{paused=!paused;sync();});
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',sync);
  const resize=new ResizeObserver(fit);
  resize.observe(hero);
  resize.observe(hero.querySelector('.hero-copy'));
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    sync();
  }).observe(hero);
  init();
})();
