"""Packs the painted layers into two grids (colour + alpha, colour + height). Called by textures.mjs."""
import sys, glob, numpy as np
from PIL import Image, ImageFilter
tmp, bark, out, names = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4].split(',')
N = 512
def fill(im):
    """Spread leaf colour into the transparent area so mipmaps stay green at the edges."""
    a = np.asarray(im, float); al = a[..., 3:] / 255; acc = a[..., :3] * al; w = al.copy(); res = acc.copy(); rw = w.copy()
    for r in (2, 4, 8, 16, 32, 64, 128):
        P = Image.fromarray(np.clip(acc, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)); W = Image.fromarray((np.clip(w[..., 0], 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
        p = np.asarray(P, float); q = np.asarray(W, float)[..., None] / 255; miss = np.clip(1 - rw, 0, 1); k = np.clip(q * 6, 0, 1) * miss; res += p / np.maximum(q, .004) * k; rw += k
    return np.clip(res / np.maximum(rw, .01), 0, 255)
def photo(name, tint, sat, rep=1):
    im = Image.open(bark + name + '_color_1k.jpg').convert('RGB').resize((N, N), Image.LANCZOS); a = np.asarray(im, float); ao = np.asarray(Image.open(bark + name + '_ao_1k.jpg').convert('L').resize((N, N)), float)[..., None] / 255
    g = a.mean(-1, keepdims=True); return np.clip((g + (a - g) * sat) * np.array(tint) * (.45 + .55 * ao), 0, 255)
R = (len(names) + 3) // 4; C = np.zeros((R * N, 4 * N, 3), np.uint8); A = np.full((R * N, 4 * N), 255, np.uint8)
for i, n in enumerate(names):
    y, x = i // 4 * N, i % 4 * N
    if n == 'bark': c = photo('oak', (1.5, 1.42, 1.3), .55)
    elif n == 'barkpale': c = photo('willow', (1.25, 1.24, 1.16), .35)
    elif n == 'barkpine': c = photo('oak', (1.75, 1.3, 1.02), .8)
    elif n == 'rock':
        g = np.asarray(Image.open(tmp + '/s07_granite.png').convert('RGB'), float); m = np.asarray(Image.open(tmp + '/s08_moss.png').convert('RGB'), float); h = np.asarray(Image.open(tmp + '/s09_rubble_h.png').resize((N, N)), float) / 255
        b = np.asarray(Image.open(tmp + '/s01_plaster.png').convert('L').filter(ImageFilter.GaussianBlur(9)), float); b = (b - b.min()) / (b.max() - b.min()); k = np.clip((.62 - b) * 6, 0, 1)[..., None] * .8; c = g * (1 - k) + m * k
    else:
        im = Image.open(f'{tmp}/{n}.png').convert('RGBA'); c = fill(im); A[y:y + N, x:x + N] = np.asarray(im)[..., 3]
    C[y:y + N, x:x + N] = c
Image.fromarray(C).save(out + 'foliage.webp', quality=86, method=6); Image.fromarray(A).save(out + 'foliage-alpha.webp', quality=80, method=6)
fs = sorted(f for f in glob.glob(tmp + '/s[0-9][0-9]_*.png') if not f.endswith('_h.png')); R = (len(fs) + 3) // 4; C = np.zeros((R * N, 4 * N, 3), np.uint8); H = np.zeros((R * N, 4 * N), np.uint8)
for i, f in enumerate(fs): y, x = i // 4 * N, i % 4 * N; C[y:y + N, x:x + N] = np.asarray(Image.open(f).convert('RGB')); H[y:y + N, x:x + N] = np.asarray(Image.open(f[:-4] + '_h.png'))
Image.fromarray(C).save(out + 'surface.webp', quality=86, method=6); Image.fromarray(H).save(out + 'surface-height.webp', quality=82, method=6); print('packed', len(names), len(fs))
