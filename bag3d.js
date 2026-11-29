// 3D school backpack on the home screen, modelled on the olive backpack in the
// Figma design: a soft rounded body in matte olive nylon, a darker base, an upper
// front compartment with dark corner panels, a front pocket crossed by two webbing
// straps, mesh side pockets, orange zipper pulls, a top handle and padded straps.
// Five pockets, each opening one question. Drag to turn the bag; click a pocket.
import * as THREE from 'three';

const OLIVE = 0x5c6157;      // main nylon
const OLIVE_D = 0x4a4f46;    // base, side pockets
const PANEL = 0x3b3e40;      // dark grey corner panels
const WEB = 0x44493f;        // webbing straps
const ZIP = 0x2c2f2b;        // zipper tracks
const ORANGE = 0xff5b1f;     // zipper pulls
const RED = new THREE.Color(0xf61000); // the game's red, for hover

const host = document.getElementById('bag3d');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
} catch (e) {
  document.body.classList.add('no3d');
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);
document.body.classList.add('has3d');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

/* ---------- soft studio light ---------- */
scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b4a8, 1.7));
const key = new THREE.DirectionalLight(0xfff6ec, 1.9);
key.position.set(-2.5, 4, 6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -4; key.shadow.camera.right = 4;
key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
key.shadow.radius = 10;
key.shadow.bias = -0.0006;
scene.add(key);
const fill = new THREE.DirectionalLight(0xeef3ff, 0.8);
fill.position.set(4, 1.5, 3);
scene.add(fill);

/* ---------- textures (procedural) ---------- */
function weave() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const v = 210 + ((x + y) % 2 ? 14 : 0) + Math.random() * 20;
    const i = (y * 128 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  return t;
}
function meshNet() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#5a5a5a';
  for (let y = 0; y < 64; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < 64; x += 8) { g.beginPath(); g.arc(x + 2, y + 2, 2.2, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const bump = weave();
const net = meshNet();
const nylon = (extra = {}) => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.78, metalness: 0, bumpMap: bump, bumpScale: 0.004, ...extra });
const matWeb = new THREE.MeshStandardMaterial({ color: WEB, roughness: 0.85, bumpMap: bump, bumpScale: 0.006, side: THREE.DoubleSide });
const matStitch = new THREE.MeshStandardMaterial({ color: 0x353930, roughness: 0.9 });
const matBlack = new THREE.MeshStandardMaterial({ color: 0x1d1f1c, roughness: 0.55 });
const matOrange = new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.55 });
const matInside = new THREE.MeshStandardMaterial({ color: 0x111211, roughness: 1, side: THREE.DoubleSide });
const matPatch = new THREE.MeshStandardMaterial({ color: 0x2f3140, roughness: 0.6 });
const matWhite = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 });
const shadowy = m => { m.castShadow = true; m.receiveShadow = true; return m; };

/* ---------- body surface ----------
   A rounded box (super-ellipsoid) reached by projecting directions from the centre,
   a little narrower and slimmer at the top. */
