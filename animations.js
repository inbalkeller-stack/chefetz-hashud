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

  /* ---------------- 1. Paint explosion (ספריי צבע) ---------------- */
  function spray() {
    const layer = document.createElement('canvas');
    layer.width = W; layer.height = H;
    const L = layer.getContext('2d');
    const colors = [RED, RED, BLACK, '#b00c00'];

    function splat(x, y, r, color, ang) {
      L.fillStyle = color;
      L.globalAlpha = 0.92;
      L.beginPath();
      L.ellipse(x, y, r, r * rand(0.7, 1), ang, 0, Math.PI * 2);
      L.fill();
      const n = 7 + Math.floor(Math.random() * 6);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = r * rand(1, 2.4);
        L.beginPath(); L.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * rand(0.08, 0.3), 0, Math.PI * 2); L.fill();
      }
      // a couple of drips running down
      for (let i = 0; i < 2; i++) {
        const dx = rand(-r * 0.6, r * 0.6), len = rand(r * 0.8, r * 3);
        L.fillRect(x + dx - r * 0.08, y, r * 0.16, len);
        L.beginPath(); L.arc(x + dx, y + len, r * 0.13, 0, Math.PI * 2); L.fill();
      }
      L.globalAlpha = 1;
    }

    // the can itself bursts open and spins away
    let can = null;

    const kind = {
      count: 70, speed: [500, 1700], cycle: 4.4,
      onBlast() {
        // older paint fades so the screen doesn't fill up
        L.globalCompositeOperation = 'destination-out';
        L.fillStyle = 'rgba(0,0,0,0.55)';
        L.fillRect(0, 0, W, H);
        L.globalCompositeOperation = 'source-over';
        can = { x: CX, y: CY, vx: rand(-200, 200), vy: -900, rot: 0, vr: rand(-14, 14) };
      },
      make(p) {
        p.r = rand(7, 22);
        p.color = pick(colors);
        p.trail = [];
        p.stopAt = rand(0.25, 0.75);
        return p;
      },
      move(p, dt) {
        p.trail.push([p.x, p.y]);
        if (p.trail.length > 6) p.trail.shift();
        const d = Math.pow(0.05, dt);
        p.vx *= d; p.vy = p.vy * d + 500 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        const hitWall = p.x < 0 || p.x > W || p.y < 0 || p.y > H;
        if (p.life > p.stopAt || hitWall) {
          splat(Math.max(0, Math.min(W, p.x)), Math.max(0, Math.min(H, p.y)), p.r * rand(1.4, 2.4), p.color, Math.atan2(p.vy, p.vx));
          p.dead = true;
        }
      },
      draw(p) {
        // stretched drop + trail
        ctx.strokeStyle = p.color; ctx.lineCap = 'round';
        for (let i = 1; i < p.trail.length; i++) {
          ctx.lineWidth = p.r * (i / p.trail.length);
          ctx.beginPath(); ctx.moveTo(p.trail[i - 1][0], p.trail[i - 1][1]); ctx.lineTo(p.trail[i][0], p.trail[i][1]); ctx.stroke();
        }
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      },
      under() {
        ctx.drawImage(layer, 0, 0, W, H);
        if (can) {
          const dt = 1 / 60;
          can.vy += 1400 * dt; can.x += can.vx * dt; can.y += can.vy * dt; can.rot += can.vr * dt;
          if (can.y < H + 200) {
            ctx.save();
            ctx.translate(can.x, can.y); ctx.rotate(can.rot);
            roundRect(ctx, -23, -55, 46, 110, 8); ctx.fillStyle = BLACK; ctx.fill();
            ctx.fillStyle = RED; ctx.fillRect(-23, -18, 46, 34);
            ctx.fillStyle = '#fff'; ctx.font = 'italic bold 15px Arial'; ctx.textAlign = 'center'; ctx.fillText('SPRAY', 0, 4);
            // torn top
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
