// 3D backpack on the home screen, modelled on the reference bag:
// a soft egg-shaped body, light grey fabric with a dark bottom, layered front
// compartments with curved zippers (the front one in blue), a top loop and
// padded shoulder straps. Each compartment, and the side pocket, opens a question.
// Drag to turn the bag; click (or tap) a compartment to open it.
import * as THREE from 'three';

const GREY = 0xb8bbbd;       // light fabric
const DARK = 0x3b3f45;       // dark panels and bottom
const NAVY = 0x22273a;       // straps
const ZIP = 0x2b2e33;        // regular zippers
const BLUE = 0x3d5cff;       // accent zipper
const GLOW = 0xf61000;       // hover glow, the game's red
const RED_C = new THREE.Color(GLOW);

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
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);
document.body.classList.add('has3d');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

/* ---------- lights ---------- */
scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9fa6, 1.4));
const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(-3, 5, 6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -4; key.shadow.camera.right = 4;
key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
key.shadow.radius = 8;
key.shadow.bias = -0.0005;
scene.add(key);
const rim = new THREE.DirectionalLight(0xdfe6ff, 1.1);
rim.position.set(5, 3, -4);
scene.add(rim);

/* ---------- fabric texture (procedural canvas weave + noise) ---------- */
function fabricTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const weave = ((x >> 1) + (y >> 1)) % 2 ? 16 : 0;
    const v = 200 + weave + Math.random() * 39;
    const i = (y * 256 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}
const bump = fabricTexture();
const fabric = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, metalness: 0, bumpMap: bump, bumpScale: 0.015, ...extra });
const matStrap = fabric(NAVY);
const matDark = fabric(DARK);
const matZip = new THREE.MeshStandardMaterial({ color: ZIP, roughness: 0.6 });
const matBlue = new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.35, emissive: BLUE, emissiveIntensity: 0.15 });
const matInside = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 1, side: THREE.DoubleSide });
const matMetal = new THREE.MeshStandardMaterial({ color: 0xa8a8a8, roughness: 0.3, metalness: 0.85 });

const shadowy = m => { m.castShadow = true; m.receiveShadow = true; return m; };

/* ---------- egg-shaped shells ----------
   A sphere stretched into a soft egg: rounder at the bottom, flatter at the back,
   with a flat base. The same function places zippers on the surface. */
function eggPoint(p, s) {
  let { x, y, z } = p;
  const by = Math.max(0, -y);                  // 0..1 towards the bottom
  x *= s.w * (1 + 0.12 * by);                  // wider at the bottom
  z *= z > 0 ? s.d : s.d * s.back;             // flatter back
  y *= s.h;
  if (y < -s.h * 0.86) y = -s.h * 0.86 + (y + s.h * 0.86) * 0.25; // flat base
  return new THREE.Vector3(x, y, z);
}

