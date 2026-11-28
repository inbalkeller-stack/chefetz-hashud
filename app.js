// Navigation between screens, following the links in the Figma prototype.
(function () {
  const stage = document.getElementById('stage');
  const screens = Array.from(document.querySelectorAll('[data-screen]'));
  const ids = new Set(screens.map(s => s.id.replace('screen-', '')));
  let current = null;

  function fit() {
    const scale = Math.min(window.innerWidth / 1512, window.innerHeight / 982);
    stage.style.setProperty('--scale', scale);
  }

  function show(id) {
    if (!ids.has(id)) id = 'start';
    if (current && current.id === 'screen-' + id) return;
    if (current) {
      current.classList.remove('active');
      Animations.stop();
    }
    current = document.getElementById('screen-' + id);
    current.classList.add('active');
    const anim = current.dataset.anim;
    if (anim) Animations.start(anim, current.querySelector('canvas.anim'));
  }

  function route() {
    show(location.hash.replace('#', '') || 'start');
  }

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-go]');
    if (!btn) return;
    location.hash = btn.dataset.go;
  });

  window.addEventListener('hashchange', route);
  window.addEventListener('scroll', () => window.scrollTo(0, 0));
  window.addEventListener('resize', fit);
  fit();
  route();
})();
