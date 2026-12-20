// Train scroll: short wheel momentum, then staggered motion driven by the viewport.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(pointer: fine)');
  const pause = document.getElementById('pause');
  const root = document.documentElement;
  const scroller = document.scrollingElement || root;
  const tracks = 'h2, .cases article, .digits dl>div, .process li, .pairs>div, .reasons>div, details, [data-reveal]';
  const timeline = CSS.supports('animation-timeline: view()') &&
    CSS.supports('animation-range: cover 0% cover 24%');
  const playing = new Set();
  let frame = 0, start = 0, from = 0, to = 0, last = 0, nativeUntil = 0;
  let observer;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function advance() {
    frame = 0;
    // Keyboard, focus changes, scrollbar drags and anchor jumps take precedence.
    if (Math.abs(scrollY - last) > 1) return;
    const t = Math.min(1, Math.max(0, (performance.now() - start) / 185));
    const next = to + (from - to) * (1 - t) ** 3;
    const done = Math.abs(to - next) < 0.5;
    last = done ? to : next;
    window.scrollTo({ top:last, behavior:'instant' });
    if (!done) frame = requestAnimationFrame(advance);
  }

  function wheel(event) {
    const now = performance.now();
    const mode = event.deltaMode;
    const delta = event.deltaY;
    // Small or fractional trackpad steps already have platform momentum.
    if (mode === 0 && (now < nativeUntil || Math.abs(delta) < 45 || !Number.isInteger(delta) || event.deltaX)) {
      nativeUntil = now + 150;
    }
    if (event.defaultPrevented || !event.cancelable || !delta || mode === 2 ||
        event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        event.deltaX || now < nativeUntil ||
        event.target.closest?.('input,textarea,select,[contenteditable],dialog,nav.open,[data-native-scroll]')) {
      stop();
      return;
    }
    const y = scrollY;
    const limit = scroller.scrollHeight - scroller.clientHeight;
    const step = mode === 1 ? delta * 18 : delta;
    // A direction change drops the previous impulse. Never queue a long catch-up.
    const pending = frame && Math.abs(y-last) <= 1 && (to-y)*step > 0 ? to-y : 0;
    const target = Math.max(0, Math.min(limit, y + pending + step));
    if (target === y) { stop(); return; }
    event.preventDefault();
    from = last = y;
    to = target;
    start = now - 8;
    // Move immediately on the first notch, even on a busy animation frame.
    if (!frame) advance();
  }

  function bindWheel() {
    stop();
    window.removeEventListener('wheel', wheel);
    if (fine.matches && root.classList.contains('train-scroll')) {
      window.addEventListener('wheel', wheel, {passive:false});
    }
  }

  // Older engines get a one-shot reveal, without a scroll listener.
  function reveal(entries) {
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting || !root.classList.contains('train-scroll')) continue;
      observer.unobserve(target);
      if (target.getBoundingClientRect().bottom <= 0) continue;
      const animation = target.animate([
        {opacity:.35, transform:'translateY(30px)'},
        {opacity:1, transform:'translateY(0)'}
      ], {duration:480, delay:Number(target.dataset.car)*55,
          easing:'cubic-bezier(.2,.78,.3,1)', fill:'backwards'});
      playing.add(animation);
      animation.onfinish = animation.oncancel = () => playing.delete(animation);
    }
  }

  function sync() {
    const enabled = !reduced.matches && pause?.getAttribute('aria-pressed') !== 'true';
    root.classList.toggle('train-scroll', enabled);
    bindWheel();
    observer?.disconnect();
    for (const animation of playing) animation.cancel();
    if (!enabled || timeline || !('IntersectionObserver' in window)) return;
    observer ??= new IntersectionObserver(reveal, {rootMargin:'0px 0px -3% 0px'});
    for (const el of document.querySelectorAll('[data-car]')) {
      if (el.getBoundingClientRect().top > innerHeight*.88) observer.observe(el);
    }
  }

  for (const section of document.querySelectorAll('main section:not(.hero), main aside')) {
    let previous = null, car = 0;
    for (const el of section.querySelectorAll(tracks)) {
      if (el.parentElement.closest('[data-car]')) continue;
      car = el.parentElement === previous ? (car + 1) % 4 : 0;
      el.dataset.car = car;
      previous = el.parentElement;
    }
  }
  for (const type of ['touchstart','pointerdown','keydown','resize','pagehide','hashchange','blur']) {
    window.addEventListener(type, stop, {passive:true, capture:true});
  }
  document.addEventListener('visibilitychange', stop);
  pause?.addEventListener('click', sync);
  fine.addEventListener('change', bindWheel);
  reduced.addEventListener('change', sync);
  sync();
})();
