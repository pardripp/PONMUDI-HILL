"""Tileable building / rock surfaces, 512 px, RGB + height in alpha. Called by textures.mjs.
All noise is filtered in the Fourier domain, so every map wraps without a seam."""
import sys, numpy as np
from PIL import Image

N = 512
rs = np.random.RandomState(7)
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')

def noise(lo, hi, ax=1.0, ay=1.0, p=1.0):
    """Band-limited noise 0..1. ax/ay > 1 stretch the pattern along x / y."""
    f = np.hypot(fx * ax, fy * ay); m = (f >= lo) * (f <= hi) / np.maximum(f, 1) ** p
    v = np.fft.ifft2(np.fft.fft2(rs.randn(N, N)) * m).real; v = (v - v.mean()) / (v.std() + 1e-9)
    return np.clip(v * 0.22 + 0.5, 0, 1)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): t = np.asarray(t)[..., None]; return np.asarray(a) * (1 - t) + np.asarray(b) * t
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
U, V = np.meshgrid((np.arange(N) + .5) / N, (np.arange(N) + .5) / N)  # V runs down the image

def plain():  # paint, cloth, plastic, metal: tinted by vertex colour
    n = noise(20, 200, p=.5); return mix(rgb('#f4f4f2'), rgb('#ffffff'), n), .5 + .15 * (n - .5)
def plaster():  # limewash: rain streaks, damp blotches, hairline cracks
    a, b, st = noise(2, 14, p=1.2), noise(20, 180, p=.6), noise(6, 60, ay=9, p=.8)
    c = mix(rgb('#f6f2ea'), rgb('#ddd7ca'), ss(.4, .9, a)); c = mix(c, rgb('#b9b3a2'), .32 * ss(.58, .95, st)); c = mix(c, rgb('#9a9c84'), .16 * ss(.66, .95, noise(3, 30)))
    cr = np.abs(noise(3, 26, p=1.1) - .5); k = 1 - ss(0, .004, cr); c = mix(c, rgb('#8d8777'), .5 * k); return c * (.96 + .08 * b[..., None]), .6 + .2 * (b - .5) - .25 * k
def bricks(rows, cols, mortar, jitter):
    y = V * rows; r = np.floor(y); x = U * cols + .5 * (r % 2); c = np.floor(x); wob = .05 * (noise(4, 40) - .5)
    du = np.minimum(x - c, 1 - x + c) / cols; dv = np.minimum(y - r, 1 - y + r) / rows; d = np.minimum(du, dv) + wob * jitter
    idx = ((c % cols) * 13 + r * 7).astype(int); tab = rs.rand(997); return ss(mortar, mortar * 2.2, d), tab[idx % 997], tab[(idx * 31 + 5) % 997]
def laterite():  # cut laterite blocks, 5 courses per 1.25 m
    m, t, t2 = bricks(5, 3, .009, .1); pit = noise(18, 70, p=.4); c = mix(rgb('#8f4a2c'), rgb('#b5673b'), t); c = mix(c, rgb('#5e2c1d'), .7 * ss(.6, .78, pit)); c = mix(c, rgb('#c98a4e'), .35 * ss(.62, .85, noise(8, 50))); c = mix(rgb('#8d7d6c'), c, m); c = mix(c, rgb('#4a5236'), .45 * ss(.6, .9, noise(2, 12))); return c, .15 + .6 * m - .3 * ss(.58, .75, pit) + .1 * t2
def tiles():  # Mangalore roof tiles: 4 across x 4 down per 1 m, overlapping downhill (toward image bottom)
    n = 4; x = U * n; y = V * n; r = np.floor(y); c = np.floor(x); u = x - c; v = y - r; tab = rs.rand(997); t = tab[((c % n) * 17 + (r % n) * 5 + 3).astype(int)]; t2 = tab[((c % n) * 29 + (r % n) * 11 + 7).astype(int)]
    prof = .5 + .28 * np.cos((u - .28) * 2 * np.pi) + .2 * np.cos((u - .5) * 4 * np.pi); lap = ss(.0, .1, v); lip = 1 - ss(.9, 1, v)
    h = .25 + .4 * prof + .28 * v * lap; col = mix(rgb('#a4502f'), rgb('#c26a3f'), t); col = mix(col, rgb('#7a3a28'), .8 * ss(.75, 1, t2)); g = noise(4, 60, p=.9); col = mix(col, rgb('#4b3a2c'), .55 * ss(.5, .85, g)); col = mix(col, rgb('#5d6638'), .7 * ss(.62, .85, noise(3, 24)) * ss(.35, .95, 1 - v))
    col = col * (.55 + .45 * lap)[..., None] * (.78 + .3 * prof)[..., None]; edge = ss(0, .05, np.minimum(u, 1 - u)); return col * (.72 + .28 * edge)[..., None], h * edge
def concrete():
    a, b, st = noise(2, 20, p=1.1), noise(30, 220, p=.4), noise(5, 50, ay=10, p=.7); c = mix(rgb('#b3afa5'), rgb('#94918a'), ss(.3, .85, a)); c = mix(c, rgb('#6c6c62'), .4 * ss(.6, .95, st)); c = mix(c, rgb('#707a58'), .25 * ss(.64, .92, noise(3, 20))); pit = ss(.72, .82, noise(40, 90, p=.2)); return c * (.92 + .16 * b[..., None]) * (1 - .3 * pit[..., None]), .6 + .25 * (b - .5) - .3 * pit