function eggGeometry(s, darkBelow = -0.5, darkTop = null) {
  const geo = new THREE.SphereGeometry(1, 72, 54);
  const pos = geo.attributes.position;
  const colors = [];
  const light = new THREE.Color(GREY), dark = new THREE.Color(DARK);
  for (let i = 0; i < pos.count; i++) {
    const u = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
    const v = eggPoint(u, s);
    pos.setXYZ(i, v.x, v.y, v.z);
    // two-tone fabric: dark bottom (and optionally a dark top panel at the front)
    const k = 1 - Math.min(1, Math.max(0, (u.y - darkBelow + 0.05) / 0.1));
    const c = light.clone().lerp(dark, k);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// A zipper running round the front rim of a shell, like an upside-down U
function zipperCurve(s, offset, theta, from = -62, to = 242) {
  const pts = [];
  const st = Math.sin(THREE.MathUtils.degToRad(theta)), ct = Math.cos(THREE.MathUtils.degToRad(theta));
  for (let i = 0; i <= 70; i++) {
    const a = THREE.MathUtils.degToRad(from + (to - from) * i / 70);
    const u = new THREE.Vector3(Math.cos(a) * st, Math.sin(a) * st, ct);
    pts.push(eggPoint(u, s).multiplyScalar(1.012).add(offset));
  }
  return new THREE.CatmullRomCurve3(pts);
}

/* ---------- the bag ---------- */
const bag = new THREE.Group();
bag.rotation.y = -0.45;
scene.add(bag);

// main body
const BODY = { w: 1.2, h: 1.72, d: 0.62, back: 0.75 };
const body = shadowy(new THREE.Mesh(eggGeometry(BODY, -0.62), fabric(0xffffff, { vertexColors: true })));
bag.add(body);

// back panel (dark, padded)
const backPanel = shadowy(new THREE.Mesh(eggGeometry({ w: 1.05, h: 1.55, d: 0.2, back: 1 }, 2), matDark));
backPanel.position.set(0, 0.02, -0.45);
bag.add(backPanel);

// top carry loop
{
  const loop = shadowy(new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.075, 12, 36, Math.PI), fabric(0xa9acaf)));
  loop.scale.set(1, 1.1, 2.2);
  loop.position.set(0, 1.6, -0.08);
  loop.rotation.y = 0.0;
  bag.add(loop);
}

// padded shoulder straps
function strap(x) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x * 0.42, 1.32, -0.42),
    new THREE.Vector3(x * 0.62, 1.05, -0.95),
    new THREE.Vector3(x * 0.72, 0.1, -1.08),
    new THREE.Vector3(x * 0.8, -0.95, -0.92),
    new THREE.Vector3(x * 0.92, -1.3, -0.5)
  ]);
  const m = shadowy(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.13, 12, false), matStrap));
  m.scale.x = 1;
  bag.add(m);
}
strap(-1); strap(1);

// main compartment zipper on the body itself
bag.add(shadowy(new THREE.Mesh(new THREE.TubeGeometry(zipperCurve(BODY, new THREE.Vector3(), 74, -70, 250), 140, 0.028, 6, false), matZip)));

/* ---------- compartments: stepped layers on the front of the body ----------
   Each compartment is a patch of the body's own surface, raised a little above
   the one behind it. Patches are round caps tilted downwards, so that, like on
   the reference bag, every zipper runs from the bottom on one side, over the top,
   and down to the bottom on the other side. */
const pockets = [];
const STEP = 0.07; // thickness of one compartment layer

function addPull(group, pos, mat) {
  const pull = new THREE.Group();
  const tab = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.025), mat));
  tab.position.y = -0.1;
  pull.add(tab);
  pull.add(shadowy(new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.01, 6, 12), matMetal)));
  pull.position.copy(pos);
  group.add(pull);
  return pull;
}

