#!/usr/bin/env python3
"""Paints every ground, road and wall texture used by src/world (all original, all tileable).

    python3 src/world/bake/bake-textures.py [name ...]      -> assets/tex/w_*.webp

Colour maps are sRGB. "_n" maps hold normal x, normal y, height (blue): the shaders rebuild z and use
height for blending, cavity shading and puddles.
"""
import sys, os, math
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates

OUT = os.path.join(os.path.dirname(__file__), '../../../assets/tex')
N = 1024
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)

def rng(seed): return np.random.default_rng(seed)

def noise(seed, beta=2.0, lo=1, hi=512, n=N, stretch=(1, 1)):
    """Periodic noise with a power-law spectrum between `lo` and `hi` cycles per tile; mean 0, std 1."""
    fy = np.fft.fftfreq(n, 1 / n)[:, None] * stretch[1]; fx = np.fft.rfftfreq(n, 1 / n)[None, :] * stretch[0]
    f = np.hypot(fx, fy); amp = np.where((f >= lo) & (f <= hi), np.maximum(f, 1e-6) ** (-beta / 2), 0)
    r = rng(seed); spec = amp * np.exp(2j * np.pi * r.random(amp.shape))
    a = np.fft.irfft2(spec, s=(n, n)); a -= a.mean(); return (a / a.std()).astype(np.float32)

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t); t = t[..., None] if (np.ndim(a) == 3 or np.ndim(b) == 3 or np.ndim(a) == 1) and t.ndim == 2 else t
    return a * (1 - t) + b * t
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def blur(a, s): return gaussian_filter(a, s, mode='wrap')

def voronoi(seed, count, jitter_warp=0.0, metric=(1, 1), k=2):
    """Distances to the k nearest of `count` periodic random points, plus the id of the nearest."""
    r = rng(seed); p = r.random((count, 2)) * N
    P = np.concatenate([p + np.array([i, j]) * N for i in (-1, 0, 1) for j in (-1, 0, 1)]); ids = np.tile(np.arange(count), 9)
    X, Y = xx, yy
    if jitter_warp: X = X + noise(seed + 50, 2.4, 3, 120) * jitter_warp; Y = Y + noise(seed + 51, 2.4, 3, 120) * jitter_warp
    m = np.array(metric, np.float32); t = cKDTree(P * m); d, i = t.query(np.stack([X.ravel(), Y.ravel()], 1) * m, k=k)
    return d.reshape(N, N, k).astype(np.float32), ids[i[:, 0]].reshape(N, N), ids[i[:, 1]].reshape(N, N)

def save(name, col, h, bump, q=80, qn=82):
    """h in 0..1; `bump` = how many texels tall the full height range is."""
    h = h.astype(np.float32); gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * bump; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * bump
    L = np.sqrt(gx * gx + gy * gy + 1); n = np.stack([-gx / L * 0.5 + 0.5, gy / L * 0.5 + 0.5, np.clip(h, 0, 1)], -1)
    write(name, col, q); write(name + '_n', n, qn)
