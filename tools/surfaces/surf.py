"""Builds the 4096 x 4096 surface maps that ntc.py compresses: colour, normal, roughness, occlusion and height.

Large shapes and colour come from the CC0 scans listed in assets/CREDITS.md. Those scans are 512 to 2048 pixels wide, so the
finest grain is generated here, in the same pattern as the material (wood fibre, aggregate, thread, pile, blades).
  python surf.py <scan folder> <game tex folder> <out folder> name [name ...]
"""
import sys, numpy as np, cv2
from PIL import Image
from scipy.spatial import cKDTree
from scipy import fft as F
SC, TX, OUT = sys.argv[1:4]; N = 4096; cv2.setNumThreads(2)
f32 = np.float32; clip = lambda x: np.clip(x, 0, 1); mix = lambda a, b, t: a + (b - a) * t
def ss(a, b, x): t = clip((x - a) / (b - a)); return t * t * (3 - 2 * t)
ky, kx = np.meshgrid(np.fft.fftfreq(N, 1 / N).astype(f32), np.fft.rfftfreq(N, 1 / N).astype(f32), indexing='ij')
def noise(seed, lo, hi, beta=1., ax=1., ay=1.):
    """tiling noise with waves between lo and hi per tile; ax, ay stretch it"""
    r = np.random.default_rng(seed); k = np.sqrt((kx / ax) ** 2 + (ky / ay) ** 2); a = np.where((k >= lo) & (k <= hi), np.maximum(k, 1) ** -beta, 0).astype(f32)
    s = a * np.exp(2j * np.pi * r.random(k.shape, dtype=f32)).astype(np.complex64); x = F.irfft2(s, (N, N), workers=4).astype(f32); return (x - x.mean()) / x.std()
def cells(seed, n, rx=1., jitter=None):
    """nearest and second-nearest distance to scattered points, in texels, and which point"""
    r = np.random.default_rng(seed); p = r.random((n, 2)) * N; t = cKDTree(p, boxsize=N); M = N // 2; g = (np.stack(np.meshgrid(np.arange(M), np.arange(M), indexing='ij'), -1).reshape(-1, 2) + .5) * 2
    d, i = t.query(g % N, k=2, workers=4, eps=.05); up = lambda a, m: cv2.resize(a.reshape(M, M).astype(f32), (N, N), interpolation=m)
    return up(d[:, 0], cv2.INTER_LINEAR), up(d[:, 1], cv2.INTER_LINEAR), up(i[:, 0], cv2.INTER_NEAREST).astype(int), r
