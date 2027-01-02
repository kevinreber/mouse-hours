// The one material that draws every static surface: streamed 4K scans (js/vt.js) with real depth, self-shadowing and
// analytic fine grain. What a surface is made of travels with each vertex, so a whole block of the map is one draw.
import * as THREE from 'three';
import { LAYERS, VT_GLSL, Surfaces } from './vt.js';

// size: game units per repeat. depth: relief in game units. rough, metal. amt: dirt.
// mix: 1 scatters random patches (loose materials), 2 slides whole rows sideways (planks, brick courses), 0 leaves the pattern alone.
const F = (size, depth, rough, metal, amt, mix = 0, row = 0) => ({ size, depth, rough, metal, amt, mix, row });
export const FAMILY = {
  wood: F(14, .05, 1, 0, .5, 2, .1604), grain: F(12, .025, 1, 0, .5, 2, .3091), tile: F(14, .07, 1, 0, .5), subtile: F(12, .07, 1, 0, .6), brick: F(12.5, .13, 1, 0, .55, 2, .9958), concrete: F(24, .07, 1, 0, .5), asphalt: F(13, .1, 1, 0, .5, 1), grass: F(18, .34, 1, 0, .5, 1),
  snow: F(20, .2, 1, 0, .3, 1), plaster: F(25, .05, 1, 0, .5, 1), fabric: F(5, .03, 1, 0, .5, 1), marble: F(20, .012, 1, 0, .4), card: F(6, .03, 1, 0, .7), bark: F(14, .55, 1, 0, .6, 0), rug: F(16, .11, 1, 0, .4), metal: F(6, .004, .76, .75, .6, 1),
  matte: F(1, 0, .9, 0, .8), satin: F(1, 0, .5, .05, .7), gloss: F(1, 0, .22, .05, .4),
};
export const ORDER = [...LAYERS, 'matte', 'satin', 'gloss'];
const famA = new Float32Array(ORDER.length * 4), famB = new Float32Array(ORDER.length * 4);
ORDER.forEach((n, i) => { const f = FAMILY[n]; famA.set([f.size, f.depth, f.rough, f.metal], i * 4); famB.set([f.amt, f.mix, f.row, 0], i * 4); });

/* ---------- noise shared by every material ---------- */
// Smooth noise in a 64 x 64 x 64 texture with size levels: one read replaces eight hashes, and it fades by itself far away.
// red: height, green, blue and alpha: its slope
const noiseTex = (() => {
  const C = 16, S = 64, k = S / C; let s = 77; const r = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const L = new Float32Array(C * C * C).map(r), g = (x, y, z) => L[((z & 15) * C + (y & 15)) * C + (x & 15)], V = new Float32Array(S * S * S), D = new Uint8Array(S * S * S * 4), f = t => t * t * (3 - 2 * t), m = (a, b, t) => a + (b - a) * t;
  for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o++) { const X = x / k, Y = y / k, Z = z / k, i = X | 0, j = Y | 0, l = Z | 0, a = f(X - i), b = f(Y - j), c = f(Z - l); V[o] = m(m(m(g(i, j, l), g(i + 1, j, l), a), m(g(i, j + 1, l), g(i + 1, j + 1, l), a), b), m(m(g(i, j, l + 1), g(i + 1, j, l + 1), a), m(g(i, j + 1, l + 1), g(i + 1, j + 1, l + 1), a), b), c); }
  const v = (x, y, z) => V[((z & 63) * S + (y & 63)) * S + (x & 63)];
  for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o += 4) { D[o] = v(x, y, z) * 255; D[o + 1] = 127.5 + (v(x + 1, y, z) - v(x - 1, y, z)) * k / 2 * 63; D[o + 2] = 127.5 + (v(x, y + 1, z) - v(x, y - 1, z)) * k / 2 * 63; D[o + 3] = 127.5 + (v(x, y, z + 1) - v(x, y, z - 1)) * k / 2 * 63; }
  const t = new THREE.Data3DTexture(D, S, S, S); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();
export const noise = { tNoise: { value: noiseTex } };
export const NOISE_GLSL = `
precision highp sampler3D; uniform sampler3D tNoise;
float wn(vec3 x){ return texture(tNoise, x / 16.).r; }
vec4 wng(vec3 x){ vec4 n = texture(tNoise, x / 16.); return vec4(n.r, (n.gba * 2. - 1.) * 2.02); }`; // height, slope

