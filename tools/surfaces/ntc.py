"""Neural texture compression, offline half.

Fits one surface's eight channels (colour, normal xy, roughness, occlusion, height) with two small feature grids and a
tiny network. js/vt.js runs the same network in a shader to rebuild any 128-texel tile on its own.

  python ntc.py maps.npy out_prefix --grid 4 --steps 900

maps.npy: uint8 [N, N, 8], in the order r g b nx ny rough ao height, colour in sRGB, tiling, N a power of two.
--grid 4 puts the fine grid at N/4. Writes out_prefix.webp (the grids, lossless) and out_prefix.json (weights, error).
"""
import argparse, json, time, numpy as np, jax, jax.numpy as jnp
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('maps'); ap.add_argument('out'); ap.add_argument('--grid', type=int, default=4); ap.add_argument('--steps', type=int, default=900); ap.add_argument('--bits', type=int, default=4); ap.add_argument('--seed', type=int, default=0)
a = ap.parse_args()
H = 32; SA, SB = a.grid, a.grid * 2           # texels per cell of grid A (3 channels) and grid B (6 channels)
WT = jnp.array([1.3, 1.5, 1.1, .8, .8, .7, .4, .8])  # how much each channel's error counts
img0 = np.load(a.maps).astype(np.float32) / 255; N = img0.shape[0]
half = lambda m: (m[::2, ::2] + m[1::2, ::2] + m[::2, 1::2] + m[1::2, 1::2]) / 4
mips = [jnp.asarray(img0), jnp.asarray(half(img0))]
LA, LB = 2 ** a.bits - 1, 2 ** (a.bits + 1) - 1   # levels kept per channel

def boxdown(m, k): return m.reshape(m.shape[0] // k, k, m.shape[1] // k, k, -1).mean((1, 3))
k1, k2, k3, k4 = jax.random.split(jax.random.PRNGKey(a.seed), 4)
view = img0.copy(); g = view[..., 1:2].copy(); view[..., 0:1] = (view[..., 0:1] - g) * 4; view[..., 2:3] = (view[..., 2:3] - g) * 4; fa, fb = boxdown(view, SA), boxdown(view, SB)
fa_hi = fa - np.repeat(np.repeat(fb, 2, 0), 2, 1)  # A starts as what B misses
def pca(x, n):
    y = x.reshape(-1, x.shape[-1]); y = y - y.mean(0); w, v = np.linalg.eigh(y.T @ y); p = y @ v[:, ::-1][:, :n]; p = p / (3 * p.std(0) + 1e-6)
    return np.clip(p * .5 + .5, .02, .98).reshape(*x.shape[:2], n)
par = dict(A=jnp.asarray(pca(fa_hi, 3)), B=jnp.asarray(pca(fb, 6)))
NI = 24  # 4x3 grid A corners, 6 from B, 4 position, 1 mip, 1 spare
par['w1'] = jax.random.normal(k1, (NI, H)) * (2 / NI) ** .5; par['b1'] = jnp.zeros(H)
par['w2'] = jax.random.normal(k2, (H, H)) * (2 / H) ** .5; par['b2'] = jnp.zeros(H)
par['w3'] = jax.random.normal(k3, (H, 8)) * .1; par['b3'] = jnp.zeros(8) + .5

def q(x, L): x = jnp.clip(x, 0, 1); return x + jax.lax.stop_gradient(jnp.round(x * L) / L - x)
act = lambda x: jnp.clip(x, 0, 6)  # cheap in a shader and bounded

def net(p, A, B, y, x, lod):  # y, x: texel centres in mip-0 texels, [n]
    def corners(G, s):
        u, v = x / s - .5, y / s - .5; i, j = jnp.floor(u), jnp.floor(v); fx, fy = u - i, v - j; n = G.shape[0]; i, j = i.astype(int), j.astype(int)
        g = lambda dj, di: G[(j + dj) % n, (i + di) % n]
        return (g(0, 0), g(0, 1), g(1, 0), g(1, 1)), fx[:, None], fy[:, None]
    c, fx, fy = corners(A, SA); d, gx, gy = corners(B, SB)
    b = (d[0] * (1 - gx) + d[1] * gx) * (1 - gy) + (d[2] * (1 - gx) + d[3] * gx) * gy
    w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy]
    h = jnp.concatenate([(c[k] - .5) * w[k] * 4 for k in range(4)] + [b * 2 - 1, fx * 2 - 1, fy * 2 - 1, (fx * 2 - 1) * (fy * 2 - 1), gx * 2 - 1, jnp.full_like(fx, lod), gy * 2 - 1], 1)
    h = act(h @ p['w1'] + p['b1']); h = act(h @ p['w2'] + p['b2']); return h @ p['w3'] + p['b3']

