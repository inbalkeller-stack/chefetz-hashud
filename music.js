// Background music with an on/off button and a volume slider (top corner).
// Browsers only allow sound after the player's first click or tap, so the music
// starts then (if it's switched on). The choice and volume are remembered.
//
// The track: a short detective / spy loop played live with the Web Audio API
// (walking upright bass, brushed hi-hat, soft vibraphone chords), in the mood of
// the requested "Detective Investigation" music. To use a recorded track instead,
// put it in assets/music.mp3 and set MUSIC_FILE below.
(function () {
  const MUSIC_FILE = null; // e.g. 'assets/music.mp3'

  const store = {
    get(k, d) { try { const v = localStorage.getItem('chefetz-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('chefetz-' + k, JSON.stringify(v)); } catch (e) {} }
  };
  let on = store.get('sound-on', true);
  let volume = store.get('sound-volume', 0.6);

  /* ---------- the control ---------- */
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

  function paint() {
    btn.innerHTML = on ? ICON_ON : ICON_OFF;
    btn.setAttribute('aria-label', on ? 'השתק מוזיקה' : 'הפעל מוזיקה');
    btn.setAttribute('aria-pressed', String(on));
    wrap.classList.toggle('muted', !on);
  }

  btn.addEventListener('click', e => {
    e.stopPropagation();
    on = !on;
    store.set('sound-on', on);
    paint();
    if (on) play(); else pause();
  });
  slider.addEventListener('input', () => {
    volume = parseFloat(slider.value);
    store.set('sound-volume', volume);
    if (volume > 0 && !on) { on = true; store.set('sound-on', true); paint(); play(); }
    applyVolume();
  });
  // keep clicks on the control from reaching the game underneath
  ['pointerdown', 'click'].forEach(t => wrap.addEventListener(t, e => e.stopPropagation()));

  /* ---------- audio ---------- */
  let ctx = null, master = null, audioEl = null, timer = null, nextTime = 0, step = 0;

  function applyVolume() {
    const v = on ? volume : 0;
    if (master) master.gain.setTargetAtTime(v * 0.55, ctx.currentTime, 0.08);
    if (audioEl) audioEl.volume = v;
  }

  function play() {
    if (!on) return;
    if (MUSIC_FILE) {
      if (!audioEl) { audioEl = new Audio(MUSIC_FILE); audioEl.loop = true; }
      applyVolume();
      audioEl.play().catch(() => {});
      return;
    }
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0;
      // gentle room: a short feedback delay
      const delay = ctx.createDelay(); delay.delayTime.value = 0.21;
      const fb = ctx.createGain(); fb.gain.value = 0.22;
      const wet = ctx.createGain(); wet.gain.value = 0.25;
      master.connect(ctx.destination);
      master.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(ctx.destination);
    }
    ctx.resume();
    applyVolume();
    if (!timer) { nextTime = ctx.currentTime + 0.1; timer = setInterval(schedule, 50); }
  }

  function pause() {
    applyVolume();
    if (audioEl) audioEl.pause();
    if (ctx) setTimeout(() => { if (!on && ctx) ctx.suspend(); }, 300);
  }

  /* ---------- the detective loop ---------- */
  const BPM = 92, EIGHTH = 60 / BPM / 2, SWING = 0.16;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  // walking bass, one note per beat, 4 bars: Am7 | Am7 | Dm7 | E7
  const BASS = [45, 48, 50, 51, 52, 50, 48, 47, 50, 53, 57, 56, 52, 56, 59, 50];
  const CHORDS = [[57, 60, 64, 67], [57, 60, 64, 67], [62, 65, 69, 72], [56, 62, 64, 68]];
  // a sneaky little vibraphone line on top, every other loop
  const MELODY = { 6: 76, 7: 75, 9: 72, 22: 74, 23: 72, 25: 69, 38: 72, 39: 71, 41: 68, 54: 68, 55: 69, 57: 71 };

  function schedule() {
    while (nextTime < ctx.currentTime + 0.25) {
      const s = step % 64;                    // 8ths over 4 bars x 2 (melody on 2nd pass)
      const inLoop = s % 32;
      const t = nextTime + (s % 2 ? SWING * EIGHTH : 0);
      if (inLoop % 2 === 0) bass(t, hz(BASS[inLoop / 2]));
      hat(t, inLoop % 4 === 2 ? 0.9 : 0.45);
      if (inLoop % 8 === 0) chord(t, CHORDS[inLoop / 8].map(hz));
      if (s >= 32 && MELODY[inLoop] !== undefined) vibe(t, hz(MELODY[inLoop]), 0.18);
      step++;
      nextTime += EIGHTH;
    }
  }

  function bass(t, f) {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f;
    lp.type = 'lowpass'; lp.frequency.value = 900;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.06, t + EIGHTH * 1.8);
    g.gain.linearRampToValueAtTime(0, t + EIGHTH * 2);
    o.connect(lp); lp.connect(g); g.connect(master);
    o.start(t); o.stop(t + EIGHTH * 2 + 0.05);
  }

  let noise = null;
  function hat(t, level) {
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    hp.type = 'highpass'; hp.frequency.value = 7000;
    g.gain.setValueAtTime(0.09 * level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    s.connect(hp); hp.connect(g); g.connect(master);
    s.start(t); s.stop(t + 0.1);
  }

  function vibe(t, f, level) {
    const o = ctx.createOscillator(), g = ctx.createGain(), trem = ctx.createOscillator(), tg = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    trem.frequency.value = 5.5; tg.gain.value = level * 0.25;
    trem.connect(tg); tg.connect(g.gain);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
    o.connect(g); g.connect(master);
    o.start(t); trem.start(t); o.stop(t + 1.7); trem.stop(t + 1.7);
  }

  function chord(t, freqs) { freqs.forEach(f => vibe(t + Math.random() * 0.02, f, 0.05)); }

  // start on the first interaction anywhere
  const kick = () => { play(); window.removeEventListener('pointerdown', kick, true); window.removeEventListener('keydown', kick, true); };
  window.addEventListener('pointerdown', kick, true);
  window.addEventListener('keydown', kick, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else if (on) ctx.resume();
  });

  paint();
  // for testing: is the music playing?
  window.__music = () => ({ on, volume, state: ctx ? ctx.state : (audioEl ? (audioEl.paused ? 'paused' : 'running') : 'none') });
})();