const B = { w: 1.18, h: 1.72, d: 0.56, back: 0.42, n: 3.4 };
function surf(u) {
  const c = u.z > 0 ? B.d : B.back;
  const k = Math.pow(Math.pow(Math.abs(u.x / B.w), B.n) + Math.pow(Math.abs(u.y / B.h), B.n) + Math.pow(Math.abs(u.z / c), B.n), 1 / B.n);
  const p = u.clone().divideScalar(k);
  const ty = (p.y / B.h + 1) / 2;               // 0 bottom .. 1 top
  p.x *= 1.04 - 0.16 * ty * ty;                  // narrower top
  p.z *= 1 - 0.18 * Math.max(0, ty - 0.55);      // slimmer near the top
  return p;
}
function surfNormal(p) {
  const c = p.z > 0 ? B.d : B.back, n = B.n;
  return new THREE.Vector3(
    Math.sign(p.x) * Math.pow(Math.abs(p.x / B.w), n - 1) / B.w,
    Math.sign(p.y) * Math.pow(Math.abs(p.y / B.h), n - 1) / B.h,
    Math.sign(p.z) * Math.pow(Math.abs(p.z / c), n - 1) / c
  ).normalize();
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = { olive: new THREE.Color(OLIVE), base: new THREE.Color(OLIVE_D), panel: new THREE.Color(PANEL) };

function bodyGeometry() {
  const geo = new THREE.SphereGeometry(1, 160, 120);
  const pos = geo.attributes.position;
  const col = [];
  for (let i = 0; i < pos.count; i++) {
    const p = surf(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
    pos.setXYZ(i, p.x, p.y, p.z);
    const c = C.olive.clone().lerp(C.base, 1 - smooth(-1.42, -1.36, p.y));   // darker base
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/* ---------- the bag ---------- */
const bag = new THREE.Group();
scene.add(bag);
bag.add(shadowy(new THREE.Mesh(bodyGeometry(), nylon())));

// seam above the base
{
  const pts = [];
  for (let i = 0; i < 120; i++) {
    const a = i / 120 * Math.PI * 2;
    let u = new THREE.Vector3(Math.cos(a), -0.6, Math.sin(a)).normalize();
    let p = surf(u);
    for (let k = 0; k < 8; k++) { u = new THREE.Vector3(u.x, u.y * (-1.38 / p.y), u.z).normalize(); p = surf(u); }
    pts.push(p.addScaledVector(surfNormal(p), 0.01));
  }
  bag.add(shadowy(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.018, 6, true), matStitch)));
}

// top carry handle: flat webbing loop
{
  const loop = shadowy(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 10, 36, Math.PI), matBlack));
  loop.scale.set(1, 1.15, 2.4);
  loop.position.set(0, 1.6, -0.1);
  bag.add(loop);
}

// padded shoulder straps
function strap(x) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x * 0.38, 1.5, -0.38),
    new THREE.Vector3(x * 0.58, 1.2, -0.72),
    new THREE.Vector3(x * 0.72, 0.3, -0.84),
    new THREE.Vector3(x * 0.82, -0.8, -0.76),
    new THREE.Vector3(x * 0.95, -1.35, -0.42)
  ]);
  bag.add(shadowy(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.14, 12, false), new THREE.MeshStandardMaterial({ color: OLIVE_D, roughness: 0.8, bumpMap: bump, bumpScale: 0.004 }))));
}
strap(-1); strap(1);

/* ---------- pockets ----------
   A pocket is a rounded-rectangle patch of the body surface, seen from the front,
   the side or the top. It is raised by `level` steps, has a zipper along its edge
   (open at the hinge side) and opens by tipping about its hinge. */
const pockets = [];
const STEP = 0.07;

// The point of the body surface whose two "view" coordinates are (a1, a2):
// front: (x, y) with z > 0; side: (z, y) with x on side `sgn`; top: (x, z) with y > 0
function surfAt(view, a1, a2, sgn = 1) {
  let u = view === 'front' ? new THREE.Vector3(a1, a2, 0.6)
        : view === 'side' ? new THREE.Vector3(sgn * 0.9, a2, a1)
        : new THREE.Vector3(a1, 1.4, a2);
  u.normalize();
  let p = surf(u);
  for (let k = 0; k < 14; k++) {
    if (view === 'front') u = new THREE.Vector3(u.x * (a1 / (p.x || 1e-6)), u.y * (a2 / (p.y || 1e-6)), u.z);
    else if (view === 'side') u = new THREE.Vector3(u.x, u.y * (a2 / (p.y || 1e-6)), u.z * (a1 / (p.z || 1e-6)));
    else u = new THREE.Vector3(u.x * (a1 / (p.x || 1e-6)), u.y, u.z * (a2 / (p.z || 1e-6)));
    if (a1 === 0) { if (view === 'side') u.z = 0; else u.x = 0; }
    u.normalize();
    p = surf(u);
  }
  return p;
}

// squircle mapping of (r, ang) into the pocket's rectangle
const M = 4;
function squircle(r, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [r * Math.sign(c) * Math.pow(Math.abs(c), 2 / M), r * Math.sign(s) * Math.pow(Math.abs(s), 2 / M)];
}