def wood():  # five vertical planks
    n = 5; x = U * n; p = np.floor(x); u = x - p; tab = rs.rand(64); t = tab[(p % n).astype(int)]; g = noise(4, 160, ay=14, p=.7); g2 = noise(10, 60, ay=20, p=.4); e = ss(0, .05, np.minimum(u, 1 - u)); c = mix(rgb('#7a5638'), rgb('#96714b'), t); c = mix(c, rgb('#3f2a1b'), .75 * ss(.45, .8, g)); c = mix(c, rgb('#8c8475'), .35 * ss(.5, .9, g2)); return c * (.35 + .65 * e)[..., None], (.5 + .3 * (g - .5)) * e + .2 * t
def sheet():  # corrugated roofing, 12 ridges
    w = .5 + .5 * np.cos(U * 12 * 2 * np.pi); a = noise(2, 30, ay=3); c = mix(rgb('#8f979a'), rgb('#b4babb'), noise(3, 80, p=.7)); c = mix(c, rgb('#8a4c2a'), .85 * ss(.58, .78, a)); c = mix(c, rgb('#5a3423'), .6 * ss(.7, .9, a)); return c * (.7 + .3 * w)[..., None], w
def granite():
    a, b, f = noise(2, 24, p=1.4), noise(30, 240, p=.3), noise(5, 90, ax=.7, ay=2.4, p=1); c = mix(rgb('#6f6e68'), rgb('#98958b'), ss(.3, .75, f)); c = mix(c, rgb('#4b4a45'), .7 * ss(.55, .85, a)); lich = ss(.66, .72, noise(5, 40, p=.9)); c = mix(c, rgb('#b3b59f'), .55 * lich); c = mix(c, rgb('#9a7d55'), .3 * ss(.68, .85, noise(4, 20))); crack = 1 - ss(0, .012, np.abs(noise(2, 16, ay=.6, p=1.3) - .5)); return c * (.86 + .28 * b[..., None]) * (1 - .55 * crack[..., None]), .3 + .5 * f - .35 * crack + .15 * (b - .5)
def moss():
    a, b = noise(10, 60, p=.6), noise(50, 240, p=.2); c = mix(rgb('#34421d'), rgb('#6d7c34'), ss(.3, .75, a)); c = mix(c, rgb('#96a04b'), .5 * ss(.55, .85, b)); return c * (.75 + .5 * b[..., None]), .3 + .4 * a + .4 * (b - .5)
def rubble():  # random rubble masonry: periodic Voronoi stones
    n = 34; g = 6; pts = [((i + .15 + .7 * rs.rand()) / g, (j + .15 + .7 * rs.rand()) / g) for i in range(g) for j in range(g)]; d1 = np.full((N, N), 9.); d2 = d1.copy(); idx = np.zeros((N, N), int); wu = U + .02 * (noise(3, 20) - .5); wv = V + .02 * (noise(3, 20) - .5)
    for k, (px, py) in enumerate(pts):
        dx = np.abs(wu - px); dx = np.minimum(dx, 1 - dx); dy = np.abs(wv - py); dy = np.minimum(dy, 1 - dy); d = np.hypot(dx, dy * 1.25); c = d < d1; d2 = np.where(c, d1, np.minimum(d2, d)); idx = np.where(c, k, idx); d1 = np.where(c, d, d1)
    m = ss(.008, .03, d2 - d1); t = rs.rand(len(pts))[idx]; b = noise(20, 200, p=.5); c = mix(rgb('#6d6a62'), rgb('#a09a8c'), t); c = mix(c, rgb('#8a6a50'), .5 * (rs.rand(len(pts))[idx] > .75)); c = c * (.8 + .4 * b[..., None]); c = mix(rgb('#4f4b42'), c, m); c = mix(c, rgb('#4c5b2a'), .6 * ss(.6, .85, noise(3, 24))); return c, .1 + .6 * m * (.7 + .3 * t) + .15 * (b - .5)
def thatch():  # plaited coconut leaf
    x = U * 16 + V * 16; y = U * 16 - V * 16; a = ((np.floor(x) + np.floor(y)) % 2); s = noise(20, 200, p=.3); e = np.where(a > 0, np.abs(x % 1 - .5), np.abs(y % 1 - .5)); c = mix(rgb('#9b7f50'), rgb('#6f5735'), a * .7 + .3 * s); c = mix(c, rgb('#54513f'), .5 * ss(.55, .85, noise(2, 14))); return c * (1.05 - .8 * e)[..., None], .8 - e
def soil():
    a, b = noise(3, 40), noise(30, 240, p=.3); peb = ss(.7, .76, noise(16, 50, p=.2)); c = mix(rgb('#7d4329'), rgb('#9c5c38'), a); c = mix(c, rgb('#b08a68'), .7 * peb); return c * (.8 + .4 * b[..., None]), .3 + .3 * a + .4 * peb

SURFACES = [plain, plaster, laterite, tiles, concrete, wood, sheet, granite, moss, rubble, thatch, soil]
if __name__ == '__main__':
    out = sys.argv[1]
    for i, f in enumerate(SURFACES):
        c, h = f(); a = np.dstack([np.clip(c, 0, 255), np.clip(h, 0, 1) * 255]).astype(np.uint8); Image.fromarray(a[..., :3]).save(f'{out}/s{i:02d}_{f.__name__}.png'); Image.fromarray(a[..., 3]).save(f'{out}/s{i:02d}_{f.__name__}_h.png')
