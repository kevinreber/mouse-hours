// The look: worn surfaces, light shafts, contact shadows, bloom, grain and colour grading.
// Everything is computed in shaders, so there are no image files to load.
import * as THREE from 'three';

/* ---------- worn surfaces ---------- */
const det = { value: 1 }; // 0 turns surface detail off (Low graphics)
const NOISE = `
varying vec3 vWear; uniform float uDet;
float wh(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float wn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float wRelief(vec3 q){ return wn(q * 2.7 + 4.) * .8 + wn(q * 13.) * .5; }`;
// Adds stains, scratches and fine relief to a standard material.
// local: follow the model (animals, cars) instead of the world. amt: how dirty. bump: relief height in world units.
export function wear(m, { local = false, amt = 1, bump = .02, freq = 1 } = {}) {
  const f = v => v.toFixed(4);
  m.onBeforeCompile = s => {
    s.uniforms.uDet = det;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWear;')
      .replace('#include <project_vertex>', `#include <project_vertex>\nvWear = ${local ? 'position' : '(modelMatrix * vec4(transformed, 1.)).xyz'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wBig = .5, wMid = .5, wFine = .5, wFade = 0.;
        if (uDet > .5) {
          vec3 q = vWear * ${f(freq)};
          wFade = 1. - smoothstep(.04, .3, length(fwidth(q)));
          wBig = wn(q * .23) * .6 + wn(q * .71 + 9.) * .4; wMid = wn(q * 2.7 + 4.); wFine = mix(.5, wn(q * 13.) * .6 + wn(q * 31.) * .4, wFade);
          float stain = smoothstep(.62, .8, wBig + (wMid - .5) * .3), speck = smoothstep(.8, .95, wn(q * 9.3 + wMid * 4. + 17.) * .8 + wFine * .25) * wFade;
          diffuseColor.rgb *= mix(1., mix(.58, 1.16, wBig) * mix(.8, 1.12, wMid) * mix(.78, 1.16, wFine) * (1. - .34 * stain) * (1. - .3 * speck), ${f(amt)});
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + ((wBig - .5) * .5 + (wMid - .5) * .3 + (wFine - .5) * .2) * ${f(amt)}, .07, 1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uDet > .5) {
          vec3 q = vWear * ${f(freq)}, qx = dFdx(q), qy = dFdy(q); float h0 = wRelief(q); vec2 dh = (vec2(wRelief(q + qx), wRelief(q + qy)) - h0) * ${f(bump)};
          #ifdef USE_MAP
            vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv); const vec3 G = vec3(.33);
            dh += (vec2(dot(texture2D(map, vMapUv + ux).rgb, G), dot(texture2D(map, vMapUv + uy).rgb, G)) - dot(sampledDiffuseColor.rgb, G)) * ${f(bump * 1.5)};
          #endif
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float d = dot(sx, r1);
          vec3 g = sign(d) * (dh.x * r1 + dh.y * r2) * wFade;
          normal = normalize(abs(d) * normal - g + normal * 1e-7);
        }`);
  };
  m.customProgramCacheKey = () => ['wear', local, amt, bump, freq].join();
  return m;
}

/* ---------- picture ---------- */
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const U = v => ({ value: v });

