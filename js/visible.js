// What can be seen. Every few frames a small visibility buffer is drawn: for each pixel, which object is there and which
// surface tile it needs. Read back a frame or two later, it tells the tile streamer what to fetch and lets everything that
// is hidden behind something else be skipped. Shadows of still things are kept between frames.
import * as THREE from 'three';
import { idMaterial, ids, tiled, tickSurface, surfaces } from './surface.js';

const DIV = 8, EVERY = 3, HOLD = 8, NEAR = 16; // buffer size divider, frames between passes, passes an object stays on after it was last seen, always-drawn distance
// Coarser versions of a mesh that reuse its points: points that fall in the same small cell become one, and triangles that
// collapse are dropped. Quick enough to do while playing, and it works on walking people and animals too.
export function coarser(g, cells) {
  const p = g.attributes.position, n = p.count, I = g.index, b = g.boundingSphere, s = b.radius * 2 / cells, N = g.attributes.normal, map = new Map(), to = new Uint32Array(n), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).sub(b.center).divideScalar(s); const a = N ? (N.getX(i) > .3 ? 1 : N.getX(i) < -.3 ? 2 : 0) + (N.getY(i) > .3 ? 3 : N.getY(i) < -.3 ? 6 : 0) + (N.getZ(i) > .3 ? 9 : N.getZ(i) < -.3 ? 18 : 0) : 0, k = ((Math.floor(v.x) + 512) * 1048576 + (Math.floor(v.y) + 512) * 1024 + Math.floor(v.z) + 512) * 32 + a, o = map.get(k); if (o === undefined) map.set(k, i); to[i] = o ?? i; }
  const out = [], c = I ? I.count : n; for (let i = 0; i < c; i += 3) { const a = to[I ? I.getX(i) : i], d = to[I ? I.getX(i + 1) : i + 1], e = to[I ? I.getX(i + 2) : i + 2]; if (a !== d && d !== e && a !== e) out.push(a, d, e); }
  const q = g.isInstancedBufferGeometry ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.morphAttributes = g.morphAttributes; q.setIndex(n < 65536 ? new THREE.BufferAttribute(new Uint16Array(out), 1) : new THREE.BufferAttribute(new Uint32Array(out), 1)); q.boundingSphere = b; q.boundingBox = g.boundingBox; if (g.isInstancedBufferGeometry) q.instanceCount = g.instanceCount; return q;
}
// Mostly air inside its outline (a string of lights, a railing): the small buffer can miss all of it, so it is never skipped.
const THIN = new WeakMap(), sparse = g => {
  let t = THIN.get(g); if (t !== undefined) return t; const p = g.attributes.position, I = g.index, n = I ? I.count : p.count, step = Math.max(1, Math.ceil(n / 30000)) * 3, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), v = (w, i) => w.fromBufferAttribute(p, I ? I.getX(i) : i); let s = 0;
  for (let i = 0; i + 2 < n; i += step) { v(a, i); v(b, i + 1).sub(a); v(c, i + 2).sub(a); s += b.cross(c).length() / 2; } if (!g.boundingSphere) g.computeBoundingSphere(); t = s * step / 3 < g.boundingSphere.radius ** 2 * .1; THIN.set(g, t); return t; };
