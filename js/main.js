// Game loop: input, the mouse, dangers, interaction, HUD and saving.
import { THREE, World, Builder, clamp, lerp, damp, angDiff, halo, glowTex } from './core.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAPS } from './maps.js';
import { need, fetchNext, onlyFor, surfacesOf } from './assets.js';
import { usePacker, nowShowing, packing } from './pack.js';
import { carEnv } from './car.js';
import { Picture, TIERS, motes, wear } from './look.js';
import { makeSurfaces, setDetail, tickSurface, depthFirst } from './surface.js';
import { Visible, StillShadows } from './visible.js';
import { rodent, mouseView } from './critters.js';
import { ITEMS, itemMesh } from './items.js';
import { TRIBES, STAGES, SIDE, talk, rank } from './story.js';
import * as friday from './friday.js';
import { Shade, seen, covered } from './shade.js';
import { Giant } from './giant.js';
import { startAudio, stockSounds, sfx, say, setMood, tickMusic, setMuted, suspend } from './audio.js';
import { soundscape, paw } from './soundscape.js';
import { tickFear, heardStep, tickUpstairs, resetUpstairs } from './dread.js';

// The keys keep the game's first name, Small Hours, so saves made before the rename still load.
const $ = id => document.getElementById(id), KEY = 'small-hours-save-1', PREF = 'small-hours-prefs';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }, del(k) { try { localStorage.removeItem(k); } catch { } } };
const fresh = () => ({ v: 1, map: 'burrow', stage: 0, flags: {}, inv: {}, crumbs: 0, shinies: 0, rep: { rats: 0, squirrels: 0, pigeons: 0 }, hp: 3, max: 3, up: {}, taken: {}, time: 0 });
const pref = Object.assign({ view: 1, sens: 1, mute: false, qual: 'auto' }, store.get(PREF));
let S = fresh(), mode = 'title', saved = store.get(KEY); // mode: title | play | talk | menu | end | load

/* ---------- renderer ---------- */
const R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: pref.qual === 'low', // the other levels smooth edges over time, in js/look.js
  powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.18;
const cam = new THREE.PerspectiveCamera(78, 1, .06, 700); let scene, envTex, sun = null;
{ const p = new THREE.PMREMGenerator(R); envTex = p.fromScene(new RoomEnvironment(), .04, .1, 100, { size: 128 }).texture; // the same size as a room's own reflections, or every shader is built twice
  const s = new THREE.Scene(), m = (c, k, w, h, d, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); o.position.set(x, y, z); s.add(o); }; // a street at night, for car paint to reflect
  m('#1c2440', .8, 90, 60, 90, 0, 29, 0); m('#0c0c10', 1, 88, .5, 88, 0, 0, 0); for (const z of [-30, 30]) { m('#3a2c28', .7, 88, 26, 2, 0, 13, z); for (let i = 0; i < 9; i++) m(i % 3 ? '#ffbe6a' : '#a8c8ff', i % 2 ? 5 : 1.6, 4, 6, .5, -36 + i * 9, 6 + i * 5 % 14, z - Math.sign(z) * 1.4); } for (const x of [-26, 6, 34]) m('#ffcf8a', 26, 3, 1, 3, x, 24, 8);
  carEnv.tex = p.fromScene(s, .01).texture; }
