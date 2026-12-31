"""Makes the seven sound files the game plays on top of its live synthesis: engines, horns, air brake and squeal.
Everything is computed here from pulses, resonances and noise. No recordings are used.
Run: python3 src/audio/bake/voices.py   (needs numpy, scipy and ffmpeg)"""
import json, pathlib, subprocess, numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt
SR, OUT, PAD = 48000, pathlib.Path(__file__).resolve().parents[3] / 'assets/audio', 0.12
rng = np.random.default_rng(7); info = {}

def band(x, lo, hi, order=2, wrap=True):
    sos = butter(order, [lo / (SR / 2), min(hi / (SR / 2), 0.99)], 'band', output='sos')
    if not wrap: return sosfilt(sos, x)
    n = len(x); return sosfiltfilt(sos, np.tile(x, 3))[n:2 * n]
def ring(modes, sec):
    t = np.arange(int(sec * SR)) / SR; return sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f * t + p) for f, a, d, p in modes)
def loop_add(buf, at, x):
    i = (int(round(at * SR)) + np.arange(len(x))) % len(buf); np.add.at(buf, i, x)

def engine(hz, sec, cylinders, body, knock, drive, breath, spread):
    """one resonant thump for each firing stroke. Cylinders differ a little, and that difference makes the engine's own rhythm"""
    n = int(round(sec * hz / cylinders)) * cylinders; sec = n / hz; buf = np.zeros(int(round(sec * SR))); hits = np.zeros_like(buf)
    level, late = 1 + spread * rng.normal(size=cylinders), 0.02 * spread * rng.normal(size=cylinders) / hz * cylinders; thump = ring(body, 0.22); tick = np.exp(-np.arange(int(0.012 * SR)) / (0.0022 * SR))
    for k in range(n):
        c = k % cylinders; a = level[c] * (1 + 0.05 * rng.normal()); loop_add(buf, k / hz + late[c], thump * a); loop_add(hits, k / hz + late[c], tick * a * rng.normal(size=len(tick)))
    air = np.repeat(rng.normal(size=len(buf)), 1); gate = 0.6 + 0.4 * np.cos(2 * np.pi * hz * np.arange(len(buf)) / SR); x = buf / np.abs(buf).max(); x = np.tanh(drive * x) / np.tanh(drive)
    y = x + knock * band(hits, 1300, 4800) / 1.2 + breath * band(air, 180, 1500) * gate; return y - y.mean(), sec, hz
def reed(hz, cycles, notes, tilt, peaks, beat=0.0):
    """a horn: every harmonic of each reed, shaped by the trumpet's own resonances"""
    n = int(round(cycles / hz * SR)); t = np.arange(n) / SR; base = SR / n; y = np.zeros(n)
    for ratio, gain in notes:
        f0 = round(hz * ratio / base) * base
        for h in range(1, int(11000 / f0)):
            f = f0 * h; a = h ** -tilt * (0.25 + sum(g * np.exp(-((np.log2(f / c)) / w) ** 2) for c, g, w in peaks)); y += gain * a * np.sin(2 * np.pi * f * t + 2.4 * h * h / 9)
    return y * (1 + beat * np.sin(2 * np.pi * base * 3 * t)), n / SR, hz

def save(name, y, rms, sec=None, hz=None):
    y = y * rms / np.sqrt(np.mean(y ** 2)); y = np.tanh(y * 1.1) / 1.1
    if sec: p = int(PAD * SR); y = np.concatenate([y[-p:], y, y[:p]]); info[name] = dict(start=PAD, length=round(sec, 6), hz=hz)
    else: info[name] = {}
    raw = (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes(); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '96k', str(OUT / f'{name}.mp3')], input=raw, check=True)

y, s, h = engine(34, 2.8, 6, [(68, .36, .030, 0), (112, .42, .024, .6), (205, .62, .016, 1.1), (430, .85, .010, .3), (820, 1.25, .0062, 0), (1240, 1.0, .0045, .8), (1900, .6, .003, 0)], .42, 1.3, .14, .16); save('bus_idle', y, .17, s, h)
y, s, h = engine(88, 2.8, 6, [(88, .40, .014, 0), (176, .55, .012, .5), (352, .8, .009, 1.2), (610, 1.0, .007, .2), (980, 1.0, .005, 0), (1600, .7, .0035, .5), (2700, .4, .002, 0)], .30, 1.8, .18, .12); save('bus_pull', y, .20, s, h)
y, s, h = engine(47, 2.4, 1, [(94, 1, .012, 0), (190, .8, .010, .4), (375, .55, .007, 1.0), (720, .55, .0045, .2), (1500, .42, .003, 0), (2600, .22, .002, 0)], .16, 2.2, .10, .0); save('bike_run', y, .17, s, h)
y, s, h = reed(180, 216, [(1, 1), (1.498, .55)], .62, [(620, 1.3, .55), (1500, .9, .45), (3000, .35, .5)], .05); save('horn_air', y, .24, s, h)
y, s, h = reed(470, 240, [(1, 1), (1.19, .5)], .45, [(950, .8, .5), (2600, 1.5, .4), (4300, .6, .4)], .03); save('horn_bike', y, .20, s, h)
# air brake: a thump from the valve, then air rushing out and thinning
t = np.arange(int(1.0 * SR)) / SR; w = rng.normal(size=len(t)); air = band(w, 900, 9000, wrap=False) * np.exp(-t / .21) + .5 * band(w, 2600, 6200, wrap=False) * np.exp(-t / .36); y = air * np.minimum(1, t / .006) + .9 * ring([(74, 1, .03, 0), (150, .5, .02, 0)], 1.0) * .5; save('air_brake', y * np.minimum(1, (1.0 - t) / .15), .11)
# drum brake squeal: two wavering tones that slide down as the wheels stop
t = np.arange(int(.62 * SR)) / SR; f = 1840 * (1 - .10 * (t / .62) ** 2) * (1 + .006 * np.sin(2 * np.pi * 31 * t)); p = 2 * np.pi * np.cumsum(f) / SR; y = (np.sin(p) + .45 * np.sin(2.01 * p + .4) + .2 * np.sin(3 * p) + .12 * band(rng.normal(size=len(t)), 1500, 5000, wrap=False)) * np.minimum(1, t / .05) * np.minimum(1, (.62 - t) / .22) * (.75 + .25 * np.sin(2 * np.pi * 17 * t)); save('squeal', y, .10)
(OUT / 'loops.json').write_text(json.dumps(info, indent=1))