def big(path, n=N, rep=1):
    a = np.asarray(Image.open(path).convert('RGB')).astype(f32) / 255; h, w = a.shape[:2]; p = 8; a = np.pad(a, ((p, p), (p, p), (0, 0)), 'wrap'); k = N / rep
    M = np.array([[k / w, 0, -p * k / w + (k / w - 1) / 2], [0, k / h, -p * k / h + (k / h - 1) / 2]], f32); o = clip(cv2.warpAffine(a, M, (N // rep, N // rep), flags=cv2.INTER_CUBIC)); return np.tile(o, (rep, rep, 1))
def blur(a, s):
    if s > 24: q = int(s / 6); q = 2 ** int(np.log2(q)); return cv2.resize(blur(cv2.resize(a, None, fx=1 / q, fy=1 / q, interpolation=cv2.INTER_AREA), s / q), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)
    p = int(s * 3) + 1; b = cv2.GaussianBlur(np.pad(a, ((p, p), (p, p)) + ((0, 0),) * (a.ndim - 2), 'wrap'), (0, 0), s); return b[p:-p, p:-p]
def seamless(a, w=256):
    """blend the last w columns and rows into the first so the picture tiles"""
    for ax in (0, 1):
        n = a.shape[ax]; a = np.moveaxis(a, ax, 0); t = np.linspace(0, 1, w, dtype=f32).reshape(-1, *[1] * (a.ndim - 1)); t = t * t * (3 - 2 * t); a = np.moveaxis(np.concatenate([mix(a[n - w:], a[:w], t), a[w: n - w]]), 0, ax)
    return clip(cv2.resize(np.ascontiguousarray(a), (N, N), interpolation=cv2.INTER_CUBIC))
def lum(c): return c @ np.array([.3, .59, .11], f32)
TX_ = lambda n: big(f'{TX}/{n}.webp'); SC_ = lambda n: big(f'{SC}/{n}')
def sharp(c, a=.8, s=10): return clip(c + (c - blur(c, s)) * a)

def wood(c, seed, along=1., gap=None):
    l = lum(c); L = blur(l, 120); fine = noise(seed, 60, 2000, .55, .035, 1.) ; pore = noise(seed + 1, 300, 2000, .2, .02, 1.); ring = noise(seed + 2, 8, 300, .8, .08, 1.)
    h = clip(.62 + (blur(l, 3) - L) * 1.3 + fine * .05 + ring * .04 - ss(1.5, 2.6, pore) * .22 - ss(.06, .2, L - blur(l, 5)) * .3)
    c = clip(sharp(c, .9, 8) * (1 + fine * .075 + ring * .045 - ss(1.4, 2.8, pore) * .28)[..., None]); return c, h, clip(.58 - (l - L) * .5 + fine * .05 + ss(1.5, 2.6, pore) * .2), 1
def asphalt():
    d1, d2, i, r = cells(3, 15000); q = (d2 - d1) / (d1 + d2 + 1e-3); z = r.random(15000).astype(f32); e1, e2, j, r2 = cells(4, 70000); z2 = r2.random(70000).astype(f32); g = noise(5, 200, 2000, .3); m = noise(6, 2, 40, 1.2)
    st = ss(.12, .42, q + g * .025) * ss(.28, .4, z[i]); sm = ss(.15, .5, (e2 - e1) / (e1 + e2 + 1e-3)) * ss(.5, .6, z2[j]) * (1 - st); h = clip(.28 + st * (.24 + .4 * z[i]) + sm * .2 + g * .035 + m * .03)
    tone = np.random.default_rng(8).random((15000, 3)).astype(f32); base = np.array([.17, .17, .175], f32) * (1 + .12 * m + .14 * g)[..., None]; stone = (.24 + .3 * tone[i][..., :1] ** 2) * mix(np.array([1, .97, .92], f32), np.array([.93, .97, 1.03], f32), tone[i][..., 1:2]) * (1 + .1 * g)[..., None]
    c = mix(mix(base, np.full(3, .27, f32), (sm * .6)[..., None]), stone, (st * ss(.35, .7, z[i] + m * .08))[..., None]); return clip(c), h, clip(.86 - .22 * st + .05 * g), None
def concrete():
    c = TX_('concrete.d'); l = lum(c); g = noise(11, 200, 2000, .25); m = noise(12, 20, 300, .7); d1, d2, i, r = cells(13, 5000); s = r.random(5000).astype(f32); pit = (1 - ss(.55, 1., d1 / (2 + 13 * s[i] ** 4))) * (s[i] > .45); a1, a2, k, r2 = cells(14, 26000); agg = ss(.1, .3, (a2 - a1) / (a1 + a2)) * (r2.random(26000).astype(f32)[k] > .72)
    hole = ss(.04, .14, blur(l, 60) - l); h = clip(.68 + g * .035 + m * .05 - pit * .3 - hole * .5 + agg * .03); return clip(c * (1 + g * .05 + m * .035 - pit * .3 + agg * .09)[..., None]), h, clip(.82 + g * .05 - agg * .1 + pit * .1), None
def plaster():
    c = TX_('plaster.d'); l = lum(c); g = noise(21, 300, 2000, .3); m = noise(22, 30, 400, .9); t = noise(23, 12, 260, .8, .25, 1.); h = clip(.55 + m * .09 + t * .07 + g * .03 + (blur(l, 4) - blur(l, 60)) * .8); return clip(sharp(c, .6) * (1 + g * .03 + m * .03)[..., None]), h, clip(.82 + g * .05 - t * .03), None
def threads(nx, ny, seed, wob=5.):
    y, x = np.mgrid[:N, :N].astype(f32); x += noise(seed, 4, 120, .9) * wob; y += noise(seed + 1, 4, 120, .9) * wob; u, v = x * nx / N, y * ny / N; iu, iv = np.floor(u).astype(int) % nx, np.floor(v).astype(int) % ny; fu, fv = u - np.floor(u) - .5, v - np.floor(v) - .5
    r = np.random.default_rng(seed); tu, tv = r.random(nx).astype(f32), r.random(ny).astype(f32); return fu, fv, iu, iv, tu, tv
def fabric():
    fu, fv, iu, iv, tu, tv = threads(288, 288, 31, 1.6); over = ((iu + iv) % 2).astype(f32); pi = np.pi
    warp = np.sqrt(clip(1 - (fu / .47) ** 2)) * (.55 + .45 * np.where(over > 0, np.cos(pi * fv), -np.cos(pi * fv))); weft = np.sqrt(clip(1 - (fv / .47) ** 2)) * (.55 + .45 * np.where(over > 0, -np.cos(pi * fu), np.cos(pi * fu)))
    top = warp > weft; h = np.maximum(warp, weft); fib = np.where(top, noise(32, 300, 2000, .2, 1., .12), noise(33, 300, 2000, .2, .12, 1.)); tone = np.where(top, tu[iu], tv[iv]); c = TX_('fabric.d') * (.72 + .3 * h + .1 * (tone - .5) + .05 * fib)[..., None]; return clip(c), clip(h * .85 + fib * .05 + .05), clip(.88 + fib * .03), 1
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
def card():
    y, x = np.mgrid[:N, :N].astype(f32); w = np.cos((x + noise(51, 2, 20, 1.) * 3) / N * 2 * np.pi * 72) * .5 + .5; fib = noise(52, 120, 2000, .5, .25, 1.); fl = noise(53, 500, 2000, .1); blot = noise(54, 2, 40, 1.1); cr = noise(55, 3, 60, 1.1); cre = 1 - ss(.0, .05, np.abs(cr)); h = clip(.55 + w * .18 + fib * .05 + fl * .03 - cre * .1)
    c = np.array([.70, .525, .335], f32) * (1 + .05 * (w - .5) + fib * .05 + fl * .035 + blot * .04 - cre * .06 - ss(2.2, 3.2, fib) * .3)[..., None]; return clip(c), h, clip(.86 + fib * .03), None
def bark():
    p = 'bark_brown_02_2k_jpg/bark_brown_02_'; c, d = seamless(SC_(p + 'diff_2k.jpg'), 700), seamless(SC_(p + 'disp_2k.jpg')[..., 0], 700); l = lum(c)[..., None]; L = blur(l[..., 0], 260).reshape(N, N, 1); c = mix(l, c, .45) * (.34 / np.maximum(L, .05)) * np.array([1.06, .98, .88], f32); g = noise(61, 200, 2000, .4, 1., .3)
    d = (d - d.min()) / (np.ptp(d) + 1e-6); d = clip(.55 + (d - blur(d, 300)) * 1.7); return clip(sharp(c, .7) * (1 + .09 * g)[..., None]), clip(d * .9 + g * .03 + .04), clip(.86 + g * .04), .9
def snow():
    c, d = SC_('Snow004_2K-JPG/Snow004_2K_Color.jpg'), SC_('Snow004_2K-JPG/Snow004_2K_Displacement.jpg')[..., 0]; d = (d - d.min()) / np.ptp(d); g = noise(71, 400, 2040, .1); m = noise(72, 30, 500, .8); d1, d2, i, r = cells(73, 60000); cr = ss(.05, .4, (d2 - d1) / (d1 + d2)) * r.random(60000).astype(f32)[i]; l = blur(lum(c), 30); c = mix(np.array([.66, .73, .86], f32), np.array([.84, .88, .95], f32), ss(.7, .97, l)[..., None]) * (1 + g * .03 + cr * .06 + m * .02)[..., None]; return clip(c), clip(d * .6 + .16 + cr * .05 + g * .008 + m * .05), clip(.72 - cr * .3 + g * .06), None
def grass():
    b = (SC_('forrest_ground_03_2k_jpg/forrest_ground_03_diff_2k.jpg') * .42 * 255).astype(np.uint8); h = np.full((N, N), 12, np.uint8); r = np.random.default_rng(81); pal = np.array([[.34, .44, .22], [.21, .28, .14], [.43, .49, .27], [.29, .37, .2], [.55, .54, .34], [.47, .42, .27]], f32); n = 42000; b = np.ascontiguousarray(b)
    for k in range(n):
        x, y, a, L, w = r.random() * N, r.random() * N, r.random() * 6.283, 50 + r.random() * 120, 4 + r.random() * 5; bend = (r.random() - .5) * 1.1; z = .12 + .8 * k / n * (.7 + .3 * r.random()); col = pal[r.integers(6)] * (.45 + .6 * k / n) * (.8 + .4 * r.random()); t = np.linspace(0, 1, 7); px, py = x + np.cumsum(np.cos(a + bend * t)) * L / 7, y + np.cumsum(np.sin(a + bend * t)) * L / 7; nx, ny = -np.sin(a + bend * t), np.cos(a + bend * t); ww = w * (1 - t ** 2 * .95)
        P = np.concatenate([np.stack([px + nx * ww, py + ny * ww], 1), np.stack([px, py], 1)[::-1]]); Q = np.concatenate([np.stack([px - nx * ww, py - ny * ww], 1), np.stack([px, py], 1)[::-1]])
        for ox in ((0, -N, N) if px.min() < 12 or px.max() > N - 12 else (0,)):
            for oy in ((0, -N, N) if py.min() < 12 or py.max() > N - 12 else (0,)):
                o = np.array([ox, oy]); A, B = np.round((P + o) * 16).astype(np.int32), np.round((Q + o) * 16).astype(np.int32); cv2.fillPoly(b, [A], np.minimum(col * 296, 255).tolist(), cv2.LINE_AA, 4); cv2.fillPoly(b, [B], (col * 230).tolist(), cv2.LINE_AA, 4); cv2.fillPoly(h, [A], z * 255, cv2.LINE_AA, 4); cv2.fillPoly(h, [B], z * 237, cv2.LINE_AA, 4)
    b = b.astype(f32) / 255; h = h.astype(f32) / 255; g = noise(82, 300, 2000, .2); return clip(b * (1 + g * .05)[..., None]), clip(h), clip(.78 - h * .18 + g * .03), None
def brick():
    c = TX_('brick.d'); g = noise(91, 250, 2000, .2); m = noise(92, 20, 260, .7); R, G, B = np.moveaxis(c, -1, 0); red = blur((R - B) / (R + .05), 5); w = noise(93, 20, 400, .8) * .018; b = ss(.44, .56, red + w + .02); d1, d2, i, r = cells(94, 9000); s = r.random(9000).astype(f32); pit = (1 - ss(.5, 1., d1 / (3 + 20 * s[i] ** 5))) * (s[i] > .35); l = lum(c); fis = ss(.03, .16, blur(l, 40) - blur(l, 3)) * b
    h = clip(mix(.2 + g * .05 + m * .03, .74 + m * .07 + g * .04 - pit * .22 - fis * .3, b)); return clip(sharp(c, 1., 9) * (1 + g * mix(.11, .08, b) + m * .05 - pit * b * .25)[..., None]), h, clip(.88 + g * .05 - b * .06), None
def tile_():
    c0 = np.asarray(Image.open(f'{TX}/tile.d.webp').convert('L')).astype(f32) / 255; n = c0.shape[0]; y, x = np.mgrid[:n, :n]; best = None
    for per in (2, 3, 4):  # find the grout lattice in the photo: lines x+y = a and x-y = b (mod n/per)
        for o in range(0, n // per, 2):
            s = c0[((x + y - o) % (n // per) < 3)].mean(); e = c0[((x - y - o) % (n // per) < 3)].mean(); best = min(best or (9, 0, 0), (float(s), per, o)) if s < (best or (9,))[0] else best
    _, per, oa = best; ob = min(range(0, n // per, 2), key=lambda o: c0[((x - y - o) % (n // per) < 3)].mean()); print('tile lattice', best, ob); k = N / n; p = N / per; y, x = np.mgrid[:N, :N].astype(f32); w = noise(101, 20, 140, .7) * .8
    q = lambda a: np.abs(a / p - np.round(a / p)) * p / 1.4142; d = np.minimum(q(x + y - (oa + 1.5) * k), q(x - y - (ob + 1.5) * k)) + w; f = ss(11, 17, d); c = TX_('tile.d'); inside = blur(c * f[..., None], 24) / np.maximum(blur(f, 24), .05)[..., None]; c = mix(inside, c, ss(26, 60, d)[..., None]); g = noise(102, 300, 2000, .2); m = noise(103, 6, 90, .9); sp = noise(104, 90, 900, .5)
    crk = (1 - ss(0, .035, np.abs(noise(105, 10, 120, 1.)))) * ss(.9, 1.6, noise(106, 1, 7, 1.)); tl = c * (1 + sp * .035 + m * .02 - crk * .1 - ss(1.9, 2.8, sp) * .14)[..., None]; gr = np.array([.25, .21, .165], f32) * (1 + .2 * g + .1 * sp)[..., None]; h = clip(mix(.22 + g * .05, .8 + m * .03 + sp * .012 - crk * .05 - (1 - ss(14, 46, d)) * .16, f)); return clip(mix(gr, tl, f[..., None])), h, clip(mix(.92, .36 + sp * .05 + m * .05 + crk * .2, f)), None
def subtile():
    y, x = np.mgrid[:N, :N].astype(f32); H, W = N / 8, N / 4; j = np.floor(y / H); xs = x + (j % 2) * W / 2; i = np.floor(xs / W) % 4; fx, fy = xs % W, y % H; w = noise(111, 20, 140, .7) * .7; d = np.minimum(np.minimum(fx, W - fx), np.minimum(fy, H - fy)) + w; f = ss(11, 16, d); t = np.random.default_rng(112).random((8, 4, 3)).astype(f32)[j.astype(int) % 8, i.astype(int)]; g = noise(113, 300, 2000, .2); m = noise(114, 4, 40, 1.); sp = noise(115, 60, 700, .6)
    crk = (1 - ss(0, .02, np.abs(noise(116, 20, 260, .9)))) * ss(.7, 1.5, noise(117, 1, 8, 1.) + t[..., 2] - .5); v = (.87 + .09 * t[..., 0])[..., None]; tl = v * np.array([1, .985, .94], f32) * (1 + m * .012 - crk * .16 - ss(2., 3., sp) * .2)[..., None]; gr = np.array([.58, .55, .48], f32) * (1 + .1 * g + .08 * sp)[..., None]; h = clip(mix(.25 + g * .05, .84 + m * .02 - (1 - ss(14, 80, d)) ** 2 * .3 + (t[..., 1] - .5) * .06 - crk * .03, f)); return clip(mix(gr, tl, f[..., None])), h, clip(mix(.9, .13 + sp * .02 + crk * .25, f)), None
def marble():
    g = noise(121, 400, 2000, .2); c = np.ones((N, N, 3), f32) * .5 * (1 + .05 * g)[..., None]; h = np.full((N, N), .8, f32); ro = np.full((N, N), .34, f32)
    for n, k, s in ((60000, .5, 122), (14000, .45, 123), (3600, .4, 124)):
        d1, d2, i, r = cells(s, n); on = r.random(n).astype(f32)[i] < k; q = ss(.1, .2, (d2 - d1) / (d1 + d2 + 1e-3)) * on; t = r.random((n, 3)).astype(f32)[i]; v = (.3 + .55 * t[..., 0])[..., None] * mix(np.array([1, .96, .9], f32), np.array([.94, .98, 1.02], f32), t[..., 1:2]); c = mix(c, v * (1 + .05 * g)[..., None], q[..., None]); ro = mix(ro, .2, q); h = mix(h, .84, q)
    y, x = np.mgrid[:N, :N].astype(f32); p = N / 4; d = np.minimum(np.minimum(x % p, p - x % p), np.minimum(y % p, p - y % p)); f = ss(3, 6, d); return clip(c * mix(.45, 1., f)[..., None]), clip(h * mix(.5, 1., f) + g * .006), clip(mix(.85, ro, f)), None
def metal():
    p = 'Metal009_2K-JPG/Metal009_2K_'; c = SC_(p + 'Color.jpg'); l = lum(c); g = noise(131, 200, 2000, .3, .03, 1.); d = noise(132, 4, 80, 1.); s = 1 - ss(0, .025, np.abs(noise(133, 5, 80, .9, 1., .6))); s *= ss(1., 1.8, noise(134, 2, 14, 1.)); return clip(np.repeat((.93 + (l - blur(l, 60)) * .6 + g * .025 + s * .05)[..., None], 3, -1)), clip(.6 + g * .07 + d * .05 - s * .2), clip(.5 + g * .07 + d * .05 - s * .1), None
S = dict(wood=(lambda: wood(TX_('wood.d'), 141), 14, .035), grain=(lambda: wood(TX_('grain.d'), 151), 12, .02), tile=(tile_, 14, .05), subtile=(subtile, 12, .05), brick=(brick, 12.5, .16), concrete=(concrete, 24, .05), asphalt=(asphalt, 13, .075), grass=(grass, 18, .28), snow=(snow, 20, .16), plaster=(plaster, 25, .05), fabric=(fabric, 5, .014), marble=(marble, 10, .006), card=(card, 6, .02), bark=(bark, 14, .5), rug=(rug, 16, .07), metal=(metal, 6, .002))
if __name__ == '__main__':
    for n in sys.argv[4:]:
        f, size, depth = S[n]; c, h, ro, _ = f(); px = size / N; gx, gy = [(np.roll(h, -1, a) - np.roll(h, 1, a)) * depth / (2 * px) for a in (1, 0)]; L = 1 / np.sqrt(gx * gx + gy * gy + 1)
        ao = 1.
        for s in (4, 14, 48): ao = ao * clip(1 - np.maximum(blur(h, s) - h, 0) * depth / (s * px) * 1.5)
        if n + '.d.webp' in __import__('os').listdir(TX) and n != 'rug': m = TX_(n + '.d'); k = (m ** 2.2).mean((0, 1)) / (c ** 2.2).mean((0, 1)); c = clip(c * k ** (1 / 2.2))  # keep the colour the rooms were lit for
        o = np.dstack([c, gx * -L * .5 + .5, gy * -L * .5 + .5, ro, ao, h]); np.save(f'{OUT}/{n}.npy', (clip(o) * 255 + .5).astype(np.uint8)); print(n, 'mean', c.mean((0, 1)).round(3), 'ao', float(np.mean(ao)).__round__(2), flush=True)