$('view').addEventListener('webglcontextrestored', () => location.reload()); usePacker(R); const surf = makeSurfaces(R), pic = new Picture(R), seen_ = new Visible(R), still = new StillShadows(R); let air = null, eyes = 1;
let px = 1; const setPx = v => { px = v; R.setPixelRatio(v); resize(); };
function resize() { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize);
const STEPS = ['low', 'medium', 'high', 'ultra']; let tier = 'high'; // auto starts at high (medium on phones) and moves one step at a time
function setTier(k) {
  tier = k; const q = TIERS[k]; pic.squeeze = 1; pic.setTier(q); surf.setPool(q.pool); setDetail(q.detail, q.steps, q.taa); surf.uniforms.uScale.value = 1 / q.scale;
  if (sun && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.setScalar(q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; still.reset(scene, sun); } seen_.on = still.on = !!q.taa;
}
const applyQual = () => { setTier(pref.qual === 'auto' ? isTouch ? 'medium' : 'high' : pref.qual); setPx(pref.qual === 'low' ? .75 : Math.min(devicePixelRatio || 1, pref.qual === 'ultra' || pref.qual === 'high' ? 2 : 1.5)); };

/* ---------- player ---------- */
const P = { x: 0, y: 0, z: 0, r: .36, h: .8, step: .5, grounded: true, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -.05, face: 0, stam: 1, inv: 0, coyote: 0, jumpQ: 0, climbing: false, camY: 0, step_t: 0, noise: 0, shake: 0, sneak: false, slip: 0, air: 0 };
const me = rodent({ back: '#a5846a', belly: '#f1dfc9', ear: 1.12 });
// what you see of yourself through mouse eyes: whiskers, nose and paws
const fp = mouseView('#a5846a', '#f1dfc9');
const keys = {}, touch = { x: 0, y: 0, run: false, sneak: false }; let isTouch = matchMedia('(pointer:coarse)').matches;

/* ---------- world state ---------- */
let W, B, L = null, items = [], npcs = [], hunters = [], traps = [], fx = [], snow = null, t = 0, danger = 0, sniffT = 0, sniffCd = 0, near = null, marks = [], hawk = null, room = null, shade = null;
const G = {
  get S() { return S; }, get P() { return P; }, get mode() { return mode; }, get hunters() { return hunters; }, get traps() { return traps; }, me, idle: [], hurt: (...a) => hurt(...a), sync() { hud(); save(); },
  toast(m, big) { const d = document.createElement('div'); d.textContent = m; if (big) d.className = 'big'; $('toasts').append(d); while ($('toasts').children.length > 4) $('toasts').firstChild.remove(); setTimeout(() => d.remove(), big ? 5200 : 3200); },
  log(m) { G.toast(m, true); sfx('quest'); save(); },
  give(k, n = 1) { S.inv[k] = (S.inv[k] || 0) + n; G.toast('Got ' + ITEMS[k].n); sfx('shiny'); },
  take(k, n = 1) { S.inv[k] = Math.max(0, (S.inv[k] || 0) - n); },
  crumbs(n) { S.crumbs += n; G.toast(`+${n} crumbs`); hud(); }, shiny(n) { S.shinies += n; G.toast(`+${n} ${n > 1 ? 'shinies' : 'shiny'}`); sfx('shiny'); hud(); },
  pay(n) { if (S.crumbs < n) return false; S.crumbs -= n; hud(); return true; },
  rep(k, n) { S.rep[k] = clamp(S.rep[k] + n, -4, 6); G.toast(`${TRIBES[k].n}: ${n > 0 ? 'friendlier' : 'annoyed'} (${rank(S.rep[k])})`); },
  stage(n) { if (n <= S.stage) return; S.stage = n; sfx('quest'); G.toast(STAGES[n].q, true); hud(); save(); },
  heart() { S.max++; S.hp = S.max; hud(); }, applyUp() { hud(); save(); },
  calm() { hunters = hunters.filter(h => { if (h.rat) scene.remove(h.mesh); return !h.rat; }); },
  refresh() { for (const n of npcs) n.mesh.visible = !n.show || n.show(); for (const i of items) if (i.show && !i.show()) { i.got = true; i.mesh.visible = false; } },
  ending() { S.flags.ended = 1; S.stage = 12; save(); pendingEnd = true; },
};
let pendingEnd = false, work = null; // work: a job that takes a moment, such as chewing a wire
const quest = () => friday.active(S, L?.name) ? friday.goal : STAGES[S.stage];
const save = () => { if (mode !== 'title' && L) store.set(KEY, S); };

/* ---------- loading a place ---------- */
const SH = 46, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(); // half-width of the area with crisp shadows
function build(name, from) {
  if (scene) scene.traverse(o => { if (o.isMesh || o.isPoints || o.isLineSegments) { if (o !== me && !o.userData.keep) o.geometry?.dispose(); if (o.material?.map && !o.material.userData.shared && o.geometry?.type === 'PlaneGeometry') o.material.map.dispose(); } });
  sun?.dispose(); scene = new THREE.Scene(); W = new World(); B = new Builder(scene, W); G.idle = []; fx = []; marks = []; near = null; danger = 0; snow = null; work = null; P.glue = 0; me.getObjectByName('rider')?.removeFromParent();
  L = MAPS[name](B, G); L.name = name; B.finish(); surf.enter(B.fams); nowShowing(scene); onlyFor(name); surf.bake([...B.fams]); surf.ready([...B.fams]).then(() => surf.bake([...B.fams])); for (const l of B.lights) l.intensity *= L.lamps ?? 1;
  scene.background = new THREE.Color(L.bg); scene.fog = new THREE.Fog(L.bg, L.fog[0], L.fog[1]); scene.environment = envTex; scene.environmentIntensity = L.env;
  scene.add(new THREE.HemisphereLight(L.hemi[0], L.hemi[1], L.hemi[2]));
  sun = new THREE.DirectionalLight(L.sun[0], L.sun[1]); sun.castShadow = true; sun.shadow.mapSize.setScalar(TIERS[tier].shadow); const c = sun.shadow.camera; c.left = c.bottom = -SH; c.right = c.top = SH; c.near = 1; c.far = 170; sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; scene.add(sun, sun.target); air = motes(glowTex); scene.add(air);
  scene.add(me, cam); cam.add(fp);
  const s = L.spawn[from] || L.spawn.default; P.x = s[0]; P.z = s[1]; P.y = W.ground(P.x, P.z, 3, .3); P.yaw = P.face = s[2]; P.pitch = -.03; P.vx = P.vy = P.vz = 0; P.camY = P.y; P.climbing = false; P.inv = 1.5;
  items = []; L.items.forEach((d, i) => { if (d.id && S.taken[d.id]) return; if (d.show && !d.show()) return; const m = itemMesh(d.type, d.i ?? i); m.position.set(d.x, d.y, d.z); m.rotation.y = i * 1.7; scene.add(m); items.push({ ...d, mesh: m, base: d.y, ph: i }); });
  npcs = L.npcs; for (const n of npcs) { n.mesh.position.set(n.x, n.y, n.z); n.mesh.rotation.y = n.ry; n.home = n.ry; scene.add(n.mesh); W.add({ x: n.x, z: n.z, r: .5 * n.mesh.scale.x, y0: n.y, y1: n.y + 1.2 * n.mesh.scale.x }); }
  hunters = (L.hunters || []).map(d => { const p = d.path[0]; scene.add(d.mesh); const h = { ...d, x: p[0], z: p[1], y: 0, step: 1.4, i: 1, state: 'patrol', aware: 0, cd: 0, stuck: 0, lost: 0, yaw: 0, sp: 0, last: null, grounded: true, tick: 0, distract: 0 }; if (h.human && !h.hit) h.giant = new Giant(h, scene, !isTouch && pic.tier.detail > 2); return h; });
  shade = new Shade(L, B.lights); P.lit = 1; P.shT = 0;
  traps = (L.traps || []).map(([x, z, id]) => { const m = trapMesh(); m.position.set(x, W.ground(x, z, 2), z); m.rotation.y = x; scene.add(m); return { x, z, m, id, on: true }; });
  room = L.roomba ? Object.assign(L.roomba, { y: 0, r: 2.2, h: .9, step: .1, y0: .05, y1: 1.05, vx: 0, vz: 0, grounded: true, dyn: 1 }) : null; if (room) { scene.add(room.mesh); W.dyn.push(room); }
  hawk = L.hawk ? { m: L.hawk, exp: 0, state: 'circle', k: 0 } : null; if (hawk) { scene.add(hawk.m); hawk.sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: '#000', transparent: true, opacity: 0, depthWrite: false })); hawk.sh.material.color.set('#05060c'); scene.add(hawk.sh); }
  for (const c of L.cars || []) { c.mesh.rotation.y = c.dir * Math.PI / 2; scene.add(c.mesh); } for (const w of L.walkers || []) { w.mesh.rotation.y = w.dir * Math.PI / 2; scene.add(w.mesh); w.ph = Math.random() * 6; }
  if (L.train) L.train.t = 6;
  if (L.snow) { const n = 1100, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = Math.random() * 80; p[i * 3 + 1] = Math.random() * 40; p[i * 3 + 2] = Math.random() * 80; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); snow = new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff', size: .22, map: glowTex, transparent: true, depthWrite: false, opacity: .85 })); snow.frustumCulled = false; scene.add(snow); }
  G.refresh(); depthFirst(scene); scene.updateMatrixWorld(true); seen_.reset(scene); still.reset(scene, sun); pic.fresh = true; warm(); rehearse(); reflect();
}
// Build every shader at once, before the first frame needs them one by one.
const warm = () => { R.setRenderTarget(pic.tier.taa ? pic.main : null); R.compile(scene, cam); R.setRenderTarget(null); };
// Draws everything in the place once, also what is behind Pip or hidden, into a single pixel. Cards finish building a shader
// when it is first used, and this way that happens while the place opens and not when Pip turns round.
function rehearse() {
  const all = [], t = pic.tier.taa ? pic.main : null, both = [me, fp].filter(o => !o.visible); for (const o of both) o.visible = true; scene.traverse(o => { if (o.isMesh && o.frustumCulled) { all.push(o); o.frustumCulled = false; } }); if (t && !pic.w) pic.resize();
  if (t) { t.scissorTest = true; t.scissor.set(0, 0, 1, 1); } else { R.setScissorTest(true); R.setScissor(0, 0, 1, 1); }
  R.setRenderTarget(t); R.render(scene, cam); R.setRenderTarget(null); if (t) { t.scissorTest = false; t.scissor.set(0, 0, t.width, t.height); } else { R.setScissorTest(false); R.setScissor(0, 0, innerWidth, innerHeight); }
  if (t) { seen_.draw(cam, true); still.update('rehearse'); seen_.motion = pic.motion; pic.motion.draw(R, scene, cam, seen_.list, pic.vp, pic.vp, t.depthTexture, t.width, t.height); } for (const o of all) o.frustumCulled = true; for (const o of both) o.visible = false;
}
// What this place looks like from where Pip comes in, so shiny things reflect the room they are in and not a stand-in.
// One of its six sides is drawn after each of the first frames, so opening a place doesn't wait for it.
let probe = null, side = 9; const pmrem = new THREE.PMREMGenerator(R), cube = new THREE.CubeCamera(.3, 400, new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' })); pmrem.compileCubemapShader();
function reflect() { side = pic.tier.detail ? -2 : 9; cube.position.set(...(L.probe || [P.x * .5, 7, P.z * .5])); cube.coordinateSystem = R.coordinateSystem; cube.updateCoordinateSystem(); cube.updateMatrixWorld(true); }
function reflectStep() {
  if (side > 6) return; const i = side++; if (i < 0) return;
  if (i === 6) { const old = probe; probe = pmrem.fromCubemap(cube.renderTarget.texture); old?.dispose(); scene.environment = probe.texture; scene.environmentIntensity = L.env * REFLECT; R.setRenderTarget(null); return; }
  const hide = [me, fp, air, snow].filter(Boolean), vis = hide.map(o => o.visible), auto = R.shadowMap.autoUpdate; hide.forEach(o => { o.visible = false; }); R.shadowMap.autoUpdate = false; R.setRenderTarget(cube.renderTarget, i); R.render(scene, cube.children[i]); R.setRenderTarget(null); R.shadowMap.autoUpdate = auto; hide.forEach((o, k) => { o.visible = vis[k]; });
}
const REFLECT = 4.5;
function trapMesh() { const g = new THREE.Group(), w = new THREE.MeshStandardMaterial({ color: '#d2a468', roughness: .8 }), m = new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: .3, metalness: .8 }); const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, .16, 3.2), w); b.position.y = .08; b.receiveShadow = b.castShadow = true; g.add(b); const bar = new THREE.Group(); const u = new THREE.Mesh(new THREE.TorusGeometry(.7, .05, 8, 20, Math.PI), m); u.rotation.x = -Math.PI / 2; bar.add(u); bar.position.set(0, .2, 0); g.add(bar); const sp = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 1.3, 10).rotateZ(1.57), m); sp.position.y = .24; g.add(sp); const ch = itemMesh('cheddar'); ch.scale.setScalar(.45); ch.position.set(0, .17, 1); g.add(ch); g.userData = { bar, ch }; return g; }
let loading = false;
function go(name, from, quiet) {
  if (loading) return; loading = true; $('fade').style.opacity = 1; sfx('door'); const back = mode === 'play' || mode === 'talk' ? 'play' : mode; if (mode === 'play') mode = 'load';
  setTimeout(async () => {
    const slow = setTimeout(() => { $('fade').textContent = 'Scurrying over…'; }, 900); await Promise.all([need(name), surf.ready(surfacesOf(name)), name === 'apartment' && S.flags.friday === 1 && need('friday')]); clearTimeout(slow); S.map = name; build(name, from); $('view').style.opacity = 1; if (name !== 'burrow' || !quiet) { S.flags['seen_' + name] = 1; } setMood(L.music); resetUpstairs(); mode = back === 'load' ? 'play' : back; hud(); save(); last = performance.now();
    $('fade').style.opacity = 0; $('fade').textContent = ''; loading = false; fetchNext(name, surf.wait); const pl = $('place'); pl.children[0].textContent = L.title; pl.children[1].textContent = L.sub; pl.classList.add('on'); setTimeout(() => pl.classList.remove('on'), 2600);
  }, 460);
}

