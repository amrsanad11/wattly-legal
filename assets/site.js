const language = localStorage.getItem('wattly-language') || 'ar';

function setLanguage(nextLanguage) {
  const selected = nextLanguage === 'ar' ? 'ar' : 'en';
  localStorage.setItem('wattly-language', selected);
  document.documentElement.lang = selected;
  document.documentElement.dir = selected === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-language]').forEach((element) => {
    element.hidden = element.dataset.language !== selected;
  });
  document.querySelectorAll('[data-ar]').forEach((element) => {
    element.textContent = selected === 'ar' ? element.dataset.ar : element.dataset.en;
  });
  document.querySelectorAll('[data-set-language]').forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.setLanguage === selected ? 'true' : 'false');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-set-language]').forEach((button) => {
    button.addEventListener('click', () => setLanguage(button.dataset.setLanguage));
  });
  setLanguage(language);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Reveal on scroll, staggered
  const items = document.querySelectorAll('.reveal');
  if (reduced || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e, i) => {
        if (e.isIntersecting) {
          e.target.style.transitionDelay = `${Math.min(i * 80, 320)}ms`;
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.1 });
    items.forEach((el) => io.observe(el));
  }

  // Header state on scroll (cheap class toggle)
  const header = document.querySelector('.lp-header');
  if (header) {
    let ticking = false;
    addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          header.classList.toggle('scrolled', scrollY > 24);
          ticking = false;
        });
      }
    }, { passive: true });
  }

  if (!reduced && fine) {
    // Card tilt + spotlight tracking
    document.querySelectorAll('[data-tilt]').forEach((el) => {
      let raf = 0;
      el.addEventListener('pointermove', (ev) => {
        const r = el.getBoundingClientRect();
        const x = (ev.clientX - r.left) / r.width;
        const y = (ev.clientY - r.top) / r.height;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          el.style.transform = `perspective(1000px) rotateX(${((0.5 - y) * 6).toFixed(2)}deg) rotateY(${((x - 0.5) * 7).toFixed(2)}deg) translateY(-4px)`;
          el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
          el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
        });
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });

    // Hero scene parallax: phones + chips drift at different depths
    const scene = document.querySelector('[data-scene]');
    if (scene) {
      const layers = [
        [scene.querySelector('.lp-phone-main'), 14],
        [scene.querySelector('.lp-phone-a'), -20],
        [scene.querySelector('.lp-phone-b'), -20],
        [scene.querySelector('.lp-chip-1'), 30],
        [scene.querySelector('.lp-chip-2'), 38],
        [scene.querySelector('.lp-chip-3'), 26],
        [scene.querySelector('.lp-halo'), -10],
      ].filter(([el]) => el);
      let raf = 0;
      scene.addEventListener('pointermove', (ev) => {
        const r = scene.getBoundingClientRect();
        const x = (ev.clientX - r.left) / r.width - 0.5;
        const y = (ev.clientY - r.top) / r.height - 0.5;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          layers.forEach(([el, depth]) => {
            el.style.translate = `${(x * depth).toFixed(1)}px ${(y * depth * 0.7).toFixed(1)}px`;
          });
        });
      });
      scene.addEventListener('pointerleave', () => {
        layers.forEach(([el]) => { el.style.translate = ''; });
      });
    }
  }

  // Draggable screens rail
  const rail = document.querySelector('[data-rail]');
  if (rail && fine) {
    let down = false, startX = 0, startScroll = 0;
    rail.addEventListener('pointerdown', (ev) => {
      down = true; startX = ev.clientX; startScroll = rail.scrollLeft;
      rail.classList.add('dragging');
      rail.setPointerCapture(ev.pointerId);
    });
    rail.addEventListener('pointermove', (ev) => {
      if (down) rail.scrollLeft = startScroll - (ev.clientX - startX);
    });
    ['pointerup', 'pointercancel'].forEach((t) => rail.addEventListener(t, () => {
      down = false; rail.classList.remove('dragging');
    }));
  }
});