const LODS = new WeakMap(), CELLS = [0, 72, 30]; // one set per mesh shape, shared by everything that uses it
export class Visible {
  constructor(R) {
    this.R = R; this.rt = new THREE.WebGLRenderTarget(8, 8, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.cam = new THREE.PerspectiveCamera(); this.n = 0; this.pass = 0; this.busy = false; this.on = true; this.list = []; this.all = []; this.frustum = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.v = new THREE.Vector3(); this.hidden = 0; this.epoch = 0;
    this.back = new THREE.Object3D(); this.back.isLOD = true; this.back.autoUpdate = true; this.back.update = () => this.restore(); // three.js calls update() once it has listed what to draw, just before it draws shadows
  }
  reset(scene) { for (const o of this.all) { const s = LODS.get(o.userData.lod); if (s) { for (const g of s) if (g && g !== o.userData.lod) g.dispose(); LODS.delete(o.userData.lod); } } this.scene = scene; this.epoch++; this.list = []; this.all = []; this.pass = 0; this.known = new WeakSet(); this.grab(); }
  // find new objects; transparent things and fur layers are left out of the buffer
  grab() {
    const this0 = this; this.scene.traverse(o => {
      if (!o.isMesh || this.known.has(o)) return; this.known.add(o); this.all.push(o); const m = [o.material].flat()[0], id = this.list.length + 1, d = o.userData; if (o.userData.layerOnly || m.transparent || m.depthWrite === false || m.isShaderMaterial) { o.layers.enable(0); d.skip = true; return; }
      d.vid = id; d.seen = 1e9; d.thin = o.isInstancedMesh || o.geometry.isInstancedBufferGeometry || m.isMeshBasicMaterial || sparse(o.geometry); /* plain glowing things are tiny and cost nothing */ this.list.push(o); const t = o.geometry.attributes.tuv ? 1 : 0, old = o.userData.hooked || o.onBeforeRender; d.hooked = old;
      o.onBeforeRender = function (R, S, c, g, mat, grp) { if (S.overrideMaterial && mat.uniforms?.uId) { ids.value = d.vid; tiled.value = t; mat.uniformsNeedUpdate = true; } else if (S.overrideMaterial && mat.uniforms?.uPrev) this0.motion?.set(o, mat); old.call(this, R, S, c, g, mat, grp); };
    });
  }
  // the small picture, a little wider than the view so turning the head finds its objects ready
  draw(cam, rehearse) {
    if (!this.on || !rehearse && (this.busy || this.n++ % EVERY)) return; const R = this.R, s = R.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(8, Math.ceil(s.x / DIV)), h = Math.max(8, Math.ceil(s.y / DIV)), c = this.cam; if (this.rt.width !== w || this.rt.height !== h) { this.rt.setSize(w, h); this.buf = new Uint8Array(w * h * 4); }
    if (this.n % 30 === 1 && !rehearse) this.grab(); this.mat ||= idMaterial(); c.copy(cam, false); c.fov = Math.min(120, cam.fov * 1.12); c.updateProjectionMatrix(); c.projectionMatrix.elements[8] += (this.pass * .618 % 1 - .5) * 2 / w; c.projectionMatrix.elements[9] += (this.pass * .755 % 1 - .5) * 2 / h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false;
    const S = this.scene, bg = S.background, fog = S.fog, off = []; for (const o of S.children) if (o.userData.skip && o.visible) { o.visible = false; off.push(o); } this.scene.traverseVisible(o => { if ((o.userData.skip || o.isSprite || o.isPoints || o.isLine) && o.visible) off.push(o); }); for (const o of off) o.visible = false;
    const keep = [R.getRenderTarget(), R.shadowMap.autoUpdate, R.autoClear], us = this.mat.uniforms.uScale, old = us.value, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); us.value = DIV * .9; S.background = null; S.fog = null; S.overrideMaterial = this.mat; R.shadowMap.autoUpdate = false; R.autoClear = true; R.setClearColor(0, 0);
    R.setRenderTarget(this.rt); R.render(S, c); R.setRenderTarget(keep[0]); R.shadowMap.autoUpdate = keep[1]; R.autoClear = keep[2]; R.setClearColor(cc, ca); S.overrideMaterial = null; S.background = bg; S.fog = fog; us.value = old; for (const o of off) o.visible = true;
    if (rehearse) return; const view = this.m4.clone().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), ep = this.epoch; this.busy = true;
    R.readRenderTargetPixelsAsync(this.rt, 0, 0, w, h, this.buf).then(() => { this.busy = false; if (ep === this.epoch) this.read(view); }).catch(() => { this.busy = false; });
  }
  read(view) {
    const B = new Uint32Array(this.buf.buffer), want = new Map(), seen = new Map(), P = ++this.pass;
    for (let i = 0; i < B.length; i++) { const v = B[i]; if (!v) continue; const id = v >>> 16, t = v & 65535; if (id) seen.set(id, (seen.get(id) || 0) + 1); if ((t >> 4 & 3) < 3) want.set(t, (want.get(t) || 0) + 1); }
    surfaces.ask(want); this.frustum.setFromProjectionMatrix(view);
    for (const o of this.list) { const d = o.userData; if (seen.has(d.vid)) d.seen = P; else if (d.seen > P || !this.frustum.intersectsObject(o)) d.seen = P; } // out of view counts as seen: it must be ready when the head turns
  }
  // hide what the last buffers never showed; restore() undoes it before shadows are drawn
  // coarser shapes for things that are small on screen: the change stays under one pixel
  lod(cam, height) {
    const e = cam.position, f = height / (2 * Math.tan(cam.fov * Math.PI / 360)); let made = 0; this.coarse = 0;
    for (const o of this.all) { if (!o.visible) continue; const d = o.userData; if (d.lod === undefined) { const g = o.geometry, n = (g.index || g.attributes.position)?.count || 0; d.lod = n > 3600 && !Array.isArray(o.material) && !g.groups.length && !g.attributes.tuv ? g : null; if (d.lod && !g.boundingSphere) g.computeBoundingSphere(); } if (!d.lod) continue;
      if (o.isSkinnedMesh && !o.boundingSphere) o.computeBoundingSphere(); /* a body can be far bigger on its bones than as it was stored */ const b = o.boundingSphere || d.lod.boundingSphere, k = o.matrixWorld.getMaxScaleOnAxis(), r = b.radius * k * f / Math.max(.1, this.v.copy(b.center).applyMatrix4(o.matrixWorld).distanceTo(e) - b.radius * k * .5); let l = r * 2 / CELLS[2] < 1 ? 2 : r * 2 / CELLS[1] < 1 ? 1 : 0;
      if (l) { let s = LODS.get(d.lod); if (!s) LODS.set(d.lod, s = [d.lod]); if (!s[l]) { if (made) l = 0; else { s[l] = coarser(d.lod, CELLS[l]); made++; } } this.coarse++; if (l) { o.geometry = s[l]; continue; } } o.geometry = d.lod; }
  }
  // the buffer moves a little every time, so narrow things are found too
  cull(cam) {
    this.hidden = 0; if (!this.on) return; const e = cam.position;
    for (const o of this.list) { const d = o.userData; d.hid = false; if (!o.visible || d.thin || d.seen > this.pass || this.pass - d.seen < HOLD) continue; const b = o.boundingSphere || o.geometry.boundingSphere; if (!b || this.v.copy(b.center).applyMatrix4(o.matrixWorld).distanceTo(e) - b.radius * o.matrixWorld.getMaxScaleOnAxis() < NEAR) continue; d.hid = true; o.visible = false; this.hidden++; }
    this.scene.children.at(-1) !== this.back && this.scene.add(this.back);
  }
  restore() { for (const o of this.list) if (o.userData.hid) o.visible = true; }
}