function pocket({ q, view, sgn = 1, c1, c2, a, b, level, gap = 0.35, colorFn, extras }) {
  const EDGE = 0.07;
  const lift = r => STEP * (level - 1) + STEP * smooth(1, 1 - EDGE, r);
  const at = (r, ang, extra = 0) => {
    const [s1, s2] = squircle(r, ang);
    const p = surfAt(view, c1 + a * s1, c2 + b * s2, sgn);
    return p.addScaledVector(surfNormal(p), lift(r) + extra);
  };

  // patch geometry on a polar grid
  const R = 40, S = 200, verts = [], cols = [], uvs = [], faces = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i < S; i++) {
    const r = j / R, ang = i / S * Math.PI * 2;
    const p = at(r, ang);
    verts.push(p.x, p.y, p.z);
    const [s1, s2] = squircle(r, ang);
    uvs.push(s1 * a * 2, s2 * b * 2);
    const col = (colorFn || (() => C.olive))(p, r, ang, s1, s2);
    cols.push(col.r, col.g, col.b);
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
    const A = j * S + i, B2 = j * S + (i + 1) % S, Cc = (j + 1) * S + i, D = (j + 1) * S + (i + 1) % S;
    faces.push(A, Cc, B2, B2, Cc, D);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  if (view === 'side' && sgn < 0) { /* winding flips on the left side */ geo.index.array.reverse(); geo.computeVertexNormals(); }

  // hinge at the bottom middle (for the top pocket: the back middle)
  const HINGE = -Math.PI / 2;
  const hp = at(1, HINGE);
  const pivot = new THREE.Group();
  pivot.position.copy(hp);
  bag.add(pivot);
  const inner = new THREE.Group();
  inner.position.copy(hp).negate();
  pivot.add(inner);

  const mat = nylon({ emissive: RED, emissiveIntensity: 0, side: THREE.DoubleSide });
  const patch = shadowy(new THREE.Mesh(geo, mat));
  inner.add(patch);

  // dark inside, seen when it opens
  {
    const iv = [], fi = [];
    const R2 = 12;
    for (let j = 0; j <= R2; j++) for (let i = 0; i < S; i += 4) {
      const [s1, s2] = squircle(0.95 * j / R2, i / S * Math.PI * 2);
      const p = surfAt(view, c1 + a * s1, c2 + b * s2, sgn);
      p.addScaledVector(surfNormal(p), STEP * (level - 1) + 0.02);
      iv.push(p.x, p.y, p.z);
    }
    const S2 = S / 4;
    for (let j = 0; j < R2; j++) for (let i = 0; i < S2; i++) {
      const A = j * S2 + i, B2 = j * S2 + (i + 1) % S2, Cc = (j + 1) * S2 + i, D = (j + 1) * S2 + (i + 1) % S2;
      fi.push(A, Cc, B2, B2, Cc, D);
    }
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(iv, 3));
    g2.setIndex(fi);
    bag.add(new THREE.Mesh(g2, matInside));
  }

  // zipper along the edge, open around the hinge
  const pts = [];
  for (let i = 0; i <= 160; i++) {
    const ang = HINGE + gap + (2 * Math.PI - 2 * gap) * i / 160;
    pts.push(at(1 - EDGE * 0.5, ang, 0.012));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const zipMat = new THREE.MeshStandardMaterial({ color: ZIP, roughness: 0.6 });
  inner.add(shadowy(new THREE.Mesh(new THREE.TubeGeometry(curve, 240, 0.02, 6, false), zipMat)));
  const p0 = curve.getPointAt(0.1);
  const pull = zipPull(p0, surfNormal(p0));
  inner.add(pull);

  if (extras) extras(inner, patch);

  const pk = { q, hinge: pivot, mats: [mat], zipMat, pull, curve, open: 0, target: 0, hover: 0 };
  pk.tipAxis = at(1, HINGE + 0.03).sub(at(1, HINGE - 0.03)).normalize();
  pivot.traverse(o => { o.userData.pocket = pk; });
  pockets.push(pk);
  return pk;
}

function zipPull(pos, normal) {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.lookAt(pos.clone().add(normal));
  g.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.03), matBlack)));
  const tab = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.17, 0.015), matOrange));
  tab.position.set(0, -0.1, 0.02);
  tab.rotation.z = 0.12;
  g.add(tab);
  return g;
}

