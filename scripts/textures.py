#!/usr/bin/env python3
"""Paint Tidewater's material textures: tileable 256x256 detail maps, packed into two 1024x768 atlases.

    python3 scripts/textures.py            (needs numpy and Pillow)

Writes src/assets/textures/albedo.webp and relief.webp, a 4x3 grid of tiles each, in this order:

    0 ashlar   1 plaster  2 flags    3 setts
    4 planks   5 pantiles 6 grass    7 soil
    8 gravel   9 slates   (two spare)

albedo: colour detail around mid grey. The game multiplies it by each surface's own colour x 2, so one tile
        serves every tint (terracotta and slate roofs, the different plasters).
relief: R, G = tangent-space normal x and y; B = cavity (dark in cracks and joints).

Rows of each tile run along the texture's v axis: on walls that is world up, on roofs up the slope.
Everything here is periodic (FFT noise, wrapped Voronoi, whole numbers of blocks per tile), so tiles repeat
without seams. Swap in painted or generated images of the same layout to restyle the town.
"""
import os
import numpy as np
from PIL import Image

N = 256
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'textures')

yy, xx = np.mgrid[0:N, 0:N].astype(np.float64)
U = xx / N
V = yy / N


def rng(seed):
    return np.random.default_rng(seed)


def noise(seed, beta=1.0, lo=1.0, hi=None, aniso=(1.0, 1.0)):
    """Periodic coloured noise via FFT: amplitude ~ f^-beta between lo and hi cycles per tile. Mean 0, std 1."""
    r = rng(seed)
    F = np.fft.fft2(r.standard_normal((N, N)))
    fx = np.fft.fftfreq(N, 1.0 / N)[None, :] * aniso[0]
    fy = np.fft.fftfreq(N, 1.0 / N)[:, None] * aniso[1]
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1.0
    amp = f ** -beta
    amp[f < lo] = 0.0
    if hi is not None:
        amp *= np.exp(-((f / hi) ** 2))
    amp[0, 0] = 0.0
    n = np.real(np.fft.ifft2(F * amp))
    return (n - n.mean()) / (n.std() + 1e-9)


def blur(a, sigma):
    """Periodic Gaussian blur (sigma in pixels)."""
    fx = np.fft.fftfreq(N)[None, :]
    fy = np.fft.fftfreq(N)[:, None]
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (fx * fx + fy * fy))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def voronoi(points):
    """Wrapped Voronoi: nearest and second-nearest distances (in tile units) and the nearest point's index."""
    px = points[:, 0][None, None, :]
    py = points[:, 1][None, None, :]
    dx = U[:, :, None] - px
    dy = V[:, :, None] - py
    dx -= np.round(dx)
    dy -= np.round(dy)
    d = np.sqrt(dx * dx + dy * dy)
    order = np.argsort(d, axis=2)
    i0 = order[:, :, 0]
    d1 = np.take_along_axis(d, order[:, :, :1], 2)[:, :, 0]
    d2 = np.take_along_axis(d, order[:, :, 1:2], 2)[:, :, 0]
    return d1, d2, i0


def jittered(n, jitter, seed, stagger=False):
    r = rng(seed)
    pts = []
    for j in range(n):
        for i in range(n):
            ox = 0.5 * (j % 2) if stagger else 0.0
            pts.append(((i + 0.5 + ox + (r.random() - 0.5) * jitter) / n, (j + 0.5 + (r.random() - 0.5) * jitter) / n))
    return np.array(pts) % 1.0


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def rgb(*c):
    return np.array(c, dtype=np.float64)[None, None, :]