/* ---------- the material ---------- */
export let surfaces = null;
// detail: 0 flat, 1 no depth or self-shadow, 2 a few steps, 3 all. steps: how finely depth is traced.
const uni = { ...noise, uFrame: { value: 0 }, uSteps: { value: 6 }, uJit: { value: 1 }, uScale: { value: 1 }, uFamA: { value: famA }, uFamB: { value: famB }, uSun: { value: 1 } };
export const detail = { level: 3 };
export const setDetail = (level, steps, temporal) => { detail.level = level; uni.uSteps.value = steps; uni.uJit.value = temporal ? 1 : 0; for (const m of mats) { m.defines.DETAIL = level; m.needsUpdate = true; } };
const mats = []; export const frameNo = uni.uFrame;
export const tickSurface = n => { uni.uFrame.value = uni.uJit.value ? n % 64 : 0; };

const VERT = 'attribute vec2 tuv; attribute vec4 tint; varying vec2 vTuv; varying vec3 vTint, vWorld; flat varying float vFam;\n';
const COMMON = `
varying vec2 vTuv; flat varying float vFam; uniform vec4 uFamA[${ORDER.length}], uFamB[${ORDER.length}]; uniform float uFrame, uJit, uScale;
float ign(vec2 p, float k){ p += 5.588238 * k; return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 unit(vec3 v){ float m = max(abs(v.x), max(abs(v.y), abs(v.z))); return m > 1e-18 && m < 1e18 ? normalize(v / m) : vec3(0.); } // normalize() without the cases that give no number
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// Breaks up repeats. Loose materials: each point belongs to one of three overlapping patches, picked at random in
// proportion to how close it is, and every patch shows a different part of the scan. Rows: every row starts elsewhere.
vec2 scatter(vec2 uv, vec4 b, float r){
  if (b.y > 1.5) return vec2(h2(vec2(floor(uv.y - b.z), 7.)).x, 0.);
  if (b.y < .5) return vec2(0.);
  vec2 s = mat2(1., 0., -.57735027, 1.15470054) * uv * 1.7, i = floor(s), f = fract(s); float z = 1. - f.x - f.y; vec3 w; vec2 a, c, d;
  if (z > 0.) { w = vec3(z, f.y, f.x); a = i; c = i + vec2(0., 1.); d = i + vec2(1., 0.); } else { w = vec3(-z, 1. - f.y, 1. - f.x); a = i + 1.; c = i + vec2(1., 0.); d = i + vec2(0., 1.); }
  w *= w; w *= w; w /= w.x + w.y + w.z; return h2(r < w.x ? a : r < w.x + w.y ? c : d); }
`;
const FRAG = COMMON + `varying vec3 vTint, vWorld; uniform float uSteps;
` + NOISE_GLSL + VT_GLSL + `
vec3 sN, sGu, sGv; vec2 sUv; float sAO = 1., sH = 1., sD = 0., sFam, sLod, sNoise; // what the lights need to know about the surface
float tall(vec2 uv){ return textureLod(tTall, vec3(uv, sFam), sLod).r; }
// Does the relief itself stand between this point and the light?
float selfShadow(vec3 l){
  #if DETAIL > 1
  if (sD < .0005) return 1.; float ndl = dot(sN, l); if (ndl < .01) return 1.; vec2 d = vec2(dot(sGu, l), dot(sGv, l)) * sD * (1. - sH) / max(ndl, .12); float o = 0.;
  const int n = DETAIL > 2 ? 5 : 3; for (int i = 0; i < n; i++) { float t = (float(i) + sNoise * .9 + .1) / float(n); o = max(o, (tall(sUv + d * t) - (sH + (1. - sH) * t)) / (.06 + .3 * t)); } return 1. - clamp(o, 0., 1.) * .9;
  #else
  return 1.;
  #endif
}
// small lamps: cracks that see little of the room see little of the lamp (Chan 2018)
float poreShadow(vec3 l, vec3 n){ return clamp(abs(dot(n, l)) + 2. * sAO * sAO - 1., 0., 1.); }`;
const MAP = `
  sFam = floor(vFam + .5); vec4 fa = uFamA[int(sFam)], fb = uFamB[int(sFam)], texA = vec4(1.), texN = vec4(.5, .5, .5, 1.); vec3 wp = vWorld;
  sN = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.); vec3 P = -vViewPosition, dpx = dFdx(P), dpy = dFdy(P), micro = vec3(0.); float pix = max(length(dpx), length(dpy)) / uScale;
  float fr = uFrame, j0 = uJit > .5 ? ign(gl_FragCoord.xy, fr) : .5, j1 = uJit > .5 ? ign(gl_FragCoord.yx + 31., fr) : .5, j2 = uJit > .5 ? ign(gl_FragCoord.xy + 71., fr) : .5; sNoise = j0;
  if (sFam < ${LAYERS.length}.) {
    vec2 uv = vTuv, dx = dFdx(uv), dy = dFdy(uv); vec3 px = cross(dpy, sN), py = cross(sN, dpx); float det = dot(dpx, px); det = abs(det) < 1e-12 ? 1e12 : det; /* seen exactly edge-on: no slope */ sGu = (px * dx.x + py * dy.x) / det; sGv = (px * dx.y + py * dy.y) / det; dx /= uScale; dy /= uScale;
    #if DETAIL > 0
    uv += scatter(uv, fb, j2);
    #endif
    #if DETAIL > 1
    sD = fa.y * (1. - smoothstep(.12, .5, pix / max(fa.y, 1e-4))); // relief thinner than a couple of pixels isn't worth tracing
    sLod = max(0., log2(max(min(length(dx), length(dy)) * 1024., max(length(dx), length(dy)) * 200.)));
    if (sD > .0005) {
      vec3 v = normalize(vViewPosition); float nv = max(dot(sN, v), .16), n = ceil(uSteps * mix(1.5, .6, nv)), t = 0., h = -.4, ph = -.4, pt = 0.; vec2 off = clamp(-vec2(dot(sGu, v), dot(sGv, v)) * sD / nv, -1., 1.);
      for (float i = 0.; i < n; i++) { pt = t; ph = h; t = (i + j0) / n; h = tall(uv + off * t) - (1. - t); if (h >= 0.) break; }
      if (h < 0.) { pt = t; ph = h; t = 1.; h = tall(uv + off); } t = mix(pt, t, clamp(-ph / max(h - ph, 1e-4), 0., 1.)); uv += off * t; sH = tall(uv);
    }
    sUv = uv;
    #endif
    vtSample(sFam, uv, dx, dy, vec2(j1, j0), texA, texN); sAO = 1. - .6 * (1. - texN.a);
    vec2 s = texN.rg * 2. - 1.; micro = unit(sGu) * s.x + unit(sGv) * s.y;
  }
  diffuseColor.rgb *= texA.rgb * vTint; float wBig = .5, wMid = .5, wFine = .5;
  #if DETAIL > 0
  { // dirt and wear that follow the room, then grain finer than the scan, computed for exactly this pixel's size
    wBig = wn(wp * .23) * .6 + wn(wp * .71 + 9.) * .4; vec4 m = wng(wp * 2.7 + 4.); wMid = m.x; float close = 1. - smoothstep(.004, .03, pix); vec4 g = vec4(.5, 0., 0., 0.), g2 = g;
    if (close > 0.) { g = wng(wp * 61.); g2 = wng(wp * 173. + 3.); } wFine = mix(.5, g.x * .6 + g2.x * .4, close);
    float stain = smoothstep(.6, .8, wBig + (wMid - .5) * .3); diffuseColor.rgb *= mix(1., mix(.66, 1.2, wBig) * mix(.88, 1.1, wMid) * (1. - .3 * stain), fb.x) * mix(.86, 1.14, wFine);
    vec3 gr = (g.yzw * .05 + g2.yzw * .03) * close + (sFam < ${LAYERS.length}. ? vec3(0.) : m.yzw * .03); gr = (viewMatrix * vec4(gr, 0.)).xyz; micro -= gr - sN * dot(gr, sN);
    if (sFam > ${LAYERS.length}.5) { // paint: hairline scratches, drawn as the exact coverage of lines much thinner than a pixel
      vec2 q = abs(sN.y) > .7 ? wp.xz : wp.xy + wp.zy * vec2(1., 0.); float sc = 0.; for (int i = 0; i < 2; i++) { q = mat2(.8, .6, -.6, .8) * q + 3.1; float w = max(fwidth(q.y), 1e-4), c = floor(q.y * 2.3), y = (fract(q.y * 2.3) - .5) / 2.3 + (wn(vec3(q.x * .9, c * 3.7, 1.)) - .5) * .3; sc += clamp(.004 / w, 0., 1.) * (1. - smoothstep(.5 * w, 1.2 * w + .004, abs(y))) * smoothstep(.58, .7, wn(vec3(q.x * .35, c * 7.3, 5.))); }
      diffuseColor.rgb *= 1. + .12 * min(sc, 1.); wFine += min(sc, 1.) * .2; }
  }
  #endif`;