/* ---------- HUD ---------- */
const wedge = f => `<svg viewBox="0 0 32 30"><path d="M16 28C5 20 2 14 2 9a7 7 0 0 1 14-2 7 7 0 0 1 14 2c0 5-3 11-14 19z" fill="${f ? '#ff4a3a' : '#0006'}" stroke="#fff1da" stroke-width="2"/>${f ? '<circle cx="10" cy="10" r="2.400" fill="#fff9"/>' : ''}</svg>`;
function hud() { $('hearts').innerHTML = Array.from({ length: S.max }, (_, i) => wedge(i < S.hp)).join(''); $('crumbs').textContent = S.crumbs; $('shin').textContent = S.shinies; const q = quest(); $('qn').textContent = q.q; $('qo').textContent = q.o(S); }
const ROUTE = { burrow: { apartment: 'apartment', '*': 'street' }, apartment: { '*': 'burrow' }, street: { burrow: 'burrow', apartment: 'burrow', alley: 'alley', park: 'park', subway: 'subway', bodega: 'bodega' }, alley: { '*': 'street' }, park: { '*': 'street' }, subway: { '*': 'street' }, bodega: { '*': 'street' } };
function objective() {
  const own = friday.active(S, L?.name) && L.target?.(); if (own) return own; const a = quest().at(S); if (!a || !L) return null; let [m, id] = a;
  const ex = to => { const e = L.exits.find(e => e.to === to); return e && { x: e.x, y: e.y + 2, z: e.z }; };
  if (m !== L.name) return ex(ROUTE[L.name][m] || ROUTE[L.name]['*']);
  if (id === 'exit') { const e = L.exits[0]; return { x: e.x, y: e.y + 2, z: e.z }; }
  const n = npcs.find(n => n.id === id); if (n) return { x: n.x, y: n.y + n.mesh.userData.top + .4, z: n.z }; const i = items.find(i => i.id === id && !i.got); return i && { x: i.x, y: i.base + 1.8, z: i.z };
}
const _p = new THREE.Vector3();
function markers() {
  const o = objective(), el = $('mark'); if (!o || mode !== 'play') { el.style.display = 'none'; return; }
  _p.set(o.x, o.y, o.z).project(cam); const w = innerWidth, h = innerHeight; let x = (_p.x * .5 + .5) * w, y = (-_p.y * .5 + .5) * h; const behind = _p.z > 1;
  if (behind) { x = w - x; y = h * .8; if (x > 40 && x < w - 40) x = x < w / 2 ? 40 : w - 40; } x = clamp(x, 40, w - 40); y = clamp(y, 130, h - 90);
  el.style.display = 'flex'; el.style.transform = `translate(${x | 0}px,${y | 0}px)`; const d = Math.hypot(o.x - P.x, o.y - P.y, o.z - P.z); el.children[1].textContent = d < 4 ? '' : `${Math.round(d)} tails`;
}
const HINTS = [
  [() => L.hint?.(isTouch), () => L.hint(isTouch)],
  [() => work, () => 'Hold still…'],
  [() => L.name === 'burrow' && friday.canStart(S) && S.stage > 3 && t - L.t0 < 9, () => 'Bodkin is waving you over to the workbench. It is about Friday.'],
  [() => S.stage === 0 && L.name === 'burrow', () => isTouch ? 'Use the left stick to move and drag to look. Mama Brie is by the drawers.' : 'W A S D to run, mouse to look. Mama Brie is under the yellow marker.'],
  [() => S.stage === 1 && L.name === 'apartment' && t - L.t0 < 9, () => isTouch ? 'Tap Sniff to smell food through walls.' : 'Press Q to sniff. You can smell food, and danger, through walls.'],
  [() => S.stage === 1 && L.name === 'apartment' && t - L.t0 < 18, () => 'Stay out of the light. In the dark he can only find you up close, or with his phone.'],
  [() => S.stage === 1 && L.name === 'apartment' && t - L.t0 < 28, () => 'Run at hanging cloth to climb it. Towels, tablecloths and curtains all work.'],
  [() => L.name === 'street' && t - L.t0 < 9 && S.stage === 3, () => 'Cars are hollow underneath. Only the wheels can hurt you.'],
  [() => L.name === 'alley' && !S.flags.heap_ok && t - L.t0 < 12, () => 'The guards don\'t know you. Sneak along the bags, or outrun them to the red dumpster.'],
  [() => L.name === 'subway' && P.y < -6, () => 'When the train comes, get into the gutter between the rails.'],
  [() => S.stage === 10, () => 'Papaya heard that. RUN.'],
];

/* ---------- talking ---------- */
let talkAt = 0, node = null, li = 0, chars = 0, talkTo = null;
function openTalk(n) { talkTo = n; talkAt = performance.now(); mode = 'talk'; node = talk(n.id, G); li = 0; chars = 0; $('talk').hidden = false; $('prompt').hidden = true; $('who').textContent = n.name; const T = TRIBES[n.tribe]; $('talk').style.setProperty('--tc', T.c); $('tribe').textContent = T.n + (S.rep[n.tribe] !== undefined ? ' · ' + rank(S.rep[n.tribe]) : ''); P.vx = P.vz = 0; for (const k in keys) keys[k] = false; document.exitPointerLock?.(); renderTalk(); hud(); }
function renderTalk() {
  const lastL = li >= node.t.length - 1, o = $('opts'); o.innerHTML = ''; const c = lastL ? (node.c.length ? node.c : [['See you.', () => null]]) : [['Go on…', 'next']];
  c.forEach(([l, f], i) => { const b = document.createElement('button'), k = document.createElement('i'); k.textContent = i + 1; b.append(k, l); b.onclick = () => pick(f); o.append(b); });
}
function pick(f) {
  if (performance.now() - talkAt < 300) return; // the tap that opened the conversation must not also answer it
  sfx('select'); if (chars < node.t[li].length && f === 'next') { chars = 1e4; return; }
  if (f === 'next') { li++; chars = 0; renderTalk(); return; }
  const n = f(); hud(); if (n) { node = n; li = 0; chars = 0; renderTalk(); const T = TRIBES[talkTo.tribe]; if (S.rep[talkTo.tribe] !== undefined) $('tribe').textContent = T.n + ' · ' + rank(S.rep[talkTo.tribe]); return; }
  closeTalk();
}
function closeTalk() { $('talk').hidden = true; mode = 'play'; save(); if (pendingEnd) { pendingEnd = false; showEnd(); return; } lock(); }
$('line').onclick = () => { if (performance.now() - talkAt < 300) return; if (chars < node.t[li].length) chars = 1e4; else if (li < node.t.length - 1) pick('next'); };
function showEnd() {
  mode = 'end'; const f = S.flags, r = S.rep, seats = [];
  seats.push('Mama Brie, Grandpa Gouda, Nib and Bodkin, squeezed around a ruler.');
  seats.push(r.rats >= 2 ? 'Don Provolone, in his good hat, weeping openly at the bagel.' : 'No rats. The Don sent a bottle cap and a short note.');
  seats.push(r.squirrels >= 2 ? 'Madame Chestnut, who let the Don win at cards.' : 'No squirrels. The Exchange was closed.');
  seats.push(r.pigeons >= 2 ? 'The Duchess, telling everybody\'s secrets to everybody.' : 'No pigeons, though one watched from the window.');
  if (f.rosie_love) seats.push('Rosie and Knuckles, sharing one chair and one churro.');
  if (f.friday === 2) seats.push(f.frank_glued ? 'Nib, retelling the bit where Frank stepped in his own glue. Again.' : 'Nib, telling everyone about the house with the door.');
  const n = (r.rats >= 2) + (r.squirrels >= 2) + (r.pigeons >= 2), dishes = ['cheddar', 'strawberry', 'heel', 'bagel', 'chestnuts', 'churro', 'manchego'].filter(k => f['dish_' + k]).length;
  $('endt').textContent = `${dishes} dishes, ${n + 1} ${n ? 'tribes' : 'tribe'}, one table. ` + (n === 3 ? 'For the first time since the Great Bagel Dispute, nobody ate alone.' : 'There is room for more. Earn more friends and they will come.'); $('endl').innerHTML = ''; for (const s of seats) { const l = document.createElement('li'); l.textContent = s; $('endl').append(l); } $('end').hidden = false; sfx('quest'); document.exitPointerLock?.();
}
$('endb').onclick = () => { $('end').hidden = true; mode = 'play'; go('burrow', 'default'); lock(); };

