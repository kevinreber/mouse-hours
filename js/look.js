// The look: worn surfaces, light shafts, contact shadows, bloom, grain and colour grading.
// Everything here is computed in shaders.
import * as THREE from 'three';
import { noise, NOISE_GLSL } from './surface.js';
import { Motion } from './motion.js';

/* ---------- worn surfaces ---------- */
export const det = { value: 1 }; // 0 turns surface detail off (Low graphics)
const NOISE = 'varying vec3 vWear; uniform float uDet;' + NOISE_GLSL;
// Adds stains, scratches and fine relief to a standard material.
// local: follow the model (animals, cars) instead of the world. amt: how dirty. bump: relief height in world units.
export function wear(m, { local = false, amt = 1, bump = .02, freq = 1 } = {}) {
  const f = v => v.toFixed(4);
  m.onBeforeCompile = s => {
    s.uniforms.uDet = det; s.uniforms.tNoise = noise.tNoise;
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
          vec3 q = vWear * ${f(freq)}, slope = wng(q * 2.7 + 4.).yzw * 2.16 + wng(q * 13.).yzw * 6.5; vec2 dh = vec2(dot(slope, dFdx(q)), dot(slope, dFdy(q))) * ${f(bump)};
          #ifdef USE_MAP
            float lum = dot(sampledDiffuseColor.rgb, vec3(.33)); dh += vec2(dFdx(lum), dFdy(lum)) * ${f(bump * 1.5)};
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
// One pixel that isn't a number would spread through the joined frames until the screen is black. Read from the bits, since
// some cards assume such values never happen and drop ordinary tests for them.
const BAD = 'bool bad(vec3 c){ return any(greaterThanEqual(floatBitsToUint(c) & 0x7fffffffu, uvec3(0x7f800000u))); }\n';

// joined frames are stored squeezed below 1, as brightness and two colour differences; open() undoes that
const DEC = `uniform float ex; vec3 open(vec3 c){ c = max(vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), 0.); return c / max(1. - max(c.r, max(c.g, c.b)), .004); }`;
// Quality steps. scale: how much of the screen's resolution is drawn before the frames are joined into a sharp one. pool: tiles
// along each side of the 4K pool. least: how far js/pace.js may shrink the picture when frames are slow. detail, steps: surface depth (js/surface.js). ao, dust: samples per pixel. shadow: map size.
export const TIERS = {
  low: { scale: 1, least: .65, taa: 0, pool: 0, detail: 0, steps: 0, ao: 0, dust: 0, shadow: 2048, fur: .5 },
  medium: { scale: .67, least: .55, taa: 1, pool: 12, detail: 2, steps: 5, ao: 5, dust: 4, shadow: 2048, fur: .75 },
  high: { scale: .77, least: .65, taa: 1, pool: 18, detail: 3, steps: 8, ao: 7, dust: 6, shadow: 2560, fur: 1 },
  ultra: { scale: 1, least: .5, taa: 1, pool: 24, detail: 3, steps: 12, ao: 10, dust: 8, shadow: 3072, fur: 1 },
};
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const HDR = { type: THREE.HalfFloatType, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F', depthBuffer: false }; // 4 bytes a pixel instead of 8

export class Picture {
  constructor(R) {
    this.R = R; this.tier = TIERS.high; this.frame = 0; this.fresh = true; this.squeeze = 1;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const rt = (o = HDR) => new THREE.WebGLRenderTarget(1, 1, o);
    this.main = new THREE.WebGLRenderTarget(1, 1, { ...HDR, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.ao = rt({ type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false }); this.lit = rt(); this.hist = [rt({ type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false }), rt({ type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false })]; this.b = [rt(), rt(), rt(), rt()]; this.size = new THREE.Vector2(); this.prev = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.inv = new THREE.Matrix4();
    const D = this.main.depthTexture; this.motion = new Motion(); this.list = [];
    // r: contact shadow, g: lit dust along the ray to each pixel, b: distance
    this.mAO = pass({ tD: U(D), tS: U(null), P: U(new THREE.Matrix4()), Pi: U(new THREE.Matrix4()), Vi: U(new THREE.Matrix4()), SM: U(new THREE.Matrix4()), px: U(new THREE.Vector2()), k: U(0), hasS: U(0) }, `
      #include <packing>
      ${BAD}uniform sampler2D tD, tS; uniform mat4 P, Pi, Vi, SM; uniform vec2 px; uniform float k, hasS;
      vec3 at(vec2 u){ u = (floor(u / px + .25) + .5) * px; vec4 p = Pi * vec4(vec3(u, textureLod(tD, u, 0.).x) * 2. - 1., 1.); return p.xyz / p.w; }
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){
        vec3 p = at(vUv); vec2 e = px;
        vec3 l = at(vUv - vec2(e.x, 0.)), r = at(vUv + vec2(e.x, 0.)), d = at(vUv - vec2(0., e.y)), u = at(vUv + vec2(0., e.y));
        vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p;
        vec3 n = cross(dx, dy); n /= max(length(n), 1e-9); float dist = -p.z, R = clamp(.35 + dist * .09, .35, 3.2), j = ign(gl_FragCoord.xy + 5.588238 * k), occ = 0.;
        if (dist < 160.) for (int i = 0; i < AO; i++) {
          float s = (float(i) + j) / float(AO), a = (float(i) + j) * 2.39996 + k * 1.7; vec2 o = vec2(cos(a), sin(a)) * s * R * vec2(P[0][0], P[1][1]) * .5 / dist;
          vec3 v = at(vUv + o) - p; float vv = dot(v, v);
          occ += max(0., dot(v, n) - .012 * dist - .01) / (vv + .04 * R) * R * (1. - smoothstep(R * R * .5, R * R * 1.6, vv));
        }
        float ao = clamp(1. - occ / float(AO) * 1.9, 0., 1.), dust = 0.;
        if (hasS > .5) {
          vec3 ro = (Vi * vec4(0., 0., 0., 1.)).xyz, w = (Vi * vec4(p, 1.)).xyz - ro; float L = min(length(w), 42.); w = normalize(w);
          for (int i = 0; i < DUST; i++) { float s = L * (float(i) + j) / float(DUST); vec4 c = SM * vec4(ro + w * s, 1.); vec3 q = c.xyz / c.w;
            if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1. && q.z < 1.) dust += step(q.z - .001, unpackRGBAToDepth(textureLod(tS, q.xy, 0.))); }
          dust = dust / float(DUST) * (1. - exp(-L * .035));
        }
        vec3 o = vec3(ao, dust, dist); gl_FragColor = vec4(bad(o) ? vec3(1., 0., 1e4) : o, 1.);
      }`, { defines: { AO: 7, DUST: 6 } });
    // adds both to the picture, keeping edges
    this.mLit = pass({ tC: U(this.main.texture), tA: U(this.ao.texture), tD: U(D), nf: U(new THREE.Vector2()), px: U(new THREE.Vector2()), sun: U(new THREE.Color()), dust: U(0) }, BAD + `
      uniform sampler2D tC, tA, tD; uniform vec2 nf, px; uniform vec3 sun; uniform float dust;
      void main(){ float d = textureLod(tD, vUv, 0.).x, z = nf.x * nf.y / (nf.y - d * (nf.y - nf.x)), W = 0.; vec2 s = vec2(0.);
        for (int i = 0; i < 4; i++) { vec3 a = textureLod(tA, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * px, 0.).rgb; float w = 1e-3 + max(0., 1. - abs(a.z - z) / (.12 * z + .05)); s += a.xy * w; W += w; }
        s /= W; vec3 c = textureLod(tC, vUv, 0.).rgb; if (bad(c)) { c = vec3(0.); float n = 0.; for (int i = 0; i < 4; i++) { vec3 a = textureLod(tC, vUv + (i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.)) * px, 0.).rgb; if (!bad(a)) { c += a; n++; } } c /= max(n, 1.); }
        gl_FragColor = vec4(min(c * mix(1., s.x, .9) + sun * s.y * dust, 64.), 1.); }`);
    // Joins this frame, drawn slightly off-centre, with the ones before it: smooth edges, full resolution from fewer pixels,
    // and steady fine detail. Old colour that no longer fits its surroundings is pulled back, so nothing leaves a trail.
    this.mJoin = pass({ tC: U(null), tD: U(D), tH: U(null), tV: U(this.motion.rt.texture), re: U(new THREE.Matrix4()), jit: U(new THREE.Vector2()), lo: U(new THREE.Vector2()), hi: U(new THREE.Vector2()), nf: U(new THREE.Vector2()), fresh: U(1), ex: U(1) }, BAD + `
      uniform sampler2D tC, tD, tH, tV; uniform mat4 re; uniform vec2 jit, lo, hi, nf; uniform float fresh, ex;
      vec3 enc(vec3 c){ c *= ex; c /= 1. + max(c.r, max(c.g, c.b)); return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
      vec3 dec(vec3 c){ c = vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); c = max(c, 0.); return c / max(1. - max(c.r, max(c.g, c.b)), .004) / ex; }
      void main(){
        vec2 p = (vUv + jit) * lo - .5, b = floor(p + .5), best = vec2(0.); vec3 m = vec3(0.), m2 = m, sum = m; float W = 0., near = 1., far = 0., conf = 0.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 q = clamp(ivec2(b) + ivec2(x, y), ivec2(0), ivec2(lo) - 1); vec3 c = texelFetch(tC, q, 0).rgb; c = enc(bad(c) ? vec3(0.) : c); float d = texelFetch(tD, q, 0).x; vec2 o = b + vec2(x, y) - p; float r = dot(o, o), w = exp(-2.9 * r); m += c; m2 += c * c; sum += c * w; W += w; conf = max(conf, w); far = max(far, d); if (d < near) { near = d; best = vec2(q); } }
        vec3 cur = sum / W; m /= 9.; vec3 sd = sqrt(max(m2 / 9. - m * m, 0.)); float z = nf.x * nf.y / (nf.y - near * (nf.y - nf.x)), zf = nf.x * nf.y / (nf.y - far * (nf.y - nf.x)), k0 = 1.;
        vec2 was = vUv; if (z > .62) { vec4 c = re * vec4(vUv * 2. - 1., near * 2. - 1., 1.); was = c.xy / c.w * .5 + .5; k0 = c.w; } // nearer than that are Pip's own whiskers and paws, which move with the view
        vec3 mv = texelFetch(tV, ivec2(best), 0).xyz; if (mv.z > 0. && !bad(mv)) { was = vUv - mv.xy; k0 = mv.z / max(z, .01); } // it moved by itself: follow it
        if (fresh > .5 || was.x < 0. || was.y < 0. || was.x > 1. || was.y > 1.) { gl_FragColor = vec4(cur, z); return; }
        vec2 h = was * hi, i = floor(h - .5) + .5, f = h - i, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2, t0 = (i - 1.) / hi, t3 = (i + 2.) / hi, t12 = (i + w2 / w12) / hi; // five-read cubic, so the old picture doesn't blur as it moves
        vec3 old = textureLod(tH, vec2(t12.x, t0.y), 0.).rgb * w12.x * w0.y + textureLod(tH, vec2(t0.x, t12.y), 0.).rgb * w0.x * w12.y + textureLod(tH, t12, 0.).rgb * w12.x * w12.y + textureLod(tH, vec2(t3.x, t12.y), 0.).rgb * w3.x * w12.y + textureLod(tH, vec2(t12.x, t3.y), 0.).rgb * w12.x * w3.y; old /= w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
        if (bad(old)) old = m; float move = length((was - vUv) * hi); vec3 e = sd * mix(1.6, 1., clamp(move * .2, 0., 1.)) + .0015, v = old - m; float k = max(max(abs(v.x / e.x), abs(v.y / e.y)), abs(v.z / e.z)); vec3 kept = k > 1. ? m + v / k : old;
        float a = mix(.035, .11, conf) * mix(1., 1.7, clamp(move * .1, 0., 1.)); a = max(a, clamp((k - 2.) * .05, 0., .25)); 
        float had = texelFetch(tH, ivec2(was * hi), 0).a; if (had < z * k0 * .93 - .05 || had > zf * k0 * 1.07 + .05) { a = max(a, .65); cur = mix(cur, m, .4); } // something else was here a moment ago: a walker or a taxi has moved
        vec3 o = mix(kept, cur, a); gl_FragColor = vec4(bad(o) ? m : o, z);
      }`);
    this.mBright = pass({ tC: U(null), px: U(new THREE.Vector2()), ex: U(1) }, DEC + `uniform sampler2D tC; uniform vec2 px;
      void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i += 2) for (int j = -1; j <= 1; j += 2) c += min(open(textureLod(tC, vUv + vec2(i, j) * px, 0.).rgb) * ex, 12.); c *= .25;
        float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.75, 2.2, m), 1.); }`);
    this.mBlur = pass({ tC: U(null), d: U(new THREE.Vector2()) }, `uniform sampler2D tC; uniform vec2 d;
      void main(){ vec3 c = texture2D(tC, vUv).rgb * .1964; c += (texture2D(tC, vUv + d * 1.41).rgb + texture2D(tC, vUv - d * 1.41).rgb) * .2969; c += (texture2D(tC, vUv + d * 3.29).rgb + texture2D(tC, vUv - d * 3.29).rgb) * .0945; c += (texture2D(tC, vUv + d * 5.2).rgb + texture2D(tC, vUv - d * 5.2).rgb) * .0104; gl_FragColor = vec4(c, 1.); }`);
    this.mOut = pass({ tC: U(null), tB: U(this.b[0].texture), tB2: U(this.b[2].texture), t: U(0), sat: U(.78), ex: U(1), px: U(new THREE.Vector2()) }, DEC + `
      uniform sampler2D tC, tB, tB2; uniform float t, sat; uniform vec2 px;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        vec2 c = vUv - .5; float r2 = dot(c, c); vec2 ca = c * r2 * .006;
        vec3 o = textureLod(tC, vUv, 0.).rgb, n = textureLod(tC, vUv + vec2(0., px.y), 0.).rgb, s = textureLod(tC, vUv - vec2(0., px.y), 0.).rgb, e = textureLod(tC, vUv + vec2(px.x, 0.), 0.).rgb, w = textureLod(tC, vUv - vec2(px.x, 0.), 0.).rgb;
        float lo = min(o.x, min(min(n.x, s.x), min(e.x, w.x))), hi = max(o.x, max(max(n.x, s.x), max(e.x, w.x))); o.x = clamp(o.x + (o.x * 4. - n.x - s.x - e.x - w.x) * .16, lo, hi); // sharpen, but never past the neighbours
        vec3 col = vec3(open(textureLod(tC, vUv + ca, 0.).rgb).r, open(o).g, open(textureLod(tC, vUv - ca, 0.).rgb).b);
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
  // Draw each frame at a share of the level's usual size. The joined picture keeps its full size and what it already holds,
  // so the change doesn't show as a jump.
  shrink(k) { this.squeeze = k; if (this.w && this.tier.taa) this.inner(); }
  inner() {
    const k = this.tier.scale * this.squeeze, lw = this.lw = Math.max(2, Math.round(this.w * k)), lh = this.lh = Math.max(2, Math.round(this.h * k)), ao = this.tier.ao;
    this.main.setSize(lw, lh); this.lit.setSize(ao ? lw : 1, ao ? lh : 1); this.ao.setSize(ao ? lw >> 1 : 1, ao ? lh >> 1 : 1);
  }
  resize() {
    const s = this.R.getDrawingBufferSize(this.size), w = Math.max(2, s.x), h = Math.max(2, s.y); this.w = w; this.h = h; this.fresh = true; if (!this.tier.taa) return;
    this.inner(); for (const t of this.hist) t.setSize(w, h);
    this.b[0].setSize(w >> 2, h >> 2); this.b[1].setSize(w >> 2, h >> 2); this.b[2].setSize(w >> 4, h >> 4); this.b[3].setSize(w >> 4, h >> 4);
  }
  setTier(t) { this.tier = t; det.value = t.taa ? 1 : 0; if (t.ao) { const d = this.mAO.defines; d.AO = t.ao; d.DUST = t.dust; this.mAO.needsUpdate = true; } this.w = 0; if (!t.taa) for (const r of [this.main, this.ao, this.lit, ...this.hist, ...this.b, this.motion.rt]) r.dispose(); }
  blit(m, to) { this.quad.material = m; this.R.setRenderTarget(to); this.R.render(this.qs, this.qc); }
  render(scene, cam, sun, t, look) {
    const R = this.R; if (!this.tier.taa) { R.setRenderTarget(null); R.render(scene, cam); return; }
    const s = R.getDrawingBufferSize(this.size); if (s.x !== this.w || s.y !== this.h) this.resize(); const w = this.lw, h = this.lh, n = this.frame++ % 32 + 1, jx = (halton(n, 2) - .5) / w, jy = (halton(n, 3) - .5) / h, P = cam.projectionMatrix, e = P.elements;
    cam.updateMatrixWorld(); this.vp.multiplyMatrices(P, cam.matrixWorldInverse); this.inv.copy(this.vp).invert(); this.mJoin.uniforms.re.value.multiplyMatrices(this.prev, this.inv);
    const e8 = e[8], e9 = e[9]; e[8] -= jx * 2; e[9] -= jy * 2; cam.projectionMatrixInverse.copy(P).invert(); // the picture shifts by a part of a pixel, differently every frame
    const auto = R.shadowMap.autoUpdate; R.setRenderTarget(this.main); R.render(scene, cam); R.shadowMap.autoUpdate = false; const sm = sun.shadow.map; let src = this.main;
    if (this.tier.ao) { const u = this.mAO.uniforms; u.P.value.copy(P); u.Pi.value.copy(cam.projectionMatrixInverse); u.Vi.value.copy(cam.matrixWorld); u.SM.value.copy(sun.shadow.matrix); u.tS.value = sm?.texture ?? null; u.hasS.value = sm && look.dust ? 1 : 0; u.px.value.set(1 / w, 1 / h); u.k.value = this.frame % 32; this.blit(this.mAO, this.ao);
      const l = this.mLit.uniforms; l.px.value.set(1 / w, 1 / h); l.nf.value.set(cam.near, cam.far); l.sun.value.copy(sun.color).multiplyScalar(sun.intensity); l.dust.value = look.dust || 0; this.blit(this.mLit, this.lit); src = this.lit; }
    this.motion.draw(R, scene, cam, this.list, this.vp, this.fresh ? this.vp : this.prev, this.main.depthTexture, w, h); e[8] = e8; e[9] = e9; cam.projectionMatrixInverse.copy(P).invert();
    const ex = R.toneMappingExposure, j = this.mJoin.uniforms, [a, b] = this.hist; j.tC.value = src.texture; j.tH.value = a.texture; j.jit.value.set(jx, jy); j.lo.value.set(w, h); j.hi.value.set(this.w, this.h); j.nf.value.set(cam.near, cam.far); j.fresh.value = this.fresh ? 1 : 0; j.ex.value = 1; this.blit(this.mJoin, b); this.hist = [b, a]; this.prev.copy(this.vp); this.fresh = false;
    const B = this.mBright.uniforms; B.tC.value = b.texture; B.px.value.set(1 / this.w, 1 / this.h); B.ex.value = ex; this.blit(this.mBright, this.b[0]);
    const bl = (a, b, x, y) => { const u = this.mBlur.uniforms; u.tC.value = a.texture; u.d.value.set(x / a.width, y / a.height); this.blit(this.mBlur, b); };
    bl(this.b[0], this.b[1], 1, 0); bl(this.b[1], this.b[0], 0, 1); bl(this.b[0], this.b[2], 1, 0); bl(this.b[2], this.b[3], 0, 1); bl(this.b[3], this.b[2], 1.6, 0); bl(this.b[2], this.b[3], 0, 1.6); bl(this.b[3], this.b[2], .6, .6);
    const o = this.mOut.uniforms; o.tC.value = b.texture; o.t.value = t; o.sat.value = look.sat ?? .78; o.ex.value = ex; o.px.value.set(1 / this.w, 1 / this.h);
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
