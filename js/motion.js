// Where each moving thing was a frame ago. Joining frames (js/look.js) needs it: without it a walker, a mouse's face or a
// passing taxi would be mixed with the street behind it and turn to mush. Only things that moved are drawn.
import * as THREE from 'three';
const U = v => ({ value: v }), LAYER = 7, empty = new THREE.DataTexture(new Float32Array(16 * 4), 4, 4, THREE.RGBAFormat, THREE.FloatType); empty.needsUpdate = true;
export class Motion {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.n = 0; this.was = new WeakMap(); this.bones = new WeakMap(); this.count = 0; this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(LAYER); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.at = new THREE.Vector2();
    // xy: how far it moved on screen, z: how far away it was, 0 where nothing moved
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uPrev: U(new THREE.Matrix4()), tPrev: U(empty), A: U(new THREE.Matrix4()), B: U(new THREE.Matrix4()), tD: U(null), nf: U(new THREE.Vector2()) },
      vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        attribute vec4 aMat; uniform mat4 uPrev, A, B; uniform highp sampler2D tPrev; out vec4 a, b; out float zz, fur;
        mat4 old(float i){ int j = int(i) * 4, s = textureSize(tPrev, 0).x; return mat4(texelFetch(tPrev, ivec2(j % s, j / s), 0), texelFetch(tPrev, ivec2((j + 1) % s, (j + 1) / s), 0), texelFetch(tPrev, ivec2((j + 2) % s, (j + 2) / s), 0), texelFetch(tPrev, ivec2((j + 3) % s, (j + 3) / s), 0)); }
        void main(){
          #include <skinbase_vertex>
          #include <begin_vertex>
          fur = aMat.x; transformed += normal * fur * .8; vec4 o = vec4(transformed, 1.); // out to the tips of the fur
          #ifdef USE_INSTANCING
            o = instanceMatrix * o;
          #endif
          #ifdef USE_SKINNING
            vec4 s = bindMatrix * o; o = old(skinIndex.x) * s * skinWeight.x + old(skinIndex.y) * s * skinWeight.y + old(skinIndex.z) * s * skinWeight.z + old(skinIndex.w) * s * skinWeight.w;
          #endif
          #include <skinning_vertex>
          #include <project_vertex>
          vec4 w = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            w = instanceMatrix * w;
          #endif
          a = A * modelMatrix * w; b = B * uPrev * o; zz = -mvPosition.z; }`,
      fragmentShader: `uniform highp sampler2D tD; uniform vec2 nf; in vec4 a, b; in float zz, fur; out vec4 o;
        void main(){ float d = texelFetch(tD, ivec2(gl_FragCoord.xy), 0).x, z = nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); if (abs(z - zz) > .12 + fur * 4. + z * .015) discard; // something else is in front, or only air between the hairs
          o = vec4((a.xy / a.w - b.xy / max(b.w, 1e-3)) * .5, max(b.w, 1e-3), 1.); }` });
    this.m.userData.shared = true;
  }
  // called for each object just before it is drawn
  set(o, mat) { const u = mat.uniforms, e = this.was.get(o); u.uPrev.value = e && e.ok ? e.p : this.now(o, this.tmp ||= new THREE.Matrix4()); u.tPrev.value = o.isSkinnedMesh ? this.skin(o.skeleton).tex : empty; mat.uniformsNeedUpdate = true; }
  now(o, m) { return o.isSkinnedMesh ? m.multiplyMatrices(o.matrixWorld, o.bindMatrixInverse) : m.copy(o.matrixWorld); }
  skin(s) { let b = this.bones.get(s); if (!b) { if (!s.boneTexture) s.computeBoneTexture(); const w = s.boneTexture.image.width, data = new Float32Array(s.boneMatrices); this.bones.set(s, b = { tex: new THREE.DataTexture(data, w, w, THREE.RGBAFormat, THREE.FloatType), data, n: -9 }); b.tex.needsUpdate = true; } return b; }
  // list: what js/visible.js knows. now, before: the whole view without the small shifts between frames.
  draw(R, scene, cam, list, now, before, depth, w, h) {
    const n = ++this.n, go = []; if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    for (const o of list) {
      if (!o.visible || o.userData.hid) continue; let e = this.was.get(o); if (!e) this.was.set(o, e = { p: new THREE.Matrix4(), q: new THREE.Matrix4(), n: -9, ok: false });
      const a = o.matrixWorld.elements, b = e.q.elements, far = Math.abs(a[12] - b[12]) + Math.abs(a[13] - b[13]) + Math.abs(a[14] - b[14]); e.ok = e.n === n - 1 && far < 8; // not one that was just hidden, or put somewhere else
      let moved = o.isSkinnedMesh || far > 1e-5; if (!moved) for (let i = 0; i < 11; i++) if (Math.abs(a[i] - b[i]) > 1e-6) { moved = true; break; }
      if (moved) go.push(o); if (o.isSkinnedMesh) { const s = this.skin(o.skeleton); if (s.n < n - 1) { s.data.set(o.skeleton.boneMatrices); s.tex.needsUpdate = true; } s.n = n; } e.n = n;
    }
    this.count = go.length; const c = this.cam, u = this.m.uniforms; c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.matrixWorld.copy(cam.matrixWorld); c.matrixWorldInverse.copy(cam.matrixWorldInverse); u.A.value.copy(now); u.B.value.copy(before); u.tD.value = depth; u.nf.value.set(cam.near, cam.far);
    const bg = scene.background, fog = scene.fog, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), sh = R.shadowMap.autoUpdate; scene.background = null; scene.fog = null; scene.overrideMaterial = this.m; R.shadowMap.autoUpdate = false; R.setClearColor(0, 0); R.setRenderTarget(this.rt);
    if (go.length) { for (const o of go) o.layers.enable(LAYER); R.render(scene, c); for (const o of go) o.layers.disable(LAYER); } else R.clear();
    scene.overrideMaterial = null; scene.background = bg; scene.fog = fog; R.shadowMap.autoUpdate = sh; R.setClearColor(cc, ca);
    const done = new Set(); for (const o of go) { const e = this.was.get(o); this.now(o, e.p); e.q.copy(o.matrixWorld); if (o.isSkinnedMesh && !done.has(o.skeleton)) { done.add(o.skeleton); const s = this.skin(o.skeleton); s.data.set(o.skeleton.boneMatrices); s.tex.needsUpdate = true; } }
  }
}
