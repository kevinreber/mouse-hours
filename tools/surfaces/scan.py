"""Turns real 4K scans into the 4096 x 4096 maps that ntc.py compresses: colour, normal, roughness, occlusion and height.

Every channel comes from the scan. The average colour is matched to what the rooms were lit for, and surfaces the game tints
itself are made grey first. Materials without a 4K scan that fits (carpet, grass, station tile) come from surf.py.
  python scan.py <folder with one sub-folder of 4K JPGs per asset> <out folder> name [name ...]
"""
import sys, glob, os, numpy as np, cv2
N = 4096; f32 = np.float32; clip = lambda x: np.clip(x, 0, 1); blur = lambda a, s: cv2.GaussianBlur(cv2.copyMakeBorder(a, *[int(s * 3) + 1] * 4, cv2.BORDER_WRAP), (0, 0), s)[int(s * 3) + 1:-int(s * 3) - 1, int(s * 3) + 1:-int(s * 3) - 1]
# asset, mean colour (sRGB), keep the scan's own hue (0 to 1), relief in game units and size of one repeat, roughness mean
S = dict(wood=('dark_wooden_planks', (.568, .393, .261), 1, .035, 14, .58), grain=('oak_wood_planks', (.831, .831, .831), 0, .02, 12, .58), tile=('interior_tiles', (.674, .593, .524), 1, .05, 14, .39),
         brick=('large_red_bricks', (.535, .353, .265), 1, .16, 12.5, .84), concrete=('concrete_floor_02', (.509, .501, .481), .6, .05, 24, .8), asphalt=('asphalt_02', (.181, .179, .189), .7, .075, 13, .8),
         snow=('Snow004', (.846, .888, .957), .5, .16, 20, .66), plaster=('white_plaster_02', (.866, .866, .866), 0, .05, 25, .82), fabric=('rough_linen', (.839, .839, .839), 0, .014, 5, .88),
         marble=('terrazzo_tiles', (.614, .614, .613), .25, .006, 20, .27), card=('Cardboard004', (.701, .526, .335), 1, .02, 6, .86), bark=('bark_brown_02', (.417, .37, .294), .8, .3, 14, .86), metal=('Metal009', (.93, .93, .93), 0, .004, 6, .5))
def load(folder, *keys):
    for k in keys:
        for f in sorted(glob.glob(f'{folder}/*')):
            if k.lower() in os.path.basename(f).lower() and f.lower().endswith('.jpg'):
                a = cv2.imread(f, cv2.IMREAD_COLOR)[..., ::-1]; return (a if a.shape[:2] == (N, N) else cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA)).astype(f32) / 255
def make(n, root):
    asset, mean, hue, depth, size, rough = S[n]; d = f'{root}/{asset}'; mean = np.array(mean, f32)
    c, h, r, a, m = load(d, '_diff_', '_color'), load(d, '_disp'), load(d, '_rough'), load(d, '_ao_', 'ambientocc'), load(d, '_nor_gl', '_normalgl')
    low = lambda a, s: cv2.resize(blur(cv2.resize(a, (256, 256), interpolation=cv2.INTER_AREA), s), (N, N), interpolation=cv2.INTER_CUBIC)
    c = c ** 2.2; l = c @ np.array([.2126, .7152, .0722], f32); flat = low(l, 3 if n in ('plaster', 'concrete') else 14); k = (l.mean() / np.maximum(flat, 1e-3)) ** .8; c *= k[..., None]; l *= k  # big light and dark patches would show as repeats, most of all on bare walls
    grey = l[..., None] * (mean ** 2.2 / (mean ** 2.2).mean()); c = grey + (c - grey) * hue; c = clip(c * (mean ** 2.2) / c.mean((0, 1))) ** (1 / 2.2)
    h = h[..., 0]; h = h - low(h, 12) * .8; lo, hi = np.percentile(h[::8, ::8], [.3, 99.7]); h = clip((h - lo) / max(hi - lo, 1e-4)) * .94 + .03
    r = clip(r[..., 0] + rough - r[..., 0].mean()); x, y = m[..., 0] * 2 - 1, 1 - m[..., 1] * 2  # our rows run down, the scan's green points up
    px = size / N; own = 1.; g = [np.roll(h, -4, i)[::4, ::4] - np.roll(h, 4, i)[::4, ::4] for i in (1, 0)]; print(n, 'normals agree with height:', [round(float(-np.corrcoef(g[i].ravel(), (x, y)[i][::4, ::4].ravel())[0, 1]), 2) for i in (0, 1)])  # both must be above zero
    for s in (4, 14, 48): own = own * clip(1 - np.maximum(blur(h, s) - h, 0) * depth / (s * px) * 1.5)
    a = own if a is None else np.minimum(a[..., 0], own ** .5)
    if n == 'concrete':  # the joint between two pavement slabs, which this scan doesn't have: 2 cm wide at the edge of each repeat
        e = np.minimum(np.arange(N) + .5, N - np.arange(N) - .5) * px; X, Y = np.meshgrid(e, e); q = lambda d: clip((.17 - d) / .09); j = np.maximum(q(X), q(Y)).astype(f32); s = np.sign(np.arange(N) - N / 2 + .5)
        c, h, a = c * (1 - .62 * j)[..., None], h * (1 - .8 * j), a * (1 - .5 * j); x = x + s[None] * ((X > .08) & (X < .17)) * .45; y = y + s[:, None] * ((Y > .08) & (Y < .17)) * .45
    return np.dstack([c, x * .5 + .5, y * .5 + .5, r, a, h])
if __name__ == '__main__':
    root, out = sys.argv[1:3]
    for n in sys.argv[3:]: o = make(n, root); np.save(f'{out}/{n}.npy', (clip(o) * 255 + .5).astype(np.uint8)); print(n, 'done', flush=True)
