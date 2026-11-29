// 3D backpack on the home screen. Each of its 5 pockets opens one question.
// Drag to turn the bag; click (or tap) a pocket to unzip it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

const RED = 0xf61000;
const OLIVE = 0x5b6450;
const OLIVE_DARK = 0x4a5241;
const BLACK = 0x111111;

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
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);
document.body.classList.add('has3d');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

/* ---------- lights ---------- */
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f80, 1.25));
const key = new THREE.DirectionalLight(0xffffff, 2.1);
key.position.set(3.5, 5, 6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -4; key.shadow.camera.right = 4;
key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
key.shadow.radius = 6;
scene.add(key);
const rim = new THREE.DirectionalLight(0xffe0d8, 0.8);
rim.position.set(-5, 2, -4);
scene.add(rim);

/* ---------- fabric texture (procedural canvas noise) ---------- */
function fabricTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const weave = ((x >> 1) + (y >> 1)) % 2 ? 18 : 0;
    const v = 200 + weave + Math.random() * 37;
    const i = (y * 256 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}
const bump = fabricTexture();

const fabric = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, bumpMap: bump, bumpScale: 0.012 });
const matBody = fabric(OLIVE);
const matPocket = fabric(OLIVE_DARK);
const matBlack = new THREE.MeshStandardMaterial({ color: BLACK, roughness: 0.7 });
const matRed = new THREE.MeshStandardMaterial({ color: RED, roughness: 0.5 });
const matInside = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 1 });
const matMetal = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.35, metalness: 0.8 });

const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };

/* ---------- the bag ---------- */
const bag = new THREE.Group();
scene.add(bag);

// main body
const body = mesh(new RoundedBoxGeometry(2.5, 3.3, 1.25, 6, 0.42), matBody);
bag.add(body);

// rounded top
const top = mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), matBody);
top.scale.set(1.2, 0.42, 0.58);
top.position.y = 1.5;
bag.add(top);

// carry handle
const handle = mesh(new THREE.TorusGeometry(0.32, 0.07, 12, 32, Math.PI), matBlack);
handle.position.set(0, 1.86, -0.15);
bag.add(handle);

// shoulder straps on the back
function strap(x) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x * 0.5, 1.55, -0.55),
    new THREE.Vector3(x * 0.75, 1.1, -0.95),
    new THREE.Vector3(x * 0.85, -0.2, -1.0),
    new THREE.Vector3(x * 0.95, -1.35, -0.75),
    new THREE.Vector3(x * 1.0, -1.6, -0.55)
  ]);
  const s = mesh(new THREE.TubeGeometry(curve, 40, 0.11, 10, false), matBlack);
  s.scale.z = 1;
  bag.add(s);
}
strap(-1); strap(1);

// red piping along the front edges, like the bag in the photo
const piping = mesh(new THREE.TorusGeometry(1.08, 0.035, 8, 48, Math.PI), matRed);
piping.position.set(0, 1.12, 0.6);
piping.scale.set(1.0, 0.55, 1);
bag.add(piping);

/* ---------- pockets ----------
   Each pocket is built facing +z, then turned to its side of the bag.
   Its front panel is hinged on the bottom edge and swings open. */
const pockets = [];