export class Picture {
  constructor(R) {
    this.R = R; this.level = 2; // 2: everything, 1: no contact shadows or shafts, 0: straight to screen
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const half = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.ao = half(); this.b = [half(), half(), half(), half()]; this.size = new THREE.Vector2();
    const D = this.main.depthTexture;
    // r: contact shadow, g: lit dust along the ray to each pixel
    this.mAO = pass({ tD: U(D), tS: U(null), P: U(new THREE.Matrix4()), Pi: U(new THREE.Matrix4()), Vi: U(new THREE.Matrix4()), SM: U(new THREE.Matrix4()), px: U(new THREE.Vector2()), t: U(0), hasS: U(0), side: U(.2) }, `
      #include <packing>
      uniform sampler2D tD, tS; uniform mat4 P, Pi, Vi, SM; uniform vec2 px; uniform float t, hasS, side;
      vec3 at(vec2 u){ vec4 p = Pi * vec4(vec3(u, texture2D(tD, u).x) * 2. - 1., 1.); return p.xyz / p.w; }
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){
        vec3 p = at(vUv); vec2 e = px;
        vec3 l = at(vUv - vec2(e.x, 0.)), r = at(vUv + vec2(e.x, 0.)), d = at(vUv - vec2(0., e.y)), u = at(vUv + vec2(0., e.y));
        vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p;
        vec3 n = normalize(cross(dx, dy)); float dist = -p.z, R = clamp(.35 + dist * .09, .35, 3.2), j = ign(gl_FragCoord.xy), occ = 0.;
        if (dist < 160.) for (int i = 0; i < 14; i++) {
          float k = (float(i) + j) / 14., a = (float(i) + j) * 2.39996; vec2 o = vec2(cos(a), sin(a)) * k * R * vec2(P[0][0], P[1][1]) * .5 / dist;
          vec3 v = at(vUv + o) - p; float vv = dot(v, v);
          occ += max(0., dot(v, n) - .012 * dist - .01) / (vv + .04 * R) * R * (1. - smoothstep(R * R * .5, R * R * 1.6, vv));
        }
        float ao = clamp(1. - occ / 14. * 1.9, 0., 1.), dust = 0.;
        if (hasS > .5) {
          vec3 ro = (Vi * vec4(0., 0., 0., 1.)).xyz, w = (Vi * vec4(p, 1.)).xyz - ro; float L = min(length(w), 42.); w = normalize(w);
          for (int i = 0; i < 14; i++) { float s = L * (float(i) + j) / 14.; vec4 c = SM * vec4(ro + w * s, 1.); vec3 q = c.xyz / c.w;
            if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1. && q.z < 1.) dust += step(q.z - .001, unpackRGBAToDepth(texture2D(tS, q.xy))); }
          dust = dust / 14. * (1. - exp(-L * .035));
        }
        gl_FragColor = vec4(ao, dust, 0., 1.);
      }`);
    this.mBright = pass({ tC: U(null), px: U(new THREE.Vector2()), ex: U(1) }, `uniform sampler2D tC; uniform vec2 px; uniform float ex;
      void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i += 2) for (int j = -1; j <= 1; j += 2) c += min(texture2D(tC, vUv + vec2(i, j) * px).rgb * ex, 12.); c *= .25;
        float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.75, 2.2, m), 1.); }`);
    this.mBlur = pass({ tC: U(null), d: U(new THREE.Vector2()) }, `uniform sampler2D tC; uniform vec2 d;
      void main(){ vec3 c = texture2D(tC, vUv).rgb * .1964; c += (texture2D(tC, vUv + d * 1.41).rgb + texture2D(tC, vUv - d * 1.41).rgb) * .2969; c += (texture2D(tC, vUv + d * 3.29).rgb + texture2D(tC, vUv - d * 3.29).rgb) * .0945; c += (texture2D(tC, vUv + d * 5.2).rgb + texture2D(tC, vUv - d * 5.2).rgb) * .0104; gl_FragColor = vec4(c, 1.); }`);
    this.mOut = pass({ tC: U(this.main.texture), tA: U(this.ao.texture), tB: U(this.b[0].texture), tB2: U(this.b[2].texture), tD: U(D), px: U(new THREE.Vector2()), t: U(0), full: U(1), sun: U(new THREE.Color()), dust: U(0), sat: U(.78), ex: U(1), nf: U(new THREE.Vector2()) }, `
      uniform sampler2D tC, tA, tB, tB2, tD; uniform vec2 px, nf; uniform float t, full, dust, sat, ex; uniform vec3 sun;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float lin(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
      void main(){
        vec2 c = vUv - .5; float r2 = dot(c, c); vec2 ca = c * r2 * .006;
        vec3 col = vec3(texture2D(tC, vUv + ca).r, texture2D(tC, vUv).g, texture2D(tC, vUv - ca).b);
        if (full > .5) {
          float z = lin(texture2D(tD, vUv).x), W = 0.; vec2 s = vec2(0.);
          for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) { vec2 u = vUv + (vec2(i, j) + .5) * px * 2.; float k = 1e-3 + max(0., 1. - abs(lin(texture2D(tD, u).x) - z) / (.12 * z + .05)); s += texture2D(tA, u).rg * k; W += k; }
          s /= W; col *= mix(1., s.x, .9); col += sun * s.y * dust;
        }
        col += (texture2D(tB, vUv).rgb * .3 + texture2D(tB2, vUv).rgb * .36) / ex;
        float l = dot(col, vec3(.2126, .7152, .0722)); col = max(mix(vec3(l), col, sat), 0.);
        col *= mix(vec3(1.05, .98, .88), vec3(1.05, 1., .93), smoothstep(0., .6, l)); // brown shadows, warm whites
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb *= 1. - smoothstep(.12, .62, r2) * .62;
        float g = hash(gl_FragCoord.xy + fract(t) * 917.) + hash(gl_FragCoord.xy * 1.37 + fract(t * 1.7) * 531.) - 1.;
        gl_FragColor.rgb += g * mix(.034, .016, sqrt(clamp(l * ex, 0., 1.)));
      }`, { toneMapped: true });
  }
  resize() {
    const s = this.R.getDrawingBufferSize(this.size), w = Math.max(2, s.x), h = Math.max(2, s.y); this.main.setSize(w, h); this.ao.setSize(w >> 1, h >> 1);
    this.b[0].setSize(w >> 2, h >> 2); this.b[1].setSize(w >> 2, h >> 2); this.b[2].setSize(w >> 4, h >> 4); this.b[3].setSize(w >> 4, h >> 4); this.w = w; this.h = h;
  }
  setLevel(l) { this.level = l; det.value = l > 0 ? 1 : 0; }
  blit(m, to) { this.quad.material = m; this.R.setRenderTarget(to); this.R.render(this.qs, this.qc); }
  render(scene, cam, sun, t, look) {
    const R = this.R; if (!this.level) { R.setRenderTarget(null); R.render(scene, cam); return; }
    const s = R.getDrawingBufferSize(this.size); if (s.x !== this.w || s.y !== this.h) this.resize();
    const auto = R.shadowMap.autoUpdate; R.setRenderTarget(this.main); R.render(scene, cam); R.shadowMap.autoUpdate = false;
    const full = this.level > 1, w = this.w, h = this.h, sm = sun.shadow.map;
    if (full) { const u = this.mAO.uniforms; u.P.value.copy(cam.projectionMatrix); u.Pi.value.copy(cam.projectionMatrixInverse); u.Vi.value.copy(cam.matrixWorld); u.SM.value.copy(sun.shadow.matrix); u.tS.value = sm?.texture ?? null; u.hasS.value = sm && look.dust ? 1 : 0; u.px.value.set(1 / w, 1 / h); this.blit(this.mAO, this.ao); }
    const ex = R.toneMappingExposure, B = this.mBright.uniforms; B.tC.value = this.main.texture; B.px.value.set(1 / w, 1 / h); B.ex.value = ex; this.blit(this.mBright, this.b[0]);
    const bl = (a, b, x, y) => { const u = this.mBlur.uniforms; u.tC.value = a.texture; u.d.value.set(x / a.width, y / a.height); this.blit(this.mBlur, b); };
    bl(this.b[0], this.b[1], 1, 0); bl(this.b[1], this.b[0], 0, 1); bl(this.b[0], this.b[2], 1, 0); bl(this.b[2], this.b[3], 0, 1); bl(this.b[3], this.b[2], 1.6, 0); bl(this.b[2], this.b[3], 0, 1.6); bl(this.b[3], this.b[2], .6, .6);
    const o = this.mOut.uniforms; o.px.value.set(1 / w, 1 / h); o.t.value = t; o.full.value = full ? 1 : 0; o.sun.value.copy(sun.color).multiplyScalar(sun.intensity); o.dust.value = look.dust || 0; o.sat.value = look.sat ?? .78; o.ex.value = ex; o.nf.value.set(cam.near, cam.far);
    this.blit(this.mOut, null); R.shadowMap.autoUpdate = auto;
  }
}

