// Score: every question answered "נכון" counts once, out of 5.
// The score sits next to the back arrow; when a point is won, a burst of small
// stars flies from the button to the score, which then pops to the new number.
(function () {
  const TOTAL = 5;
  const stage = document.getElementById('stage');
  const solved = new Set();
  let shown = 0;          // number currently displayed
  let pending = null;     // question just answered, waiting for its answer screen

  const box = document.createElement('div');
  box.className = 'score';
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  box.innerHTML = '<span class="score-num" dir="ltr">0/5</span>';
  stage.appendChild(box);
  const num = box.querySelector('.score-num');

  function render() { num.textContent = shown + '/' + TOTAL; }

  // "נכון" on a question screen (its target is an answer screen)
  document.addEventListener('click', e => {
    const btn = e.target.closest('.btn-yes');
    if (!btn) return;
    const screen = btn.closest('[data-screen]');
    if (!screen || !/^screen-q\d$/.test(screen.id)) return;
    const q = screen.id.replace('screen-', '');
    if (!solved.has(q)) { solved.add(q); pending = q; }
  }, true);

  window.addEventListener('screenchange', e => {
    const screen = document.getElementById('screen-' + e.detail);
    const hasArrow = !!(screen && screen.querySelector('.home'));
    box.classList.toggle('visible', hasArrow && (shown > 0 || pending !== null));
    if (pending && /^a\d$/.test(e.detail)) {
      pending = null;
      const from = screen.querySelector('.btn-yes');
      setTimeout(() => celebrate(from), 250);
    }
  });

  // stage coordinates (the stage is scaled with CSS)
  function center(el) {
    const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect();
    const k = s.width / stage.offsetWidth;
    return { x: (r.left + r.width / 2 - s.left) / k, y: (r.top + r.height / 2 - s.top) / k };
  }

  const STAR = '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5 1.4-7.1-5.3-5 7.2-.9z"/></svg>';

  function celebrate(fromEl) {
    if (!fromEl) { shown = solved.size; render(); return; }
    const a = center(fromEl), b = center(box);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const n = reduce ? 0 : 16;
    let landed = 0, done = false;
    const once = () => { if (!done) { done = true; bump(); } };
    setTimeout(once, 1900); // in case animations are paused (e.g. a hidden tab)
    for (let i = 0; i < n; i++) {
      const s = document.createElement('div');
      s.className = 'star ' + (i % 3 === 0 ? 'gold' : 'red');
      s.innerHTML = STAR;
      const size = 26 + Math.random() * 22;
      s.style.width = s.style.height = size + 'px';
      s.style.left = (a.x - size / 2) + 'px';
      s.style.top = (a.y - size / 2) + 'px';
      stage.appendChild(s);
      // burst outwards a little, then curve up into the score
      const ang = Math.random() * Math.PI * 2, r = 60 + Math.random() * 90;
      const bx = Math.cos(ang) * r, by = Math.sin(ang) * r - 40;
      const dx = b.x - a.x, dy = b.y - a.y;
      const mid = { x: dx * 0.45 + bx * 0.6, y: dy * 0.45 - 140 + by * 0.3 };
      const spin = (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 360);
      const anim = s.animate([
        { transform: 'translate(0,0) scale(0.2) rotate(0deg)', opacity: 0 },
        { transform: `translate(${bx}px,${by}px) scale(1.15) rotate(${spin * 0.3}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${mid.x}px,${mid.y}px) scale(1) rotate(${spin * 0.7}deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${dx}px,${dy}px) scale(0.35) rotate(${spin}deg)`, opacity: 0.9 }
      ], { duration: 1100 + i * 45, delay: i * 35, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' });
      anim.onfinish = () => {
        s.remove();
        if (++landed === 1) once();
      };
    }
    if (!n) once();
  }

  function bump() {
    shown = solved.size;
    render();
    box.classList.add('visible');
    box.animate([
      { transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(0.95)' }, { transform: 'scale(1)' }
    ], { duration: 500, easing: 'ease-out' });
    // a ring of tiny sparks around the score
    const c = center(box);
    for (let i = 0; i < 8; i++) {
      const sp = document.createElement('div');
      sp.className = 'spark';
      sp.style.left = c.x + 'px'; sp.style.top = c.y + 'px';
      stage.appendChild(sp);
      const ang = i / 8 * Math.PI * 2;
      sp.animate([
        { transform: 'translate(-50%,-50%) translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(-50%,-50%) translate(${Math.cos(ang) * 70}px,${Math.sin(ang) * 70}px) scale(0.2)`, opacity: 0 }
      ], { duration: 550, easing: 'ease-out' }).onfinish = () => sp.remove();
    }
  }

  render();
})();
