(() => {
  const nav = document.getElementById('menu');
  const toggle = document.querySelector('.menu-toggle');
  const setMenu = open => {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
  };
  toggle.addEventListener('click', event => {
    const open = !nav.classList.contains('open');
    setMenu(open);
    if (open && event.detail === 0) nav.querySelector('a').focus();
  });
  document.addEventListener('click', e => {
    if (!toggle.contains(e.target)) setMenu(false);
  });
  document.addEventListener('focusin', e => { if(!e.target.closest('header')) setMenu(false); });
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape' && nav.classList.contains('open')) {
      setMenu(false);
      toggle.focus();
    }
  });
  matchMedia('(max-width:960px)').addEventListener('change', () => setMenu(false));
  const anchors = [...nav.querySelectorAll('a')];
  const observed = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const link = anchors.find(a => a.hash === '#' + entry.target.id);
      if (entry.isIntersecting) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  },{rootMargin:'-20% 0px -62% 0px'});
  anchors.forEach(a => observed.observe(document.querySelector(a.hash)));

  const form = document.getElementById('leadForm');
  const home = form.parentElement;
  const dialog = document.getElementById('lead-dialog');
  const body = dialog.querySelector('.dialog-body');
  const done = dialog.querySelector('.dialog-done');
  const title = dialog.querySelector('#dialog-title');
  const intro = dialog.querySelector('.dialog-intro');
  const root = document.documentElement;
  const note = document.querySelector('[data-apply-copy]');
  const initialCopy = note.textContent;
  const canOpen = typeof dialog.showModal === 'function';
  let opener;

  if (canOpen) {
    for (const link of document.querySelectorAll('a[href="#apply"]')) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.setAttribute('aria-controls', dialog.id);
    }
    form.addEventListener('lead-sent', () => {
      if (!dialog.open) return;
      title.textContent = 'Дякуємо!';
      intro.hidden = true;
      body.scrollTop = 0;
      done.focus({preventScroll:true});
    });
    let backdropPress = false;
    dialog.addEventListener('pointerdown', e => { backdropPress = e.target === dialog; });
    dialog.addEventListener('click', e => {
      if (backdropPress && e.target === dialog) dialog.close();
    });
    dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
    done.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      home.append(form);
      home.style.minHeight = '';
      root.classList.remove('lead-open');
      root.style.removeProperty('--scrollbar-width');
      opener?.focus({preventScroll:true});
    });
  }

  document.addEventListener('click', e => {
    const link = e.target.closest('a[href="#apply"]');
    if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (canOpen) e.preventDefault();
    if (!form.hasAttribute('aria-busy')) {
      const audit = link.hasAttribute('data-audit');
      note.textContent = audit ?
        'Оцінимо вашу аудиторію, рекламні канали та очікувану вартість залучення клієнта.' : initialCopy;
      if (link.closest('.niche-list')) {
        const niche = form.elements.niche;
        niche.value = link.textContent.trim();
        niche.dispatchEvent(new Event('change', {bubbles:true}));
        niche.dispatchEvent(new Event('input', {bubbles:true}));
      }
      title.textContent = audit ? 'Безкоштовний аудит ніші' : document.querySelector('[data-form-title]').textContent;
      intro.hidden = false;
      intro.querySelector('strong').hidden = audit;
      intro.querySelector('p').textContent = audit ? note.textContent : 'Ви оплачуєте лише розміщення реклами.';
    }
    if (!canOpen || dialog.open) return;
    opener = link;
    // Keep the same form, its draft and its validation when moving it into the top layer.
    home.style.minHeight = home.offsetHeight + 'px';
    body.insertBefore(form, done);
    root.style.setProperty('--scrollbar-width', (innerWidth - root.clientWidth) + 'px');
    root.classList.add('lead-open');
    dialog.showModal();
    body.scrollTop = 0;
    if (matchMedia('(pointer:fine)').matches) form.elements.name.focus({preventScroll:true});
  });

  // Six stage illustrations are sampled as point clouds only when the process
  // enters the viewport. The same particles move into the next illustration.
  const process = document.getElementById('process');
  const steps = [...process.querySelectorAll('li')];
  const screen = process.querySelector('.process-visual');
  const context = screen.getContext('2d');
  if (!context || typeof Path2D === 'undefined') {
    screen.hidden=true;
    return;
  }
  const wide = matchMedia('(min-width:841px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const pause = document.getElementById('pause');
  const paths = [
    'M49 14H136Q150 14 150 28V66Q150 80 136 80H87L57 100V80H49Q34 80 34 66V28Q34 14 49 14ZM63 47H65M91 47H93M119 47H121',
    'M111 45A34 34 0 1 1 43 45A34 34 0 1 1 111 45M101 69L135 98M61 44L73 55L93 34',
    'M34 40H63L135 13V83L63 58H34ZM51 58L60 95H78L69 61M141 33Q164 50 141 66',
    'M37 16H145L105 58V85L79 100V58Z M57 37H126',
    'M27 52L151 9L133 99L89 70L65 90V63ZM65 63L130 25L89 70M65 90L84 67',
    'M30 15V94H154M48 67L78 40L99 55L141 15M112 15H141V39'
  ];
  const pointSets = [];
  const gradient=context.createLinearGradient(130,35,615,455);
  gradient.addColorStop(0,'#5ecaff');
  gradient.addColorStop(1,'#0679ff');
  context.fillStyle=gradient;
  let brush;
  function sample(path) {
    if (!brush) {
      const scratch=document.createElement('canvas');
      scratch.width=184;
      scratch.height=110;
      brush=scratch.getContext('2d',{willReadFrequently:true});
      brush.lineWidth=8;
      brush.lineJoin='round';
      brush.lineCap='round';
    }
    brush.clearRect(0,0,184,110);
    brush.stroke(new Path2D(path));
    const alpha=brush.getImageData(0,0,184,110).data;
    const points=[];
    for(let y=1;y<110;y+=2) {
      for(let x=1;x<184;x+=2) {
        if(alpha[4*(y*184+x)+3]>95)points.push(x*4.15+24,y*4.15+10);
      }
    }
    const count=points.length/2;
    const scatter=new Float32Array(points.length);
    const radius=new Float32Array(count);
    for(let i=0;i<count;i++) {
      scatter[i*2]=Math.cos(i*4.6);
      scatter[i*2+1]=Math.sin(i*7.1);
      radius[i]=1.8+.4*Math.sin(i*.8);
    }
    return {target:new Float32Array(points),scatter,radius};
  }
  let active=-1, current=null, anim=0, onScreen=false;
  const canMove=()=>!reduced.matches&&pause.getAttribute('aria-pressed')!=='true';
  function draw(index) {
    if(index===active || !wide.matches || !onScreen || document.hidden)return;
    const animate=active>=0&&canMove();
    steps.forEach((step,i)=>step.classList.toggle('active',index===i));
    active=index;
    cancelAnimationFrame(anim);
    const {target,scatter,radius}=pointSets[index] ??= sample(paths[index]);
    // Allocate once per transition. If the user scrolls quickly, start from
    // the currently visible particles instead of jumping to the previous icon.
    const base=new Float32Array(target.length);
    if(animate) {
      for(let i=0;i<target.length;i+=2) {
        const from=2*Math.floor(i*.5*current.length/target.length);
        base[i]=current[from];
        base[i+1]=current[from+1];
      }
    }
    current=new Float32Array(target.length);
    const start=performance.now();
    function paint(now) {
      const fraction=animate&&canMove()?Math.min(1,Math.max(0,(now-start)/465)):1;
      const k=1-(1-fraction)**3;
      const spread=Math.sin(fraction*Math.PI)*49;
      context.clearRect(0,0,screen.width,screen.height);
      context.beginPath();
      for(let i=0;i<target.length;i+=2){
        const x=current[i]=base[i]*(1-k)+target[i]*k+scatter[i]*spread;
        const y=current[i+1]=base[i+1]*(1-k)+target[i+1]*k+scatter[i+1]*spread;
        const r=radius[i/2];
        context.moveTo(x+r,y);
        context.arc(x,y,r,0,Math.PI*2);
      }
      context.fill();
      if(fraction<1)anim=requestAnimationFrame(paint);
    }
    paint(start);
  }

  function update() {
    if (!wide.matches || !onScreen || document.hidden) {
      cancelAnimationFrame(anim);
      active=-1;
      return;
    }
    const hovered=steps.findIndex(step=>step.matches(':hover'));
    const center=innerHeight*.52;
    let index=0;
    for(let i=1;i<steps.length;i++)if(steps[i].getBoundingClientRect().top<=center)index=i;
    draw(hovered<0 ? index : hovered);
  }
  steps.forEach((step,i)=>step.addEventListener('pointerenter',e=>{
    if(e.pointerType==='mouse')draw(i);
  }));
  process.querySelector('ol').addEventListener('pointerleave',update);
  new IntersectionObserver(([entry])=>{
    onScreen=entry.isIntersecting;
    update();
  }).observe(process);
  // Re-evaluate only when a step crosses the reading line, never for each
  // scroll event. Margins in pixels keep the line tied to viewport height.
  let crossings;
  function observeSteps() {
    crossings?.disconnect();
    if (wide.matches) {
      crossings=new IntersectionObserver(update,{rootMargin:'0px 0px -'+Math.round(innerHeight*.48)+'px 0px'});
      steps.forEach(step=>crossings.observe(step));
    }
    update();
  }
  document.addEventListener('visibilitychange',update);
  window.addEventListener('resize',observeSteps,{passive:true});
  observeSteps();
})();
