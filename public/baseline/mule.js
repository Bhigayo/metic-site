// The Baseline 001 scroll scene. Each entry in STOPS matches one <section> in index.html.
import * as T from 'three';
import { GLTFLoader } from './lib/GLTFLoader.js';
import { MeshoptDecoder } from './lib/meshopt_decoder.module.js';
import { RoomEnvironment } from './lib/RoomEnvironment.js';

const $ = (i) => document.getElementById(i);
const sections = [...document.querySelectorAll('section')];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// from: where the camera looks from. dist: how far. aim: what it looks at (metres).
// phone: how much further back to stand on a narrow screen. apart: 0 together, .3 footbed out, 1 layers split. roll/turn: the shoe itself. pair: 1 shows the right shoe too.
const STOPS = [
  { from: [-0.62, 0.36, 0.9], dist: 1.06, aim: [0, 0.04, -0.03], apart: 0, roll: 0, turn: 0, pair: 1 },
  { from: [0.1, 0.1, 1], dist: 0.76, phone: 1.3, aim: [0.0, 0.055, 0.02], apart: 0, roll: 0, turn: 0, pair: 0 },
  { from: [1, 0.2, 0.2], dist: 0.56, phone: 1.12, aim: [0.1, 0.05, 0.004], apart: 0, roll: 0, turn: 0, pair: 0 },
  { from: [0.0, 0.16, 1], dist: 0.92, phone: 1.1, aim: [0, 0.1, 0], apart: 0, roll: -1.42, turn: 0.12, pair: 0 },
  { from: [-0.5, 0.5, 0.95], dist: 1.2, phone: 1.32, aim: [0.1, 0.07, 0], apart: 0.27, roll: 0, turn: 0, pair: 0 },
  { from: [-0.55, 0.3, 0.95], dist: 1.22, phone: 1.2, aim: [0.02, 0.125, 0], apart: 1, roll: 0, turn: 0, pair: 0 },
  { from: [-0.7, 0.42, 0.85], dist: 1.06, aim: [0, 0.04, -0.03], apart: 0, roll: 0, turn: 0, pair: 1 },
  { from: [-1, 0.3, 0.35], dist: 1.1, aim: [0, 0.045, -0.03], apart: 0, roll: 0, turn: 0, pair: 1 },
];
const COLOURS = [
  ['Deep burgundy', '#521424', 'Our first prototype colour.', '#4d232b'],
  ['Chocolate brown', '#4a2a1c', 'Planned for later.', '#46291f'],
  ['Black', '#1d1c1e', 'Planned for later.', '#3f3437'],
];
const LAYERS = { shell: ['One-piece shell', 0], footbed_core: ['Support core', 0.105], footbed_foam: ['Cushioning foam', 0.15], footbed_top: ['Soft top layer', 0.195] };

const tags = {};
for (const k in LAYERS) {
  tags[k] = Object.assign(document.createElement('div'), { className: 'tag', textContent: LAYERS[k][0] });
  $('tags').append(tags[k]);
}
$('cols').innerHTML = COLOURS.map(([n, c], i) => `<button id="col${i}" style="--c:${c}">${n}</button>`).join('');

let dirty = true; // draw only when something has changed, to save battery
const paint = [new T.Color(COLOURS[0][1]), new T.Color(COLOURS[0][1])]; // [now, wanted]
function choose(i) {
  paint[1].set(COLOURS[i][1]);
  $('colnote').textContent = COLOURS[i][2];
  document.documentElement.style.setProperty('--glow', COLOURS[i][3]);
  [...$('cols').children].forEach((b, j) => b.setAttribute('aria-pressed', i === j));
  dirty = true;
}
[...$('cols').children].forEach((b, i) => (b.onclick = () => choose(i)));
choose(0);

/** Scroll position in stops: 2 means section 2 is settled, 2.5 is halfway to the next. */
function progress() {
  const y = scrollY + innerHeight / 2;
  for (let i = 0; i < sections.length; i++) {
    const top = sections[i].offsetTop, h = sections[i].offsetHeight;
    if (y < top + h || i === sections.length - 1) {
      const u = (y - top) / h; // each section holds still in the middle and moves near its edges
      return Math.max(0, Math.min(sections.length - 1, u < 0.3 ? i - 0.5 + u / 0.6 : u > 0.7 ? i + (u - 0.7) / 0.6 : i));
    }
  }
}

// Each section's words fade out before they reach the header
const words = () => { const p = progress(); sections.forEach((el, i) => el.classList.toggle('on', Math.abs(p - i) < 0.3)); };
addEventListener('scroll', words, { passive: true });
addEventListener('resize', words);
words();

