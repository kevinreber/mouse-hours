"""Builds the three surfaces that no free 4K scan fitted: the station's tile, the park's grass and the apartment's rug.

Shape and grain are generated at 4096 x 4096. The soil between the blades of grass is a real 4K scan. All others: scan.py.
  python surf.py <scan folder> <out folder> name [name ...]
"""
import sys, numpy as np, cv2
from PIL import Image
from scipy import fft as F
SC, OUT = sys.argv[1:3]; N = 4096; cv2.setNumThreads(2)
f32 = np.float32; clip = lambda x: np.clip(x, 0, 1); mix = lambda a, b, t: a + (b - a) * t
def ss(a, b, x): t = clip((x - a) / (b - a)); return t * t * (3 - 2 * t)
ky, kx = np.meshgrid(np.fft.fftfreq(N, 1 / N).astype(f32), np.fft.rfftfreq(N, 1 / N).astype(f32), indexing='ij')
def noise(seed, lo, hi, beta=1., ax=1., ay=1.):
    """tiling noise with waves between lo and hi per tile; ax, ay stretch it"""
    r = np.random.default_rng(seed); k = np.sqrt((kx / ax) ** 2 + (ky / ay) ** 2); a = np.where((k >= lo) & (k <= hi), np.maximum(k, 1) ** -beta, 0).astype(f32)
    s = a * np.exp(2j * np.pi * r.random(k.shape, dtype=f32)).astype(np.complex64); x = F.irfft2(s, (N, N), workers=4).astype(f32); return (x - x.mean()) / x.std()