// put something on a patch by casting a ray straight at it from the front
function onPatch(patch, x, y) {
  const rc = new THREE.Raycaster(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
  const hit = rc.intersectObject(new THREE.Mesh(patch.geometry, patch.material))[0];
  return hit ? { p: hit.point, n: hit.face.normal.clone() } : null;
}

// webbing strap across a pocket, following its curve, with a buckle
function webbing(inner, patch, y, x0, x1) {
  const top = [], bot = [];
  const N = 48, half = 0.085;
  for (let i = 0; i <= N; i++) {
    const x = x0 + (x1 - x0) * i / N;
    const A = onPatch(patch, x, y + half), Bb = onPatch(patch, x, y - half);
    if (!A || !Bb) continue;
    top.push(A.p.addScaledVector(A.n, 0.016));
    bot.push(Bb.p.addScaledVector(Bb.n, 0.016));
  }
  if (top.length < 2) return null;
  const verts = [], idx = [];
  top.forEach((t, i) => verts.push(t.x, t.y, t.z, bot[i].x, bot[i].y, bot[i].z));
  for (let i = 0; i < top.length - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  inner.add(shadowy(new THREE.Mesh(geo, matWeb)));
  [0.15, 0.85].forEach(k => {
    const pts = top.map((t, i) => t.clone().lerp(bot[i], k).add(new THREE.Vector3(0, 0, 0.004)));
    inner.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.004, 4, false), matStitch));
  });
  const end = top.length - 1;
  const buckle = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.05), matBlack));
  buckle.position.copy(top[end].clone().lerp(bot[end], 0.5)).add(new THREE.Vector3(-0.07, 0, 0.02));
  inner.add(buckle);
  return { top, bot };
}

/* q2: upper front compartment, with dark grey corner panels */
pocket({
  q: 'q2', view: 'front', c1: 0, c2: 0.52, a: 0.96, b: 0.98, level: 1, gap: 0.62,
  colorFn: (p, r, ang, s1, s2) => C.olive.clone().lerp(C.panel, smooth(0, 0.04, Math.abs(s1) + 0.55 * s2 - 0.98) * smooth(0.15, 0.25, s2) * (1 - smooth(0.92, 0.95, r)))
});

/* q1: front pocket with two webbing straps and a small patch */
pocket({
  q: 'q1', view: 'front', c1: 0, c2: -0.66, a: 0.9, b: 0.72, level: 2, gap: 0.5,
  extras(inner, patch) {
    const s1 = webbing(inner, patch, -0.3, -1.0, 1.0);
    webbing(inner, patch, -1.08, -1.0, 1.0);
    if (s1) {
      const m = Math.floor(s1.top.length / 2);
      const tag = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.02), matPatch));
      tag.position.copy(s1.top[m].clone().lerp(s1.bot[m], 0.5)).add(new THREE.Vector3(0, 0, 0.02));
      inner.add(tag);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), matWhite);
      dot.position.copy(tag.position).add(new THREE.Vector3(-0.08, 0, 0.012));
      inner.add(dot);
    }
  }
});

/* q3: main compartment, the top of the bag, opening backwards */
pocket({ q: 'q3', view: 'top', c1: 0, c2: 0.04, a: 0.78, b: 0.36, level: 1, gap: 0.9 });

/* q4, q5: mesh side pockets */
[['q4', -1], ['q5', 1]].forEach(([id, side]) => pocket({
  q: id, view: 'side', sgn: side, c1: 0.0, c2: -0.76, a: 0.42, b: 0.6, level: 1, gap: 1.9,
  colorFn: () => C.base,
  extras(inner, patch) { patch.material.map = net; net.repeat.set(4, 4); patch.material.needsUpdate = true; }
}));

// soft shadow on the floor
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.18 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.74;
floor.receiveShadow = true;
scene.add(floor);

/* ---------- camera & layout ----------
   Wide screens: the bag stands on the right, as in the Figma frame, filling the
   height. Phones (portrait): centred between the title and the hint. */
const BAG_W = 2.9, BAG_H = 3.75, BAG_CY = 0.06;
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const portrait = w / h < 1.05;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const fillH = BAG_H / (portrait ? 0.66 : 0.92);
  const fillW = BAG_W / (portrait ? 0.9 : 0.62);
  const dist = Math.max(fillH / 2 / t, fillW / 2 / (t * camera.aspect));
  camera.position.set(0, BAG_CY + 0.45, dist);
  camera.lookAt(0, BAG_CY, 0);
  camera.clearViewOffset();
  if (!portrait) camera.setViewOffset(w, h, -(0.605 - 0.5) * w, 0.01 * h, w, h);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(host);