/* ---------- input ---------- */
let locked = false, everLocked = false, drag = null;
function lock() { if (isTouch || mode !== 'play') return; try { const p = $('view').requestPointerLock?.(); p?.catch?.(() => { }); } catch { } }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === $('view'); if (locked) everLocked = true; else if (mode === 'play' && !loading) menu(true); });
const look = (dx, dy, k = 1) => { P.yaw -= dx * .0023 * pref.sens * k; P.pitch = clamp(P.pitch - dy * .0021 * pref.sens * k, -1.25, 1.3); };
addEventListener('mousemove', e => { if (mode === 'play' && locked) look(e.movementX, e.movementY); });
$('view').addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !isTouch) setTouch(); if (mode !== 'play') return; startAudio(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; $('view').setPointerCapture?.(e.pointerId); if (!locked) lock(); });
$('view').addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId || locked) return; look(e.clientX - drag.x, e.clientY - drag.y, 2); drag.x = e.clientX; drag.y = e.clientY; });
for (const ev of ['pointerup', 'pointercancel']) $('view').addEventListener(ev, () => drag = null);
addEventListener('keydown', e => {
  if (/INPUT|SELECT/.test(e.target.tagName) && e.code !== 'Escape') return; const c = e.code; if (/^(Space|Tab|Arrow)/.test(c) && mode !== 'title') e.preventDefault();
  if (mode === 'talk') { if (/^(Digit|Numpad)[1-9]$/.test(c)) { $('opts').children[+c.slice(-1) - 1]?.click(); } else if ((c === 'KeyE' || c === 'Enter' || c === 'Space') && !e.repeat && document.activeElement?.tagName !== 'BUTTON') { if (chars < node.t[li].length) chars = 1e4; else if (li < node.t.length - 1) pick('next'); else if ($('opts').children.length === 1) $('opts').children[0].click(); } else if (c === 'Escape' && li >= node.t.length - 1 && !node.c.length) closeTalk(); return; }
  if (mode === 'menu') { if ((c === 'KeyP' || c === 'Tab' || c === 'KeyJ') && !e.repeat) menu(false); return; }
  if (mode !== 'play') return; if (!e.repeat) { if (c === 'Space') P.jumpQ = .14; if (c === 'KeyE') use(); if (c === 'KeyQ') sniff(); if (c === 'KeyV') setView(pref.view === 1 ? 3 : 1); if (c === 'KeyM') mute(); if (c === 'KeyF') sfx('squeak'); if (c === 'KeyP' || c === 'Tab' || c === 'KeyJ' || (c === 'Escape' && !locked)) { menu(true); return; } } keys[c] = true;
});
addEventListener('keyup', e => keys[e.code] = false); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { suspend(true); if (mode === 'play') menu(true); } else suspend(false); });
function setTouch() { isTouch = true; document.body.classList.add('t'); $('touch').hidden = mode === 'title'; }
{ const st = $('stick'), kn = st.firstChild; let id = null; const mv = e => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - 64) / 50, y = (e.clientY - r.top - 64) / 50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } touch.x = x; touch.y = y; kn.style.transform = `translate(${x * 36}px,${y * 36}px)`; };
  st.onpointerdown = e => { id = e.pointerId; st.setPointerCapture(id); mv(e); }; st.onpointermove = e => { if (e.pointerId === id) mv(e); }; st.onpointerup = st.onpointercancel = () => { id = null; touch.x = touch.y = 0; kn.style.transform = ''; };
  const tap = (i, f) => $(i).onpointerdown = e => { e.preventDefault(); if (mode === 'play') f(); }; tap('tJ', () => { P.jumpQ = .14; keys.Space = true; }); $('tJ').onpointerup = $('tJ').onpointercancel = () => keys.Space = false; tap('tE', () => use()); tap('tQ', () => sniff()); tap('tP', () => menu(true)); tap('tS', () => { touch.run = !touch.run; touch.sneak = false; tg(); }); tap('tC', () => { touch.sneak = !touch.sneak; touch.run = false; tg(); }); const tg = () => { $('tS').classList.toggle('on', touch.run); $('tC').classList.toggle('on', touch.sneak); }; }
function setView(v) { pref.view = v; store.set(PREF, pref); $('cam').textContent = 'View: ' + (v === 1 ? 'mouse eyes' : 'chase camera'); }
function mute(v = !pref.mute) { pref.mute = v; setMuted(v); $('mute').textContent = 'Sound: ' + (v ? 'off' : 'on'); store.set(PREF, pref); }
function menu(open) {
  if (open) {
    if (mode !== 'play') return; mode = 'menu'; $('menu').hidden = false; document.exitPointerLock?.(); for (const k in keys) keys[k] = false;
    const add = (ul, n, o, done) => { const l = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = n; s.textContent = done ? 'Done' : o; if (done) l.className = 'done'; l.append(b, s); ul.append(l); return l; };
    const q = $('qlist'); q.innerHTML = ''; add(q, STAGES[S.stage].q, STAGES[S.stage].o(S)); for (const s of SIDE) if (s.on(S)) add(q, s.n, s.o(S), s.done(S)); const found = Object.keys(S.taken).filter(k => /-s\d$/.test(k)).length; add(q, 'Shinies found', `${found} of 30 across the city`);
    const T = $('tlist'); T.innerHTML = ''; for (const k in TRIBES) { const r = S.rep[k], l = add(T, TRIBES[k].n + (r === undefined ? ' · Home' : ' · ' + rank(r)), TRIBES[k].d); if (r !== undefined) { const b = document.createElement('div'); b.className = 'bar'; b.style.setProperty('--c', TRIBES[k].c); b.innerHTML = Array.from({ length: 8 }, (_, i) => `<u class="${r + 4 > i ? 'f' : ''}"></u>`).join(''); l.children[0].after(b); } }
    $('resume').focus({ preventScroll: true });
  } else { $('menu').hidden = true; if (mode === 'menu') mode = 'play'; lock(); }
}
$('resume').onclick = () => menu(false); $('mute').onclick = () => mute(); $('cam').onclick = () => setView(pref.view === 1 ? 3 : 1); $('sens').oninput = e => { pref.sens = +e.target.value; store.set(PREF, pref); }; $('qual').onchange = e => { pref.qual = e.target.value; store.set(PREF, pref); applyQual(); };
$('home').onclick = () => { menu(false); go('burrow', 'default'); }; let wipeT = 0; $('wipe').onclick = e => { if (Date.now() - wipeT < 4000) { store.del(KEY); S = fresh(); $('menu').hidden = true; mode = 'play'; e.target.textContent = 'Start over'; go('burrow', 'start'); lock(); } else { wipeT = Date.now(); e.target.textContent = 'Erase everything? Click again'; setTimeout(() => e.target.textContent = 'Start over', 4000); } };

/* ---------- actions ---------- */
function use() { if (!near) return; if (near.npc) { sfx('greet_' + near.npc.tribe); openTalk(near.npc); return; } if (near.spot) { const s = near.spot; if (!s.time) s.use(); else if (!work) { work = { s, t: 0 }; sfx('eat'); } return; } const e = near.exit, l = e.lock?.(); if (l) { G.toast(l); return; } if (S.stage === 10 && L.name === 'bodega') G.stage(11); go(e.to, L.name); }
function sniff() {
  if (sniffCd > 0) return; sniffCd = 3.5; sniffT = 5; sfx('sniff'); for (const m of marks) scene.remove(m); marks = []; const rad = S.up.whisk ? 95 : 48;
  const add = (x, y, z, c, s, o = {}) => { const h = halo(c, s, .8); h.material.depthTest = false; h.material.fog = false; h.position.set(x, y, z); h.userData = { o: .8, ...o }; scene.add(h); marks.push(h); };
  for (const i of items) if (!i.got) { const d = Math.hypot(i.x - P.x, i.z - P.z); if (d < rad || ITEMS[i.type].q) add(i.x, i.base + .5, i.z, ITEMS[i.type].q ? '#ffcf3a' : i.type === 'shiny' ? '#8fe0ff' : i.type === 'heart' ? '#ff8aa0' : '#ffe9b8', ITEMS[i.type].q ? 4 : 1.8); }
  for (const h of hunters) add(h.x, h.h * .4, h.z, '#ff3a2a', 7, { h }); for (const tr of traps) if (tr.on) add(tr.x, .5, tr.z, '#ff3a2a', 3); for (const s of L.spots || []) if (s.time && s.on()) add(s.x, .8, s.z, '#ff3a2a', 3);
  const o = objective(); if (o) { const n = 26; for (let i = 1; i < n; i++) add(P.x, P.y, P.z, '#ffb52e', .8, { trail: i / n, to: o, from: { x: P.x, y: P.y + .5, z: P.z } }); }
}
function hurt(n, fx_, fz, why, force = 11) {
  if (P.inv > 0 || mode !== 'play') return; S.hp -= n; P.inv = 1.8; P.shake = .5; sfx('hurt'); $('red').style.transition = 'none'; $('red').style.opacity = 1; requestAnimationFrame(() => { $('red').style.transition = 'opacity .7s'; $('red').style.opacity = 0; });
  const d = Math.hypot(P.x - fx_, P.z - fz) || 1; P.vx = (P.x - fx_) / d * force; P.vz = (P.z - fz) / d * force; P.vy = 8; P.grounded = false; if (why) G.toast(why);
  if (S.hp <= 0) { const lost = Math.floor(S.crumbs * .2); S.crumbs -= lost; S.hp = S.max; G.toast(`You scramble back to safety${lost ? `, dropping ${lost} crumbs` : ''}.`, true); go(L.name, 'default'); } hud();
}
function collect(i) {
  const D = ITEMS[i.type]; if (D.heal && S.hp >= S.max) return; i.got = true; i.t = 0; fx.push(i); if (i.id) S.taken[i.id] = 1;
  if (D.heal) { S.hp++; sfx('eat'); G.toast('Warm milk. One heart mended.'); } else if (D.shiny) { S.shinies++; sfx('shiny'); G.toast('A shiny!'); }
  else if (D.q) { G.give(i.type); if (i.id === 'cap') { S.flags.cap_gone = S.flags.cap_stolen = 1; G.rep('squirrels', -2); if (S.stage === 5) G.stage(6); G.toast('You robbed a bank. Take the cap to the Don.', true); } if (S.stage === 1 && ['cheddar', 'strawberry', 'heel'].every(k => S.inv[k])) G.stage(2); if (i.type === 'manchego') { G.stage(10); for (const h of hunters) { h.state = 'chase'; h.last = [P.x, P.z]; h.lost = 0; h.aware = 1; h.distract = 0; } sfx('yowl', 1, hunters[0]); } save(); }
  else { S.crumbs += D.v; sfx('eat'); if (!S.flags['ate_' + i.type]) { S.flags['ate_' + i.type] = 1; G.toast(`${D.n}: ${D.v} crumb${D.v > 1 ? 's' : ''}`); } } hud();
}