/* ---------- dust in the air ---------- */
export function motes(tex, n = 420) {
  const p = new Float32Array(n * 3).map(() => Math.random() * 26), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: U(0), c: U(new THREE.Vector3()), map: U(tex), tS: U(null), SM: U(new THREE.Matrix4()), hasS: U(0), col: U(new THREE.Color()), h: U(1) },
    vertexShader: `uniform float t, h; uniform vec3 c; uniform mat4 SM; varying vec3 s; varying float a;
      void main(){ vec3 q = position + vec3(sin(t * .23 + position.y) * .8, sin(t * .17 + position.x * 2.) * .7 - t * .05, cos(t * .2 + position.z) * .8); q = mod(q - c, 26.) - 13. + c; vec4 v = viewMatrix * vec4(q, 1.); vec4 k = SM * vec4(q, 1.); s = k.xyz / k.w; float d = -v.z; a = smoothstep(.6, 2.5, d) * (1. - smoothstep(7., 13., d)); gl_Position = projectionMatrix * v; gl_PointSize = min(h * (.012 + .018 * fract(position.x * 7.)) / max(d, .1), 14.); }`,
    fragmentShader: `#include <packing>
      uniform sampler2D map, tS; uniform float hasS; uniform vec3 col; varying vec3 s; varying float a;
      void main(){ float lit = hasS > .5 ? step(s.z - .001, unpackRGBAToDepth(texture2D(tS, s.xy))) : .4; gl_FragColor = vec4(col * texture2D(map, gl_PointCoord).a * a * (lit * .5 + .012), 1.); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false;
  o.userData.tick = (t, at, sun, h) => { const u = m.uniforms; u.t.value = t; u.c.value.copy(at); u.SM.value.copy(sun.shadow.matrix); u.tS.value = sun.shadow.map?.texture ?? null; u.hasS.value = sun.shadow.map ? 1 : 0; u.col.value.copy(sun.color).multiplyScalar(Math.min(sun.intensity, 5)); u.h.value = h; };
  return o;
}