/* ---------- interaction ---------- */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const clock = new THREE.Clock();
const BASE_TURN = -0.22;
let hovered = null, dragging = false, downX = 0, downY = 0, lastX = 0, spin = 0, userTurn = 0, lastInput = -10, busy = false;

function pick(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(bag, true)[0];
  return hit && hit.object.userData.pocket ? hit.object.userData.pocket : null;
}

const el = renderer.domElement;
el.addEventListener('pointerdown', ev => {
  dragging = true; downX = lastX = ev.clientX; downY = ev.clientY;
  el.setPointerCapture(ev.pointerId);
});
el.addEventListener('pointermove', ev => {
  if (dragging) {
    const dx = ev.clientX - lastX; lastX = ev.clientX;
    userTurn += dx * 0.008; spin = dx * 0.008; lastInput = clock.elapsedTime;
  }
  if (ev.pointerType === 'mouse') {
    hovered = busy ? null : pick(ev);
    el.style.cursor = hovered ? 'pointer' : (dragging ? 'grabbing' : 'grab');
  }
});
el.addEventListener('pointerup', ev => {
  dragging = false;
  const moved = Math.hypot(ev.clientX - downX, ev.clientY - downY);
  if (moved < 8 && !busy) {
    const p = pick(ev);
    if (p) openPocket(p);
  }
});
el.addEventListener('pointercancel', () => { dragging = false; });
el.addEventListener('pointerleave', () => { if (!dragging) hovered = null; });

function openPocket(p) {
  busy = true; hovered = p;
  p.target = 1;
  setTimeout(() => { location.hash = p.q; }, 700);
}

/* ---------- loop ---------- */
let running = false;
const quat = new THREE.Quaternion();

function frame() {
  if (!running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (!dragging) { userTurn += spin; spin *= Math.pow(0.02, dt); }
  const idle = t - lastInput > 3 ? Math.sin(t * 0.5) * 0.28 : 0;
  const idleW = Math.min(1, Math.max(0, (t - lastInput - 3) / 2));
  const target = BASE_TURN + userTurn + idle * idleW;
  bag.rotation.y += (target - bag.rotation.y) * Math.min(1, dt * 4);
  bag.position.y = Math.sin(t * 1.3) * 0.02;

  pockets.forEach(p => {
    const hv = p === hovered ? 1 : 0;
    p.hover += (hv - p.hover) * Math.min(1, dt * 10);
    p.open += (p.target - p.open) * Math.min(1, dt * 6);
    quat.setFromAxisAngle(p.tipAxis, p.open * 0.6 + p.hover * 0.04);   // tip open about the hinge
    p.hinge.quaternion.copy(quat);
    p.pull.position.copy(p.curve.getPointAt(Math.min(0.95, 0.1 + 0.8 * p.open))); // unzip
    p.mats.forEach(m => { m.emissiveIntensity = p.hover * 0.05; });
    p.zipMat.color.setHex(ZIP).lerp(RED, p.hover);                    // zipper lights up red
  });

  renderer.render(scene, camera);
}

function start() {
  pockets.forEach(p => { p.open = 0; p.target = 0; p.hover = 0; });
  busy = false; hovered = null;
  resize();
  if (!running) { running = true; clock.getDelta(); frame(); }
}
function stop() { running = false; }

window.addEventListener('screenchange', e => (e.detail === 'start' ? start() : stop()));
if ((location.hash.replace('#', '') || 'start') === 'start') start();

// For testing: which pocket is under a screen point, and a sample point for each pocket
window.__pickAt = (x, y) => { const p = pick({ clientX: x, clientY: y }); return p ? p.q : null; };
window.__pocketCenters = () => {
  const r = renderer.domElement.getBoundingClientRect();
  const found = {};
  for (let y = r.top + 4; y < r.bottom; y += 16) for (let x = r.left + 4; x < r.right; x += 16) {
    const id = window.__pickAt(x, y);
    if (id) (found[id] = found[id] || []).push([x, y]);
  }
  return ['q1', 'q2', 'q3', 'q4', 'q5'].map(id => {
    const pts = found[id] || [];
    const m = pts[Math.floor(pts.length / 2)] || [0, 0];
    return { q: id, x: m[0], y: m[1], area: pts.length };
  });
};