function pocket({ q, w, h, d, at, face, label }) {
  const root = new THREE.Group();
  root.position.copy(at);
  if (face === 'left') root.rotation.y = -Math.PI / 2;
  if (face === 'right') root.rotation.y = Math.PI / 2;
  if (face === 'top') root.rotation.x = -Math.PI / 2;
  bag.add(root);

  // pocket body
  const box = mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(0.14, d / 2.2)), matPocket);
  box.position.z = d / 2;
  root.add(box);

  // dark opening, revealed when the flap opens
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.84, h * 0.8), matInside);
  hole.position.z = d + 0.002;
  root.add(hole);

  // hinged front panel
  const hinge = new THREE.Group();
  hinge.position.set(0, -h / 2 + 0.04, d + 0.01);
  root.add(hinge);
  const panelMat = matPocket.clone();
  const panel = mesh(new RoundedBoxGeometry(w * 0.98, h * 0.98, 0.07, 3, 0.03), panelMat);
  panel.position.set(0, h / 2 - 0.04, 0.035);
  hinge.add(panel);

  // red zipper along the top of the panel
  const zip = mesh(new THREE.BoxGeometry(w * 0.86, 0.05, 0.03), matRed);
  zip.position.set(0, h - 0.17, 0.085);
  hinge.add(zip);
  // zipper pull
  const pull = new THREE.Group();
  pull.position.set(w * 0.3, h - 0.17, 0.1);
  hinge.add(pull);
  const tab = mesh(new RoundedBoxGeometry(0.1, 0.24, 0.03, 2, 0.012), matBlack);
  tab.position.y = -0.12;
  pull.add(tab);
  const ring = mesh(new THREE.TorusGeometry(0.035, 0.012, 6, 12), matMetal);
  pull.add(ring);

  // small black brand patch on the big front pocket
  if (label) {
    const patch = mesh(new RoundedBoxGeometry(0.62, 0.2, 0.02, 2, 0.02), matBlack);
    patch.position.set(0, h * 0.18, 0.08);
    hinge.add(patch);
  }

  const p = { q, root, hinge, panel, panelMat, pull, open: 0, target: 0, hover: 0, w };
  root.traverse(o => { o.userData.pocket = p; });
  pockets.push(p);
  return p;
}

// 1 big front pocket, 2 small upper front pocket, 3 left side, 4 right side, 5 top lid
pocket({ q: 'q1', w: 2.05, h: 1.45, d: 0.42, at: new THREE.Vector3(0, -0.8, 0.6), face: 'front', label: true });
pocket({ q: 'q2', w: 1.55, h: 0.78, d: 0.3, at: new THREE.Vector3(0, 0.55, 0.6), face: 'front' });
pocket({ q: 'q3', w: 0.95, h: 1.35, d: 0.3, at: new THREE.Vector3(-1.22, -0.75, 0.05), face: 'left' });
pocket({ q: 'q4', w: 0.95, h: 1.35, d: 0.3, at: new THREE.Vector3(1.22, -0.75, 0.05), face: 'right' });
pocket({ q: 'q5', w: 1.3, h: 0.72, d: 0.14, at: new THREE.Vector3(0, 1.8, 0.22), face: 'top' });
pockets[4].root.rotation.x = -Math.PI / 2 + 0.28; // lid follows the rounded top

// soft shadow on the floor
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.22 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.67;
floor.receiveShadow = true;
scene.add(floor);

/* ---------- camera fit ---------- */
const BAG_W = 3.4, BAG_H = 4.0;
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // leave room for the title on top and the hint at the bottom
  const fillH = BAG_H * 1.5, fillW = BAG_W * 1.04;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(fillH / 2 / t, fillW / 2 / (t * camera.aspect));
  camera.position.set(0, 0.75, dist);
  camera.lookAt(0, 0.38, 0);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

/* ---------- interaction ---------- */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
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
  setTimeout(() => { location.hash = p.q; }, 650);
}

/* ---------- loop ---------- */
const clock = new THREE.Clock();
let running = false;

function frame() {
  if (!running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // gentle idle sway; the user's drag takes over for a few seconds
  if (!dragging) { userTurn += spin; spin *= Math.pow(0.02, dt); }
  const idle = t - lastInput > 3 ? Math.sin(t * 0.6) * 0.38 : 0;
  const idleW = Math.min(1, Math.max(0, (t - lastInput - 3) / 2));
  bag.rotation.y += ((userTurn + idle * idleW) - bag.rotation.y) * Math.min(1, dt * 4);
  bag.position.y = Math.sin(t * 1.4) * 0.03;

  pockets.forEach(p => {
    const hv = p === hovered ? 1 : 0;
    p.hover += (hv - p.hover) * Math.min(1, dt * 10);
    p.open += (p.target - p.open) * Math.min(1, dt * 7);
    p.hinge.rotation.x = p.open * 1.15 + p.hover * 0.12;     // flap swings open
    p.pull.position.x = p.w * (0.3 - 0.6 * p.open);           // zipper runs across
    p.pull.rotation.z = Math.sin(t * 3) * 0.08 * (1 - p.open);
    p.panelMat.emissive.setHex(RED);
    p.panelMat.emissiveIntensity = p.hover * 0.22;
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