/* ---------- shadows ---------- */
// The sun's shadow map is drawn in two parts: still things into a copy that is only redrawn when Pip has moved a few
// units, and moving things on top of that copy every frame.
export class StillShadows {
  constructor(R) {
    this.R = R; const clear = R.clear; this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide }); this.drawn = 0; this.on = true; this.m = new THREE.Matrix4(); this.v = new THREE.Vector3();
    R.clear = (...a) => { const m = this.sun?.shadow.map; const t = m && R.getRenderTarget() === m && this.ok; if (this.still) for (const o of this.still) o.castShadow = !t; if (t) this.copy(m); else clear.apply(R, a); }; // the giant's torch still needs every shadow
  }
  reset(scene, sun) { this.scene = scene; this.sun = sun; this.ok = false; this.key = null; this.keep?.dispose(); this.keep = null; this.still = null; this.set = null; this.old = this.next = null; }
  // call after the sun has moved. key changes when the area covered changes.
  update(key) {
    const sun = this.sun, sh = sun.shadow; if (!this.on || !sh.map || key === this.key) return; const R = this.R, S = this.scene; if (!this.keep) this.keep = sh.map.clone();
    if (!this.still) { this.still = []; S.traverse(o => { const m = o.material; if (o.isMesh && o.userData.still && o.castShadow && !m.alphaTest && !m.transparent && m.side === THREE.FrontSide) this.still.push(o); }); }
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sh.updateMatrices(sun); const on = new Set(this.still), off = []; S.traverse(o => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && !on.has(o) && o.visible) off.push(o); }); for (const o of off) o.visible = false;
    const keep = [R.getRenderTarget(), R.shadowMap.autoUpdate, R.getClearColor(new THREE.Color()), R.getClearAlpha(), S.background, S.fog, S.matrixWorldAutoUpdate]; R.shadowMap.autoUpdate = false; S.overrideMaterial = this.depth; S.background = null; S.fog = null; R.setClearColor(0xffffff, 1); R.setRenderTarget(this.keep); R.render(S, sh.camera);
    R.setRenderTarget(keep[0]); R.shadowMap.autoUpdate = keep[1]; R.setClearColor(keep[2], keep[3]); S.overrideMaterial = null; S.background = keep[4]; S.fog = keep[5]; for (const o of off) o.visible = true; this.key = key; this.ok = true; this.drawn++; this.old = null;
  }
  // Where moving things fall on the map, so only those corners need their still shadows put back.
  move(all) {
    if (!this.ok || !this.on) return; const c = this.sun.shadow.camera, W = this.keep.width, m = this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), k = c.projectionMatrix.elements[0] * W / 2, R = []; const on = this.set ||= new Set(this.still);
    for (const o of all) { if (on.has(o) || !o.castShadow || !o.visible) continue; if (o.isInstancedMesh || o.isSkinnedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); } else if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const b = o.boundingSphere || o.geometry.boundingSphere; this.v.copy(b.center).applyMatrix4(o.matrixWorld).applyMatrix4(m); const r = (b.radius * o.matrixWorld.getMaxScaleOnAxis() * 1.5 + 1) * k, x = (this.v.x + 1) * W / 2, y = (this.v.y + 1) * W / 2, q = [Math.max(0, x - r | 0), Math.max(0, y - r | 0), Math.min(W, Math.ceil(x + r)), Math.min(W, Math.ceil(y + r))]; if (q[2] <= q[0] || q[3] <= q[1]) continue;
      for (let i = 0; i < R.length; i++) { const s = R[i]; if (q[0] < s[2] && q[2] > s[0] && q[1] < s[3] && q[3] > s[1]) { q[0] = Math.min(q[0], s[0]); q[1] = Math.min(q[1], s[1]); q[2] = Math.max(q[2], s[2]); q[3] = Math.max(q[3], s[3]); R.splice(i, 1); i = -1; } } R.push(q); }
    this.next = R;
  }
  copy(map) { const gl = this.R.getContext(), p = this.R.properties, a = p.get(this.keep).__webglFramebuffer, b = p.get(map).__webglFramebuffer, w = map.width, h = map.height; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b); gl.disable(gl.SCISSOR_TEST); for (const [x, y, X, Y] of this.old || [[0, 0, w, h]]) gl.blitFramebuffer(x, y, X, Y, x, y, X, Y, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); this.old = this.next; this.R.state.bindFramebuffer(gl.FRAMEBUFFER, null); this.R.state.bindFramebuffer(gl.FRAMEBUFFER, b); }
}
export { tickSurface };
