"""Closes the giant's open hands: the right around his broom, the left around his phone.

The model has one bone per hand, so the fingers are bent here, once, in assets/people/giant.glb.
Run from the repository root with the model as it was before (python tools/hands/grip.py IN.glb OUT.glb); needs numpy and scipy.
It prints where the broom and phone sit in each hand, for GRIP in js/assets.js.
"""
import json, struct, sys
import numpy as np
from scipy.optimize import minimize

T = {5126: 'f4', 5123: 'u2', 5121: 'u1', 5125: 'u4', 5122: 'i2', 5120: 'i1'}; N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
step = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))

class Model:
    def __init__(s, path):
        s.raw = bytearray(open(path, 'rb').read()); n = struct.unpack('<I', s.raw[12:16])[0]; s.j = json.loads(s.raw[20:20 + n]); s.base = 28 + n
    def view(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; c = N[a['type']]; t = np.dtype('<' + T[a['componentType']])
        return np.ndarray((a['count'], c), t, s.raw, s.base + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', t.itemsize * c), t.itemsize)), a
    def read(s, i):
        x, a = s.view(i); return x / np.iinfo(x.dtype).max if a.get('normalized') else x.astype(float)
    def write(s, i, x, rows):
        v, a = s.view(i); q = np.iinfo(v.dtype).max; v[rows] = np.round(np.clip(x, -1, 1) * q)
        if 'min' in a: a['min'], a['max'] = v.min(0).tolist(), v.max(0).tolist()
    def save(s, path):
        s_ = json.dumps(s.j, separators=(',', ':')).encode(); s_ += b' ' * (-len(s_) % 4); body = bytes(s.raw[s.base - 8:])
        open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 20 + len(s_) + len(body)) + struct.pack('<I4s', len(s_), b'JSON') + s_ + body)

# The hand lies flat in (u, v), with the palm facing -n. Right hand; the left is its mirror image.
F = np.array([[-.71750801, -.69600199, -.02763121], [.1218535, -.16447796, .97882518], [-.68580899, .69894795, .20282454]])
CHAIN = [[(.42, 1.0), (.68, 1.5), (.83, 1.79), (.98, 2.12)], [(.68, .93), (1.08, 1.38), (1.3, 1.63), (1.52, 1.9)], [(.82, .78), (1.27, 1.13), (1.5, 1.32), (1.77, 1.52)],
         [(.92, .55), (1.27, .79), (1.45, .9), (1.66, 1.02)], [(.1, .5), (0, 1.02), (-.01, 1.38), (0, 1.72)]] # index, middle, ring, little, thumb: knuckles, then tip

def turn(p, o, ax, a):  # rotate p about o by an angle of its own
    q = p - o; c, s = np.cos(a)[:, None], np.sin(a)[:, None]; return o + q * c + np.cross(ax, q) * s + ax * (q @ ax)[:, None] * (1 - c)

class Hand:
    def __init__(s, p, nr):
        s.p, s.nr = p, nr; s.fingers = []; D = []
        for ch in CHAIN:
            pts = []
            for k, c in enumerate(ch):
                c = np.array(c); d = unit(np.subtract(ch[min(k + 1, 3)], ch[min(k, 2)])); r = p[:, :2] - c; al = r @ d; la = abs(r @ np.array([-d[1], d[0]])); m = (abs(al) < .09) & (la < .15); pts.append([*c, p[m, 2].mean()])
            pts = np.array(pts); ds = []
            for a, b in zip(pts, pts[1:]): ab = b - a; k = np.clip((p - a) @ ab / (ab @ ab), 0, 1); ds.append(np.linalg.norm(p - a - k[:, None] * ab, axis=1))
            s.fingers.append(pts); D.append(np.min(ds, 0))
        D = np.array(D); s.m = np.exp(-(D / .085) ** 2 + (D.min(0) / .085) ** 2); s.m /= s.m.sum(0); s.near = D
        s.w = []
        for pts in s.fingers:
            w = []
            for k in range(3): d = unit(pts[k + 1] - (pts[k - 1] if k else pts[k])); w.append(step(-.2 if k == 0 else -.1, .16 if k == 0 else .1, (p - pts[k]) @ d))
            s.w.append(w)
    # angles per finger: spread, then the three knuckles. The thumb's first is its swing across the palm.
    def finger(s, i, a, p, nr=None, sel=slice(None)):
        J = s.fingers[i]; d = unit(J[3] - J[0]); ax = unit(np.cross(d, [0, 0, -1.])); n = nr
        if i == 4: sw = -unit(s.fingers[1][0] * [1, 1, 0]); ax = unit(np.cross(d, [1., 0, -.6])); ops = [(2, ax, a[3]), (1, ax, a[2]), (0, ax, a[1]), (0, sw, a[0])]
        else: ops = [(2, ax, a[3]), (1, ax, a[2]), (0, ax, a[1]), (0, np.array([0, 0, 1.]), a[0])]
        for k, x, t in ops:
            w = s.w[i][k][sel] * t; p = turn(p, J[k], x, w)
            if n is not None: n = turn(n, 0, x, w)
        return p if nr is None else (p, n)
    def pose(s, A):
        P = np.zeros_like(s.p); R = np.zeros_like(s.p)
        for i, a in enumerate(A): p, n = s.finger(i, a, s.p, s.nr); P += s.m[i][:, None] * p; R += s.m[i][:, None] * n
        return P, R / np.linalg.norm(R, axis=1)[:, None]
    def fit(s, sdf, want, press, thumb): # thumb: where its tip should come to rest
        A = []
        for i in range(5):
            own = np.where((s.m[i] > .9) & (s.near[i] < .2) & (s.w[i][1] > .5))[0]; under = own[s.nr[own] @ np.array([0, 0, -1.]) > .6] if i < 4 else own
            seg = [under[(s.w[i][1][under] > .9) & (s.w[i][2][under] < .1)], under[s.w[i][2][under] > .9]]; tie = np.array(want[i]); wt = np.array([2, .15, .15, .15] if i < 4 else [.1, .1, .2, .2])
            tipw = np.array([np.argmin(np.linalg.norm(s.p - s.fingers[i][3], axis=1))])
            def cost(a):
                g = sdf(s.finger(i, a, s.p[own], sel=own)); c = 60 * np.mean(np.minimum(g + press, 0) ** 2) * 10
                for q in seg:
                    if len(q): c += 3 * max(sdf(s.finger(i, a, s.p[q], sel=q)).min(), 0) ** 2 * 10
                if i == 4: c += .6 * np.sum((s.finger(i, a, s.fingers[4][3:] - .12 * unit(s.fingers[4][3] - s.fingers[4][2]), sel=tipw) - thumb) ** 2)
                return c + .01 * np.sum(wt * (a - tie) ** 2) + np.sum(np.minimum(a[1:] + .15, 0) ** 2) + np.sum(np.maximum(a[1:] - 1.75, 0) ** 2)
            r = minimize(cost, want[i], method='Nelder-Mead', options=dict(maxiter=1500, xatol=1e-3, fatol=1e-7)); A.append(r.x)
            g = sdf(s.finger(i, r.x, s.p[own], sel=own)); print('  ', ['index', 'middle', 'ring', 'little', 'thumb'][i], np.round(r.x, 2), 'deepest', round(float(g.min()), 3), 'touching', int((g < .03).sum()))
        return A