def big(path, n=N, rep=1):
    a = np.asarray(Image.open(path).convert('RGB')).astype(f32) / 255; h, w = a.shape[:2]; p = 8; a = np.pad(a, ((p, p), (p, p), (0, 0)), 'wrap'); k = N / rep
    M = np.array([[k / w, 0, -p * k / w + (k / w - 1) / 2], [0, k / h, -p * k / h + (k / h - 1) / 2]], f32); o = clip(cv2.warpAffine(a, M, (N // rep, N // rep), flags=cv2.INTER_CUBIC)); return np.tile(o, (rep, rep, 1))
def blur(a, s):
    if s > 24: q = int(s / 6); q = 2 ** int(np.log2(q)); return cv2.resize(blur(cv2.resize(a, None, fx=1 / q, fy=1 / q, interpolation=cv2.INTER_AREA), s / q), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)
    p = int(s * 3) + 1; b = cv2.GaussianBlur(np.pad(a, ((p, p), (p, p)) + ((0, 0),) * (a.ndim - 2), 'wrap'), (0, 0), s); return b[p:-p, p:-p]
def lum(c): return c @ np.array([.3, .59, .11], f32)
def rug():
    k = 512; yy, xx = np.mgrid[:k, :k] + .5; col = np.tile(np.array([0x5e, 0x21, 0x1f], f32), (k, k, 1)); hexc = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], f32)
    def dia(x, y, q, c): col[(np.abs((xx - x + k / 2) % k - k / 2) + np.abs((yy - y + k / 2) % k - k / 2)) < q] = hexc(c)
    for i in range(4):
        for j in range(4):
            x, y = i * 128, j * 128
            for q, c in ((54, '#1c2b38'), (46, '#8d7146'), (40, '#5e211f'), (26, '#1c2b38'), (14, '#a08a60')): dia(x, y, q, c)
            for q, c in ((44, '#33201c'), (37, '#7d3a2c'), (20, '#8d7146'), (10, '#1c2b38')): dia(x + 64, y + 64, q, c)
    n = 400; sm = np.asarray(Image.fromarray(col.astype(np.uint8)).resize((n, n), Image.NEAREST)).astype(f32) / 255; r = np.random.default_rng(41); d = noise(42, 6, 90, .8) * 5; y, x = np.mgrid[:N, :N].astype(f32); u, v = (x + d) * n / N, (y + noise(43, 6, 90, .8) * 5) * n / N + .5 * ((np.floor((x + d) * n / N) % 2))
    iu, iv = np.floor(u).astype(int) % n, np.floor(v).astype(int) % n; fu, fv = u - np.floor(u) - .5, v - np.floor(v) - .5; lean = r.random((n, n, 2)).astype(f32) - .5; q = np.sqrt((fu - lean[iv, iu, 0] * .3) ** 2 + (fv - lean[iv, iu, 1] * .3) ** 2); tone = r.random((n, n)).astype(f32)[iv, iu]; fib = noise(44, 500, 2040, 0., 1., 1.); wear = noise(45, 1, 12, 1.)
    h = clip((1 - ss(.15, .62, q)) * (.62 + .3 * tone) + fib * .07 + wear * .05 + .08); c = sm[iv, iu] * (.5 + .62 * h + .34 * (tone - .5) + .07 * fib + .05 * wear)[..., None]; c = mix(lum(c)[..., None], c, .94); return clip(c * 1.12), h, clip(.95 - .05 * fib), 1
def grass():
    b = (SC_('forrest_ground_03/forrest_ground_03_diff_4k.jpg') * .42 * 255).astype(np.uint8); h = np.full((N, N), 12, np.uint8); r = np.random.default_rng(81); pal = np.array([[.34, .44, .22], [.21, .28, .14], [.43, .49, .27], [.29, .37, .2], [.55, .54, .34], [.47, .42, .27]], f32); n = 42000; b = np.ascontiguousarray(b)
    for k in range(n):
        x, y, a, L, w = r.random() * N, r.random() * N, r.random() * 6.283, 50 + r.random() * 120, 4 + r.random() * 5; bend = (r.random() - .5) * 1.1; z = .12 + .8 * k / n * (.7 + .3 * r.random()); col = pal[r.integers(6)] * (.45 + .6 * k / n) * (.8 + .4 * r.random()); t = np.linspace(0, 1, 7); px, py = x + np.cumsum(np.cos(a + bend * t)) * L / 7, y + np.cumsum(np.sin(a + bend * t)) * L / 7; nx, ny = -np.sin(a + bend * t), np.cos(a + bend * t); ww = w * (1 - t ** 2 * .95)
        P = np.concatenate([np.stack([px + nx * ww, py + ny * ww], 1), np.stack([px, py], 1)[::-1]]); Q = np.concatenate([np.stack([px - nx * ww, py - ny * ww], 1), np.stack([px, py], 1)[::-1]])
        for ox in ((0, -N, N) if px.min() < 12 or px.max() > N - 12 else (0,)):
            for oy in ((0, -N, N) if py.min() < 12 or py.max() > N - 12 else (0,)):
                o = np.array([ox, oy]); A, B = np.round((P + o) * 16).astype(np.int32), np.round((Q + o) * 16).astype(np.int32); cv2.fillPoly(b, [A], np.minimum(col * 296, 255).tolist(), cv2.LINE_AA, 4); cv2.fillPoly(b, [B], (col * 230).tolist(), cv2.LINE_AA, 4); cv2.fillPoly(h, [A], z * 255, cv2.LINE_AA, 4); cv2.fillPoly(h, [B], z * 237, cv2.LINE_AA, 4)
    b = b.astype(f32) / 255; h = h.astype(f32) / 255; g = noise(82, 300, 2000, .2); return clip(b * (1 + g * .05)[..., None]), clip(h), clip(.78 - h * .18 + g * .03), None
def subtile():
    y, x = np.mgrid[:N, :N].astype(f32); H, W = N / 8, N / 4; j = np.floor(y / H); xs = x + (j % 2) * W / 2; i = np.floor(xs / W) % 4; fx, fy = xs % W, y % H; w = noise(111, 20, 140, .7) * .7; d = np.minimum(np.minimum(fx, W - fx), np.minimum(fy, H - fy)) + w; f = ss(11, 16, d); t = np.random.default_rng(112).random((8, 4, 3)).astype(f32)[j.astype(int) % 8, i.astype(int)]; g = noise(113, 300, 2000, .2); m = noise(114, 4, 40, 1.); sp = noise(115, 60, 700, .6)
    crk = (1 - ss(0, .02, np.abs(noise(116, 20, 260, .9)))) * ss(.7, 1.5, noise(117, 1, 8, 1.) + t[..., 2] - .5); v = (.87 + .09 * t[..., 0])[..., None]; tl = v * np.array([1, .985, .94], f32) * (1 + m * .012 - crk * .16 - ss(2., 3., sp) * .2)[..., None]; gr = np.array([.58, .55, .48], f32) * (1 + .1 * g + .08 * sp)[..., None]; h = clip(mix(.25 + g * .05, .84 + m * .02 - (1 - ss(14, 80, d)) ** 2 * .3 + (t[..., 1] - .5) * .06 - crk * .03, f)); return clip(mix(gr, tl, f[..., None])), h, clip(mix(.9, .13 + sp * .02 + crk * .25, f)), None
SC_ = lambda n: big(f'{SC}/{n}')
S = dict(subtile=(subtile, 12, .05), grass=(grass, 18, .28), rug=(rug, 16, .07))
if __name__ == '__main__':
    for n in sys.argv[3:]:
        f, size, depth = S[n]; c, h, ro, _ = f(); px = size / N; gx, gy = [(np.roll(h, -1, a) - np.roll(h, 1, a)) * depth / (2 * px) for a in (1, 0)]; L = 1 / np.sqrt(gx * gx + gy * gy + 1)
        ao = 1.
        for s in (4, 14, 48): ao = ao * clip(1 - np.maximum(blur(h, s) - h, 0) * depth / (s * px) * 1.5)
        o = np.dstack([c, gx * -L * .5 + .5, gy * -L * .5 + .5, ro, ao, h]); np.save(f'{OUT}/{n}.npy', (clip(o) * 255 + .5).astype(np.uint8)); print(n, 'mean', c.mean((0, 1)).round(3), 'ao', float(np.mean(ao)).__round__(2), flush=True)
