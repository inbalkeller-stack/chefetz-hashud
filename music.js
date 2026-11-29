// Background music with an on/off button and a volume slider (top corner).
// It plays a recorded track from the site's own files: put the audio in
// assets/music.mp3 and set MUSIC_FILE below. Until then there is no music and
// the control stays hidden.
// Browsers only allow sound after the player's first click or tap, so the music
// starts then (if it's switched on). The choice and volume are remembered.
(function () {
  const MUSIC_FILE = null; // e.g. 'assets/music.mp3'
  if (!MUSIC_FILE) return;

  const store = {
    get(k, d) { try { const v = localStorage.getItem('chefetz-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('chefetz-' + k, JSON.stringify(v)); } catch (e) {} }
  };
  let on = store.get('sound-on', true);
  let volume = store.get('sound-volume', 0.6);

  const ICON_ON = '<svg viewBox="0 0 48 48" width="40" height="40" fill="none" stroke="#f61000" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 18h8l11-9v30l-11-9H8z" fill="#f61000"/><path d="M33 17c2.5 2 4 4.4 4 7s-1.5 5-4 7M38 11c4.2 3.5 6.5 8 6.5 13S42.2 33.5 38 37"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 48 48" width="40" height="40" fill="none" stroke="#f61000" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 18h8l11-9v30l-11-9H8z" fill="#f61000"/><path d="M34 18l10 12M44 18L34 30"/></svg>';

  const wrap = document.createElement('div');
  wrap.className = 'sound';
  wrap.innerHTML =
    '<input class="sound-vol" type="range" min="0" max="1" step="0.05" aria-label="עוצמת המוזיקה">' +
    '<button class="sound-btn" type="button"></button>';
  document.getElementById('stage').appendChild(wrap);
  const btn = wrap.querySelector('.sound-btn');
  const slider = wrap.querySelector('.sound-vol');
  slider.value = volume;

  const audio = new Audio(MUSIC_FILE);
  audio.loop = true;      // the track starts from its beginning and loops
  audio.preload = 'auto';

  function paint() {
    btn.innerHTML = on ? ICON_ON : ICON_OFF;
    btn.setAttribute('aria-label', on ? 'השתק מוזיקה' : 'הפעל מוזיקה');
    btn.setAttribute('aria-pressed', String(on));
    wrap.classList.toggle('muted', !on);
  }
  function play() { if (!on) return; audio.volume = volume; audio.play().catch(() => {}); }

  btn.addEventListener('click', e => {
    e.stopPropagation();
    on = !on;
    store.set('sound-on', on);
    paint();
    if (on) play(); else audio.pause();
  });
  slider.addEventListener('input', () => {
    volume = parseFloat(slider.value);
    store.set('sound-volume', volume);
    audio.volume = volume;
    if (volume > 0 && !on) { on = true; store.set('sound-on', true); paint(); play(); }
  });
  ['pointerdown', 'click'].forEach(t => wrap.addEventListener(t, e => e.stopPropagation()));

  const kick = () => { play(); window.removeEventListener('pointerdown', kick, true); window.removeEventListener('keydown', kick, true); };
  window.addEventListener('pointerdown', kick, true);
  window.addEventListener('keydown', kick, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) audio.pause(); else play(); });

  paint();
})();