def rod(c, d, r): return lambda p: np.linalg.norm(np.cross(p - c, d), axis=-1) - r
def slab(c, M, h):
    def f(p): q = abs((p - c) @ M.T) - h; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0)
    return f

def main(src, out):
    m = Model(src); j = m.j; names = [j['nodes'][k]['name'] for k in j['skins'][0]['joints']]; IB = m.read(j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    for side in 'RL':
        k = names.index('wrist_' + side); flip = np.array([1 if side == 'R' else -1, 1, 1.]); print('right hand, broom' if side == 'R' else 'left hand, phone')
        for pr in j['meshes'][0]['primitives']:
            A = pr['attributes']; J, W = m.read(A['JOINTS_0']).astype(int), m.read(A['WEIGHTS_0']); w = (W * (J == k)).sum(1); rows = np.where(w > .5)[0]
            if j['materials'][pr['material']]['name'] != 'skin': continue
            P = m.read(A['POSITION'])[rows]; R = m.read(A['NORMAL'])[rows]; B = IB[k]; L = B[:3, :3]
            p = (P @ L.T + B[:3, 3]) * flip @ F.T; nr = R @ L.T; nr = nr / np.linalg.norm(nr, axis=1)[:, None] * flip @ F.T; h = Hand(p, nr)
            if side == 'R':
                ax = unit([-.5, .45, 0]); ax = unit(s_fix(h, ax)); pal = h.fingers; c = (pal[1][0] + pal[2][0]) / 2; back = unit(np.array([.56, .83, 0])); c = c - back * .1
                near = np.linalg.norm(np.cross(p - c, [0, 0, 1.]), axis=1) < .3; c[2] = p[near & (nr[:, 2] < 0), 2].min() - .2 + .03
                want = []
                for i in range(4): d = h.fingers[i][3] - h.fingers[i][0]; goal = np.cross(ax, [0, 0, 1.]); goal = goal * np.sign(goal @ d); want.append([np.arctan2(goal[1], goal[0]) - np.arctan2(d[1], d[0]) + (1.5 - i) * .03, 1.1, 1.3, .8])
                want.append([1.0, .2, .4, .5]); A_ = h.fit(rod(c, ax, .2), want, .0, c + ax * .3 - [0, 0, .37] + back * .05); info = dict(at=c, along=ax)
            else:
                a = 1.0; L_ = np.array([np.cos(a + .75), np.sin(a + .75), 0]); S_ = np.cross([0, 0, 1.], L_); M = np.array([S_, L_, [0, 0, 1.]]); half = np.array([.475, .975, .06])
                c = np.array([.42, .78, 0]) + L_ * .42 - S_ * np.sign(S_ @ [-1, .4, 0]) * .06; near = np.linalg.norm(p[:, :2] - [.45, .7], axis=1) < .3; c[2] = p[near & (nr[:, 2] < 0), 2].min() - .06 + .02
                want = [[-.05, .3, .6, .5], [-.03, .3, .7, .6], [0, .35, .8, .6], [.05, .4, .8, .6], [.5, .1, .3, .3]]; A_ = h.fit(slab(c, M, half), want, .0, c + L_ * .1 + S_ * np.sign(S_ @ [-1, .4, 0]) * .3 - [0, 0, .18]); info = dict(at=c, along=L_)
            q, r = h.pose(A_); world = lambda v: (v @ F) * flip
            m.write(A['POSITION'], (world(q) - B[:3, 3]) @ np.linalg.inv(L).T, rows); r = world(r) @ np.linalg.inv(L).T; m.write(A['NORMAL'], r / np.linalg.norm(r, axis=1)[:, None], rows)
            print('  at', np.round(world(info['at']), 3).tolist(), 'along', np.round(world(info['along']), 3).tolist(), 'palm', np.round(world(np.array([0, 0, -1.])), 3).tolist())
    m.save(out)
def s_fix(h, ax): # the rod rests along the knuckles, from the little finger to the index
    a = h.fingers[0][0] - h.fingers[3][0]; return [a[0], a[1], 0]
main(*sys.argv[1:3])
