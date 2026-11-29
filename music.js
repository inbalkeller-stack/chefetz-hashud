// Background music with an on/off button and a volume slider (top corner).
// Browsers only allow sound after the player's first click or tap, so the music
// starts then (if it's switched on). The choice and volume are remembered.
//
// The music is an original "sneaky detective" jazz tune, played live with the
// Web Audio API: a tiptoeing plucked bass, finger snaps, a ride cymbal, short
// piano stabs and a breathy saxophone-like lead, in a small room.
// To use a recorded track instead, put it in assets/ and set MUSIC_FILE.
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
  ['pointerdown', 'click'].forEach(t => wrap.addEventListener(t, e => e.stopPropagation()));

  /* ---------- audio graph ---------- */
  let ctx = null, master = null, dry = null, room = null, audioEl = null, timer = null, nextTime = 0, step = 0, noise = null;

  function applyVolume() {
    const v = on ? volume : 0;
    if (master) master.gain.setTargetAtTime(v * 0.9, ctx.currentTime, 0.08);
    if (audioEl) audioEl.volume = v;
  }

  function impulse(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }

  function setup(given) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC && !given) return false;
    ctx = given || new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ctx.destination);
    dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master);
    // small jazz-club room
    const conv = ctx.createConvolver(); conv.buffer = impulse(1.4);
    room = ctx.createGain(); room.gain.value = 0.22;
    room.connect(conv); conv.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return true;
  }

  // send a voice to the dry mix and the room
  function out(node, wet = 1) {
    node.connect(dry);
    const s = ctx.createGain(); s.gain.value = wet;
    node.connect(s); s.connect(room);
  }

  function play() {
    if (!on) return;
    if (MUSIC_FILE) {
      if (!audioEl) { audioEl = new Audio(MUSIC_FILE); audioEl.loop = true; }
      applyVolume();
      audioEl.play().catch(() => {});
      return;
    }
    if (!ctx && !setup()) return;
    ctx.resume();
    applyVolume();
    if (!timer) { nextTime = ctx.currentTime + 0.15; step = 0; timer = setInterval(schedule, 40); }
  }
  function pause() {
    applyVolume();
    if (audioEl) audioEl.pause();
    if (ctx) setTimeout(() => { if (!on && ctx) ctx.suspend(); }, 300);
  }

  /* ---------- the tune (original) ----------
     G minor, swung eighths, 8 steps per bar. A 4-bar groove intro, then a
     16-bar loop: 8 bars with the sax melody, 8 bars of groove with short answers. */
  const BPM = 112, EIGHTH = 60 / BPM / 2, SWING = 0.18;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const ROOTS = [43, 43, 48, 48, 43, 43, 38, 43];          // Gm Gm Cm Cm Gm Gm D7 Gm
  const BASS_SHAPE = { 0: 0, 2: 7, 4: 12, 6: 10, 7: 7 };   // tiptoe pattern, by step
  const CHORD = { 43: [58, 62, 65], 48: [58, 63, 67], 38: [54, 60, 66] }; // Gm7, Cm7, D7 (upper voices)
  const STAB_BARS = new Set([0, 2, 4, 6, 7]);
  // melody: bar -> { step: [midi, length in eighths] }
  const MELODY = [
    { 2: [67, 1], 3: [70, 1], 4: [74, 2], 7: [72, 1] },
    { 0: [70, 3], 4: [69, 1], 5: [67, 1], 6: [65, 2] },
    { 2: [67, 1], 3: [70, 1], 4: [74, 1], 5: [77, 1], 6: [75, 2] },
    { 0: [74, 5], 6: [73, 1], 7: [72, 1] },
    { 0: [70, 2], 2: [67, 1], 4: [65, 1], 5: [67, 1], 6: [70, 2] },
    { 0: [72, 1], 1: [73, 1], 2: [74, 4] },
    { 4: [77, 1], 5: [74, 1], 6: [72, 1], 7: [70, 1] },
    { 0: [67, 6] }
  ];
  const ANSWERS = [ // short replies in the groove section
    {}, { 4: [74, 1], 5: [72, 1], 6: [70, 2] }, {}, { 5: [65, 1], 6: [67, 2] },
    {}, { 4: [70, 1], 5: [73, 1], 6: [74, 2] }, {}, { 2: [67, 3] }
  ];

  function schedule(until) {
    while (nextTime < (until !== undefined ? until : ctx.currentTime + 0.3)) {
      const intro = 32; // 4 bars
      const s = step < intro ? step : (step - intro) % 128;
      const bar = Math.floor(s / 8) % 8, st = s % 8;
      const section = step < intro ? 'intro' : (s < 64 ? 'melody' : 'groove');
      const t = nextTime + (st % 2 ? SWING * EIGHTH : 0);
      const root = ROOTS[bar];

      if (BASS_SHAPE[st] !== undefined) pluck(t, hz(root + BASS_SHAPE[st]), st === 0 ? 0.6 : 0.45);
      if (st === 2 || st === 6) snap(t);
      if (st % 2 === 0) ride(t, st === 0 ? 0.5 : 0.35);
      if (st === 3 || st === 7) ride(t, 0.22);
      if (section !== 'intro' && st === 3 && STAB_BARS.has(bar)) stab(t, CHORD[root].map(hz));
      if (section !== 'intro' && bar % 2 === 1 && st === 7 && Math.random() < 0.6) stab(t, CHORD[root].map(hz));

      const line = section === 'melody' ? MELODY[bar] : section === 'groove' ? ANSWERS[bar] : null;
      if (line && line[st]) sax(t, hz(line[st][0]), line[st][1] * EIGHTH);

      step++;
      nextTime += EIGHTH;
    }
  }

  /* ---------- instruments ---------- */
  function pluck(t, f, level) {            // upright bass, short and soft
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f;
    o2.type = 'sine'; o2.frequency.value = f / 2;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(380, t + 0.25);
    const o2g = ctx.createGain(); o2g.gain.value = 0.5;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + EIGHTH * 1.6);
    o.connect(lp); o2.connect(o2g); o2g.connect(lp); lp.connect(g); out(g, 0.3);
    o.start(t); o2.start(t); o.stop(t + EIGHTH * 1.7); o2.stop(t + EIGHTH * 1.7);
  }

  function snap(t) {                       // finger snap
    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 2.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    s.connect(bp); bp.connect(g); out(g, 0.9);
    s.start(t, Math.random() * 0.5); s.stop(t + 0.08);
  }

  function ride(t, level) {                // brushed ride cymbal
    const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), pk = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    hp.type = 'highpass'; hp.frequency.value = 6500;
    pk.type = 'peaking'; pk.frequency.value = 9000; pk.gain.value = 6;
    g.gain.setValueAtTime(0.06 * level, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.35);
    s.connect(hp); hp.connect(pk); pk.connect(g); out(g, 0.5);
    s.start(t, Math.random() * 0.5); s.stop(t + 0.36);
  }

  function stab(t, freqs) {                // short muted piano chord
    freqs.forEach(f => {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = f;
      o2.type = 'sine'; o2.frequency.value = f * 2;
      const o2g = ctx.createGain(); o2g.gain.value = 0.25;
      lp.type = 'lowpass'; lp.frequency.value = 2500;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.07, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(lp); o2.connect(o2g); o2g.connect(lp); lp.connect(g); out(g, 0.6);
      o.start(t); o2.start(t); o.stop(t + 0.3); o2.stop(t + 0.3);
    });
  }

  function sax(t, f, dur) {                // breathy saxophone-like lead
    const len = Math.max(dur * 0.92, 0.09);
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.linearRampToValueAtTime(2200, t + 0.05);
    lp.frequency.linearRampToValueAtTime(1400, t + Math.min(len, 0.3));
    const oscs = [-6, 6].map(det => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      o.connect(lp);
      return o;
    });
    // vibrato that grows on long notes
    const vib = ctx.createOscillator(), vg = ctx.createGain();
    vib.frequency.value = 5.2;
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(len > 0.4 ? f * 0.012 : 0, t + Math.min(len, 0.5));
    vib.connect(vg); oscs.forEach(o => vg.connect(o.frequency));
    // breath
    const b = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), bg = ctx.createGain();
    b.buffer = noise; bp.type = 'bandpass'; bp.frequency.value = f * 3; bp.Q.value = 1.5;
    bg.gain.value = 0.05;
    b.connect(bp); bp.connect(bg); bg.connect(g);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.035);
    g.gain.setValueAtTime(0.095, t + Math.max(0.04, len - 0.05));
    g.gain.linearRampToValueAtTime(0, t + len);
    lp.connect(g); out(g, 1.1);
    oscs.forEach(o => { o.start(t); o.stop(t + len + 0.02); });
    vib.start(t); vib.stop(t + len + 0.02);
    b.start(t, Math.random() * 0.5); b.stop(t + len + 0.02);
  }

  /* ---------- start on the first interaction ---------- */
  const kick = () => { play(); window.removeEventListener('pointerdown', kick, true); window.removeEventListener('keydown', kick, true); };
  window.addEventListener('pointerdown', kick, true);
  window.addEventListener('keydown', kick, true);
  document.addEventListener('visibilitychange', () => {
    if (audioEl) { if (document.hidden) audioEl.pause(); else if (on) audioEl.play().catch(() => {}); }
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else if (on) ctx.resume();
  });

  paint();
  // for testing: render the first seconds offline (16-bit mono PCM, base64)
  window.__renderMusic = async (sec) => {
    const live = { ctx, master, dry, room, noise, nextTime, step };
    const off = new OfflineAudioContext(1, Math.floor(22050 * sec), 22050);
    setup(off);
    master.gain.value = 0.9 * volume;
    nextTime = 0.05; step = 0;
    schedule(sec);
    const buf = await off.startRendering();
    ({ ctx, master, dry, room, noise, nextTime, step } = live);
    const d = buf.getChannelData(0);
    let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    const pcm = new Int16Array(d.length);
    for (let i = 0; i < d.length; i++) pcm[i] = Math.max(-1, Math.min(1, d[i])) * 32767;
    let bin = ''; const u8 = new Uint8Array(pcm.buffer);
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { peak, b64: btoa(bin) };
  };
  // for testing: is the music playing?
  window.__music = () => ({ on, volume, state: ctx ? ctx.state : (audioEl ? (audioEl.paused ? 'paused' : 'running') : 'none') });
})();
