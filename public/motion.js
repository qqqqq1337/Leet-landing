// Only animate sections below the fold. Wheel and touch scrolling stay native.
(() => {
  if (!('IntersectionObserver' in window)) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const running = new Set();
  const observer = new IntersectionObserver(entries => {
    for (const {isIntersecting, target} of entries) {
      if (!isIntersecting || reduced.matches) continue;
      observer.unobserve(target);
      if (target.getBoundingClientRect().bottom <= 0) continue;
      const animation = target.animate([
        { opacity: 0, translate: target.matches('h2') ? '0 30px' : '0 17px' },
        { opacity: 1, translate: '0 0' }
      ], {
        duration: 650, easing: 'cubic-bezier(.16,.82,.29,1)', fill: 'backwards',
        delay: Math.min(Number(target.dataset.revealOrder) * 55, 220)
      });
      running.add(animation);
      animation.onfinish = animation.oncancel = () => running.delete(animation);
    }
  }, {rootMargin:'0px 0px -3% 0px'});

  function refresh() {
    observer.disconnect();
    for (const animation of running) animation.cancel();
    if (reduced.matches) return;
    for (const section of document.querySelectorAll('main section:not(.hero), main aside')) {
      let last = -100, order = 0;
      for (const item of section.querySelectorAll('h2, .cases article, .digits dl>div, .process li, .pairs>div, .reasons>div, details, [data-reveal]')) {
        if (item.parentElement.closest('[data-reveal-order]')) continue;
        const top = item.getBoundingClientRect().top;
        if (top < innerHeight * .88) continue;
        order = Math.abs(last - top) < 12 ? order + 1 : 0;
        last = top;
        item.dataset.revealOrder = order;
        observer.observe(item);
      }
    }
  }
  reduced.addEventListener('change', refresh);
  refresh();
})();