P = 32; NP = 64
def batch(key, lod):
    n = N >> lod; o = jax.random.randint(key, (NP, 2), 0, n // P) * P; r = jnp.arange(P)
    yy = (o[:, 0, None, None] + r[None, :, None]) + jnp.zeros((1, 1, P), int); xx = (o[:, 1, None, None] + r[None, None, :]) + jnp.zeros((1, P, 1), int)
    return yy.reshape(-1), xx.reshape(-1)
def loss(p, key, lod):
    yy, xx = batch(key, lod); t = mips[lod][yy, xx]; s = 2 ** lod; out = net(p, q(p['A'], LA), q(p['B'], LB), (yy + .5) * s, (xx + .5) * s, float(lod))
    e = out - t; d = e[:, :3] - e[:, 1:2]; return ((e ** 2) * WT).mean() + (d ** 2).mean() * 3  # hue errors show more than brightness errors
grad = [jax.jit(jax.value_and_grad(lambda p, k, l=l: loss(p, k, l))) for l in (0, 1)]
@jax.jit
def adam(p, m, v, g, i, lr):
    up = lambda path, x, mm, vv, gg: None
    m = jax.tree.map(lambda m, g: .9 * m + .1 * g, m, g); v = jax.tree.map(lambda v, g: .99 * v + .01 * g * g, v, g)
    def st(k): r = lr * (2.5 if k in 'AB' else 1.); return jax.tree.map(lambda p, m, v: p - r * (m / (1 - .9 ** i)) / (jnp.sqrt(v / (1 - .99 ** i)) + 1e-6), p[k], m[k], v[k])
    return {k: (jnp.clip(st(k), 0, 1) if k in 'AB' else st(k)) for k in p}, m, v
m = jax.tree.map(jnp.zeros_like, par); v = jax.tree.map(jnp.zeros_like, par); t0 = time.time(); key = k4
for i in range(1, a.steps + 1):
    key, k = jax.random.split(key); lr = .008 * min(1, i / 30) * (.5 + .5 * np.cos(np.pi * i / a.steps)) + 2e-4
    l, g = grad[1 if i % 4 == 0 else 0](par, k); par, m, v = adam(par, m, v, g, i, lr)
    if i % 150 == 0: print(i, float(l), f'{time.time() - t0:.0f}s', flush=True)

A = np.round(np.clip(np.asarray(par['A']), 0, 1) * LA) / LA; B = np.round(np.clip(np.asarray(par['B']), 0, 1) * LB) / LB
def full(lod):
    n = N >> lod; out = np.zeros((n, n, 8), np.float32); f = jax.jit(lambda y, x: net(par, jnp.asarray(A), jnp.asarray(B), y, x, float(lod))); s = 2 ** lod
    for r in range(0, n, 64): yy, xx = np.meshgrid(np.arange(r, r + 64), np.arange(n), indexing='ij'); out[r:r + 64] = np.asarray(f((yy.ravel() + .5) * s, (xx.ravel() + .5) * s)).reshape(64, n, 8)
    return np.clip(out, 0, 1)
psnr = lambda x, y: float(-10 * np.log10(((x - y) ** 2).mean() + 1e-9))
o = full(0); err = dict(colour=psnr(o[..., :3], img0[..., :3]), normal=psnr(o[..., 3:5], img0[..., 3:5]), rough=psnr(o[..., 5], img0[..., 5]), ao=psnr(o[..., 6], img0[..., 6]), height=psnr(o[..., 7], img0[..., 7]))
# one picture: grid A on the left, grid B's two halves stacked on the right
na, nb = N // SA, N // SB; sheet = np.zeros((na, na + nb, 3)); sheet[:, :na] = A; sheet[:nb, na:] = B[..., :3]; sheet[nb:, na:] = B[..., 3:]
Image.fromarray(np.round(sheet * 255).astype(np.uint8)).save(a.out + '.webp', lossless=True, quality=100, method=6)
import os; size = os.path.getsize(a.out + '.webp'); err['kB'] = size / 1e3; err['bitsPerTexel'] = size * 8 / N / N; err['ratio'] = N * N * 8 / size
json.dump(dict(n=N, grid=SA, err={k: round(x, 2) for k, x in err.items()}, **{k: [round(float(x), 5) for x in np.asarray(par[k]).ravel()] for k in ('w1', 'b1', 'w2', 'b2', 'w3', 'b3')}), open(a.out + '.json', 'w'), separators=(',', ':'))
print(err); np.save(a.out + '.decoded.npy', (o * 255 + .5).astype(np.uint8)) if os.environ.get('KEEP') else None