def finish(albedo, height, strength, cavity_amt=1.0):
    """Normalise albedo to a mean of 0.5 grey in every channel, derive normal and cavity."""
    # Neutral on average, so each surface keeps the colour the game gives it; local variation survives.
    albedo = albedo * (0.5 / albedo.mean(axis=(0, 1), keepdims=True))
    hx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5 * strength
    hy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5 * strength
    n = np.stack([-hx, -hy, np.ones_like(hx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    hn = height / (np.abs(height).max() + 1e-9)
    cav = np.clip(1.0 - np.maximum(blur(hn, 4.0) - hn, 0) * 2.5 * cavity_amt, 0.35, 1.0)
    relief = np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, cav], -1)
    return np.clip(albedo, 0, 1), np.clip(relief, 0, 1)


def blocks(cols, rows, stagger, u=U, v=V):
    """Running-bond layout: block ids and distance (px) to the nearest joint."""
    row = np.floor(v * rows)
    fu = u * cols + (row % 2) * 0.5 * stagger
    col = np.floor(fu) % cols
    lu = fu - np.floor(fu)
    lv = v * rows - row
    bw = N / cols
    bh = N / rows
    dist = np.minimum(np.minimum(lu * bw, (1 - lu) * bw), np.minimum(lv * bh, (1 - lv) * bh))
    return col + row * cols, dist, lu, lv


def per_block(ids, seed, count):
    r = rng(seed).random(count + 1)
    return r[ids.astype(int) % (count + 1)]


# ---------------------------------------------------------------------------------------------------------------
def ashlar():
    """Dressed sandstone: 4 blocks a course, 8 courses, running bond; chipped arrises, lime mortar, streaks."""
    ids, dist, lu, lv = blocks(4, 8, 1)
    chip = noise(11, 1.2, 4, 90) * 0.8 + noise(12, 0.5, 30, 120) * 0.25
    d = dist + chip
    mortar = 1 - smooth(1.4, 3.0, d)
    tone = per_block(ids, 1, 32)
    tone2 = per_block(ids, 2, 32)
    grain = noise(13, 0.6, 20, 128)
    speck = (noise(14, 0.2, 60, 128) > 2.2).astype(float)
    mott = noise(15, 1.4, 2, 40)
    base = rgb(0.52, 0.47, 0.40) * (0.86 + 0.26 * tone[..., None])
    warm = rgb(1.06, 0.98, 0.86)
    cool = rgb(0.93, 0.95, 0.98)
    base = base * np.where(tone2[..., None] > 0.75, warm, np.where(tone2[..., None] < 0.2, cool, 1.0))
    base = base * (1 + 0.035 * grain[..., None] + 0.05 * mott[..., None]) * (1 - 0.12 * speck[..., None])
    # Iron streaks and soot running down the face.
    streak = smooth(0.8, 2.2, noise(16, 1.0, 3, 60, aniso=(1.0, 0.08)))
    base = base * (1 - 0.12 * streak[..., None] * rgb(0.8, 1.0, 1.2))
    # Pale lichen rosettes.
    lich = smooth(1.9, 2.4, noise(17, 1.0, 6, 60)) * (1 - mortar)
    base = base * (1 - lich[..., None]) + rgb(0.66, 0.66, 0.55) * lich[..., None]
    mcol = rgb(0.6, 0.57, 0.52) * (1 + 0.05 * noise(18, 0.5, 30, 128)[..., None])
    alb = base * (1 - mortar[..., None]) + mcol * mortar[..., None]
    # Height: a pillowed face with a bevel at each arris, slightly proud or sunk block to block.
    face = np.sqrt(np.clip(d / 3.5, 0, 1)) * (0.94 + 0.1 * tone2) + 0.012 * grain + 0.025 * mott
    h = face * (1 - mortar) + (0.05 + 0.03 * grain) * mortar
    return finish(alb, h * 4.5, 1.0, 0.5)


def plaster():
    """Lime render: a soft mottle, trowel sweeps, a few hairline cracks and patches where it has spalled."""
    mott = noise(21, 1.6, 1, 30)
    fine = noise(22, 0.4, 30, 128)
    sweep = noise(23, 1.2, 3, 40, aniso=(0.35, 1.0))
    alb = rgb(0.6, 0.57, 0.52) * (1 + 0.07 * mott[..., None] + 0.035 * fine[..., None] + 0.03 * sweep[..., None])
    # Cracks: thin dark lines along the ridges of warped noise.
    w = noise(24, 1.6, 2, 24)
    crack = np.exp(-(np.abs(w) * 22) ** 2) * smooth(0.6, 1.6, noise(25, 1.6, 2, 16))
    alb = alb * (1 - 0.2 * crack[..., None])
    # Spalled patches showing the stone beneath.
    spall = smooth(2.3, 2.5, noise(26, 1.5, 3, 40))
    alb = alb * (1 - spall[..., None]) + rgb(0.5, 0.42, 0.34) * spall[..., None]
    h = 0.3 * mott + 0.03 * fine + 0.12 * sweep - 0.8 * crack - 0.6 * spall
    return finish(alb, h * 0.9, 1.0, 0.6)


def flags():
    """Flagstones, two courses a tile, slabs of uneven lengths; worn smooth, chipped, moss in the joints."""
    row = np.floor(V * 2)
    splits = [(0.0, 0.42), (0.18, 0.71)]
    lu = np.where(row == 0, U, (U - 0.18) % 1.0)
    cut = np.where(row == 0, 0.42, 0.71 - 0.18)
    slab = np.where(lu < cut, 0, 1) + row * 2
    a = np.where(lu < cut, lu / cut, (lu - cut) / (1 - cut))
    wid = np.where(lu < cut, cut, 1 - cut) * N
    lv = V * 2 - row
    dist = np.minimum(np.minimum(a * wid, (1 - a) * wid), np.minimum(lv * N / 2, (1 - lv) * N / 2))
    chip = noise(31, 1.2, 4, 90) * 1.6
    d = dist + chip
    joint = 1 - smooth(1.5, 3.2, d)
    tone = per_block(slab, 3, 8)
    wear = noise(32, 1.5, 2, 40)
    grain = noise(33, 0.6, 20, 128)
    base = rgb(0.52, 0.5, 0.47) * (0.88 + 0.22 * tone[..., None]) * (1 + 0.05 * wear[..., None] + 0.05 * grain[..., None])
    base = base * np.where(tone[..., None] > 0.7, rgb(1.04, 1.0, 0.94), 1.0)
    crack = np.exp(-(np.abs(noise(34, 1.6, 2, 30)) * 18) ** 2) * smooth(1.0, 1.8, noise(35, 1.5, 2, 20))
    base = base * (1 - 0.3 * crack[..., None])
    moss = smooth(-0.3, 0.8, noise(36, 1.0, 4, 60)) * joint
    jcol = rgb(0.36, 0.34, 0.3) * (1 - moss[..., None]) + rgb(0.33, 0.42, 0.2) * moss[..., None]
    alb = base * (1 - joint[..., None]) + jcol * joint[..., None]
    h = np.sqrt(np.clip(d / 5, 0, 1)) + 0.04 * wear + 0.01 * grain - 0.4 * crack
    h = h * (1 - joint) + 0.05 * joint
    return finish(alb, h * 5.0, 1.0)


def setts():
    """Granite setts: a staggered jittered grid of domed stones, set in dark grit with a little moss."""
    pts = jittered(8, 0.35, 41, stagger=True)
    d1, d2, idx = voronoi(pts)
    edge = (d2 - d1) * N
    tone = rng(42).random(len(pts))[idx]
    hue = rng(43).random(len(pts))[idx]
    gap = 1 - smooth(1.2, 3.0, edge + noise(44, 1.0, 8, 100) * 0.9)
    dome = np.sqrt(np.clip(edge / 9.0, 0, 1))
    grain = noise(45, 0.5, 30, 128)
    base = rgb(0.5, 0.5, 0.5) * (0.78 + 0.36 * tone[..., None]) * (1 + 0.08 * grain[..., None])
    base = base * np.where(hue[..., None] > 0.66, rgb(1.07, 0.98, 0.9), np.where(hue[..., None] < 0.3, rgb(0.92, 0.97, 1.05), 1.0))
    # Polished tops catch a little more light.
    base = base * (0.92 + 0.12 * dome[..., None])
    moss = smooth(0.0, 1.0, noise(46, 1.0, 4, 60)) * gap
    gcol = rgb(0.25, 0.23, 0.2) * (1 - moss[..., None]) + rgb(0.3, 0.38, 0.18) * moss[..., None]
    alb = base * (1 - gap[..., None]) + gcol * gap[..., None]
    h = dome * (1 - gap) + 0.015 * grain
    return finish(alb, h * 9.0, 1.0)


def planks():
    """Boards along v, four a tile, butt joints staggered; grain, knots, nail heads, darker gaps."""
    col = np.floor(U * 4)
    lu = U * 4 - col
    r = rng(51)
    offs = r.random(4)
    lv = (V + offs[col.astype(int)]) % 1.0
    seg = np.floor(lv * 2)
    sv = lv * 2 - seg
    board = col * 2 + seg
    dist = np.minimum(np.minimum(lu, 1 - lu) * N / 4, np.minimum(sv, 1 - sv) * N / 2)
    gap = 1 - smooth(0.8, 2.0, dist)
    tone = per_block(board, 52, 8)
    grain = noise(53, 1.0, 2, 128, aniso=(1.0, 0.06))
    fine = noise(54, 0.6, 20, 128, aniso=(1.0, 0.15))
    rings = np.sin((U * 4 * 9 + grain * 1.6 + tone * 7) * np.pi) * 0.5 + 0.5
    base = rgb(0.55, 0.47, 0.38) * (0.82 + 0.3 * tone[..., None]) * (1 + 0.1 * grain[..., None] + 0.05 * fine[..., None])
    base = base * (0.93 + 0.1 * rings[..., None])
    # Knots.
    kp = jittered(3, 0.9, 55)
    kd, _, _ = voronoi(kp)
    knot = np.exp(-(kd * N / 3.5) ** 2)
    base = base * (1 - 0.4 * knot[..., None])
    # Nail heads near each board end.
    nail = np.zeros_like(U)
    for sx in (0.25, 0.75):
        for sy in (0.06, 0.94):
            du = (lu - sx) * N / 4
            dv = (sv - sy) * N / 2
            nail = np.maximum(nail, np.exp(-(du * du + dv * dv) / 1.6))
    base = base * (1 - 0.55 * nail[..., None])
    cup = 1 - (lu - 0.5) ** 2 * 0.6
    alb = base * (1 - gap[..., None]) + rgb(0.16, 0.13, 0.1) * gap[..., None]
    h = (cup + 0.05 * grain + 0.04 * fine) * (1 - gap) - 0.1 * gap - 0.2 * nail
    return finish(alb, h * 4.0, 1.0)


def pantiles():
    """Clay pantiles: 8 across, 8 courses; S-curved profile, each course lapping over the one below."""
    col = np.floor(U * 8)
    lu = U * 8 - col
    course = np.floor(V * 8)
    lv = V * 8 - course
    ids = col + course * 8
    tone = per_block(ids, 61, 64)
    tone2 = per_block(ids, 62, 64)
    # Profile across the tile: a broad roll and a narrow pan.
    prof = 0.5 + 0.5 * np.cos((lu - 0.38) * 2 * np.pi)
    prof = prof ** 0.8
    # The exposed lip at the bottom of each course (lv = 0) stands proud; the top slides under the next course.
    lap = 1 - lv * 0.55
    lip = smooth(0.0, 0.06, lv)
    h = prof * 0.6 + lap * 0.9 * lip + 0.25 * (1 - lip)
    grain = noise(63, 0.6, 20, 128)
    base = rgb(0.52, 0.47, 0.44) * (0.8 + 0.34 * tone[..., None]) * (1 + 0.05 * grain[..., None])
    base = base * np.where(tone2[..., None] > 0.8, rgb(1.1, 0.95, 0.85), np.where(tone2[..., None] < 0.15, rgb(0.85, 0.85, 0.85), 1.0))
    # Darker in the pans where rain runs, lighter on the rolls; shadow under each lip.
    base = base * (0.86 + 0.18 * prof[..., None])
    shadow = smooth(0.75, 1.0, lv)
    base = base * (1 - 0.35 * shadow[..., None])
    # Lichen: yellow and grey rosettes, and moss along the pans.
    lich = smooth(1.7, 2.1, noise(64, 1.0, 8, 80))
    lcol = np.where(noise(65, 1.0, 4, 40)[..., None] > 0, rgb(0.78, 0.72, 0.42), rgb(0.72, 0.72, 0.66))
    base = base * (1 - lich[..., None] * 0.8) + lcol * lich[..., None] * 0.8
    moss = smooth(0.5, 1.4, noise(66, 1.0, 3, 50)) * (1 - prof) * 0.7
    base = base * (1 - moss[..., None]) + rgb(0.32, 0.38, 0.2) * moss[..., None]
    h = h + 0.03 * grain
    return finish(base, h * 6.0, 1.0)


def grass():
    """Short turf: blade strokes, tufts lighter and darker, clover and a few daisies."""
    blades = noise(71, 0.5, 40, 128, aniso=(1.0, 0.25))
    blades2 = noise(72, 0.5, 40, 128, aniso=(0.25, 1.0))
    tuft = noise(73, 1.4, 2, 30)
    b = np.maximum(blades, blades2)
    base = rgb(0.48, 0.52, 0.38) * (1 + 0.12 * b[..., None] + 0.12 * tuft[..., None])
    dry = smooth(0.6, 1.8, noise(74, 1.3, 2, 30))
    base = base * (1 - dry[..., None] * 0.5) + rgb(0.62, 0.58, 0.4) * dry[..., None] * 0.5
    clover = smooth(1.2, 1.8, noise(75, 1.0, 6, 60))
    base = base * (1 - clover[..., None] * 0.6) + rgb(0.36, 0.48, 0.28) * clover[..., None] * 0.6
    pts = rng(76).random((12, 2))
    d1, _, i = voronoi(pts)
    daisy = np.exp(-(d1 * N / 1.1) ** 2)
    yellow = rng(77).random(12)[i] > 0.7
    flower = np.where(yellow[..., None], rgb(0.95, 0.85, 0.35), rgb(0.97, 0.97, 0.94))
    base = base * (1 - daisy[..., None]) + flower * daisy[..., None]
    h = 0.5 * b + 0.3 * tuft + 0.8 * daisy
    return finish(base, h * 1.6, 1.0, 0.5)


def soil():
    """Earth: crumbly loam with pebbles and fine roots."""
    clod = noise(81, 1.3, 3, 80)
    fine = noise(82, 0.4, 40, 128)
    base = rgb(0.52, 0.47, 0.42) * (1 + 0.1 * clod[..., None] + 0.07 * fine[..., None])
    pts = rng(83).random((70, 2))
    d1, d2, i = voronoi(pts)
    size = 2.0 + 3.5 * rng(84).random(70)[i]
    peb = smooth(size, size - 1.5, d1 * N)
    ptone = rng(85).random(70)[i]
    pcol = rgb(0.6, 0.57, 0.53) * (0.8 + 0.4 * ptone[..., None])
    base = base * (1 - peb[..., None]) + pcol * peb[..., None]
    root = np.exp(-(np.abs(noise(86, 1.4, 3, 40)) * 30) ** 2) * smooth(0.4, 1.2, noise(87, 1.5, 2, 20))
    base = base * (1 - 0.3 * root[..., None])
    h = 0.4 * clod + 0.05 * fine + 1.2 * peb * np.sqrt(np.clip(1 - d1 * N / size, 0, 1))
    return finish(base, h * 2.2, 1.0)


def gravel():
    """Grit and small rounded stones, for channel beds and sand."""
    pts = rng(91).random((260, 2))
    d1, d2, i = voronoi(pts)
    edge = (d2 - d1) * N
    tone = rng(92).random(260)[i]
    stone = smooth(0.5, 2.0, edge)
    fine = noise(93, 0.3, 50, 128)
    base = rgb(0.5, 0.49, 0.46) * (0.82 + 0.34 * tone[..., None]) * (1 + 0.05 * fine[..., None])
    base = base * (0.75 + 0.25 * stone[..., None])
    h = np.sqrt(np.clip(edge / 5.0, 0, 1)) * 0.8 + 0.1 * fine
    return finish(base, h * 3.0, 1.0)


def slates():
    """Welsh slates: flat, laid in staggered courses, each slate a slightly different blue-grey, edges lifting."""
    ids, dist, lu, lv = blocks(5, 8, 1)
    tone = per_block(ids, 101, 40)
    tilt = per_block(ids, 102, 40)
    edge = 1 - smooth(0.6, 1.8, np.where(lv < 0.5, dist, 99) + noise(103, 1.0, 8, 100) * 0.4)
    side = 1 - smooth(0.6, 1.6, np.minimum(lu, 1 - lu) * N / 5)
    grain = noise(104, 0.8, 10, 128, aniso=(1.0, 0.4))
    base = rgb(0.5, 0.5, 0.5) * (0.82 + 0.3 * tone[..., None]) * (1 + 0.06 * grain[..., None])
    lich = smooth(2.0, 2.4, noise(105, 1.0, 8, 80))
    base = base * (1 - lich[..., None] * 0.7) + rgb(0.75, 0.73, 0.6) * lich[..., None] * 0.7
    shadow = smooth(0.8, 1.0, lv)
    base = base * (1 - 0.3 * shadow[..., None]) * (1 - 0.35 * side[..., None])
    h = (1 - lv) * 0.6 + 0.15 * tilt * lu - 0.5 * side + 0.02 * grain
    return finish(base, h * 4.0, 1.0)


TILES = [ashlar, plaster, flags, setts, planks, pantiles, grass, soil, gravel, slates]


def to8(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def main():
    os.makedirs(ROOT, exist_ok=True)
    albedo = np.full((N * 3, N * 4, 3), 0.5)
    relief = np.full((N * 3, N * 4, 3), 0.5)
    relief[..., 2] = 1.0
    for k, fn in enumerate(TILES):
        a, r = fn()
        y, x = divmod(k, 4)
        albedo[y * N:(y + 1) * N, x * N:(x + 1) * N] = a
        relief[y * N:(y + 1) * N, x * N:(x + 1) * N] = r
    # Albedo is stored as sRGB-ish (gamma 2.2) so dark detail keeps its precision; the shader linearises it.
    Image.fromarray(to8(albedo ** (1 / 2.2))).save(os.path.join(ROOT, 'albedo.webp'), quality=88, method=6)
    Image.fromarray(to8(relief)).save(os.path.join(ROOT, 'relief.webp'), quality=82, method=6)
    print('wrote', ROOT)


if __name__ == '__main__':
    main()
