// Shrinks model textures on the graphics card in the background, one at a time, while the game is already running: every 4 x 4 block of pixels becomes 16 bytes (BC7, mode 6),
// a quarter of the memory and bandwidth, in a format the card reads directly. Where BC7 is missing (most phones) the
// pictures are halved in size instead.
import * as THREE from 'three';
const U = v => ({ value: v });
const ENC = `precision highp float; precision highp int; uniform sampler2D t; uniform float lod, srgb; uniform vec2 size, off; out highp uvec4 o;
vec4 px(ivec2 p){ vec4 c = texelFetch(t, min(p, ivec2(size) - 1), int(lod)); if (srgb > .5) c.rgb = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c.rgb)); return c * 255.; }
void put(inout uvec4 b, int at, int n, uint v){ int w = at >> 5, s = at & 31; b[w] |= v << s; if (s + n > 32) b[w + 1] |= v >> (32 - s); }
uvec4 snap(vec4 e, out uint p){ vec4 a = clamp(floor(e / 2. + .5), 0., 127.), b = clamp(floor((e - 1.) / 2. + .5), 0., 127.), da = a * 2. - e, db = b * 2. + 1. - e; if (dot(da, da) <= dot(db, db)) { p = 0u; return uvec4(a); } p = 1u; return uvec4(b); }
void main(){ ivec2 q = ivec2(gl_FragCoord.xy - off) * 4; vec4 c[16], m = vec4(0.); for (int i = 0; i < 16; i++) { c[i] = px(q + ivec2(i & 3, i >> 2)); m += c[i]; } m /= 16.;
  mat4 C = mat4(0.); for (int i = 0; i < 16; i++) { vec4 d = c[i] - m; C += outerProduct(d, d); } vec4 v = vec4(.9, 1., .8, .3); for (int i = 0; i < 6; i++) { v = C * v; v /= max(max(abs(v.x), abs(v.y)), max(max(abs(v.z), abs(v.w)), 1e-5)); } v = dot(v, v) < 1e-6 ? vec4(.5) : normalize(v);
  float lo = 1e9, hi = -1e9; for (int i = 0; i < 16; i++) { float k = dot(c[i] - m, v); lo = min(lo, k); hi = max(hi, k); } uint p0, p1; uvec4 a = snap(clamp(m + v * lo, 0., 255.), p0), b = snap(clamp(m + v * hi, 0., 255.), p1);
  vec4 A = vec4(a * 2u + p0), D = vec4(b * 2u + p1) - A; float dd = max(dot(D, D), 1e-4); uint ix[16]; for (int i = 0; i < 16; i++) ix[i] = uint(clamp(floor(dot(c[i] - A, D) / dd * 15. + .5), 0., 15.));
  if (ix[0] > 7u) { uvec4 s = a; a = b; b = s; uint u = p0; p0 = p1; p1 = u; for (int i = 0; i < 16; i++) ix[i] = 15u - ix[i]; }
  o = uvec4(0u); put(o, 0, 7, 64u); for (int i = 0; i < 4; i++) { put(o, 7 + i * 14, 7, a[i]); put(o, 14 + i * 14, 7, b[i]); } put(o, 63, 1, p0); put(o, 64, 1, p1); put(o, 65, 3, ix[0]); for (int i = 1; i < 16; i++) put(o, 64 + i * 4, 4, ix[i]); }`;
let R, rt, quad, scene, cam, mat; export const usePacker = r => { R = r; };
const like = (t, tex) => { t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.flipY = false; t.anisotropy = 8; t.channel = tex.channel; t.name = tex.name; t.needsUpdate = true; return t; };
const forget = t => { for (const m of t.mipmaps) m.data = null; }; // once the card has its own copy
// All sizes of the picture are encoded into one sheet, which is read back without making the game wait.
async function pack(tex) {
  const im = tex.image, w = im?.width, h = im?.height; if (!w || tex.isCompressedTexture || tex.flipY || w % 4 || h % 4) return tex;
  if (!R.extensions.has('EXT_texture_compression_bptc')) { if (w < 1024) return tex; const c = document.createElement('canvas'); c.width = w >> 1; c.height = h >> 1; c.getContext('2d').drawImage(im, 0, 0, w >> 1, h >> 1); return like(new THREE.CanvasTexture(c), tex); }
  if (!quad) { scene = new THREE.Scene(); cam = new THREE.Camera(); mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: { t: U(null), lod: U(0), srgb: U(0), size: U(new THREE.Vector2()), off: U(new THREE.Vector2()) }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: ENC }); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
    rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, format: THREE.RGBAIntegerFormat, type: THREE.UnsignedIntType, internalFormat: 'RGBA32UI', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
  const W = w >> 2, H = h >> 2, SH = H + (H >> 1) + 4, u = mat.uniforms, old = R.getRenderTarget(), auto = R.autoClear, part = [];
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; u.t.value = tex; u.srgb.value = tex.colorSpace === THREE.SRGBColorSpace ? 1 : 0; rt.setSize(W, SH); R.autoClear = false;
  for (let l = 0, a = w, b = h, x = 0, y = 0; ; l++, a = Math.max(1, a >> 1), b = Math.max(1, b >> 1)) {
    const bw = Math.max(1, a + 3 >> 2), bh = Math.max(1, b + 3 >> 2); part.push([x, y, bw, bh, a, b]); u.lod.value = l; u.size.value.set(a, b); u.off.value.set(x, y); rt.viewport.set(x, y, bw, bh); R.setRenderTarget(rt); R.render(scene, cam); if (a === 1 && b === 1) break; if (l === 0) y = H; else if (l === 1) x = W >> 1; else y += bh;
  }
  R.setRenderTarget(old); R.autoClear = auto; const d = new Uint32Array(W * SH * 4); await R.readRenderTargetPixelsAsync(rt, 0, 0, W, SH, d);
  const mips = part.map(([x, y, bw, bh, a, b]) => { const o = new Uint32Array(bw * bh * 4); for (let r = 0; r < bh; r++) o.set(d.subarray(((y + r) * W + x) * 4, ((y + r) * W + x + bw) * 4), r * bw * 4); return { data: new Uint8Array(o.buffer), width: a, height: b }; });
  const t = like(new THREE.CompressedTexture(mips, w, h, THREE.RGBA_BPTC_Format, THREE.UnsignedByteType), tex); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.onUpdate = forget; return t;
}
const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'];
const each = (root, f) => root?.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) for (const k of SLOTS) if (m[k]) f(m, k); });
export const texturesOf = root => { const s = new Set(); each(root, (m, k) => s.add(m[k])); return s; };
// Waiting models, and the place being shown, whose objects may use copies of the same materials.
const queue = []; let busy = false, shown = null; export const packing = () => busy || queue.length > 0;
export const nowShowing = s => { shown = s; };
export async function packLater(root) {
  queue.push(root); if (busy) return; busy = true;
  while (queue.length) { const r = queue.shift(); for (const t of texturesOf(r)) { await new Promise(f => setTimeout(f, 40)); if (r.userData.gone) break; let n; try { n = await pack(t); } catch (e) { console.warn('Could not pack a texture', e); continue; } if (n === t) continue; if (r.userData.gone) { t.dispose(); break; } const swap = (m, k) => { if (m[k] === t) m[k] = n; }; each(r, swap); each(shown, swap); for (const q of queue) each(q, swap); R.initTexture(n); t.dispose(); } }
  busy = false;
}