// Insert the surface's own shadows where three.js adds up its lights.
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin
  .replace(/(getPointLightInfo\([^;]*;)/, '$1\n directLight.color *= poreShadow(directLight.direction, normal);').replace(/(getSpotLightInfo\([^;]*;)/, '$1\n directLight.color *= poreShadow(directLight.direction, normal);')
  .replace(/(getDirectionalLightInfo\([^;]*;)/, '$1\n directLight.color *= selfShadow(directLight.direction) * mix(1., poreShadow(directLight.direction, normal), .5);');

export function makeSurfaces(R) {
  surfaces = new Surfaces(R); Object.assign(uni, surfaces.uniforms); surfaces.uniforms.uScale = uni.uScale;
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }); m.defines = { ...m.defines, DETAIL: detail.level };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = 'invariant gl_Position;\n' + VERT + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTuv = tuv; vTint = tint.rgb * tint.rgb; vFam = floor(tint.a * 255. + .5);').replace('#include <project_vertex>', '#include <project_vertex>\n vWorld = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', () => '#include <common>\n' + FRAG).replace('#include <map_fragment>', () => MAP)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp((sFam < ${LAYERS.length}. ? texN.b : 1.) * fa.z + ((wBig - .5) * .3 + (wMid - .5) * .2 + (wFine - .5) * .15) * fb.x, .06, 1.);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fa.w;')
      .replace('#include <normal_fragment_maps>', `normal = normalize(normal * sqrt(max(1. - min(dot(micro, micro), .96), .04)) + micro);
        { vec3 u = dFdx(normal), v = dFdy(normal); roughnessFactor = sqrt(clamp(roughnessFactor * roughnessFactor + min((dot(u, u) + dot(v, v)) * .25, .12), 0., 1.)); } // grain too fine to see widens the highlight instead of sparkling`)
      .replace('#include <lights_fragment_begin>', () => LIGHTS).replace('#include <aomap_fragment>', 'float seen = max(dot(normal, normalize(vViewPosition)) + sAO, 0.); reflectedLight.indirectDiffuse *= sAO; reflectedLight.indirectSpecular *= mix(.25, 1., smoothstep(-.9, .1, (vec4(normal, 0.) * viewMatrix).y)) * clamp(seen * seen - 1. + sAO, 0., 1.);');
  };
  m.customProgramCacheKey = () => 'surface' + m.defines.DETAIL; m.userData.shared = true; mats.push(m); surfaces.material = m; return surfaces;
}

