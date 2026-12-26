const language = localStorage.getItem('wattly-language') || 'ar';

function setLanguage(nextLanguage) {
  const selected = nextLanguage === 'ar' ? 'ar' : 'en';
  localStorage.setItem('wattly-language', selected);
  document.documentElement.lang = selected;
  document.documentElement.dir = selected === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-language]').forEach((element) => {
    element.hidden = element.dataset.language !== selected;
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
});


// Reveal-on-scroll + gentle 3D tilt (pointer devices only, reduced-motion safe)
document.addEventListener('DOMContentLoaded', () => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const items = document.querySelectorAll('.reveal');
  if (reduced || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e, i) => {
        if (e.isIntersecting) {
          e.target.style.transitionDelay = `${Math.min(i * 70, 280)}ms`;
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });
    items.forEach((el) => io.observe(el));
  }
  if (!reduced && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('[data-tilt]').forEach((el) => {
      let raf = 0;
      el.addEventListener('pointermove', (ev) => {
        const r = el.getBoundingClientRect();
        const x = (ev.clientX - r.left) / r.width - 0.5;
        const y = (ev.clientY - r.top) / r.height - 0.5;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          el.style.transform = `perspective(900px) rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 7).toFixed(2)}deg) translateY(-4px)`;
        });
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }
});
