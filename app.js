// Navigation between screens, following the links in the Figma prototype.
(function () {
  const stage = document.getElementById('stage');
  const screens = Array.from(document.querySelectorAll('[data-screen]'));
  const ids = new Set(screens.map(s => s.id.replace('screen-', '')));
  let current = null;

  let frameKey = '';

  // Desktop: the 1512x982 Figma frame. Phones: a 600px-wide frame as tall as
  // the screen (portrait), or a 520px-tall frame as wide as the screen (landscape).
  function fit() {
    const de = document.documentElement;
    const vw = de.clientWidth || window.innerWidth, vh = de.clientHeight || window.innerHeight;
    const portrait = vw / vh < 1.05;
    const short = !portrait && vh < 560; // phone held sideways
    let fw = 1512, fh = 982;
    if (portrait) { fw = 600; fh = Math.max(860, Math.round(600 * vh / vw)); }
    else if (short) { fh = 520; fw = Math.max(760, Math.round(520 * vw / vh)); }
    stage.classList.toggle('portrait', portrait);
    stage.classList.toggle('short', short);
    stage.style.setProperty('--frame-w', fw + 'px');
    stage.style.setProperty('--frame-h', fh + 'px');
    const scale = Math.min(vw / fw, vh / fh);
    stage.style.setProperty('--scale', scale);
    // the 3D bag canvas covers exactly the same area as the stage
    const bag = document.getElementById('bag3d');
    if (bag) {
      const w = fw * scale, h = fh * scale;
      Object.assign(bag.style, { width: w + 'px', height: h + 'px', left: (vw - w) / 2 + 'px', top: (vh - h) / 2 + 'px' });
    }
    const key = fw + 'x' + fh;
    if (key !== frameKey) {
      frameKey = key;
      // restart the running animation so it uses the new frame size
      if (current && current.dataset.anim) Animations.start(current.dataset.anim, current.querySelector('canvas.anim'));
    }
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
    Typing.run(current);
    document.body.classList.toggle('on-start', id === 'start');
    window.dispatchEvent(new CustomEvent('screenchange', { detail: id }));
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
  window.addEventListener('orientationchange', () => setTimeout(fit, 150));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
  fit();
  route();
})();