HALF = {n + '_n' for n in ('grass', 'shola', 'litter', 'soil', 'gravel', 'moss', 'laterite', 'rock')} | {'masonry_n', 'concrete_n'} # these ship at 512 px to save download
def write(name, a, q):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)); im = im.resize((N // 2, N // 2), Image.BOX) if name in HALF else im
    f = f'{OUT}/w_{name}.webp'; im.save(f, quality=q, method=6); print(f'{name:14s} {os.path.getsize(f) >> 10} KB')

class Canvas:
    """Painter's-algorithm splatting of small sprites with wrap-around, keeping colour and height."""
    def __init__(s, col, h): s.c = np.broadcast_to(col, (N, N, 3)).astype(np.float32).copy(); s.h = np.broadcast_to(h, (N, N)).astype(np.float32).copy()
    def put(s, cx, cy, col, h, a, shadow=0.0):
        k = a.shape[0]; ix = (np.arange(k) + int(cx) - k // 2) % N; iy = (np.arange(k) + int(cy) - k // 2) % N; g = np.ix_(iy, ix)
        if shadow: # soft contact shadow, offset down-right
            g2 = np.ix_((iy + 2) % N, (ix + 2) % N); s.c[g2] *= (1 - shadow * a)[..., None]
        s.c[g] = s.c[g] * (1 - a[..., None]) + col * a[..., None]; s.h[g] = s.h[g] * (1 - a) + (s.h[g] * 0.55 + h) * a

_grid = {}
def local(k, ang):
    if k not in _grid: v = np.arange(k, dtype=np.float32) - (k - 1) / 2; _grid[k] = np.meshgrid(v, v)
    X, Y = _grid[k]; c, s = math.cos(ang), math.sin(ang); return X * c + Y * s, -X * s + Y * c

def leaf(r, cv, pal, L, asp, light=1.0, shadow=0.35, curl=1.0):
    k = int(L * 1.15) | 1; u, v = local(k, r.random() * 6.283); t = u / L + 0.5; bend = (r.random() - 0.5) * 0.25 * L * ((t - 0.5) ** 2 * 4 - 0.5); v = v - bend
    w = asp * L * np.sqrt(np.clip(t * (1 - t), 0, 1)) * (1.15 - 0.55 * t); a = np.clip(w - np.abs(v) + 0.5, 0, 1) * (t > 0) * (t < 1)
    rib = np.exp(-(v / 0.9) ** 2) * 0.25; vein = 0.06 * np.sin((np.abs(v) * 1.1 + u) * 0.8); q = v / np.maximum(w, 1)
    c = pal[r.integers(len(pal))] * (0.7 + 0.55 * r.random()) * light; shade = 1 + 0.28 * q * curl + rib + vein - 0.18 * q * q
    cv.put(r.random() * N, r.random() * N, c * shade[..., None], 0.16 + 0.10 * q * q * curl + 0.06 * rib, a, shadow)

def blade(r, cv, x, y, ang, L, W, c0, c1, lift=0.2, shadow=0.0):
    k = int(L * 1.1) | 1; u, v = local(k, ang); t = u / L + 0.5; v = v - (r.random() - 0.5) * 0.5 * L * (t * t - 0.33); w = W * np.clip(1 - t, 0, 1) ** 0.6 * np.clip(t * 12, 0, 1)
    a = np.clip(w - np.abs(v) + 0.45, 0, 1) * (t > 0) * (t < 1); col = c0 + (c1 - c0) * np.clip(t, 0, 1)[..., None]
    cv.put(x, y, col * (1 + 0.3 * np.clip(v / max(W, 1), -1, 1))[..., None], lift * (0.35 + 0.65 * np.clip(t, 0, 1)), a, shadow)

# ---------------------------------------------------------------- ground layers
def grass(name='grass', seed=1, pal=('#4c5f2c', '#5d6f34', '#6d7a3c', '#3f5427', '#77794a'), base='#262a18', n=24000, L=(26, 78), W=2.1, tufts=0, q=78):
    r = rng(seed); m = noise(seed, 2.6, 2, 60); cv = Canvas(mix(rgb(base), rgb('#3a2f1f'), ss(-0.4, 1.4, m)) * (1 + 0.16 * noise(seed + 1, 1.2, 20, 400))[..., None], 0.12 + 0.05 * noise(seed + 2, 1.6, 10, 300))
    P = [rgb(p) for p in pal]; T = r.random((max(1, tufts), 2)) * N; ph = r.random(8) * 6.28
    for i in range(n):
        f = i / n; c = P[r.integers(len(P))] * (0.42 + 0.72 * f) * (0.8 + 0.4 * r.random()); l = L[0] + (L[1] - L[0]) * r.random() ** 1.6
        if tufts: q0 = T[r.integers(tufts)]; an = r.random() * 6.283; d = r.random() ** 0.7 * 42 + l * 0.35; x, y = q0[0] + math.cos(an) * d, q0[1] + math.sin(an) * d; an += (r.random() - 0.5) * 0.9
        else: x, y = r.random() * N, r.random() * N; an = r.random() * 6.283
        blade(r, cv, x, y, an, l, W * (0.6 + 0.7 * r.random()), c * 0.6, c * 1.12, 0.10 + 0.28 * f, 0.10 if f > 0.4 else 0.0)
    for i in range(260 if not tufts else 0): # small round-leaved weeds
        x, y, k = r.random() * N, r.random() * N, r.integers(3, 6); c = rgb('#5b7a3c') * (0.7 + 0.5 * r.random())
        for j in range(k):
            an = j * 6.283 / k + r.random(); R = 6 + r.random() * 6; s = int(R * 2.4) | 1; u, v = local(s, an); a = np.clip(R * 0.9 - np.hypot(u, v * 1.15) + 0.5, 0, 1)
            cv.put(x + math.cos(an) * R, y + math.sin(an) * R, (c * (1 - 0.35 * np.exp(-(v / 1.1) ** 2)))[..., None] * np.ones(3) if False else c * (1 - 0.3 * np.exp(-(v / 1.1) ** 2))[..., None], 0.32, a, 0.25)
    save(name, cv.c, np.clip(cv.h * 1.4, 0, 1), 7, q)

def litter():
    r = rng(11); m = noise(12, 2.2, 2, 80); cv = Canvas(mix(rgb('#241a12'), rgb('#3a2a1b'), ss(-1, 1.2, m)) * (1 + 0.22 * noise(13, 0.9, 30, 500))[..., None], 0.12 + 0.05 * m)
    old = [rgb(c) for c in ('#4b3523', '#5a402a', '#3b2a1e', '#6b4a2d', '#57432f')]; new = [rgb(c) for c in ('#7d5a36', '#8c6840', '#6f4c2c', '#9a7a4a', '#5d4631', '#7a4a2a', '#6d6a36')]
    for i in range(5200): leaf(r, cv, old, 16 + 26 * r.random(), 0.42 + 0.3 * r.random(), 0.55 + 0.35 * i / 5200, 0.22)
    for i in range(2300): leaf(r, cv, new, 24 + 34 * r.random(), 0.36 + 0.3 * r.random(), 0.72 + 0.3 * i / 2300, 0.4)
    for i in range(420): # twigs
        c = rgb('#4a382a') * (0.6 + 0.7 * r.random()); blade(r, cv, r.random() * N, r.random() * N, r.random() * 6.283, 40 + 110 * r.random(), 1.6 + 1.6 * r.random(), c, c * 1.2, 0.34, 0.35)
    for i in range(300): c = rgb('#55683a') * (0.6 + 0.6 * r.random()); blade(r, cv, r.random() * N, r.random() * N, r.random() * 6.283, 16 + 30 * r.random(), 1.8, c * 0.7, c, 0.3, 0.2)
    save('litter', cv.c, np.clip(cv.h * 1.5, 0, 1), 9, 76)

def stones(seed, count, warp, lo, hi, metric=(1, 1)):
    """Rounded embedded stones: returns height 0..1 (0 = ground), id map, tint"""
    d, i0, _ = voronoi(seed, count, warp, metric); edge = d[..., 1] - d[..., 0]; r = rng(seed + 9); size = r.random(count)[i0]; keep = size > lo
    cell = math.sqrt(N * N / count); e = edge / cell; h = ss(0.04 + 0.35 * (1 - size), 0.30 + 0.45 * (1 - size), e) ** 0.6 * keep * (0.55 + 0.45 * size); return h * hi, i0, r

def soil():
    m = noise(21, 2.3, 2, 40); f = noise(22, 1.7, 12, 500); h = 0.42 + 0.10 * f + 0.06 * m; col = mix(rgb('#4f3222'), rgb('#6d452c'), ss(-1.3, 1.3, m)) * (1 + 0.13 * noise(23, 1.0, 40, 512) + 0.10 * f)[..., None]
    for seed, cnt, lo, hi, w in ((24, 900, 0.72, 0.42, 5), (25, 5200, 0.7, 0.25, 2)):
        s, i0, r = stones(seed, cnt, w, lo, 1); tint = np.stack([0.42 + 0.22 * r.random(cnt), 0.29 + 0.13 * r.random(cnt), 0.20 + 0.1 * r.random(cnt)], -1)[i0]
        h = h + s * hi; col = mix(col, tint * (0.75 + 0.35 * s + 0.08 * f)[..., None], ss(0.05, 0.3, s) * 0.85); col *= (1 - 0.35 * ss(0.0, 0.08, s) * (1 - ss(0.1, 0.35, s)))[..., None]
    cv = Canvas(col, h); r = rng(26); pal = [rgb(c) for c in ('#6b4a2d', '#7d6038', '#4e3a26')]
    for i in range(380): leaf(r, cv, pal, 14 + 22 * r.random(), 0.45, 0.85, 0.3)
    for i in range(900): c = rgb('#5a6a34') * (0.55 + 0.6 * r.random()); blade(r, cv, r.random() * N, r.random() * N, r.random() * 6.283, 14 + 26 * r.random(), 1.6, c * 0.7, c, 0.2, 0.2)
    save('soil', cv.c, np.clip(cv.h * 0.9, 0, 1), 9, 78)

def laterite():
    m = noise(31, 2.4, 2, 30); f = noise(32, 1.9, 6, 500); lay = noise(33, 2.0, 3, 80, stretch=(0.28, 1.0)); pits = np.zeros((N, N), np.float32)
    for sd, cnt, amt in ((34, 420, 1.0), (35, 2400, 0.7), (36, 9000, 0.4)):
        d, i0, _ = voronoi(sd, cnt, 6); r = rng(sd + 3).random(cnt)[i0]; cell = math.sqrt(N * N / cnt); pits += amt * (1 - ss(0.10, 0.42 * (0.4 + 0.6 * r), d[..., 0] / cell)) * (r > 0.45)
    h = 0.62 + 0.10 * f + 0.09 * lay + 0.05 * m - 0.22 * np.minimum(pits, 1.4)
    c = mix(rgb('#7c4028'), rgb('#a25f38'), ss(-1.2, 1.4, lay + 0.5 * m)); c = mix(c, rgb('#b98253'), ss(0.7, 2.0, noise(37, 1.8, 5, 200)) * 0.55); c = mix(c, rgb('#4a2a1e'), np.clip(pits, 0, 1) * 0.6)
    c = c * (1 + 0.14 * f + 0.07 * noise(38, 0.6, 60, 512))[..., None]; save('laterite', c, np.clip(h, 0, 1), 11, 76)

def rock():
    w = noise(41, 2.2, 2, 60); d, i0, _ = voronoi(42, 26, 38, (1, 0.62)); e = (d[..., 1] - d[..., 0]) / 200; crack = 1 - ss(0.0, 0.045, e); d2, i2, _ = voronoi(43, 160, 22, (1, 0.7)); e2 = (d2[..., 1] - d2[..., 0]) / 81; crack2 = (1 - ss(0, 0.07, e2)) * ss(0.2, 1.0, w)
    plane = rng(44).random(26)[i0]; pl2 = rng(45).random(160)[i2]; f = noise(46, 1.8, 6, 512); g = noise(47, 0.4, 90, 512); h = 0.55 + 0.10 * w + 0.11 * f + 0.14 * (plane - 0.5) + 0.07 * (pl2 - 0.5) - 0.30 * crack - 0.16 * crack2 + 0.02 * g
    c = mix(rgb('#4d4d4b'), rgb('#77746d'), ss(-1.6, 1.6, f + 0.6 * w)) * (1 + 0.10 * g + 0.16 * (plane - 0.5))[..., None]; c = mix(c, rgb('#8d8064'), ss(0.9, 2.2, noise(48, 1.9, 4, 90)) * 0.35)
    st = noise(49, 1.8, 2, 200, stretch=(1, 0.12)); c = mix(c, rgb('#2e2f2e'), ss(0.5, 1.9, st) * 0.55) # water streaks run down
    li = ss(0.85, 1.25, noise(50, 1.4, 8, 220) + 0.5 * w); c = mix(c, rgb('#8f967f'), li * 0.5); mo = ss(0.7, 1.7, noise(51, 1.7, 4, 260) - 0.5 * f); c = mix(c, rgb('#4b5630'), mo * 0.55); c = c * (1 - 0.6 * np.maximum(crack, crack2 * 0.7))[..., None]
    save('rock', c, np.clip(h, 0, 1), 16, 76)

def gravel():
    m = noise(61, 2.2, 2, 40); f = noise(62, 1.6, 12, 500); h = 0.30 + 0.07 * f + 0.05 * m; col = mix(rgb('#5b3a28'), rgb('#7a4f35'), ss(-1.2, 1.2, m)) * (1 + 0.12 * f)[..., None]
    for sd, cnt, lo, hi, w in ((63, 8200, 0.42, 0.24, 1.5), (64, 2100, 0.52, 0.40, 3), (65, 520, 0.72, 0.55, 5)):
        s, i0, r = stones(sd, cnt, w, lo, 1); g = 0.33 + 0.26 * r.random(cnt); warm = r.random(cnt); tint = np.stack([g * (1 + 0.20 * warm), g * (1 + 0.04 * warm), g * (0.95 - 0.12 * warm)], -1)[i0]
        col = col * (1 - 0.45 * ss(0, 0.06, s) * (1 - ss(0.08, 0.3, s)))[..., None]; col = mix(col, tint * (0.72 + 0.38 * s + 0.07 * f)[..., None], ss(0.08, 0.3, s)); h = np.maximum(h, h * 0.6 + s * hi + 0.06)
    cv = Canvas(col, h); r = rng(66); pal = [rgb(c) for c in ('#6b4a2d', '#7d6038', '#4e3a26')]
    for i in range(240): leaf(r, cv, pal, 16 + 24 * r.random(), 0.42, 0.85, 0.35)
    for i in range(1500): t = r.integers(40); c = rgb('#566a33') * (0.55 + 0.6 * r.random()); blade(r, cv, (t * 377) % N + r.normal() * 22, (t * 619) % N + r.normal() * 22, r.random() * 6.283, 16 + 34 * r.random(), 1.8, c * 0.6, c, 0.26, 0.2)
    save('gravel', cv.c, np.clip(cv.h, 0, 1), 10, 78)

def moss():
    """Low wet undergrowth: moss cushions, fern tips and clover; used on banks and under trees"""
    m = noise(71, 2.0, 3, 60); f = noise(72, 1.3, 20, 400); cv = Canvas(mix(rgb('#27301a'), rgb('#42511f'), ss(-1.2, 1.4, m + 0.4 * f)) * (1 + 0.2 * f)[..., None], 0.25 + 0.08 * m + 0.05 * f); r = rng(73)
    G = [rgb(c) for c in ('#47592a', '#5a6b30', '#38492a', '#697a3c')]
    for i in range(6500):
        c = G[r.integers(4)] * (0.6 + 0.6 * r.random()) * (0.7 + 0.4 * i / 6500); R = 3 + 7 * r.random(); s = int(R * 2.6) | 1; u, v = local(s, r.random() * 6.283); q = np.hypot(u, v * 1.3) / R; cv.put(r.random() * N, r.random() * N, c * (1.12 - 0.35 * q - 0.2 * np.exp(-(v / 1.0) ** 2))[..., None], 0.3 * (1 - q * 0.4), np.clip((1 - q) * R + 0.4, 0, 1), 0.18)
    for i in range(150): # fern fronds
        x, y, an, L = r.random() * N, r.random() * N, r.random() * 6.283, 60 + 70 * r.random(); c = G[r.integers(4)] * (0.85 + 0.45 * r.random()); n = int(L / 4.2)
        for j in range(n):
            t = j / n; px, py = x + math.cos(an) * L * t, y + math.sin(an) * L * t; l = 26 * (1 - t) ** 0.8 + 4
            for sd in (-1, 1): b = an + sd * (1.25 - 0.4 * t); blade(r, cv, px + math.cos(b) * l * 0.5, py + math.sin(b) * l * 0.5, b, l, 2.1, c * 0.75, c * 1.05, 0.42, 0.14)
    for i in range(500): leaf(r, cv, [rgb('#6b4a2d'), rgb('#59452c')], 14 + 20 * r.random(), 0.45, 0.8, 0.3)
    save('moss', cv.c, np.clip(cv.h * 1.25, 0, 1), 8, 77)

# ---------------------------------------------------------------- road and masonry
def asphalt():
    f = noise(81, 1.2, 60, 512); m = noise(82, 2.0, 2, 30); h = 0.34 + 0.05 * f + 0.02 * m; g = np.full((N, N), 0.27, np.float32) * (1 + 0.10 * f); warm = np.zeros((N, N), np.float32)
    for sd, cnt, lo, hi in ((83, 42000, 0.35, 0.22), (84, 12500, 0.45, 0.42), (85, 4200, 0.62, 0.56)):
        s, i0, r = stones(sd, cnt, 1.0, lo, 1); v = 0.30 + 0.34 * r.random(cnt) ** 1.5; t = v[i0] * (0.80 + 0.28 * s); a = ss(0.10, 0.4, s); w = (r.random(cnt) * 0.12)[i0]; g = g * (1 - 0.5 * ss(0, 0.08, s) * (1 - ss(0.1, 0.35, s))); g = g * (1 - a) + t * a; warm = warm * (1 - a) + w * a; h = np.maximum(h, s * hi + 0.12 + 0.02 * f)
    c = np.stack([g * (1 + warm * 0.55), g * (1 + warm * 0.12), g * (1 - warm * 0.5)], -1); save('asphalt', c, np.clip(h, 0, 1), 7, 80, 84)

def roadmask():
    """R cracks, G bitumen patches and seams, B blotches (oil, damp, wear). One tile covers 9.2 m x 9.2 m."""
    big, _, _ = voronoi(91, 34, 34); e = (big[..., 1] - big[..., 0]); gate = ss(0.35, 1.1, noise(92, 2.0, 1, 5)); crack = (1 - ss(0.6, 2.6 + 0.8 * noise(93, 1.5, 8, 100), e)) * gate
    al, _, _ = voronoi(94, 1700, 7); ea = al[..., 1] - al[..., 0]; zone = ss(1.15, 1.7, noise(95, 2.2, 2, 14)); crack = np.maximum(crack, (1 - ss(0.4, 1.9, ea)) * zone) # crazed 'crocodile' areas
    p = np.zeros((N, N), np.float32); r = rng(96); wob = noise(97, 1.8, 6, 200) * 2.2
    for cx, cy, w, h, an in ((230, 300, 120, 74, 0.06), (760, 640, 96, 190, -0.04), (520, 905, 150, 52, 0.03), (905, 180, 58, 80, 0.1)):
        X = (xx - cx + N / 2) % N - N / 2; Y = (yy - cy + N / 2) % N - N / 2; u = X * math.cos(an) + Y * math.sin(an); v = -X * math.sin(an) + Y * math.cos(an); d = np.maximum(np.abs(u) - w, np.abs(v) - h) + wob; p = np.maximum(p, 0.62 * (1 - ss(-1.5, 1.5, d))); p = np.maximum(p, 1 - ss(1, 5, np.abs(d)))
    b = 0.5 + 0.2 * noise(98, 2.2, 2, 200); write('roadmask', np.stack([np.clip(crack, 0, 1), p, b], -1), 88)

def concrete():
    m = noise(101, 2.2, 2, 60); f = noise(102, 1.3, 20, 512); st = noise(103, 1.9, 2, 160, stretch=(1, 0.10)); d, i0, _ = voronoi(104, 5200, 2); r = rng(105).random(5200)[i0]; pore = (1 - ss(0.08, 0.20, d[..., 0] / 14.2)) * (r > 0.8)
    h = 0.62 + 0.05 * m + 0.07 * f - 0.4 * pore; c = mix(rgb('#8b877d'), rgb('#aba698'), ss(-1.5, 1.5, m + 0.5 * f)); c = mix(c, rgb('#5b594f'), ss(0.3, 2.0, st) * 0.55); c = mix(c, rgb('#6a6c50'), ss(0.8, 2.0, noise(106, 1.8, 3, 200)) * 0.4); c = c * (1 + 0.05 * f - 0.45 * pore)[..., None]; save('concrete', c, np.clip(h, 0, 1), 6, 78)

def masonry():
    """Random-rubble granite wall with recessed lime mortar. Tile = 2 m."""
    d, i0, _ = voronoi(111, 46, 9, (0.78, 1.15)); cell = math.sqrt(N * N / 46); e = (d[..., 1] - d[..., 0]) / cell; body = ss(0.045, 0.19, e + 0.012 * noise(112, 1.5, 10, 200)); r = rng(113); g = 0.36 + 0.24 * r.random(46); w = r.random(46)
    tint = np.stack([g * (1 + 0.16 * w), g * (1 + 0.05 * w), g * (1 - 0.10 * w)], -1)[i0]; f = noise(114, 1.7, 6, 512); m = noise(115, 1.9, 3, 80); face = r.random(46)[i0]; ax = (r.random(46) - 0.5)[i0] * (xx % 173) / 173 * 0.0
    h = 0.20 + body * (0.45 + 0.18 * face + 0.11 * f + ax) + (1 - body) * 0.03 * f; c = mix(rgb('#6f6a5e') * (1 + 0.1 * f)[..., None], tint * (1 + 0.20 * f + 0.05 * noise(116, 0.5, 90, 512))[..., None], body); c = c * (0.62 + 0.38 * ss(0.0, 0.10, np.abs(e - 0.075) + 0.02))[..., None]
    mo = ss(0.1, 1.3, m + 0.9 * (1 - body) + 0.3 * noise(117, 1.2, 20, 400) - 0.55); c = mix(c, rgb('#4a5a2a') * (1 + 0.2 * f)[..., None], mo * 0.72); save('masonry', c, np.clip(h, 0, 1), 16, 78)

# ---------------------------------------------------------------- noise and clouds
def noisetex():
    f = lambda a: np.clip(0.5 + a * 0.18, 0, 1); a = f(noise(121, 2.4, 2, 64, 512)); b = f(noise(122, 2.0, 4, 200, 512)); c = f(noise(123, 1.4, 12, 250, 512)); write('noise', np.stack([a, b, c], -1), 92)
def clouds():
    """R billowy cloud density, G fine erosion detail, B high streaky cirrus"""
    b = np.zeros((N, N), np.float32); amp = 1.0; tot = 0
    for i, f in enumerate((3, 6, 12, 24, 48, 96)): b += amp * (1 - np.abs(noise(131 + i, 1.0, f * 0.7, f * 1.6)) * 0.8); tot += amp; amp *= 0.56
    b = b / tot + 0.16 * noise(140, 3.0, 1, 5); b = (b - b.mean()) / b.std(); ci = noise(141, 2.2, 2, 300, stretch=(0.35, 1.6)); w = noise(142, 2.4, 2, 20) * 22
    ci = map_coordinates(ci, [(yy + w) % N, (xx + w * 0.6) % N], order=1, mode='wrap'); write('clouds', np.stack([np.clip(0.5 + 0.2 * b, 0, 1), np.clip(0.5 + 0.19 * noise(143, 1.5, 24, 512), 0, 1), np.clip(0.5 + 0.2 * ci, 0, 1)], -1), 84)

ALL = dict(grass=grass, shola=lambda: grass('shola', 5, ('#8a7f45', '#7b7a3e', '#a08d52', '#6a7036', '#8f8550', '#5d6a33'), '#33301c', 26000, (44, 120), 1.9, 150, 76), litter=litter, soil=soil, laterite=laterite, rock=rock, gravel=gravel, moss=moss,
           asphalt=asphalt, roadmask=roadmask, concrete=concrete, masonry=masonry, noise=noisetex, clouds=clouds)
if __name__ == '__main__':
    for n in sys.argv[1:] or ALL: ALL[n]()