/* ---------- simulation ---------- */
function movePlayer(dt) {
  let ix = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + touch.x, iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - touch.y; if (keys.ArrowLeft) P.yaw += dt * 2.4; if (keys.ArrowRight) P.yaw -= dt * 2.4;
  const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; } const s = Math.sin(P.yaw), c = Math.cos(P.yaw), wx = s * iz - c * ix, wz = c * iz + s * ix, moving = l > .1;
  P.sneak = keys.KeyC || keys.ControlLeft || touch.sneak; const wantRun = (keys.ShiftLeft || keys.ShiftRight || touch.run) && moving && !P.sneak; if (P.stam <= 0) P.tired = true; if (P.stam > .3 || !wantRun) P.tired = false; const run = wantRun && !P.tired && P.stam > 0; P.stam = clamp(P.stam + dt * (run ? -.2 : .3), 0, 1);
  let sp = (P.sneak ? 4.6 : run ? 18 : 11) * (1 + .13 * (S.up.shoes || 0)); if (S.inv.manchego && L.name === 'bodega') sp *= .88; const onIce = L.ice && P.grounded && P.y < .2 && Math.hypot(P.x - L.ice[0], P.z - L.ice[1]) < L.ice[2], k = onIce ? 1.1 : P.grounded || P.climbing ? 13 : 4.5;
  if (P.inv < 1.45) { P.vx = damp(P.vx, wx * sp, k, dt); P.vz = damp(P.vz, wz * sp, k, dt); }
  if (P.glue) { P.vx = P.vz = 0; if (P.jumpQ > 0) { P.jumpQ = 0; L.tug?.(); } }
  P.jumpQ -= dt; P.coyote = P.grounded ? .1 : P.coyote - dt;
  if (P.jumpQ > 0 && (P.coyote > 0 || P.climbing)) { P.vy = 16.4 * (S.up.spring ? 1 + .13 * S.up.spring : 1); if (P.climbing && P.hit) { P.vx += P.hit.nx * 7; P.vz += P.hit.nz * 7; P.vy = 12; P.noClimb = .25; } P.jumpQ = P.coyote = 0; P.grounded = P.climbing = false; P.jumped = true; paw(P, L, W, 'jump'); }
  P.noClimb = (P.noClimb || 0) - dt; if (P.jumped && !keys.Space && P.vy > 6 && !isTouch) { P.vy = damp(P.vy, 5, 14, dt); }
  const hc = P.hit; P.climbing = !!(hc && hc.c.climb && P.noClimb <= 0 && moving && -(wx * hc.nx + wz * hc.nz) > .25);
  if (P.climbing) { P.vy = run ? 11 : 7.5; } else { P.vy -= 40 * dt; if (S.up.cork && keys.Space && P.vy < -4 && !P.jumpHeldLand) P.vy = damp(P.vy, -4, 12, dt); if (P.vy < -44) P.vy = -44; }
  const was = P.grounded, fall = P.vy; if (P.on?.dyn) { P.x += P.on.vx * dt; P.z += P.on.vz * dt; }
  const h0 = P.climbing ? [P.vx - hc.nx * 3, P.vz - hc.nz * 3] : [P.vx, P.vz]; W.move(P, h0[0] * dt, P.vy * dt, h0[1] * dt); if (P.climbing && !P.hit) P.hit = null;
  if (P.grounded) { if (!was) { paw(P, L, W, 'land', -fall); if (fall < -14) { P.shake = Math.max(P.shake, .08); } } P.vy = 0; P.jumped = false; } if (P.bump && P.vy > 0) P.vy = 0; P.air = P.grounded || P.climbing ? 0 : P.air + dt;
  const v = P.v = P.climbing ? 9 : Math.hypot(P.x - P.ox, P.z - P.oz) / dt || 0; P.ox = P.x; P.oz = P.z; P.noise = P.sneak ? .2 : run && v > 8 ? 1 : v > 2 ? .5 : .1;
  if ((P.grounded || P.climbing) && v > 1) { P.step_t += v * dt; if (P.step_t > 2.6) { P.step_t = 0; paw(P, L, W, 'step'); } }
  if (moving) P.face += angDiff(P.face, P.climbing ? Math.atan2(-hc.nx, -hc.nz) : Math.atan2(wx, wz)) * (1 - Math.exp(-12 * dt)); P.inv -= dt; P.run = run;
}
// what the giant needs to know about the world
const ctx = { P, get W() { return W; }, get t() { return t; }, sfx, hurt: (...a) => hurt(...a), toast: G.toast };
function bark(h, lines, gap = 9) { if (h.bark_t < 0) { const l = lines[Math.random() * lines.length | 0]; G.toast(`${h.name}: ${l}`); h.bark_t = gap; if (h.human) say(l, { pitch: h.giant ? 82 : 116 }, { v: .8, p: { x: h.x, y: h.y + h.eye, z: h.z }, far: 130, wall: false }); } }
function search(h, at, wait) { const q = at && h.giant ? h.giant.hidingPlace(W, at) : at; Object.assign(h, { state: 'search', last: q, there: !q, low: !!(q && covered(W, q[0], 0, q[1])), wait, stuck: 0 }); }
function updateHunter(h, dt) {
  const dx = P.x - h.x, dz = P.z - h.z, d = h.near = Math.hypot(dx, dz), big = h.giant, hidden = (P.sneak ? .55 : 1) * (S.up.musk ? .78 : 1) * (h.distract > 0 ? .2 : 1), vis = seen(P.lit, h.night), eye = big ? big.eye : h.eye; h.cd -= dt; h.tick -= dt; h.bark_t = (h.bark_t || 0) - dt;
  if (h.tick <= 0) { h.tick = .12; const a = Math.abs(angDiff(h.yaw, Math.atan2(dx, dz))), rng_ = Math.max(3, h.sight * hidden * vis * (h.state === 'chase' ? 1.3 : 1)); h.sees = d < rng_ && (a < h.fov || d < Math.max(2.5, 5 * hidden * vis) || h.state === 'chase' && a < 2) && W.sees(h.x, h.y + eye, h.z, P.x, P.y + .5, P.z); }
  // eyes can be sure it was you; ears only bring them over to look
  if (mode === 'play' && P.inv < .3) { if (h.sees) h.aware += dt * lerp(2.6, .75, clamp(d / h.sight, 0, 1)) * (P.sneak ? .6 : 1) * lerp(.5, 1, vis); else if (d < h.hear * P.noise * (S.up.musk ? .7 : 1)) { if (h.aware < .7) h.aware = Math.min(.7, h.aware + dt * .4 * P.noise); if (h.aware > .55 && h.state === 'patrol' && !(h.distract > 0)) { search(h, [P.x, P.z], 2.6); if (h.human) bark(h, ['What was that?', 'Hello?'], 5); } } else h.aware -= dt * .3; } h.aware = clamp(h.aware, 0, 1);
  if (h.aware >= 1 && h.state !== 'chase') { h.state = 'chase'; h.lost = 0; h.last = [P.x, P.z]; sfx('spotted'); if (h.cat) sfx('yowl', 1, h); if (h.rat) sfx('greet_rats', 1.8, h); bark(h, h.bark); }
  let tx, tz, sp = h.speed, stop = h.reach * .55; const busy = big?.attack(ctx, dt);
  if (busy) h.stuck = 0;
  else if (h.state === 'chase') {
    if (h.sees) { h.last = [P.x, P.z]; h.lost = 0; } else { h.lost += dt; if (h.lost < .7) h.last = [P.x, P.z]; } [tx, tz] = h.last || [P.x, P.z]; sp = h.chase * (S.inv.manchego && h.cat ? .95 : 1);
    if (big) { stop = h.sees ? big.crouch > .1 ? 13 : 6.8 : 3; if (h.sees && d < 17) h.stuck = 0; }
    if (h.lost > (big ? 1.6 : 3.2) || h.stuck > 1.6) { search(h, h.last, big ? 4.5 : 2.2); h.aware = .35; if (h.human) bark(h, h.lostSay || h.bark, 5); }
    if (!big && d < h.reach && P.y < h.y + (h.cat ? 5 : h.rat ? 2 : 9.5) && h.cd <= 0 && W.sees(h.x, h.y + 1, h.z, P.x, P.y + .5, P.z)) { h.cd = 1.8; if (h.cat) sfx('meow', 1, h); hurt(h.dmg, h.x, h.z, h.cat ? 'Papaya swats you!' : h.hit || 'The guard bowls you over!', 15); h.aware = .5; search(h, null, 1.6); }
  } else if (h.state === 'search') {
    if (!h.there) { [tx, tz] = h.last; const e = Math.hypot(tx - h.x, tz - h.z); stop = big ? h.low ? 12 : 9 : 2; sp = h.speed * 1.25; if (e < stop + .5 || h.stuck > .5) { h.there = true; h.stuck = 0; tx = undefined; } }
    else { h.wait -= dt; if (big && h.last) h.yaw += angDiff(h.yaw, Math.atan2(h.last[0] - h.x, h.last[1] - h.z)) * (1 - Math.exp(-4 * dt)); else h.yaw += Math.sin(t * 2.2) * dt * 1.6; if (h.wait <= 0) h.state = 'patrol'; }
  } else { if (h.distract > 0) { h.distract -= dt; [tx, tz] = [-10, 30]; } else { const p = h.path[h.i]; [tx, tz] = p; const at = Math.hypot(p[0] - h.x, p[1] - h.z) < 1.6; if (at || h.stuck > 1.4) { h.i = (h.i + 1) % h.path.length; h.stuck = 0; if (at && p.length > 2) { search(h, [p[2], p[3]], 3.4); h.there = true; } } } }
  let v = 0; if (tx !== undefined) { const ex = tx - h.x, ez = tz - h.z, e = Math.hypot(ex, ez); h.yaw += angDiff(h.yaw, Math.atan2(ex, ez)) * (1 - Math.exp(-(h.state === 'chase' ? 7 : 3.5) * dt)); if (e > (h.state === 'patrol' ? 1 : stop) && !(big?.crouch > .3)) { const ox = h.x, oz = h.z; W.move(h, ex / e * sp * dt, -20 * dt, ez / e * sp * dt); v = Math.hypot(h.x - ox, h.z - oz) / dt; h.stuck = v < sp * .3 ? h.stuck + dt : Math.max(0, h.stuck - dt); } }
  h.sp = damp(h.sp, v, 9, dt); h.mesh.position.set(h.x, h.y, h.z); h.mesh.rotation.y = h.yaw; if (big) big.update(ctx, dt); else h.mesh.userData.anim(t, h.sp, dt);
  if (h.human && h.sp > 2) { const w = Math.cos(h.mesh.userData.walk); if (Math.sign(w) !== h.sg) { h.sg = Math.sign(w); heardStep(h, P, W, h.state === 'chase'); if (d < 14) P.shake = Math.max(P.shake, .1); } feet(h, h.mesh, h.yaw, 0, 'Stepped on!'); }
  danger = Math.max(danger, h.state === 'chase' ? 2 : h.aware > .12 ? 1 + h.aware * .5 : 0);
}
function feet(o, mesh, yaw, y, why) { if (P.y - y > 1.4 || P.inv > 0 || o.giant?.move || Math.hypot(P.x - o.x, P.z - o.z) > 8) return; for (const l of mesh.userData.legs) { const a = -l.rotation.x, f = Math.sin(a) * 10.5, sx = l.position.x, fx_ = o.x + Math.sin(yaw) * (f + .7) + Math.cos(yaw) * sx, fz = o.z + Math.cos(yaw) * (f + .7) - Math.sin(yaw) * sx; if (l.userData.k.rotation.x < .25 && Math.hypot(P.x - fx_, P.z - fz) < 1.45) { hurt(1, fx_, fz, why); return; } } }
function updateWorld(dt) {
  P.shT -= dt; if (P.shT <= 0) { P.shT = .1; P.raw = shade.at(W, P.x, P.y + .5, P.z); P.beam = Math.max(0, ...hunters.map(h => h.giant?.lights(W, P.x, P.y + .5, P.z) || 0)); } P.lit = damp(P.lit, Math.max(P.raw, P.beam), 7, dt);
  danger = 0; for (const h of hunters) if (h.held > 0) { h.held -= dt; h.yaw += Math.sin(t * 9) * dt * 1.5; h.mesh.rotation.y = h.yaw; h.mesh.userData.anim(t, 1.2, dt); } else updateHunter(h, dt);
  if (work) { work.t += dt; if (near?.spot !== work.s || work.t > .25 && P.v > 2.5 || !work.s.on()) work = null; else { if ((work.t * 4 | 0) !== ((work.t - dt) * 4 | 0)) sfx('scrabble'); if (work.t >= work.s.time) { const s = work.s; work = null; s.use(); } } }
  if (L.name === 'bodega' && S.rep.pigeons >= 2) { L.pt = (L.pt ?? 6) - dt; if (L.pt < 0) { L.pt = 24; const h = hunters[0]; if (h && h.state !== 'chase') { h.distract = 9; h.aware = 0; G.toast('The Ledge is putting on a show at the window. Papaya is spellbound.'); sfx('greet_pigeons', 2, { x: -10, y: 8, z: 33 }); } } }
  for (const w of L.walkers || []) { w.x += w.dir * w.sp * dt; const lim = w.lim || 150; if (w.x * w.dir > lim) { if (w.turn) { w.dir *= -1; w.mesh.rotation.y = w.dir * Math.PI / 2; } else w.x = -lim * w.dir; } w.mesh.position.set(w.x, w.y, w.z); w.mesh.userData.anim(t, w.sp, dt, w.ph); feet(w, w.mesh, w.dir * Math.PI / 2, w.y, 'Stepped on by a commuter!'); }
  for (const c of L.cars || []) { c.x += c.dir * c.sp * dt; if (c.x * c.dir > 200) c.x = -200 * c.dir; c.mesh.position.set(c.x, 0, c.z); c.mesh.userData.roll(c.sp * dt); const ax = P.x - c.x, az = P.z - c.z; if (P.y < 1.1 && Math.abs(az) < 9 && ax * c.dir > 26 && ax * c.dir < 60 && !(c.hk > 0)) { c.hk = 4; sfx('honk', 1, { x: c.x, y: 4, z: c.z }); } c.hk = (c.hk || 0) - dt; if (P.y < 4 && Math.abs(ax) < 21.5) { for (const b of [-7.2, 7.2]) for (const a of [-13, 13]) if (Math.abs(ax - a) < 3.2 && Math.abs(az - b) < 1.6) hurt(2, c.x + a, c.z + b * .2, 'Clipped by a wheel!', 18); if (P.y > 1.5 && Math.abs(az) < 8.8) hurt(1, c.x, c.z, 'Bumper!', 18); } }
  if (room) { const r = room, ox = r.x, oz = r.z, rd = Math.hypot(P.x - r.x, P.z - r.z); r.off = true; W.move(r, Math.sin(r.a) * 5.2 * dt, 0, Math.cos(r.a) * 5.2 * dt); r.off = false; r.y = 0; r.y0 = .05; r.y1 = 1.05; const A = r.area; let hit = r.hit; if (r.x < A[0] || r.x > A[1] || r.z < A[2] || r.z > A[3]) { r.x = clamp(r.x, A[0], A[1]); r.z = clamp(r.z, A[2], A[3]); hit = 1; } if (hit) { r.a += 1.9 + Math.random() * 1.6; sfx('bump', 1, r); } r.vx = (r.x - ox) / dt; r.vz = (r.z - oz) / dt; r.mesh.position.set(r.x, 0, r.z); r.mesh.rotation.y = r.a; r.eat = (r.eat || 0) - dt; if (rd < 2.9 && P.y < .8 && P.on !== r && r.eat < 0 && S.crumbs > 0 && mode === 'play') { r.eat = 2.5; const n = Math.min(3, S.crumbs); S.crumbs -= n; G.toast(`The vacuum ate ${n} of your crumbs.`); hud(); } if (P.on === r && !S.flags.rode) { S.flags.rode = 1; G.shiny(1); G.toast('You are riding the vacuum. Of course you are.', true); } }
  for (const tr of traps) { const d = Math.hypot(P.x - tr.x, P.z - tr.z); if (tr.on && d < 1.35 && P.y < 1.1) { if (P.sneak) { if (d < 1.1) { tr.on = false; tr.m.userData.ch.visible = false; S.crumbs += 8; G.toast('Bait lifted, trap asleep. +8 crumbs'); sfx('eat'); hud(); } } else { tr.on = false; tr.m.userData.bar.rotation.x = Math.PI; tr.m.userData.ch.visible = false; sfx('snap'); hurt(1, tr.x, tr.z, 'SNAP! Sneak (C) to steal bait safely.'); } } }
  if (L.train) updateTrain(L.train, dt); if (hawk) updateHawk(dt); L.update?.(t, dt);
}
function updateTrain(T, dt) {
  T.t -= dt; if (T.t < 3.8 && !T.warn) { T.warn = true; T.dir = -(T.dir || -1); if (P.y < -4) G.toast('TRAIN! Get in the gutter between the rails!', true); } if (T.t < 0 && !T.run) { T.run = true; T.x = -260 * T.dir; }
  if (!T.run) { if (T.warn) P.shake = Math.max(P.shake, .05 * (1 - T.t / 3.8)); return; }
  T.x += T.dir * 125 * dt; T.mesh.position.x = T.x; T.mesh.rotation.y = T.dir > 0 ? 0 : Math.PI; T.light.intensity = 300; const ax = P.x - T.x, az = Math.abs(P.z); if (Math.abs(ax) < 90) P.shake = Math.max(P.shake, .16);
  if (Math.abs(ax) < 52 && az < 11 && P.y < 12 && (az > 2.5 || P.y > T.F + 1.3)) hurt(2, P.x, P.z > 0 ? 20 : -20, 'The train does not brake for mice.', 9);
  if (T.x * T.dir > 260) { T.run = T.warn = false; T.t = T.every; T.light.intensity = 0; T.mesh.position.x = -500; }
}
function updateHawk(dt) {
  const h = hawk, m = h.m, talkSafe = npcs.some(n => Math.hypot(n.x - P.x, n.z - P.z) < 9), cover = P.climbing || W.ray(P.x, P.y + .9, P.z, 0, 1, 0, 60) < 59 || talkSafe; m.userData.anim(t);
  if (h.state === 'circle') { h.k += dt * .5; const R_ = 44; h.x = P.x + Math.sin(h.k) * R_; h.z = P.z + Math.cos(h.k) * R_; h.y = 58; m.rotation.set(0, h.k + Math.PI / 2, -.3); h.exp = clamp(h.exp + dt * (cover ? -2.5 : (P.sneak ? .55 : 1) * lerp(.5, 1, P.lit)), 0, 12); h.sh.material.opacity = clamp((h.exp - 5) / 7, 0, .7); h.sh.position.set(P.x + Math.sin(t) * 1.5, W.ground(P.x, P.z, P.y + .3) + .12, P.z); h.sh.scale.setScalar(lerp(26, 11, clamp((h.exp - 5) / 7, 0, 1))); if (h.exp > 5 && !h.told) { h.told = true; G.toast('A shadow slides over you. Find cover!', true); } if (h.exp < 2) h.told = false; if (h.exp > 5) danger = Math.max(danger, 1); if (h.exp >= 12) { h.state = 'dive'; h.k2 = 0; h.s = [h.x, h.y, h.z]; sfx('hawk', 1, h); } }
  else if (h.state === 'dive') { danger = 2; h.k2 += dt / 1.5; if (h.k2 < .72) h.to = [P.x + P.vx * .1, P.y, P.z + P.vz * .1]; const e = h.k2 * h.k2; h.x = lerp(h.s[0], h.to[0], e); h.y = lerp(h.s[1], h.to[1] + 1, e); h.z = lerp(h.s[2], h.to[2], e); m.lookAt(h.to[0], h.to[1], h.to[2]); h.sh.material.opacity = .8; h.sh.scale.setScalar(lerp(11, 5, h.k2)); h.sh.position.set(h.to[0], h.to[1] + .12, h.to[2]); if (h.k2 >= 1) { if (!cover && Math.hypot(P.x - h.x, P.z - h.z) < 2.6 && P.y < h.to[1] + 3) hurt(2, h.x - 1, h.z, 'Talons!', 14); else G.toast('The hawk misses.'); h.state = 'rise'; sfx('flap', 1, h); h.k2 = 0; h.exp = 0; h.s = [h.x, h.y, h.z]; } }
  else { h.k2 += dt / 2.4; h.y = lerp(h.s[1], 58, h.k2); h.x += dt * 14; h.sh.material.opacity = 0; m.rotation.set(-.4, Math.PI / 2, 0); if (h.k2 >= 1) { h.state = 'circle'; h.told = false; } } m.position.set(h.x, h.y, h.z);
}
function interact() {
  near = null; let best = 1e9; if (mode !== 'play') return;
  for (const n of npcs) { if (!n.mesh.visible) continue; const d = Math.hypot(n.x - P.x, n.z - P.z), r = n.r || 3.4 + n.mesh.scale.x; if (d < 12 && d > .1) { const a = Math.atan2(P.x - n.x, P.z - n.z); n.mesh.rotation.y += angDiff(n.mesh.rotation.y, a) * .06; } if (d < r && Math.abs(P.y - n.y) < 6 && d < best) { best = d; near = { npc: n }; } }
  for (const e of L.exits) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < e.r + 1.3 && Math.abs(P.y - e.y) < 3 && d < best) { best = d; near = { exit: e }; } }
  for (const s of L.spots || []) { const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < s.r && d < best && Math.abs(P.y - s.y) < 2 && s.on()) { best = d; near = { spot: s }; } }
  const el = $('prompt'); el.style.setProperty('--w', work ? work.t / work.s.time * 100 + '%' : '0%'); if (!near) { el.hidden = true; el.dataset.k = ''; return; } const lk = near.exit?.lock?.(), txt = near.npc ? 'Talk to ' + near.npc.name : near.spot ? near.spot.label : lk || near.exit.label; if (el.dataset.k !== txt) { el.dataset.k = txt; el.textContent = txt; el.className = lk ? 'no' : ''; if (!lk) { const k = document.createElement('kbd'); k.textContent = isTouch ? 'Use' : 'E'; el.prepend(k); } } el.hidden = false;
}
function updateItems(dt) {
  for (const i of items) { if (i.got) continue; const q = ITEMS[i.type].q || i.type === 'shiny'; if (q) { i.mesh.position.y = i.base + .15 + Math.sin(t * 2 + i.ph) * .1; i.mesh.rotation.y += dt * .9; } if (mode === 'play' && Math.abs(i.base - P.y) < 1.6 && Math.hypot(i.x - P.x, i.z - P.z) < (q ? 1.35 : .95)) collect(i); }
  for (const i of fx) { i.t += dt * 4.5; i.mesh.position.set(lerp(i.x, P.x, i.t), lerp(i.base, P.y + .5, i.t), lerp(i.z, P.z, i.t)); i.mesh.scale.setScalar(Math.max(.01, 1 - i.t)); if (i.t >= 1) scene.remove(i.mesh); } fx = fx.filter(i => i.t < 1);
  if (sniffT > 0) { sniffT -= dt; for (const m of marks) { const u = m.userData; if (u.h) m.position.set(u.h.x, u.h.h * .4, u.h.z); if (u.trail) { const f = (u.trail + t * .12) % 1; m.position.set(lerp(u.from.x, u.to.x, f), lerp(u.from.y, u.to.y, f) + Math.sin(f * 14 + t * 3) * .4, lerp(u.from.z, u.to.z, f)); } m.material.opacity = u.o * Math.min(1, sniffT) * (.7 + .3 * Math.sin(t * 6)); } if (sniffT <= 0) { for (const m of marks) scene.remove(m); marks = []; } } sniffCd -= dt;
}
const camPos = new THREE.Vector3(), tgt = new THREE.Vector3(); let camD = 6, bob = 0;
function updateCamera(dt) {
  if (mode === 'title') { const a = t * .06; cam.fov = 52; cam.updateProjectionMatrix(); fp.visible = false; me.visible = true; me.position.set(P.x, P.y, P.z); me.rotation.y = 2.5; me.userData.anim(t, 0); cam.position.set(P.x + 3.1 + Math.sin(a) * .4, P.y + 1.15 + Math.sin(t * .3) * .08, P.z + 3.4); const off = innerWidth > 760 ? 1.25 : 0; cam.lookAt(P.x - off * 1.1, P.y + 1.2, P.z + off * .9); return; }
  P.camY = Math.abs(P.camY - P.y) > 3 ? P.y : damp(P.camY, P.y, P.grounded ? 16 : 40, dt); const cs = P.sneak ? .82 : 1;
  if (mode === 'talk' && talkTo) { const n = talkTo, hx = n.x - P.x, hz = n.z - P.z, hy = n.y + n.mesh.userData.top * .72 - (P.camY + .75); P.yaw += angDiff(P.yaw, Math.atan2(hx, hz)) * (1 - Math.exp(-7 * dt)); P.pitch = damp(P.pitch, clamp(Math.atan2(hy, Math.hypot(hx, hz)) - .16, -1, 1), 7, dt); const a = Math.atan2(-hx, -hz); n.mesh.rotation.y += angDiff(n.mesh.rotation.y, a) * .1; }
  P.shake = Math.max(0, P.shake - dt * .7); const sx = (Math.random() - .5) * P.shake, sy = (Math.random() - .5) * P.shake, v = P.v || 0; bob += v * dt * .75;
  const f = [Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), Math.cos(P.yaw) * Math.cos(P.pitch)]; const fov = (pref.view === 1 ? 80 : 66) + (P.run && v > 8 ? 7 : 0) - (mode === 'talk' ? 22 : 0); cam.fov = damp(cam.fov, fov, 6, dt); cam.updateProjectionMatrix();
  me.position.set(P.x, P.camY, P.z); me.rotation.set(P.climbing ? -1.35 : 0, P.face, 0); if (P.climbing) me.position.y += .3; me.scale.setScalar(1); me.scale.y = cs; me.userData.anim(t, P.climbing ? 9 : v, P.air > .08);
  if (pref.view === 1) {
    me.visible = false; fp.visible = true; const b = P.grounded ? Math.sin(bob * 1.6) * .028 * Math.min(1, v / 9) : 0; cam.position.set(P.x + sx, P.camY + .74 * cs + b + sy, P.z); cam.lookAt(cam.position.x + f[0], cam.position.y + f[1], cam.position.z + f[2]); const as = Math.min(1, .55 + cam.aspect * .3); fp.scale.set(as * 1.25, 1.02, 1.05); fp.position.y = mode === 'talk' ? -.12 : 0; fp.userData.w.rotation.z = Math.sin(t * 9) * .012 * (sniffT > 3.5 ? 5 : 1);
    const mv = Math.min(1, v / 8); for (const p of fp.userData.paws) { const s = p.userData.s, a = bob * 1.6 + (s > 0 ? Math.PI : 0), cl = P.climbing; p.position.set(s * (cl ? .22 : .19), (cl ? -.1 : -.41) + Math.max(0, Math.sin(a)) * .13 * mv + (P.air > .08 ? .1 : 0), -.44 - Math.cos(a) * .07 * mv); p.rotation.x = cl ? .9 : 0; }
  } else {
    fp.visible = false; me.visible = P.inv <= 0 || (t * 12 | 0) % 2 === 0 || P.inv > 1.75; const e = P.pitch - .2, dir = [-Math.sin(P.yaw) * Math.cos(e), -Math.sin(e), -Math.cos(P.yaw) * Math.cos(e)]; tgt.set(P.x, P.camY + 1.15, P.z); const want = mode === 'talk' ? 4.2 : 6.4, r = W.ray(tgt.x, tgt.y, tgt.z, dir[0], dir[1], dir[2], want + .4) - .4; camD = r < camD ? Math.max(.6, r) : damp(camD, Math.max(.6, r), 5, dt); let cy = tgt.y + dir[1] * camD; if (cy < W.floor + .3) cy = W.floor + .3; camPos.set(tgt.x + dir[0] * camD, cy, tgt.z + dir[2] * camD); if (W.bounds) { const Q = W.bounds; camPos.x = clamp(camPos.x, Q[0] + .2, Q[1] - .2); camPos.z = clamp(camPos.z, Q[2] + .2, Q[3] - .2); } cam.position.copy(camPos); cam.position.x += sx; cam.position.y += sy; const sh = mode === 'talk' ? 1.1 : 0; cam.lookAt(tgt.x + Math.sin(P.yaw) * 1.4 - Math.cos(P.yaw) * sh, tgt.y + .1, tgt.z + Math.cos(P.yaw) * 1.4 + Math.sin(P.yaw) * sh);
  }
}