// outward direction of the body surface at a point (ellipsoid gradient)
function bodyNormal(v) {
  return new THREE.Vector3(v.x / (BODY.w * BODY.w), v.y / (BODY.h * BODY.h), v.z / (BODY.d * BODY.d)).normalize();
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// A round patch of the body surface around `axis`, out to the angle `theta`,
// built on a polar grid so its edge is a clean curve. `raise(polar)` lifts it.
function capPatch(level, axis, theta, colorFn, raise) {
  const R = 48, S = 192;
  const e1 = new THREE.Vector3(1, 0, 0);
  const e2 = new THREE.Vector3().crossVectors(axis, e1).normalize();
  const verts = [], colors = [], faces = [];
  for (let j = 0; j <= R; j++) {
    const pol = theta * j / R;
    for (let i = 0; i < S; i++) {
      const ang = i / S * Math.PI * 2;
      const u = axis.clone().multiplyScalar(Math.cos(pol))
        .addScaledVector(e1, Math.cos(ang) * Math.sin(pol))
        .addScaledVector(e2, Math.sin(ang) * Math.sin(pol));
      const v = eggPoint(u, BODY);
      v.addScaledVector(bodyNormal(v), STEP * (level - 1) + STEP * raise(pol));
      verts.push(v.x, v.y, v.z);
      const c = colorFn(u);
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
    const a = j * S + i, b = j * S + (i + 1) % S, c = (j + 1) * S + i, d = (j + 1) * S + (i + 1) % S;
    faces.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

function compartment({ q, level, theta, tilt, darkTop = null, accent = false }) {
  const axis = new THREE.Vector3(0, -Math.tan(THREE.MathUtils.degToRad(tilt)), 1).normalize();
  const T = THREE.MathUtils.degToRad(theta);
  const edge = THREE.MathUtils.degToRad(3.5); // rounded step at the edge
  const light = new THREE.Color(GREY), dark = new THREE.Color(DARK);
  // two-tone fabric with soft edges: dark bottom, and a dark upper panel on the front pockets
  const colorFn = u => {
    let k = 1 - smooth(-0.7, -0.6, u.y);
    if (darkTop !== null) k = Math.max(k, smooth(darkTop - 0.03, darkTop + 0.03, u.y));
    return light.clone().lerp(dark, k);
  };
  const raise = pol => smooth(T, T - edge, pol);

  // the bottom of the cap = hinge line; the compartment tips forward around it
  const e1 = new THREE.Vector3(1, 0, 0);
  const e2 = new THREE.Vector3().crossVectors(axis, e1).normalize(); // points up the cap
  const sinT = Math.sin(THREE.MathUtils.degToRad(theta));
  const capPoint = (ang, shrink = 1) => {
    const st = sinT * shrink, ct = Math.sqrt(1 - st * st);
    return axis.clone().multiplyScalar(ct).addScaledVector(e1, Math.cos(ang) * st).addScaledVector(e2, Math.sin(ang) * st).normalize();
  };
  const hingeU = capPoint(-Math.PI / 2);
  const hingeAt = eggPoint(hingeU, BODY);

  const pivot = new THREE.Group();
  pivot.position.copy(hingeAt);
  bag.add(pivot);
  const inner = new THREE.Group();
  inner.position.copy(hingeAt).negate();
  pivot.add(inner);

  const mat = fabric(0xffffff, { vertexColors: true, emissive: GLOW, emissiveIntensity: 0 });
  inner.add(shadowy(new THREE.Mesh(capPatch(level, axis, T, colorFn, raise), mat)));

  // dark inside, revealed when the layer tips open
  const insideGeo = capPatch(level - 1, axis, T * 0.97, () => new THREE.Color(0x0b0b0d), () => 0.06);
  bag.add(new THREE.Mesh(insideGeo, matInside));

  // zipper along the edge of the raised layer: an upside-down U
  const pts = [];
  const zipPol = T - edge * 0.55;
  const shrink = Math.sin(zipPol) / sinT;
  for (let i = 0; i <= 120; i++) {
    const ang = -Math.PI / 2 + 0.3 + (2 * Math.PI - 0.6) * i / 120;
    const u = capPoint(ang, shrink);
    const v = eggPoint(u, BODY);
    v.addScaledVector(bodyNormal(v), STEP * (level - 1) + STEP * raise(zipPol) + 0.014);
    pts.push(v);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const zipMat = (accent ? matBlue : matZip).clone();
  inner.add(shadowy(new THREE.Mesh(new THREE.TubeGeometry(curve, 180, accent ? 0.032 : 0.024, 8, false), zipMat)));
  const pull = addPull(inner, curve.getPointAt(0.06), zipMat);

  const p = { q, hinge: pivot, axis: 'x', mats: [mat], zipMat, zipColor: zipMat.color.clone(), pull, curve, open: 0, target: 0, hover: 0 };
  pivot.traverse(o => { o.userData.pocket = p; });
  pockets.push(p);
}

// q4 = big compartment behind, q1 = front pocket with the blue zipper
compartment({ q: 'q4', level: 1, theta: 66, tilt: 14 });
compartment({ q: 'q3', level: 2, theta: 57, tilt: 20 });
compartment({ q: 'q2', level: 3, theta: 48, tilt: 26, darkTop: 0.13 });
compartment({ q: 'q1', level: 4, theta: 38, tilt: 32, darkTop: -0.06, accent: true });

// side pocket (right side) with a blue tab
{
  const s = { w: 0.42, h: 0.56, d: 0.2, back: 0.3 };
  const pivot = new THREE.Group();
  pivot.position.set(1.02, -1.42, 0.05);
  bag.add(pivot);
  const inner = new THREE.Group();
  inner.position.set(0.02, 0.5, 0);
  inner.rotation.y = Math.PI / 2;
  pivot.add(inner);
  const mat = fabric(0xffffff, { vertexColors: true, emissive: GLOW, emissiveIntensity: 0 });
  inner.add(shadowy(new THREE.Mesh(eggGeometry(s, -0.2), mat)));
  const curve = zipperCurve(s, new THREE.Vector3(), 60, 20, 160);
  inner.add(shadowy(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.022, 6, false), matZip)));
  const tab = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.03), matBlue));
  tab.position.set(0.18, 0.05, s.d + 0.01);
  inner.add(tab);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 30), matInside);
  hole.scale.set(0.3, 0.42, 1);
  hole.rotation.y = Math.PI / 2;
  hole.position.set(1.03, -0.9, 0.05);
  bag.add(hole);
  const p = { q: 'q5', hinge: pivot, axis: 'z', mats: [mat], pull: tab, curve: null, open: 0, target: 0, hover: 0 };
  pivot.traverse(o => { o.userData.pocket = p; });
  pockets.push(p);
}