/** A small repeating leather grain, made once and stored as slopes. */
function grainMap() {
  const N = 256, C = 22, pts = [], h = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < C * C; i++) pts.push([rnd(), rnd()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * C, v = (y / N) * C, cx = Math.floor(u), cy = Math.floor(v);
    let a = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const p = pts[((cy + j + C) % C) * C + ((cx + i + C) % C)];
      a = Math.min(a, (cx + i + p[0] - u) ** 2 + (cy + j + p[1] - v) ** 2);
    }
    h[y * N + x] = Math.sqrt(a);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (i, j) => h[((j + N) % N) * N + ((i + N) % N)], k = (y * N + x) * 4;
    out[k] = 128 + 500 * (at(x + 1, y) - at(x - 1, y)); out[k + 1] = 128 + 500 * (at(x, y + 1) - at(x, y - 1)); out[k + 3] = 255;
  }
  const t = new T.DataTexture(out, N, N);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** Presses the grain into a material from three directions, so the model needs no texture layout. */
function grained(m, map, size, depth, node) {
  m.onBeforeCompile = (s) => {
    s.uniforms.gMap = { value: map };
    s.uniforms.gFit = { value: node.matrixWorld.clone() }; // the file stores squeezed coordinates; this restores real size
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 gFit;varying vec3 gP;varying vec3 gN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ngP=(gFit*vec4(position,1.)).xyz;gN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D gMap;uniform mat4 modelViewMatrix;varying vec3 gP;varying vec3 gN;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {vec3 q=gP*${size.toFixed(1)},w=pow(abs(normalize(gN)),vec3(4.));w/=w.x+w.y+w.z;
      vec2 a=texture2D(gMap,q.zy).xy-.5,b=texture2D(gMap,q.xz).xy-.5,c=texture2D(gMap,q.xy).xy-.5;
      vec3 g=w.x*vec3(0.,a.y,a.x)+w.y*vec3(b.x,0.,b.y)+w.z*vec3(c.x,c.y,0.);
      normal=normalize(normal-normalize(mat3(modelViewMatrix)[0])*g.x*${depth.toFixed(2)}-normalize(mat3(modelViewMatrix)[1])*g.y*${depth.toFixed(2)}-normalize(mat3(modelViewMatrix)[2])*g.z*${depth.toFixed(2)});}`);
  };
  m.customProgramCacheKey = () => `${size}-${depth}`;
  return m;
}

const ease = (u) => ((u = Math.min(1, Math.max(0, u))), u * u * (3 - 2 * u));

function start() {
  const small = innerWidth < 760;
  const r = new T.WebGLRenderer({ canvas: $('c'), antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.toneMapping = T.ACESFilmicToneMapping;
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.05, 10);
  scene.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
  const light = (c, i, x, y, z) => { const l = new T.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); return l; };
  const key = light('#fff1e6', 1.75, -0.5, 0.9, 0.6), rim = light('#ffb9a8', 1.2, 0.6, 0.5, -0.7), heel = light('#fff1e6', 0, 0.9, 0.7, 0.75);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(key.shadow, { radius: 6, bias: -0.0004, normalBias: 0.0008 });
  Object.assign(key.shadow.camera, { left: -0.4, right: 0.4, top: 0.4, bottom: -0.4, near: 0.1, far: 2.5 });
  const floor = new T.Mesh(new T.PlaneGeometry(4, 4), new T.ShadowMaterial({ opacity: 0.4 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const L = new T.Group(), R = new T.Group(), parts = {}, coloured = [];
  scene.add(L, R);

  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load('baseline001.glb', (file) => {
    const map = grainMap(), looks = { shell: [52, 0.34, 0.5], footbed_top: [40, 0.5, 0.68], footbed_foam: [45, 0.5, 0.9], footbed_core: [34, 0.6, 0.75] };
    file.scene.updateMatrixWorld(true);
    const nodes = [];
    file.scene.traverse((m) => m.isMesh && nodes.push(m));
    for (const m of nodes) {
      const side = m.name[0], part = m.name.slice(2), [size, depth, rough] = looks[part];
      m.material = grained(new T.MeshPhysicalMaterial({ color: part === 'footbed_foam' ? '#b98558' : '#1b1a1b', roughness: rough, clearcoat: part === 'shell' ? 0.12 : 0, clearcoatRoughness: 0.6, vertexColors: !!m.geometry.attributes.color }), map, size, depth, m);
      m.castShadow = m.receiveShadow = true;
      if (part === 'shell' || part === 'footbed_top') coloured.push([m.material, part === 'shell' ? 1 : 1.12]);
      const g = new T.Group(); // move this, not the mesh, whose own transform restores its real size
      g.add(m);
      (side === 'L' ? L : R).add(g);
      if (side === 'L') parts[part] = g;
    }
    addEventListener('resize', () => (dirty = true));
    addEventListener('scroll', () => (dirty = true), { passive: true });
    now = progress();
    frame();
    document.body.classList.add('ready');
  }, (e) => { $('load').style.width = `${Math.min(100, (e.loaded / 1281192) * 100)}%`; }, sorry);

  let now = 0, lit = calm ? 1 : 0;
  const v = new T.Vector3(), from = new T.Vector3(), aim = new T.Vector3(), a3 = new T.Vector3();

  function frame() {
    requestAnimationFrame(frame);
    const want = progress(), fading = Math.abs(paint[0].r - paint[1].r) + Math.abs(paint[0].g - paint[1].g) + Math.abs(paint[0].b - paint[1].b) > 0.002;
    if (!dirty && Math.abs(want - now) < 0.0004 && lit >= 1 && !fading) return;
    dirty = false;
    now = calm ? Math.round(want) : now + (want - now) * 0.1;
    lit = Math.min(1, lit + 0.012);
    paint[0].lerp(paint[1], calm ? 1 : 0.1);
    coloured.forEach(([m, k]) => m.color.copy(paint[0]).multiplyScalar(k));

    const w = innerWidth, h = $('c').clientHeight, d = Math.min(devicePixelRatio, w < 760 ? 1.75 : 2), tall = w < 760 || w < h;
    if (r.domElement.width !== Math.floor(w * d) || r.domElement.height !== Math.floor(h * d)) { r.setPixelRatio(d); r.setSize(w, h, false); }
    const i = Math.min(STOPS.length - 2, Math.floor(now)), u = ease(now - i), A = STOPS[i], B = STOPS[i + 1], mix = (k) => A[k] + (B[k] - A[k]) * u;

    from.fromArray(A.from).normalize().lerp(a3.fromArray(B.from).normalize(), u).normalize();
    aim.fromArray(A.aim).lerp(a3.fromArray(B.aim), u);
    cam.aspect = w / h;
    // words sit left on wide screens and below on phones, so the shoe moves the other way
    const near = tall ? Math.max(1, 1.12 / Math.pow(cam.aspect, 0.8) / 1.35) : Math.max(1, 1.5 / cam.aspect);
    cam.setViewOffset(w, h, tall ? w * 0.13 * ease((mix('apart') - 0.6) / 0.4) : -w * 0.17, tall ? h * 0.17 : 0, w, h);
    cam.position.copy(aim).addScaledVector(from, mix('dist') * near * (tall ? (A.phone || 1) + ((B.phone || 1) - (A.phone || 1)) * u : 1));
    cam.lookAt(aim);

    // The footbed tips up at the heel, slides out of the back, comes over the top, then its layers part
    const t = mix('apart'), out = ease(t / 0.38), over = ease((t - 0.32) / 0.4), part = ease((t - 0.6) / 0.4), tip = ease(t / 0.16) * (1 - ease((t - 0.4) / 0.3));
    for (const k in LAYERS) if (k !== 'shell') {
      parts[k].rotation.z = tip * 0.3;
      parts[k].position.set(out * 0.3 * (1 - over), tip * 0.045 + over * 0.105 + Math.sin(Math.PI * over) * 0.06 + (LAYERS[k][1] - 0.105) * part, 0);
    }
    const roll = mix('roll'), pair = mix('pair');
    L.rotation.set(roll, mix('turn'), 0);
    L.position.set(0, Math.min(1, Math.abs(roll)) * 0.09, pair * 0.035);
    R.visible = pair > 0.01;
    R.position.set(0.035 + (1 - pair) * -0.9, 0, -0.115);
    R.rotation.y = -0.1 * pair;

    const back = Math.max(0, 1 - Math.abs(now - 2)), glow = ease(lit);
    key.intensity = 1.75 * glow; rim.intensity = 1.2 * Math.min(1, glow * 1.6); heel.intensity = back * 1.3;
    scene.environmentIntensity = 0.32 * glow;
    r.toneMappingExposure = 1.05;
    r.render(scene, cam);

    const show = t > 0.95;
    for (const k in tags) {
      tags[k].style.opacity = show ? 1 : 0;
      if (!show) continue;
      v.set(k === 'shell' ? 0.157 : 0.146, k === 'shell' ? 0.05 : k === 'footbed_top' ? 0.045 : 0.035, 0).add(parts[k].position).add(L.position).project(cam);
      tags[k].style.transform = `translate(${Math.min(((v.x + 1) / 2) * w + 8, w - tags[k].offsetWidth - 10)}px,${((1 - v.y) / 2) * h - 13}px)`;
    }
  }
}

function sorry(e) {
  console.error(e);
  document.body.append(Object.assign(document.createElement('p'), { id: 'sorry', textContent: "The 3D shoe couldn't load on this device." }));
  $('load').remove();
}
try { start(); } catch (e) { sorry(e); }