// Depth of the big surfaces first, so the costly shading above runs once per pixel however much stands behind it.
const flat = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }); // a hair further back, so a card that rounds differently still draws the real surface flat.userData.shared = true; flat.onBeforeCompile = s => { s.vertexShader = 'invariant gl_Position;\n' + s.vertexShader; };
export function depthFirst(scene) {
  const all = []; scene.traverse(o => { if (o.isMesh && o.material === surfaces.material) all.push(o); });
  for (const o of all) { const d = new THREE.Mesh(o.geometry, flat); d.renderOrder = -10; d.matrixAutoUpdate = false; d.userData.layerOnly = d.userData.first = true; o.add(d); }
}

/* ---------- the visibility buffer ---------- */
// A small picture of the scene that holds, for every pixel, which object is there and which tile of which surface it needs.
export const ids = { value: 0 }, tiled = { value: 0 };
export const idMaterial = () => new THREE.ShaderMaterial({
  uniforms: { ...uni, uId: ids, uTiled: tiled },
  vertexShader: `#include <common>
    #include <skinning_pars_vertex>
    attribute vec2 tuv; attribute vec4 tint; varying vec2 vTuv; flat varying float vFam;
    void main(){ vTuv = tuv; vFam = floor(tint.a * 255. + .5);
      #include <skinbase_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
    }`,
  fragmentShader: COMMON + `uniform float uId, uTiled; uniform sampler2D tTable;
    void main(){ float a = 255., b = 255.;
      if (uTiled > .5 && vFam < ${LAYERS.length}.) { vec4 fb = uFamB[int(vFam + .5)]; vec2 dx = dFdx(vTuv) / uScale, dy = dFdy(vTuv) / uScale; float j0 = ign(gl_FragCoord.xy, uFrame), j1 = ign(gl_FragCoord.yx + 31., uFrame), j2 = ign(gl_FragCoord.xy + 71., uFrame); vec2 uv = vTuv + scatter(vTuv, fb, j2);
        float p = dot(dx, dx), q = dot(dy, dy), M = sqrt(max(p, q)) * 4096., m = max(sqrt(min(p, q)) * 4096., M / 8.); uv += (p > q ? dx : dy) * (j1 - .5) * (1. - m / max(M, 1e-6)); float l = clamp(floor(log2(max(m, 1e-4)) + j0), 0., 3.);
        vec2 g = floor(fract(uv) * (l < .5 ? 32. : l < 1.5 ? 16. : 8.)); float k = vFam + l * 16. + g.x * 64. + g.y * 2048.; a = mod(k, 256.); b = floor(k / 256.); }
      gl_FragColor = vec4(a, b, mod(uId, 256.), floor(uId / 256.)) / 255.; }`,
});
