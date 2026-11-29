// Animations for the "correct answer" screens. Each runs on a 1512x982 canvas
// (the Figma frame size) behind the black boxes.
// Paint, books, balls and nails explode out of the centre of the screen;
// the RPG flies across with a smoke trail.
const Animations = (function () {
  // Frame size: 1512x982 on desktop, a taller frame on phones (set in setup)
  let W = 1512, H = 982, CX = W / 2, CY = H / 2, S = 1;
  const RED = '#f61000', BLACK = '#000';
  let raf = null, ctx = null, scene = null, last = 0;

  const rand = (a, b) => a + Math.random() * (b - a);
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  function setup(canvas) {
    W = canvas.offsetWidth || 1512;
    H = canvas.offsetHeight || 982;
    CX = W / 2; CY = H / 2;
    S = Math.min(W, H) / 982; // speed scale for smaller frames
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

  /* ================= Shared explosion engine =================
     Every CYCLE seconds a new blast goes off in the centre:
     a flash, a shock-wave ring, burst lines, a screen shake,
     and a batch of objects thrown outward. Each scene supplies
     how to make, move and draw its objects. */
  function explosion(kind) {
    const CYCLE = kind.cycle || 4.2;
    let t = CYCLE; // first blast right away
    let parts = [];
    let rings = [], rays = [], shake = 0, flash = 0;

    function blast() {
      t = 0;
      flash = 1;
      shake = 16;
      rings = [{ r: 20, life: 0 }, { r: 0, life: -0.08 }];
      rays = [];
      for (let i = 0; i < 22; i++) {
        const a = i / 22 * Math.PI * 2 + rand(-0.08, 0.08);
        rays.push({ a, len: rand(120, 260), w: rand(4, 10) });
      }
      if (kind.onBlast) kind.onBlast();
      const n = kind.count;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = rand(kind.speed[0], kind.speed[1]) * Math.max(S, 0.7);
        const p = kind.make({
          x: CX + Math.cos(a) * rand(0, 30),
          y: CY + Math.sin(a) * rand(0, 30),
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          a, rot: rand(0, Math.PI * 2), vr: rand(-10, 10), life: 0, alpha: 1
        });
        parts.push(p);
      }
    }

    function drawBlastFx() {
      // burst rays (comic-style), quick
      if (t < 0.35) {
        const k = t / 0.35;
        ctx.save();
        ctx.translate(CX, CY);
        rays.forEach((r, i) => {
          const inner = 40 + k * 260, outer = inner + r.len * (1 - k * 0.6);
          ctx.strokeStyle = i % 2 ? RED : BLACK;
          ctx.globalAlpha = 1 - k;
          ctx.lineWidth = r.w;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(Math.cos(r.a) * inner, Math.sin(r.a) * inner);
          ctx.lineTo(Math.cos(r.a) * outer, Math.sin(r.a) * outer);
          ctx.stroke();
        });
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      // shock-wave rings
      rings.forEach((g, i) => {
        if (g.life < 0 || g.life > 0.9) return;
        const k = g.life / 0.9;
        ctx.strokeStyle = i === 0 ? RED : BLACK;
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.lineWidth = 14 * (1 - k) + 2;
        ctx.beginPath();
        ctx.arc(CX, CY, 30 + k * 900, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      // flash
      if (flash > 0) {
        const g = ctx.createRadialGradient(CX, CY, 0, CX, CY, 520);
        g.addColorStop(0, 'rgba(255,255,255,' + flash + ')');
        g.addColorStop(0.25, 'rgba(255,214,0,' + (flash * 0.85) + ')');
        g.addColorStop(0.55, 'rgba(246,16,0,' + (flash * 0.45) + ')');
        g.addColorStop(1, 'rgba(246,16,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
    }

    return function (dt) {
      dt = Math.min(dt, 1 / 30);
      t += dt;
      if (t >= CYCLE) blast();
      flash = Math.max(0, flash - dt * 3.2);
      shake *= Math.pow(0.002, dt);
      rings.forEach(g => { g.life += dt; });

      parts.forEach(p => { p.life += dt; kind.move(p, dt); });
      parts = parts.filter(p => !p.dead && p.alpha > 0.01);

      ctx.clearRect(0, 0, W, H);
      if (kind.under) kind.under();
      ctx.save();
      ctx.translate(gauss() * shake, gauss() * shake);
      drawBlastFx();
      parts.forEach(p => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
        kind.draw(p);
        ctx.restore();
      });
      ctx.restore();
    };
  }

  // Generic flight: air drag + gravity, then fade near the end of the cycle
  function fly(p, dt, drag, grav, fadeAfter) {
    const d = Math.pow(drag, dt);
    p.vx *= d; p.vy = p.vy * d + grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.rot += p.vr * dt;
    p.vr *= Math.pow(0.6, dt);
    if (p.life > fadeAfter) p.alpha -= dt * 1.6;
    if (p.x < -300 || p.x > W + 300 || p.y > H + 300 || p.y < -400) p.dead = true;
  }

  /* ---------------- 1. Spray-paint fireworks (ספריי צבע) ---------------- */
  function spray() {
    // Spray-paint fireworks: the can bursts in the centre and throws out paint
    // shells; each shell explodes into a firework of fine spray sparks that
    // leave glowing, fading trails (nothing stays stuck on the screen).
    const layer = document.createElement('canvas');
    layer.width = W; layer.height = H;
    const L = layer.getContext('2d');
    const palettes = [
      [RED, '#ff5a1f'], ['#e0a000', '#ff6a00'], [RED, '#e0a000'],
      ['#ff1f7a', RED], [BLACK, RED], ['#ff6a00', RED], ['#b0006b', '#ff1f7a']
    ];
    let sparks = [];
    let can = null, lastT = performance.now();

    function burst(x, y, colors, big) {
      const n = big ? 110 : 75;
      const power = (big ? 520 : 400) * Math.max(S, 0.7);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + rand(-0.05, 0.05);
        const sp = power * (0.55 + Math.random() * 0.45);
        sparks.push({
          x, y, px: x, py: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0, max: rand(1.5, 2.3),
          color: colors[i % colors.length],
          w: rand(1.6, 3.2)
        });
      }
      // bright core
      L.fillStyle = 'rgba(255,214,0,0.9)';
      L.beginPath(); L.arc(x, y, big ? 26 : 18, 0, Math.PI * 2); L.fill();
    }

    const kind = {
      count: 9, speed: [650, 1100], cycle: 3.8,
      onBlast() {
        can = { x: CX, y: CY, vx: rand(-220, 220), vy: -950, rot: 0, vr: rand(-14, 14) };
        burst(CX, CY, [RED, '#ffc400', '#ff8a00'], true);
      },
      make(p) {
        p.fuse = rand(0.35, 1.5); // staggered bursts
        p.colors = pick(palettes);
        p.trail = [];
        return p;
      },
      move(p, dt) {
        const d = Math.pow(0.12, dt);
        p.vx *= d; p.vy = p.vy * d + 260 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        // spray-dot trail behind the rising shell
        L.fillStyle = p.colors[0];
        for (let k = 0; k < 4; k++) {
          L.globalAlpha = 0.5;
          L.beginPath(); L.arc(p.x + gauss() * 4, p.y + gauss() * 4, rand(0.8, 1.8), 0, Math.PI * 2); L.fill();
        }
        L.globalAlpha = 1;
        if (p.life > p.fuse) { burst(p.x, p.y, p.colors, false); p.dead = true; }
      },
      draw(p) {
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = p.colors[0];
        ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
      },
      under() {
        const now = performance.now();
        const dt = Math.min((now - lastT) / 1000, 0.05);
        lastT = now;
        // fade the trails a little every frame: glowing streaks, no stains
        L.globalCompositeOperation = 'destination-out';
        L.fillStyle = 'rgba(0,0,0,' + Math.min(1, 2.6 * dt) + ')';
        L.fillRect(0, 0, W, H);
        L.globalCompositeOperation = 'source-over';

        sparks.forEach(s => {
          s.life += dt;
          const d = Math.pow(0.3, dt);
          s.vx *= d; s.vy = s.vy * d + 140 * dt;
          s.px = s.x; s.py = s.y;
          s.x += s.vx * dt; s.y += s.vy * dt;
          const k = 1 - s.life / s.max;
          if (k <= 0) return;
          L.globalAlpha = Math.min(1, Math.max(0, k) * 1.3);
          L.strokeStyle = s.color; L.lineWidth = s.w * (0.6 + k * 0.6); L.lineCap = 'round';
          L.beginPath(); L.moveTo(s.px, s.py); L.lineTo(s.x, s.y); L.stroke();
          // fine spray mist around each spark
          L.fillStyle = s.color;
          L.globalAlpha = Math.max(0, k) * 0.45;
          L.beginPath(); L.arc(s.x + gauss() * 6, s.y + gauss() * 6, rand(0.5, 1.3), 0, Math.PI * 2); L.fill();
        });
        L.globalAlpha = 1;
        sparks = sparks.filter(s => s.life < s.max);
        if (!sparks.length) L.clearRect(0, 0, W, H); // no faint leftovers
        ctx.drawImage(layer, 0, 0, W, H);

        // glitter: bright heads twinkling near the end of their life
        sparks.forEach(s => {
          const k = 1 - s.life / s.max;
          if (k < 0.45 && Math.random() < 0.5) return;
          ctx.globalAlpha = Math.min(1, k * 1.4);
          ctx.fillStyle = k < 0.45 ? '#ffe9a8' : s.color;
          ctx.beginPath(); ctx.arc(s.x, s.y, s.w * 0.9, 0, Math.PI * 2); ctx.fill();
        });
        ctx.globalAlpha = 1;

        if (can) {
          can.vy += 1400 * dt; can.x += can.vx * dt; can.y += can.vy * dt; can.rot += can.vr * dt;
          if (can.y < H + 200) {
            ctx.save();
            ctx.translate(can.x, can.y); ctx.rotate(can.rot);
            roundRect(ctx, -23, -55, 46, 110, 8); ctx.fillStyle = BLACK; ctx.fill();
            ctx.fillStyle = RED; ctx.fillRect(-23, -18, 46, 34);
            ctx.fillStyle = '#fff'; ctx.font = 'italic bold 15px Arial'; ctx.textAlign = 'center'; ctx.fillText('SPRAY', 0, 4);
            ctx.fillStyle = '#9a9a9a';
            ctx.beginPath(); ctx.moveTo(-23, -55); ctx.lineTo(-12, -70); ctx.lineTo(-2, -58); ctx.lineTo(8, -74); ctx.lineTo(23, -55); ctx.closePath(); ctx.fill();
            ctx.restore();
          }
        }
      }
    };
    return explosion(kind);
  }

  /* ---------------- 2. Books explosion (ספרי לימוד) ---------------- */
  function books() {
    const colors = [BLACK, RED, '#3a3a3a', '#8c0900', '#5c5c5c'];

    function drawClosed(p) {
      const w = p.w, h = p.h, x = -w / 2, y = -h / 2;
      ctx.fillStyle = p.color; roundRect(ctx, x, y, w, h, 4); ctx.fill();
      ctx.fillStyle = '#f4f1ea'; ctx.fillRect(x + 10, y + 5, w - 22, h - 10);
      ctx.strokeStyle = '#cfc9bb'; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) { const yy = y + 5 + (h - 10) * i / 4; ctx.beginPath(); ctx.moveTo(x + 10, yy); ctx.lineTo(x + w - 12, yy); ctx.stroke(); }
      ctx.fillStyle = p.color; ctx.fillRect(x, y, 14, h);
      ctx.fillStyle = p.color === RED ? BLACK : RED; ctx.fillRect(x + 3, y + h * 0.3, 7, h * 0.4);
    }

    function drawOpen(p) {
      // an open book seen from the front, its two halves flapping like wings
      const s = p.w / 2, h = p.w * 0.62;
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(p.life * 12 + p.phase));
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.scale(dir * flap, 1);
        ctx.fillStyle = p.color; ctx.fillRect(0, -h / 2 - 5, s + 6, h + 10); // cover
        ctx.fillStyle = '#f4f1ea'; ctx.fillRect(0, -h / 2, s, h);           // page
        ctx.strokeStyle = '#b9b2a2'; ctx.lineWidth = 2;
        for (let i = 1; i < 6; i++) { const yy = -h / 2 + h * i / 6; ctx.beginPath(); ctx.moveTo(8, yy); ctx.lineTo(s - 8, yy); ctx.stroke(); }
        ctx.restore();
      }
      ctx.fillStyle = BLACK; ctx.fillRect(-2, -h / 2 - 5, 4, h + 10); // spine
    }

    function drawPage(p) {
      ctx.scale(Math.cos(p.life * 9 + p.phase), 1); // fluttering
      ctx.fillStyle = '#fff'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.strokeStyle = BLACK; ctx.lineWidth = 2; ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.strokeStyle = '#bbb'; ctx.lineWidth = 1.5;
      for (let i = 1; i < 5; i++) { const yy = -p.h / 2 + p.h * i / 5; ctx.beginPath(); ctx.moveTo(-p.w / 2 + 6, yy); ctx.lineTo(p.w / 2 - 6, yy); ctx.stroke(); }
    }

    const kind = {
      count: 34, speed: [500, 1400], cycle: 4.2,
      make(p) {
        const r = Math.random();
        p.type = r < 0.45 ? 'closed' : r < 0.7 ? 'open' : 'page';
        p.color = pick(colors);
        p.phase = rand(0, 6);
        if (p.type === 'closed') { p.w = rand(150, 230); p.h = rand(30, 44); }
        else if (p.type === 'open') { p.w = rand(120, 180); p.vr *= 0.3; }
        else { p.w = rand(40, 60); p.h = p.w * 1.3; p.vx *= 0.6; p.vy *= 0.6; }
        return p;
      },
      move(p, dt) {
        if (p.type === 'page') {
          fly(p, dt, 0.25, 160, 2.6);
          p.x += Math.sin(p.life * 4 + p.phase) * 60 * dt; // drift
        } else {
          fly(p, dt, 0.55, 900, 2.8);
        }
      },
      draw(p) {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.type === 'open' ? Math.sin(p.rot) * 0.5 : p.rot);
        if (p.type === 'closed') drawClosed(p);
        else if (p.type === 'open') drawOpen(p);
        else drawPage(p);
      }
    };
    return explosion(kind);
  }

  /* ---------------- 3. Balls explosion (כדורים קופצים) ---------------- */
  function balls() {
    const styles = [
      { fill: RED, stroke: null }, { fill: BLACK, stroke: null },
      { fill: '#fff', stroke: BLACK }, { fill: RED, stroke: BLACK }, { fill: '#555', stroke: null }
    ];
    const FLOOR = H - 20;

    const kind = {
      count: 26, speed: [700, 1800], cycle: 4.6,
      make(p) {
        p.r = rand(14, 48);
        p.s = pick(styles);
        p.squash = 0; p.sqAng = 0;
        return p;
      },
      move(p, dt) {
        p.vy += 1600 * dt;
        p.vx *= Math.pow(0.7, dt);
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y + p.r > FLOOR) { p.y = FLOOR - p.r; p.vy = -Math.abs(p.vy) * 0.78; p.squash = Math.min(0.4, Math.abs(p.vy) / 2600); p.sqAng = 0; }
        if (p.y - p.r < 0) { p.y = p.r; p.vy = Math.abs(p.vy) * 0.78; p.squash = Math.min(0.4, Math.abs(p.vy) / 2600); p.sqAng = 0; }
        if (p.x - p.r < 0) { p.x = p.r; p.vx = Math.abs(p.vx) * 0.85; p.squash = Math.min(0.4, Math.abs(p.vx) / 2600); p.sqAng = Math.PI / 2; }
        if (p.x + p.r > W) { p.x = W - p.r; p.vx = -Math.abs(p.vx) * 0.85; p.squash = Math.min(0.4, Math.abs(p.vx) / 2600); p.sqAng = Math.PI / 2; }
        p.squash *= Math.pow(0.0005, dt);
        if (p.life > 3.7) p.alpha -= dt * 2;
      },
      draw(p) {
        // motion streak while flying fast
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 900) {
          ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = p.r * 1.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.stroke();
        }
        ctx.translate(p.x, p.y);
        ctx.rotate(p.sqAng);
        ctx.scale(1 - p.squash, 1 + p.squash * 0.6);
        ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.s.fill; ctx.fill();
        if (p.s.stroke) { ctx.lineWidth = 4; ctx.strokeStyle = p.s.stroke; ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(-p.r * 0.35, -p.r * 0.35, p.r * 0.25, 0, Math.PI * 2); ctx.fill();
      },
      under() { ctx.fillStyle = BLACK; ctx.fillRect(0, FLOOR, W, 4); }
    };
    return explosion(kind);
  }

  /* ---------------- 5. Nails explosion (מסמרים) ---------------- */
  function nails() {
    const stuck = []; // nails that hit the edges stay stuck there

    function drawNail(len) {
      // drawn pointing right (+x): tip at +len/2, head at -len/2
      ctx.fillStyle = '#7d7d7d';
      ctx.fillRect(-len / 2, -3, len - 10, 6);
      ctx.beginPath(); ctx.moveTo(len / 2 - 10, -3); ctx.lineTo(len / 2, 0); ctx.lineTo(len / 2 - 10, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3d3d3d';
      roundRect(ctx, -len / 2 - 4, -11, 7, 22, 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(-len / 2 + 4, -2, len - 18, 1.5);
    }

    const kind = {
      count: 60, speed: [900, 2300], cycle: 4.0,
      onBlast() { stuck.length = 0; },
      make(p) {
        p.len = rand(50, 95);
        p.spin = Math.random() < 0.35; // some tumble, most fly point-first
        p.vr = p.spin ? rand(-22, 22) : 0;
        return p;
      },
      move(p, dt) {
        if (p.stuck) { if (p.life > 3.3) p.alpha -= dt * 2; p.wobble *= Math.pow(0.01, dt); return; }
        const d = Math.pow(0.45, dt);
        p.vx *= d; p.vy = p.vy * d + 700 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot = p.spin ? p.rot + p.vr * dt : Math.atan2(p.vy, p.vx);
        const out = p.x < 6 || p.x > W - 6 || p.y < 6 || p.y > H - 6;
        if (out) {
          // stick into the edge, point first
          p.stuck = true; p.wobble = 0.25;
          p.x = Math.max(6, Math.min(W - 6, p.x)); p.y = Math.max(6, Math.min(H - 6, p.y));
          if (p.spin) p.rot = Math.atan2(p.vy, p.vx);
          p.x -= Math.cos(p.rot) * p.len * 0.3; p.y -= Math.sin(p.rot) * p.len * 0.3;
        }
        if (p.life > 3.3) p.alpha -= dt * 2;
      },
      draw(p) {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot + (p.stuck ? Math.sin(p.life * 60) * p.wobble : 0));
        if (!p.stuck && !p.spin) { // speed lines behind
          ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-p.len / 2 - 8, 0); ctx.lineTo(-p.len / 2 - 60, 0); ctx.stroke();
        }
        drawNail(p.len);
      }
    };
    return explosion(kind);
  }

  /* ---------------- 4. RPG flying across with a smoke trail ---------------- */
  function rpg() {
    let t = 0;
    const DUR = 2.4, CYCLE = 3.8;
    const P0 = [-160, H * 0.77], P1 = [W * 0.46, -H * 0.25], P2 = [W + 190, H * 0.43];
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