// soft shadow on the floor
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.22 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.5;
floor.receiveShadow = true;
scene.add(floor);

/* ---------- camera fit ---------- */
const BAG_W = 3.0, BAG_H = 3.3;
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // leave room for the title on top and the hint at the bottom
  const fillH = BAG_H * 1.5, fillW = BAG_W * 1.08;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(fillH / 2 / t, fillW / 2 / (t * camera.aspect));
  camera.position.set(0, 0.9, dist);
  camera.lookAt(0, 0.18, 0);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(host);

/* ---------- interaction ---------- */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const clock = new THREE.Clock();
const BASE_TURN = -0.45;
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

function frame() {
  if (!running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // gentle idle sway; the user's drag takes over for a few seconds
  if (!dragging) { userTurn += spin; spin *= Math.pow(0.02, dt); }
  const idle = t - lastInput > 3 ? Math.sin(t * 0.55) * 0.35 : 0;
  const idleW = Math.min(1, Math.max(0, (t - lastInput - 3) / 2));
  const target = BASE_TURN + userTurn + idle * idleW;
  bag.rotation.y += (target - bag.rotation.y) * Math.min(1, dt * 4);
  bag.position.y = Math.sin(t * 1.4) * 0.025;

  pockets.forEach(p => {
    const hv = p === hovered ? 1 : 0;
    p.hover += (hv - p.hover) * Math.min(1, dt * 10);
    p.open += (p.target - p.open) * Math.min(1, dt * 6);
    const a = p.open * 0.55 + p.hover * 0.05;
    if (p.axis === 'x') p.hinge.rotation.x = a;           // compartment tips forward
    else p.hinge.rotation.z = -a * 1.1;                     // side pocket tips outward
    if (p.curve) p.pull.position.copy(p.curve.getPointAt(Math.min(0.97, 0.08 + 0.85 * p.open))); // unzip
    p.mats.forEach(m => { m.emissiveIntensity = p.hover * 0.06; });
    if (p.zipMat) p.zipMat.color.copy(p.zipColor).lerp(RED_C, p.hover);   // zipper lights up red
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
    const q = window.__pickAt(x, y);
    if (q) (found[q] = found[q] || []).push([x, y]);
  }
  return pockets.map(p => {
    const pts = found[p.q] || [];
    const m = pts[Math.floor(pts.length / 2)] || [0, 0];
    return { q: p.q, x: m[0], y: m[1], area: pts.length };
  });
};