/* ---------- loop ---------- */
let last = performance.now(), slow = 0, rough = 0, calm = 0, frames = 0, fT = 0, lastHint = '';
function step(dt) {
  t += dt; if (mode === 'play') { S.time += dt; const n = Math.max(1, Math.ceil(dt / .017)); for (let i = 0; i < n && mode === 'play'; i++) movePlayer(dt / n); if (mode === 'play') updateWorld(dt); }
  else if (mode === 'title' || mode === 'talk') L.update?.(t, dt);
  if (mode !== 'menu' && mode !== 'end') { interact(); updateItems(dt); for (const n of npcs) n.mesh.userData.anim(t, 0); for (const m of G.idle) m.userData.anim(t, 0); }
}
// Keep the shadow area centred on Pip in whole shadow pixels, so edges don't crawl, and let Pip's eyes open up in the dark.
function lightEyes(dt) {
  const o = L.sun[2], u = Math.round(6 / (2 * SH / sun.shadow.mapSize.x)) * (2 * SH / sun.shadow.mapSize.x); // moves in steps of 6 units, so still shadows can be kept between steps
  _d.set(...o).normalize(); _a.set(_d.z, 0, -_d.x).normalize(); _b.crossVectors(_d, _a);
  const p = sun.target.position.set(P.x, P.y, P.z), k = p.dot(_a), m = p.dot(_b); const ka = Math.round(k / u), kb = Math.round(m / u), kc = Math.round(p.dot(_d) / 6); p.addScaledVector(_a, ka * u - k).addScaledVector(_b, kb * u - m).addScaledVector(_d, kc * 6 - p.dot(_d)); sun.position.copy(p).addScaledVector(_d, 80); still.update([ka, kb, kc].join());
  const e = cam.position, lit = W.ray(e.x, e.y, e.z, _d.x, _d.y, _d.z, 60, true) >= 59; eyes = damp(eyes, P.beam > .3 ? .8 : lit ? 1 : L.look.dark, lit || P.beam > .3 ? 2.6 : 1.1, dt); R.toneMappingExposure = L.look.ex * eyes;
  cam.updateMatrixWorld(); air.userData.tick(t, e, sun, R.domElement.height);
}
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = clamp(raw, .001, .05); last = now; if (loading && !scene || !L) return; if (L.t0 === undefined) L.t0 = t;
  if (mode !== 'menu' && mode !== 'end') step(dt); if (mode === 'load') return; updateCamera(dt);
  lightEyes(dt);
  if (snow) { const a = snow.geometry.attributes.position, A = a.array; for (let i = 0; i < A.length; i += 3) { A[i] += Math.sin(t + i) * dt * .8 + dt * 1.2; A[i + 1] -= dt * (3 + i % 5 * .4); if (A[i + 1] < 0) A[i + 1] += 40; A[i] = ((A[i] - P.x) % 80 + 120) % 80 - 40 + P.x; A[i + 2] = ((A[i + 2] - P.z) % 80 + 120) % 80 - 40 + P.z; } a.needsUpdate = true; }
  seen_.lod(cam, pic.h || innerHeight); seen_.draw(cam); surf.update(); tickSurface(pic.frame); seen_.cull(cam); still.move(seen_.all); pic.list = seen_.list; seen_.motion = pic.motion; pic.render(scene, cam, sun, t, L.look); seen_.restore(); reflectStep(); soundscape({ L, W, P, mode, hunters, room }, dt); tickMusic(danger >= 2 ? 1 : danger ? .3 : 0); tickFear(dt, mode === 'play' ? danger : 0, mode === 'menu' || mode === 'end');
  if (L.name === 'burrow' && !S.flags.ended && (mode === 'play' || mode === 'talk') && tickUpstairs(dt, P, mode === 'talk')) P.shake = Math.max(P.shake, .04);
  if (mode === 'talk') { const l = node.t[li]; if (chars >= l.length) { if ($('line').textContent !== l) $('line').textContent = l; } else { const pc = chars | 0; chars += dt * 52; if ((chars | 0) % 4 === 0 && pc !== (chars | 0) && chars < l.length) sfx(talkTo.tribe); $('line').textContent = l.slice(0, chars | 0); if (chars > l.length) $('line').textContent = l; } }
  if (mode !== 'title') { markers(); $('stam').firstChild.style.transform = `scaleX(${P.stam})`; const e = $('eye'), s = danger >= 2 ? 2 : danger > 0 ? 1 : 0, dark = P.lit < (e.dataset.d === '1' ? .45 : .32), hunt = hunters.some(h => h.state === 'search' && h.aware > .12), say = s === 2 ? 'Spotted!' : hunt ? 'Searching for you' : s ? 'Something noticed' : dark ? 'Hidden in the dark' : 'In the light'; e.dataset.s = s; e.dataset.d = dark ? 1 : 0; if ($('eyet').textContent !== say) $('eyet').textContent = say; $('lit').firstChild.style.transform = `scaleX(${P.lit})`; $('vig').classList.toggle('dark', dark && !!hunters.length); e.style.visibility = hunters.length || hawk ? 'visible' : 'hidden'; let h = ''; if (mode === 'play') for (const [c, m] of HINTS) if (c()) { h = m(); break; } if (h !== lastHint) $('hint').textContent = lastHint = h; }
  if (raw < .4) { frames++; fT += raw; } if (fT > 2.5) { const fps = frames / fT; if (pref.qual === 'auto' && !document.hidden && !testing) { const i = STEPS.indexOf(tier); rough = fps < 42 ? rough + 1 : 0; calm = fps > 57 ? calm + 1 : 0;
    if (rough > 1) { rough = 0; if (pic.squeeze > .8) { pic.squeeze -= .15; pic.w = 0; } else if (i > 1 || i === 1 && !slow) { if (i === 1) { slow = 9; setPx(Math.max(.6, px * .75)); } else setTier(STEPS[i - 1]); slow++; for (const h of hunters) if (h.giant) h.giant.torch.castShadow = false; } }
    else if (calm > 4 && pic.squeeze < 1 && slow < 3) { calm = 0; slow++; pic.squeeze = 1; pic.w = 0; } surf.uniforms.uScale.value = 1 / (TIERS[tier].scale * pic.squeeze); } frames = fT = 0; }
}
let testing = false;

