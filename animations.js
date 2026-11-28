// Animations for the "correct answer" screens. Each runs on a 1512x982 canvas
// (the Figma frame size) behind the black boxes.
const Animations = (function () {
  const W = 1512, H = 982;
  const RED = '#f61000', BLACK = '#000';
  let raf = null, ctx = null, scene = null, last = 0;

  const rand = (a, b) => a + Math.random() * (b - a);
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const easeIn = t => t * t * t;
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  function setup(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return c;
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* ---------------- 1. Spray paint (ספריי צבע) ---------------- */
  function spray() {
    const paint = document.createElement('canvas');
    paint.width = W; paint.height = H;
    const p = paint.getContext('2d');

    // Graffiti strokes, as lists of points the can travels along
    const strokes = [];
    const swirl = [];
    for (let i = 0; i <= 120; i++) {
      const a = -Math.PI / 2 + i / 120 * Math.PI * 2.6;
      const r = 150 - i * 0.55;
      swirl.push([300 + Math.cos(a) * r, 470 + Math.sin(a) * r]);
    }
    strokes.push({ pts: swirl, color: RED, dur: 2.2 });
    const wave = [];
    for (let i = 0; i <= 140; i++) {
      const x = 160 + i * 8.6;
      wave.push([x, 800 + Math.sin(i / 9) * 45]);
    }
    strokes.push({ pts: wave, color: BLACK, dur: 2.4 });
    const bang = [];
    for (let i = 0; i <= 30; i++) bang.push([1400, 470 + i * 6]);
    strokes.push({ pts: bang, color: RED, dur: 0.6 });
    strokes.push({ pts: [[1400, 700], [1401, 703]], color: RED, dur: 0.35 });

    const drips = [];
    let si = 0, st = 0, pause = 0, can = { x: -100, y: 900, on: false };

    function pointAt(pts, t) {
      const f = t * (pts.length - 1), i = Math.min(Math.floor(f), pts.length - 2), k = f - i;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
    }

    function emit(x, y, color) {
      p.fillStyle = color;
      for (let i = 0; i < 70; i++) {
        const r = Math.abs(gauss()) * 22;
        const a = Math.random() * Math.PI * 2;
        p.globalAlpha = r < 9 ? 0.35 : 0.15;
        p.beginPath();
        p.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, rand(0.6, 2.2), 0, Math.PI * 2);
        p.fill();
      }
      p.globalAlpha = 1;
      if (Math.random() < 0.03) drips.push({ x: x + gauss() * 8, y: y + 8, len: 0, max: rand(25, 80), color, w: rand(2, 4) });
    }

    function drawCan(x, y, on) {
      ctx.save();
      ctx.translate(x + 26, y - 10);
      ctx.rotate(-0.35);
      if (on) { // mist
        ctx.fillStyle = 'rgba(246,16,0,0.08)';
        ctx.beginPath(); ctx.moveTo(-6, -48); ctx.lineTo(-40, -10); ctx.lineTo(-24, 6); ctx.closePath(); ctx.fill();
      }
      roundRect(ctx, -2, -40, 46, 118, 8); ctx.fillStyle = BLACK; ctx.fill();
      ctx.fillStyle = RED; ctx.fillRect(-2, -5, 46, 34);
      ctx.fillStyle = '#fff'; ctx.font = 'italic bold 15px Arial'; ctx.textAlign = 'center'; ctx.fillText('SPRAY', 21, 17);
      roundRect(ctx, 6, -58, 30, 20, 5); ctx.fillStyle = '#9a9a9a'; ctx.fill();
      ctx.fillStyle = BLACK; ctx.fillRect(2, -54, 6, 8);
      ctx.restore();
    }

    return function (dt) {
      if (si < strokes.length) {
        const s = strokes[si];
        if (pause > 0) {
          pause -= dt;
          const target = s.pts[0];
          can.x += (target[0] - can.x) * Math.min(1, dt * 8);
          can.y += (target[1] - can.y) * Math.min(1, dt * 8);
          can.on = false;
        } else {
          const prev = st;
          st = Math.min(1, st + dt / s.dur);
          const steps = 4;
          for (let k = 1; k <= steps; k++) {
            const [x, y] = pointAt(s.pts, prev + (st - prev) * k / steps);
            emit(x, y, s.color);
            can.x = x; can.y = y;
          }
          can.on = true;
          if (st >= 1) { si++; st = 0; pause = 0.35; }
        }
      } else {
        can.on = false;
        can.x += dt * 260; can.y += dt * 120; // can leaves the screen
      }

      drips.forEach(d => {
        if (d.len < d.max) {
          const grow = dt * 40;
          p.strokeStyle = d.color; p.lineWidth = d.w; p.lineCap = 'round'; p.globalAlpha = 0.6;
          p.beginPath(); p.moveTo(d.x, d.y + d.len); p.lineTo(d.x, d.y + d.len + grow); p.stroke();
          p.globalAlpha = 1;
          d.len += grow;
        }
      });

      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(paint, 0, 0, W, H);
      if (can.x < W + 100) drawCan(can.x, can.y, can.on);
    };
  }

  /* ---------------- 2. Books falling into piles (ספרי לימוד) ---------------- */
  function books() {
    const FLOOR = 930;
    const colors = [BLACK, RED, '#3a3a3a', '#8c0900', '#5c5c5c'];
    const piles = [{ x: 300, top: FLOOR }, { x: 1210, top: FLOOR }];
    let list = [], timer = 0, spawned = 0, phase = 'drop', wait = 0;
    const TOTAL = 14;

    function spawn() {
      const pile = piles[spawned % 2];
      const h = rand(30, 46), w = rand(190, 270);
      list.push({
        pile, w, h, x: pile.x + rand(-18, 18), y: -80, vy: 0,
        rot: rand(-0.6, 0.6), vr: 0, target: pile.top - h / 2, landed: false,
        color: colors[spawned % colors.length], bounces: 0, endRot: rand(-0.03, 0.03)
      });
      pile.top -= h;
      spawned++;
    }

    function drawBook(b) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      const x = -b.w / 2, y = -b.h / 2;
      ctx.fillStyle = b.color; roundRect(ctx, x, y, b.w, b.h, 4); ctx.fill();
      ctx.fillStyle = '#f4f1ea'; ctx.fillRect(x + 10, y + 5, b.w - 22, b.h - 10); // pages
      ctx.strokeStyle = '#cfc9bb'; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) { const yy = y + 5 + (b.h - 10) * i / 4; ctx.beginPath(); ctx.moveTo(x + 10, yy); ctx.lineTo(x + b.w - 12, yy); ctx.stroke(); }
      ctx.fillStyle = b.color; ctx.fillRect(x, y, 14, b.h); // spine
      ctx.fillStyle = b.color === RED ? BLACK : RED; ctx.fillRect(x + 3, y + b.h * 0.3, 7, b.h * 0.4);
      ctx.restore();
    }

    return function (dt) {
      timer += dt;
      if (phase === 'drop' && spawned < TOTAL && timer > 0.38) { timer = 0; spawn(); }
      list.forEach(b => {
        if (phase === 'clear') { b.vy += 2600 * dt; b.y += b.vy * dt; b.rot += b.vr * dt; return; }
        if (b.landed) return;
        b.vy += 2600 * dt;
        b.y += b.vy * dt;
        b.rot += (b.endRot - b.rot) * Math.min(1, dt * 3);
        if (b.y >= b.target) {
          b.y = b.target;
          if (b.vy > 300 && b.bounces < 2) { b.vy *= -0.28; b.bounces++; b.rot += rand(-0.05, 0.05); }
          else { b.vy = 0; b.landed = true; b.rot = b.endRot; }
        }
      });
      if (phase === 'drop' && spawned === TOTAL && list.every(b => b.landed)) { phase = 'rest'; wait = 0; }
      if (phase === 'rest') {
        wait += dt;
        if (wait > 2.6) { phase = 'clear'; list.forEach(b => { b.vy = rand(-500, -200); b.vr = rand(-4, 4); }); wait = 0; }
      }
      if (phase === 'clear') {
        wait += dt;
        if (wait > 1.4) { list = []; spawned = 0; timer = 0; piles[0].top = FLOOR; piles[1].top = FLOOR; phase = 'drop'; }
      }

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = BLACK; ctx.fillRect(120, FLOOR, W - 240, 6); // shelf / floor line
      list.forEach(drawBook);
    };
  }

  /* ---------------- 3. Bouncing balls (כדורים קופצים) ---------------- */
  function balls() {
    const styles = [
      { fill: RED, stroke: null },
      { fill: BLACK, stroke: null },
      { fill: '#fff', stroke: BLACK },
      { fill: RED, stroke: BLACK },
      { fill: '#555', stroke: null }
    ];
    const list = [];
    for (let i = 0; i < 14; i++) {
      const r = rand(18, 52);
      list.push({ x: rand(150, W - 150), y: rand(-600, -60), vx: rand(-260, 260), vy: rand(0, 200), r, s: styles[i % styles.length], squash: 0 });
    }
    const G = 1500, FLOOR = H - 20;

    return function (dt) {
      dt = Math.min(dt, 1 / 30);
      list.forEach(b => {
        b.vy += G * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y + b.r > FLOOR) {
          b.y = FLOOR - b.r;
          b.squash = Math.min(0.35, Math.abs(b.vy) / 3000);
          b.vy = -Math.abs(b.vy) * 0.86;
          if (Math.abs(b.vy) < 700) b.vy = -rand(900, 1250); // keep them bouncing
        }
        if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); }
        if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
        b.squash *= Math.pow(0.0008, dt);
      });
      // ball-to-ball collisions
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.r + b.r;
        if (d > 0 && d < min) {
          const nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
          a.x -= nx * overlap; a.y -= ny * overlap; b.x += nx * overlap; b.y += ny * overlap;
          const p = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (p > 0) {
            const ma = a.r * a.r, mb = b.r * b.r, k = 2 * p / (ma + mb);
            a.vx -= k * mb * nx; a.vy -= k * mb * ny; b.vx += k * ma * nx; b.vy += k * ma * ny;
          }
        }
      }

      ctx.clearRect(0, 0, W, H);
      list.forEach(b => {
        // shadow on the floor
        const hgt = Math.max(0, FLOOR - b.y - b.r);
        ctx.fillStyle = 'rgba(0,0,0,' + (0.18 * Math.max(0.15, 1 - hgt / 700)) + ')';
        ctx.beginPath(); ctx.ellipse(b.x, FLOOR + 4, b.r * Math.max(0.15, 1 - hgt / 1400), b.r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.translate(b.x, b.y + b.r * b.squash);
        ctx.scale(1 + b.squash, 1 - b.squash);
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2);
        ctx.fillStyle = b.s.fill; ctx.fill();
        if (b.s.stroke) { ctx.lineWidth = 4; ctx.strokeStyle = b.s.stroke; ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.35, b.r * 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      ctx.fillStyle = BLACK; ctx.fillRect(0, FLOOR, W, 4);
    };
  }

  /* ---------------- 4. RPG flying across with a smoke trail ---------------- */
  function rpg() {
    let t = 0;
    const DUR = 2.4, CYCLE = 3.8;
    const P0 = [-160, 760], P1 = [700, -250], P2 = [1700, 420];
    let smoke = [];

    const bez = (a, b, c, u) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * c;
    const dbez = (a, b, c, u) => 2 * (1 - u) * (b - a) + 2 * u * (c - b);

    function drawRocket(x, y, ang) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      // flame
      const fl = rand(30, 55);
      ctx.fillStyle = '#ffb300';
      ctx.beginPath(); ctx.moveTo(-70, -9); ctx.lineTo(-70 - fl, 0); ctx.lineTo(-70, 9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = RED;
      ctx.beginPath(); ctx.moveTo(-70, -6); ctx.lineTo(-70 - fl * 0.6, 0); ctx.lineTo(-70, 6); ctx.closePath(); ctx.fill();
      // tail fins
      ctx.fillStyle = BLACK;
      ctx.beginPath(); ctx.moveTo(-70, -8); ctx.lineTo(-88, -24); ctx.lineTo(-52, -8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-70, 8); ctx.lineTo(-88, 24); ctx.lineTo(-52, 8); ctx.closePath(); ctx.fill();
      // body
      ctx.fillStyle = '#4f5a4a'; roundRect(ctx, -72, -9, 92, 18, 4); ctx.fill();
      // warhead
      ctx.fillStyle = BLACK;
      ctx.beginPath(); ctx.moveTo(18, -18); ctx.quadraticCurveTo(70, -16, 92, 0); ctx.quadraticCurveTo(70, 16, 18, 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = RED; ctx.fillRect(14, -18, 8, 36);
      ctx.restore();
    }

    return function (dt) {
      t += dt;
      const cyc = t % CYCLE;
      const u = Math.min(1, cyc / DUR);
      const flying = cyc < DUR;
      if (flying) {
        const x = bez(P0[0], P1[0], P2[0], u), y = bez(P0[1], P1[1], P2[1], u);
        const ang = Math.atan2(dbez(P0[1], P1[1], P2[1], u), dbez(P0[0], P1[0], P2[0], u));
        for (let k = 0; k < 2; k++) {
          smoke.push({ x: x - Math.cos(ang) * 95 + gauss() * 6, y: y - Math.sin(ang) * 95 + gauss() * 6, r: rand(8, 14), life: 0, max: rand(1.4, 2.4), vx: gauss() * 15, vy: -rand(5, 25) });
        }
        smoke.forEach(s => { s.life += dt; s.r += dt * 26; s.x += s.vx * dt; s.y += s.vy * dt; });
        smoke = smoke.filter(s => s.life < s.max);
        ctx.clearRect(0, 0, W, H);
        smoke.forEach(s => {
          ctx.fillStyle = 'rgba(120,120,120,' + (0.35 * (1 - s.life / s.max)) + ')';
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        });
        drawRocket(x, y, ang);
      } else {
        smoke.forEach(s => { s.life += dt; s.r += dt * 26; s.y += s.vy * dt; });
        smoke = smoke.filter(s => s.life < s.max);
        ctx.clearRect(0, 0, W, H);
        smoke.forEach(s => {
          ctx.fillStyle = 'rgba(120,120,120,' + (0.35 * (1 - s.life / s.max)) + ')';
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        });
      }
    };
  }

  /* ---------------- 5. Hammering nails into a plank (מסמרים) ---------------- */
  function nails() {
    const TOP = 790, BOTTOM = 880, LEFT = 170, RIGHT = 1340;
    const N = 6, EXPOSED = 66, HITS = 3;
    const list = [];
    for (let i = 0; i < N; i++) list.push({ x: LEFT + 120 + i * ((RIGHT - LEFT - 240) / (N - 1)), out: EXPOSED, hits: 0 });
    const L = 230; // handle length
    let idx = 0, phase = 'move', pt = 0, angle = 0.9, shake = 0, done = 0;
    let px = list[0].x + L, sparks = [];

    function headY(n) { return TOP - n.out; }

    function drawNail(n) {
      const hy = headY(n);
      ctx.fillStyle = '#7d7d7d'; ctx.fillRect(n.x - 3.5, hy, 7, n.out);
      ctx.fillStyle = '#4a4a4a'; ctx.beginPath(); ctx.ellipse(n.x, hy, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
    }

    function drawHammer(pivX, pivY, a) {
      ctx.save();
      ctx.translate(pivX, pivY);
      ctx.rotate(a);
      ctx.fillStyle = '#8a5a2b'; roundRect(ctx, -L, -8, L + 16, 16, 7); ctx.fill(); // handle
      ctx.fillStyle = BLACK; roundRect(ctx, -10, -9, 26, 18, 6); ctx.fill(); // grip
      ctx.fillStyle = '#2b2b2b'; roundRect(ctx, -L - 18, -35, 36, 70, 5); ctx.fill(); // head
      ctx.fillStyle = RED; ctx.fillRect(-L - 18, 25, 36, 10); // striking face
      ctx.restore();
    }

    return function (dt) {
      const n = list[Math.min(idx, N - 1)];
      const pivY = headY(n) - 35;
      if (phase === 'move') {
        const tx = n.x + L;
        px += (tx - px) * Math.min(1, dt * 7);
        angle += (0.9 - angle) * Math.min(1, dt * 7);
        if (Math.abs(px - tx) < 2) { phase = 'down'; pt = 0; }
      } else if (phase === 'down') {
        pt += dt / 0.16; angle = 0.9 * (1 - easeIn(Math.min(1, pt)));
        if (pt >= 1) {
          angle = 0; shake = 7;
          n.hits++; n.out = Math.max(0, EXPOSED - EXPOSED * n.hits / HITS);
          for (let i = 0; i < 9; i++) sparks.push({ x: n.x, y: headY(n), vx: rand(-260, 260), vy: rand(-320, -60), life: 0 });
          phase = 'up'; pt = 0;
        }
      } else if (phase === 'up') {
        pt += dt / 0.3; angle = 0.9 * easeOut(Math.min(1, pt));
        if (pt >= 1) {
          if (n.hits >= HITS) { idx++; phase = idx >= N ? 'done' : 'move'; done = 0; }
          else { phase = 'down'; pt = 0; }
        }
      } else if (phase === 'done') {
        done += dt;
        if (done > 2) { list.forEach(k => { k.out = EXPOSED; k.hits = 0; }); idx = 0; phase = 'move'; }
      }
      sparks.forEach(s => { s.life += dt; s.vy += 900 * dt; s.x += s.vx * dt; s.y += s.vy * dt; });
      sparks = sparks.filter(s => s.life < 0.4);
      shake *= Math.pow(0.001, dt);

      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.translate(gauss() * shake, gauss() * shake);
      // plank
      ctx.fillStyle = '#c9a27e'; ctx.fillRect(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP);
      ctx.strokeStyle = '#a57f5b'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        for (let x = LEFT; x <= RIGHT; x += 20) {
          const y = TOP + 18 + i * 18 + Math.sin(x / 70 + i) * 4;
          x === LEFT ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = BLACK; ctx.lineWidth = 4; ctx.strokeRect(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP);
      list.forEach(drawNail);
      ctx.restore();
      ctx.strokeStyle = RED; ctx.lineWidth = 3; ctx.lineCap = 'round';
      sparks.forEach(s => { ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); ctx.stroke(); });
      if (phase !== 'done' || done < 0.6) drawHammer(px, pivY, angle);
    };
  }

  const scenes = { spray, books, balls, rpg, nails };

  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    raf = requestAnimationFrame(loop);
    try { scene(dt); } catch (e) { console.error(e); }
  }

  return {
    start(name, canvas) {
      this.stop();
      if (!scenes[name] || !canvas) return;
      ctx = setup(canvas);
      scene = scenes[name]();
      last = performance.now();
      raf = requestAnimationFrame(loop);
    },
    stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = null; scene = null;
    }
  };
})();