/* ---------- start ---------- */
function begin(cont) {
  startAudio(); mute(pref.mute); setView(+document.querySelector('[name=v]:checked').value); S = cont ? Object.assign(fresh(), cont) : fresh(); $('title').hidden = true; $('hud').hidden = false; if (isTouch) setTouch(); $('touch').hidden = !isTouch; mode = 'play'; go(cont ? S.map : 'burrow', cont ? 'default' : 'start'); lock();
}
$('play').onclick = () => begin(null); $('cont').onclick = () => begin(saved);
async function boot() {
  const first = surf.ready(surfacesOf('burrow')); // all a new game needs: it starts in the burrow
  stockSounds();
  try { await Promise.race([Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.load('16px Figtree')]), new Promise(r => setTimeout(r, 2500))]); } catch { }
  $('sens').value = pref.sens; $('qual').value = pref.qual; mute(pref.mute); setView(pref.view); $(pref.view === 1 ? 'v1' : 'v3').checked = true; if (isTouch) document.body.classList.add('t'); applyQual();
  await first; hud(); window.__ready = true; $('play').disabled = false; $('play').textContent = saved ? 'New game' : 'Start as Pip'; $('cont').hidden = !saved; requestAnimationFrame(frame);
  // 4B behind the title is the largest place, so it comes in when it's ready, unless Pip has already set off
  await Promise.all([need('apartment'), surf.ready(surfacesOf('apartment'))]); if (mode !== 'title') return;
  build('apartment'); P.x = -40.5; P.z = -33.2; P.y = 11.05; $('view').style.opacity = 1;
}
window.claude?.hot?.snapshot?.(() => ({ save: mode === 'title' ? saved : S }));
if (window.claude?.hot?.ready) window.claude.hot.ready(d => { if (d?.save) saved = d.save; boot(); }); else boot();
window.__game = { G, P, W: () => W, get L() { return L; }, get S() { return S; }, set S(v) { S = v; }, get mode() { return mode; }, get hunters() { return hunters; }, get items() { return items; }, get npcs() { return npcs; }, go, step, keys, pref, setView, sniff, use, hurt, R, cam, pic, surf, still, seen: seen_, setTier, get tier() { return tier; }, get scene() { return scene; }, busy: packing, stats: () => ({ tier, tiles: surf.stats(), hidden: seen_.hidden, coarse: seen_.coarse, objects: seen_.list.length, stillShadows: still.drawn }), talk, test() { testing = true; } };
