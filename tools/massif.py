import itertools
import math
import re
from random import Random

import bmesh
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from pillar import cliff, grain, relief, rock, root, weather
from rift import polyhedron, refine

fine = 300
y_grid, x_grid = np.mgrid[-751:1952, -901:902] / fine


def ramp(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hull(points):
    skin = bmesh.new()
    bmesh.ops.convex_hull(skin, input=[skin.verts.new(p) for p in points])
    skin.normal_update()
    centre = np.mean(points, axis=0)
    planes = []
    for face in skin.faces:
        n = np.array(face.normal)
        d = float(n @ np.array(face.verts[0].co))
        if d < n @ centre:
            n, d = -n, -d
        if not any(n @ m > 0.99995 and abs(d - e) < 0.0005 for m, e in planes):
            planes.append((n, d))
    skin.free()
    return planes


def corners(planes):
    n, d = np.array([p[0] for p in planes]), np.array([p[1] for p in planes])
    sets = np.array(list(itertools.combinations(range(len(n)), 3)))
    solid = abs(np.linalg.det(n[sets])) > 1e-5
    points = np.linalg.solve(n[sets[solid]], d[sets[solid]][..., None])[..., 0]
    found = []
    for p in points[np.all(points @ n.T <= d + 1e-6, axis=1)]:
        near = next((k for k in found if np.linalg.norm(p - k[0]) < 0.006), None)
        if near:
            near.append(p)
        else:
            found.append([p])
    return np.array([np.mean(k, axis=0) for k in found])


def chip(planes, pick, count, size):
    for _ in range(count):
        points = corners(planes)
        low, high = points[:, 2].min(), points[:, 2].max()
        p = pick.choice([q for q in points if q[2] > low + 0.5 * (high - low)])
        meeting = [n for n, d in planes if abs(n @ p - d) < 0.004]
        n = sum(pick.uniform(0.25, 1) * m for m in meeting)
        n = n / np.linalg.norm(n)
        cut = planes + [(n, float(n @ p) - size * pick.uniform(0.35, 1))]
        if n[2] > 0.05 and len(corners(cut)) > 5:
            planes = cut
    return planes


def span(planes, x, y):
    high, low = np.full(x.shape, np.inf), np.full(x.shape, -np.inf)
    for (a, b, c), d in planes:
        rest = d - a * x - b * y
        if c > 1e-4:
            high = np.minimum(high, rest / c)
        elif c < -1e-4:
            low = np.maximum(low, rest / c)
        else:
            high = np.where(rest < 0, -np.inf, high)
    return low, high


def neighbours(z):
    p = np.pad(z, 1, mode="edge")
    return p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]


def bite(z, pads=True):
    z = sum(np.roll(z, (a, b), (0, 1)) for a in (-1, 0, 1) for b in (-1, 0, 1)) / 9
    fall = lambda a, b, c=0: np.roll(z, (a, c), (0, 1)) - np.roll(z, (-b, c), (0, 1))
    slope = 0.56 * fall(5, 7) + 0.22 * fall(13, 13) + 0.15 * (fall(6, 7, 6) + fall(6, 7, -6))
    if not pads:
        return slope
    touch = np.maximum(0, fall(3, 3)) + 0.5 * (np.maximum(0, fall(5, 0, 6)) + np.maximum(0, fall(5, 0, -6)))
    return np.minimum(slope, 0.005 + touch)


def cleave(z, times, keep=0.4):
    sharp = z
    for _ in range(times):
        below, above, left, right = neighbours(sharp)
        soft = below + above + left + right + sharp
        proud = sum(neighbours(soft)) < 4 * soft
        sharp = np.where(proud, np.maximum.reduce([sharp, above, left, right]), np.minimum.reduce([sharp, below, left, right]))
    return keep * z + (1 - keep) * sharp


def drape(z, corner=7, roof=4):
    for right, up in ((1, 0), (0, 1), (1, 1), (1, -1)):
        fall = math.hypot(corner * right, roof * up) / fine
        for k in (32, 16, 8, 4, 2, 1):
            p = np.pad(z, k, mode="edge") - k * fall
            rows, across = np.s_[k + k * up : len(p) - k + k * up], np.s_[k + k * right : len(p[0]) - k + k * right]
            back, left = np.s_[k - k * up : len(p) - k - k * up], np.s_[k - k * right : len(p[0]) - k - k * right]
            z = np.maximum.reduce([z, p[rows, across], p[back, left]])
    return z


def unworn(target):
    found, miss, p = target.copy(), np.full(len(target), np.inf), target.copy()
    for _ in range(80):
        x, y, z = p.T
        wear = np.clip(0.35 + (z - 0.22) * 2, 0.35, 1)
        off = target - np.column_stack((
            x + wear * (0.29 * relief(z + 0.24 * x, y) + 0.059 * grain(z, y)),
            y + wear * (0.24 * relief(x, z - 0.42 * y) + 0.057 * grain(x + 0.39 * y, z)),
            z + 0.32 * relief(x + 0.22 * y, y - 0.22 * x) + 0.061 * grain(x, y),
        ))
        far = np.linalg.norm(off, axis=1)
        found[far < miss], miss = p[far < miss], np.minimum(far, miss)
        p = p + 0.5 * off
    return found


def scatter(x, y):
    mask = np.uint64(0xFFFFFFFF)
    x, y = (np.asarray(v, dtype=np.int64).astype(np.uint64) & mask for v in (x, y))
    k = (x * np.uint64(1597334677) & mask) ^ (y * np.uint64(3812015801) & mask)
    k = (k ^ (k >> np.uint64(15))) * np.uint64(2246822507) & mask
    return (k ^ (k >> np.uint64(13))).astype(float) / 2147483648 - 1


def noise(x, y):
    i, j = np.floor(x), np.floor(y)
    a, b = ramp(0, 1, x - i), ramp(0, 1, y - j)
    low = scatter(i, j) * (1 - a) + scatter(i + 1, j) * a
    high = scatter(i, j + 1) * (1 - a) + scatter(i + 1, j + 1) * a
    return low * (1 - b) + high * b


def kink(t, seed):
    i = np.floor(t)
    return scatter(i, np.full_like(i, seed)) * (1 - t + i) + scatter(i + 1, np.full_like(i, seed)) * (t - i)


def outer_bank(x, y):
    distance = abs(x) - 2.06
    split = x - 0.166 * y + 0.151 * kink(y * 0.92, 41) + 0.048 * noise(3.1 * x, 4.7 * y)
    u = abs(split) - 2.12
    v = y - 0.37 * x + 0.143 * kink(x * 1.79, 7) + 0.066 * noise(3.6 * x, 2.72 * y)
    corner = np.minimum.reduce([0.21 + 0.18 * u, 0.63 - 0.34 * u - 0.07 * v, 1.43 * (1.32 - u) - 0.19 * v, 2.56 - v])
    crown = np.minimum.reduce([0.31 * u + 0.031 * v, 1.26 * (v - 2.49), 1.64 * (1.11 - u) + 0.119 * v, 0.71 - 0.32 * u])
    block = np.minimum.reduce([0.51 - 0.076 * v, 1.18 * (u - 0.92) + 0.071 * v, 0.72 * (2.14 - u), 0.71 * v + 0.74])
    toe = np.minimum.reduce([0.105 + 0.19 * u, 1.07 * (u - 1.77) - 0.071 * v, 1.38 * (2.87 - u), 0.29 * (4.73 - v)])
    damage = 0.109 * noise(x * 2.29, v * 1.2) - 0.064 * abs(noise(split * 6.31, y * 3.1))
    bank = np.maximum.reduce([np.full_like(x, -0.09), corner, crown, block, toe])
    return np.where(distance > 0, ramp(0, 0.75, distance) * ramp(4.1, 2.6, distance) * (bank + damage), 0)


def surroundings(x, y):
    away = np.maximum.reduce([abs(x) - 1.3, abs(y - 2) - 3, np.zeros_like(x)])
    edge = 0.111 * kink(y * 0.76, 4) + 0.036 * kink(y * 3.6, 31)
    crest = np.maximum(0, -x - 2.03 + edge * ramp(-3.55, -2.15, x))
    rib = x - y * 0.041
    z = -crest * (1.01 + 0.16 * ramp(0.6, 5, crest)) - 0.056 * y + 0.023
    z += ramp(1, 12, away) * (0.72 * noise(rib * 0.56, y * 0.115) - 0.49 * abs(noise(0.94 * rib, 0.25 * y)))
    left = ramp(-1.25, -2.1, x) * (0.073 * noise(x * 1.8, y * 0.71) - 0.042 * np.clip(y - 1, -3, 5))
    z += np.where(x < -1.25, left - 0.23 * np.clip(-x - 1.67 + 0.055 * kink(1.28 * y, 17), 0, 0.86), 0)
    u, v = x - 0.195 * y, y + 0.19 * x
    z += 0.029 * noise(1.1 * u, 0.75 * v) - 0.025 * abs(noise(1.4 * u + 0.4 * v, 1.23 * v)) + 0.005 * kink(4.7 * u + 1.83 * v, 37)
    z += (0.039 * noise(1.7 * x + 0.5 * y, 2.3 * v) - 0.018 * abs(noise(3.1 * u, 4.6 * v))) * ramp(4, 0.7, away)
    return z + outer_bank(x, y) * ramp(5, 2, np.maximum(0, abs(y - 2) - 3))


def crystals():
    seed, found = 17239, []

    def sample():
        nonlocal seed
        seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF
        return seed / 4294967296

    for _ in range(185):
        x, y, grade = 6 * sample() - 3.1, 8.5 * sample() - 2, (sample() - 0.49) * 0.96
        for _ in range(1 + int(6 * sample())):
            along, scale = (sample() - 0.5) * 0.61, sample() ** 2
            found.append((
                x + along, y + along * grade + (sample() - 0.5) * 0.36, grade + (sample() - 0.5) * 0.34,
                0.026 + scale * 0.09, 0.005 + scale * 0.014, 0.032 + sample() * 0.068,
            ))
    return found


def shelf_table(face):
    folder = root / "src" / "features" / "rock"
    source = (folder / "shelves.ts").read_text()
    kept = {
        "sundial": lambda i, x, y: x < -1.52 or x > 0.78 or i % 3 == 0,
        "needle": lambda i, x, y: x < -1.52 or x > 0.78 or ((y < 2.71 or y > 3.34) and i % 6 == 0),
        "switchback": lambda i, x, y: x < -1.53 or x > 1.58,
    }[face]
    part = lambda text, start: text[text.index(start):].split("\n]", 1)[0]
    own = part((folder / "switchback.ts").read_text(), "switchbackLips") if face == "switchback" else part(source, f"const {face} = bands(")
    rows = re.findall(r"\[(-?[\d.]+(?:, -?[\d.]+){5})\]", part(source, "const stations") + own)
    return [tuple(map(float, row.split(","))) for row in rows] + [c for i, c in enumerate(crystals()) if kept(i, *c[:2])]


def shelves(face, x, y):
    chip = 0.019 * kink(5.6 * x - 1.21 * y, 19) + 0.008 * noise(15 * x, 14 * y) + 0.004 * kink(43 * x, 41)
    crumb, z = noise(32 * x, 28 * y), np.zeros_like(x)
    for a, b, grade, width, rise, skirt in shelf_table(face):
        cut = b + grade * (x - a) - y + 0.22 * chip + 0.002 * crumb
        near = (abs(x - a) <= width) & (cut >= -0.021) & (cut <= skirt)
        across, below, t, crust = x[near] - a, cut[near], cut[near] / skirt, crumb[near]
        side = abs(across / width + 0.18 * t + 0.042 * crust)
        end = np.clip((1 - side - 0.29 * np.maximum(0, t - 0.26)) * np.where(across < 0, 3.1, 5.2), 0, 1)
        front = np.clip(1 - 0.74 * t, 0, 1) * ramp(1, 0.67, t)
        z[near] += rise * (ramp(-0.0079, 0.0065, below) * front - 0.145 * ramp(0.012, 0, abs(below + 0.009))) * end * (0.92 + 0.11 * crust)
    return z


class Massif:
    def __init__(self, name, ground, crook=0.05):
        self.name, self.seed, x, y = name, sum(map(ord, name)), x_grid, y_grid
        self.chip = weather(relief(x + 0.22 * y, y - 0.22 * x))
        self.grit = weather(grain(x, y))
        self.u = x + crook * (kink(1.7 * y + 0.4 * x, self.seed) + 0.45 * kink(5.3 * y - 0.9 * x, self.seed + 1))
        self.v = y + crook * (kink(1.5 * x - 0.3 * y, self.seed + 2) + 0.45 * kink(4.9 * x + 0.8 * y, self.seed + 3))
        self.mass = ground(self.u, self.v)
        self.bed = self.mass.copy()
        self.rough, self.rest = np.zeros_like(self.bed), np.ones_like(self.bed)
        self.cover = np.full_like(self.bed, np.inf)
        self.solids = {}

    def at(self, x, y):
        return float(self.bed[round(fine * y + 751), round(fine * x + 901)])

    def area(self, left, bottom, right, above):
        rows = slice(max(0, int(fine * bottom + 751)), max(0, int(fine * above + 751)))
        return rows, slice(max(0, int(fine * left + 901)), max(0, int(fine * right + 901)))

    def around(self, points, margin=0.05):
        (left, bottom), (right, above) = np.min(points, axis=0)[:2] - margin, np.max(points, axis=0)[:2] + margin
        return self.area(left, bottom, right, above)

    def block(self, name, front, chips=3, size=0.07, root=-0.3):
        front = np.array(front, float)
        heel = 0.86 * front + 0.14 * front.mean(axis=0)
        heel[:, 2] = root
        planes = chip(hull(np.vstack((front, heel))), Random(f"{self.name}/{name}"), chips, size)
        area = self.around(front)
        low, high = span(planes, self.u[area], self.v[area])
        self.mass[area] = np.where(high > low, np.maximum(self.mass[area], high), self.mass[area])
        self.bed = self.mass.copy()

    def wedge(self, name, front, chips=3, size=0.07, root=-0.45, bevel=0.01):
        front = np.array(front, float)
        front[:, 0] = np.maximum(front[:, 0], -2.42)
        front[:, 2] -= 0.9 * np.maximum(0, -2 - front[:, 0])
        heel = 0.84 * front + 0.16 * front.mean(axis=0)
        heel[:, 2] = root
        planes = chip(hull(np.vstack((front, heel))), Random(f"{self.name}/{name}"), chips, size)
        self.solids[name] = {"points": unworn(corners(planes)).round(4).tolist(), "bevel": bevel}
        area = self.around(front)
        low, high = span([(n, d - 0.02) for n, d in planes], x_grid[area], y_grid[area])
        self.cover[area] = np.where(high > low, np.minimum(self.cover[area], high - 0.03), self.cover[area])

    def notch(self, *points):
        area = self.around(points)
        low, high = span(hull(points), self.u[area], self.v[area])
        self.mass[area] = np.where(high > low, np.minimum(self.mass[area], low), self.mass[area])
        self.bed = self.mass.copy()

    def plate(self, name, outline, ground=None, chips=2, size=0.03):
        ground = ground or self.at
        front = np.array([(x, y, ground(x, y) + lift) for x, y, lift in outline])
        heel = 0.93 * front + 0.07 * front.mean(axis=0)
        heel[:, 2] -= 0.4
        planes = chip(hull(np.vstack((front, heel))), Random(f"{self.name}/{name}"), chips, size)
        area = self.around(front)
        low, high = span(planes, self.u[area] + 0.2 * self.chip[area], self.v[area] - 0.2 * self.chip[area])
        self.bed[area] = np.where(high > low, np.maximum(self.bed[area], high), self.bed[area])

    def quiet(self, left, bottom, right, above, amount=0.2, blend=0.12):
        x, y = x_grid, y_grid
        inside = np.minimum.reduce([x - left, right - x, y - bottom, above - y])
        self.rest *= 1 - (1 - amount) * ramp(-blend, 0, inside)

    def fracture(self, where, scan, scale, depth, angle=0.0, offset=(0.0, 0.0), times=4):
        c, s = scale * math.cos(angle), scale * math.sin(angle)
        depths = cleave(scan(c * x_grid - s * y_grid + offset[0], s * x_grid + c * y_grid + offset[1]), times)
        self.rough += depth * self.rest * where * (depths - np.average(depths, weights=where))

    def calm(self, offset, amount=0.3, share=0.0):
        x, y = x_grid + 0.24 * y_grid + offset[0], y_grid - 0.4 * x_grid + offset[1]
        self.rest *= amount + (1 - amount) * ramp(share - 0.12, share + 0.16, noise(1.5 * x, 1.15 * y) + 0.3 * noise(4.1 * x, 3.3 * y))

    def sample(self, field, x, y):
        j, i = np.rint(fine * np.asarray(y) + 751).astype(int), np.rint(fine * np.asarray(x) + 901).astype(int)
        return np.mean([field[np.clip(j + a, 0, 2702), np.clip(i + b, 0, 1802)] for a in (-3, 0, 3) for b in (-3, 0, 3)], axis=0)

    def gaps(self, points):
        x, y, level = np.array(points, float).T
        return level - self.sample(self.bed, x, y)

    def ease(self, x, y, level, ground, loose, lip, grade, side, most):
        low, high = level - most, np.where(loose == 2, level, level + most)
        order = np.argsort(y)
        for way in (1, -1):
            for n in order[::way]:
                rise, across = way * (y[n] - y), abs(x - x[n])
                near = (rise > 0) & (rise < 0.4) & (across < 0.3) & (abs(ground - ground[n]) < 0.17)
                if not loose[n] or not near.any():
                    continue
                give = grade * rise[near] + side * across[near]
                if way > 0:
                    level[n] = max(level[n], min(high[n], np.max(level[near] - lip[near] - give)))
                else:
                    level[n] = min(level[n], max(low[n], np.min(level[near] + lip[n] + give)))

    def facet(self, holds, path, room, lean, grade=0.12, side=0.8, size=0.09, keep=0.2, most=0.08):
        j, i = np.mgrid[-2 : 11 / size, -2 : 7 / size].astype(int)
        u, v = size * (i + 0.42 * scatter(i, j)) - 3.2, size * (j + 0.42 * scatter(i, j + 911)) - 2.8
        crowded = 0.5 + 0.5 * scatter(i, j + 417) < 0.14 + 0.86 * ramp(-0.3, 0.4, noise(1.7 * u + self.seed, 1.7 * v))
        fixed = [*holds, *path]
        pinned = np.array([*fixed, *room], float)
        u, v = u[crowded], v[crowded]
        far = np.hypot(u[:, None] - pinned[:, 0], v[:, None] - pinned[:, 1]).min(axis=1)
        u, v = u[far > 0.065], v[far > 0.065]
        x, y = np.concatenate((u, pinned[:, 0])), np.concatenate((v, pinned[:, 1]))
        ground = self.sample(self.bed, x, y)
        level = ground + np.clip(self.sample(self.rough, x, y), -0.06, 0.06)
        at, end = len(u), len(u) + len(fixed)
        level[at:end], level[end:] = pinned[: len(fixed), 2], np.minimum(level[end:], pinned[len(fixed):, 2])
        loose, lip = np.ones(len(x), int), np.zeros(len(x))
        loose[at:end], loose[end:], lip[at : at + len(holds)] = 0, 2, 0.022
        self.ease(x, y, level, ground, loose, lip, grade, side, most)
        level -= ground
        c, s = math.cos(lean), math.sin(lean)
        _, _, faces, origin, *_ = delaunay_2d_cdt([Vector((0.6 * (c * a + s * b), c * b - s * a)) for a, b in zip(x, y)], [], [], 0, 1e-5)
        flat = self.rough.copy()
        for face in faces:
            k = [origin[n][0] for n in face]
            (a, a1, a2), (b, b1, b2), (low, right, above) = x[k], y[k], level[k]
            area = self.around(np.column_stack((x[k], y[k])), 0.004)
            along, up, whole = x_grid[area] - a, y_grid[area] - b, (a1 - a) * (b2 - b) - (a2 - a) * (b1 - b)
            s, t = (along * (b2 - b) - up * (a2 - a)) / whole, (up * (a1 - a) - along * (b1 - b)) / whole
            inside = (s > -1e-6) & (t > -1e-6) & (s + t < 1 + 1e-6)
            flat[area] = np.where(inside, low + s * (right - low) + t * (above - low), flat[area])
        grain = keep * np.clip(self.rough - flat, -0.03, 0.03)
        for a, b, _ in fixed:
            area = self.around([(a, b)], 0.09)
            grain[area] *= ramp(0.02, 0.08, np.hypot(x_grid[area] - a, y_grid[area] - b))
        self.bed += flat + grain

    def fit(self, fixed, room, reach=0.13):
        points = np.array([*fixed, *room], float)
        x, y, _ = points.T
        gap = self.gaps(points)
        bump = lambda far: np.clip(1 - far / reach, 0, 1) ** 4 * (4 * far / reach + 1)
        pull = bump(np.hypot(x[:, None] - x, y[:, None] - y)) + 0.004 * np.eye(len(points))
        kept = np.arange(len(points)) < len(fixed)
        held, push = kept.copy(), np.zeros(len(points))
        for _ in range(20):
            push[:] = 0
            push[held] = np.linalg.solve(pull[np.ix_(held, held)], gap[held])
            wrong = np.where(held, ~kept & (push > 0), pull @ push > gap + 0.0005)
            if not wrong.any():
                break
            held = held ^ wrong
        for k in np.flatnonzero(held):
            area = self.around([(x[k], y[k])], reach)
            self.bed[area] += push[k] * bump(np.hypot(x_grid[area] - x[k], y_grid[area] - y[k]))

    def clear(self, holds, rough=0.24, radius=0.055, blend=0.075):
        self.rough += self.rest * (rough * self.chip + 0.03 * self.grit)
        for u, v, _ in holds:
            area = self.around([(u, v)], radius + blend)
            x, y, z = x_grid[area] - u, y_grid[area] - v, self.bed[area]
            far = np.hypot(x, y)
            near = far < radius + 0.6 * blend
            fit = np.column_stack((np.ones(near.sum()), x[near], y[near]))
            level, across, along = np.linalg.lstsq(fit, z[near], rcond=None)[0]
            flat = level + np.clip(across, -0.3, 0.3) * x + np.clip(along, -0.05, 0.35) * y
            keep = ramp(radius, radius + blend, far)
            self.bed[area] = z * keep + flat * (1 - keep)

    def flake(self, outline, root=0.12, chips=2, size=0.05, bevel=0.0035):
        name = f"flake-{len(self.solids)}"
        x, y, lift = np.array(outline, float).T
        front = np.column_stack((x, y, self.sample(self.bed, x, y) + lift))
        heel = 0.88 * front + 0.12 * front.mean(axis=0)
        heel[:, 1:] = np.column_stack((heel[:, 1] + 0.015, front[:, 2] - lift - root))
        skin = bmesh.new()
        polyhedron(skin, corners(chip(hull(np.vstack((front, heel))), Random(f"{self.name}/{name}"), chips, size)), bevel)
        points = refine(skin, 0.05, 0.12)
        skin.normal_update()
        skin.verts.index_update()

        def drift(x, y, z):
            return np.column_stack((
                0.24 * relief(z + 0.24 * x, y) + 0.06 * grain(z, y), 0.2 * relief(x, z - 0.42 * y) + 0.06 * grain(x + 0.39 * y, z),
                0.05 * relief(x + 0.22 * y, y - 0.22 * x) + 0.02 * grain(x, y),
            ))

        points += drift(*points.T) - drift(*front.mean(axis=0)[:, None])
        facing = np.array([v.normal.z for v in skin.verts])
        shade = np.clip(0.72 + 0.3 * facing - 2 * np.maximum(0, front[:, 2].min() - points[:, 2]), 0.35, 1)
        self.solids[name] = {"points": points.round(5).tolist(), "faces": [[v.index for v in f.verts] for f in skin.faces],
                             "shade": shade.round(4).tolist(), "bevel": bevel}
        skin.free()

    def solid(self, name, points, bevel=0.0045, chips=3, size=0.06):
        planes = chip(hull(points), Random(f"{self.name}/{name}"), chips, size)
        self.solids[name] = {"points": corners(planes).round(4).tolist(), "bevel": bevel}

    def sockets(self, holds):
        for name, x, y, angle, start, stop, lift, seam in (("split", -0.853, 1.52, 1.29, -0.11, 0.1, 0.044, 0.013), ("key", 0.39, 1.347, -0.226, -0.09, 0.08, 0.05, 0.005)):
            floor, c, s = self.at(x, y), math.cos(angle), math.sin(angle)
            area = self.around([(x, y)], 0.6)
            u, v, z = x_grid[area] - x, y_grid[area] - y, self.bed[area]
            along, across = c * u + s * v, c * v - s * u
            past = np.maximum(0, np.maximum(start - along, along - stop))
            near, clear = ramp(0.2, 0.07, np.hypot(across, past)), np.ones_like(z)
            for a, b, _ in holds:
                if math.hypot(a - x, b - y) > 0.05:
                    clear = np.minimum(clear, ramp(0.04, 0.1, np.hypot(u + x - a, v + y - b)))
            near = near * clear
            sample = near > 0.2
            fit = np.column_stack((np.ones(sample.sum()), u[sample], v[sample]))
            level, slope, rise = np.linalg.lstsq(fit, z[sample], rcond=None)[0]
            rim = lift * (1 - s * ramp(start + 0.04, start - 0.06, along))
            z = z + near * (floor + rim - 0.06 * abs(across) - 0.08 * past - level - slope * u - rise * v)
            bend = across + 0.014 * kink(7 * along, 5) * ramp(0, 0.06, past)
            z = z - seam * clear * ramp(0.02, 0.006, abs(bend)) * ramp(0.42, 0.1, past)
            mouth = 0.019 - 0.24 * np.maximum(0, np.maximum(start + 0.05 - along, along - stop + 0.05))
            self.bed[area] = z + ramp(0.011, 0, abs(across) - mouth) * ramp(0.1, 0.03, past) * np.minimum(0, floor - z)
            for side, suffix, slip in ((-1, "foot", 0.012), (1, "cap", -0.014)):
                rim = [(start, 0.024), (start + 0.06 + slip, 0.0165), (stop - 0.05 + slip, 0.017), (stop, 0.024),
                       (stop - 0.02, 0.07), (start + 0.03 - slip, 0.075)]
                front = [(x + c * t - s * side * d, y + s * t + c * side * d, floor + lift + 0.004 - 0.42 * (d - 0.017)) for t, d in rim]
                points = unworn(np.array(front + [(a, b, floor - 0.2) for a, b, _ in front]))
                self.solids[f"{name}-{suffix}"] = {"points": points.round(4).tolist(), "bevel": 0.003}

    def spall(self, pick, x, y, free, roof, grade):
        area = self.around([(x, y)], 0.36)
        u, v, z = x_grid[area] - x, y_grid[area] - y, self.bed[area]
        side = np.array([0, -0.04, 0.04])
        low, high = self.sample(self.bed, x + side, y - 0.018 + 0 * side), self.sample(self.bed, x + side, y + pick.uniform(0.03, 0.05) + 0 * side)
        up = 1 if pick.random() < 0.5 and low[0] - high[0] < 0.025 else -1
        level, start = (low, -0.016) if up > 0 else (high, 0.034)
        across = np.clip((level[2] - level[1]) / 0.08, -0.4, 0.4) + pick.uniform(-0.12, 0.12)
        run = up * (v - start - pick.uniform(-0.35, 0.35) * u)
        beyond = np.maximum(u - pick.uniform(0.05, 0.14), -u - pick.uniform(0.05, 0.14)) + pick.uniform(0, 0.45) * run
        plane = level[0] + across * u - up * (grade * pick.uniform(0.85, 1.1) * run + pick.uniform(0.8, 1.7) * np.maximum(0, beyond))
        change = np.where(run > 0, up * (plane - z), 0)
        if change.max() > 0.05:
            return z
        most = np.minimum(0.24 * np.maximum(0, free[area] - 0.045), roof[area] - z if up > 0 else 9)
        return z + up * np.clip(change, 0, np.maximum(0, most))

    def brace(self, holds, above, need=0.0185):
        for x, y, _ in holds:
            area, pick = self.around([(x, y)], 0.21), Random(f"{x} {y}").uniform
            u, v, z = x_grid[area] - x, y_grid[area] - y, self.bed[area]
            at, far = (round(fine * y + 751) - area[0].start, round(fine * x + 901) - area[1].start), np.hypot(u, v)
            z = z - ramp(0.1, 0.055, far) * np.maximum(0, z - z[at] + 0.12 * far)
            down = above + pick(-0.3, 0.3) * u - v
            ends = np.minimum(pick(0.045, 0.065) + u, pick(0.045, 0.065) - u) - pick(0.15, 0.5) * np.maximum(0, down)
            lip = np.clip(ends / 0.045, 0, 1) * np.clip(down / 0.008, 0, 1) * np.clip(1 - down / pick(0.09, 0.14), 0, 1)
            grip = bite(z + shelves(self.name, x_grid[area], y_grid[area]), False)[at]
            self.bed[area] = z + np.clip((need - grip) / bite(lip, False)[at], 0, 0.045) * lip

    def dress(self, holds, path, room, blank=None, limit=0.0145, times=6, tries=9):
        pick, x, y = Random(self.name), x_grid, y_grid
        bare = (abs(x) < 1.76) & (y > 0.05) & (y < 4.75) & np.isinf(self.cover)
        free, roof, limits = np.full_like(x, 9), np.full_like(x, 9), np.full_like(x, limit)
        for u, v, _ in [*holds, *path]:
            area = self.around([(u, v)], 0.5)
            free[area] = np.minimum(free[area], np.hypot(x[area] - u, y[area] - v))
        for u, v, level in room:
            area = self.around([(u, v)], 0.3)
            roof[area] = np.minimum(roof[area], level + 0.3 * np.hypot(x[area] - u, y[area] - v))
        for u, v, _ in holds:
            area = self.around([(u, v)], 0.075)
            bare[area] &= np.hypot(x[area] - u, y[area] - v) > 0.07
        if blank:
            limits[self.area(*blank)] = 0.0075

        def cost(z, area):
            over = (bite(z) > limits[area]) & bare[area]
            over = over[14:14 + (len(z) - 28) // 12 * 12, 14:14 + (len(z[0]) - 28) // 12 * 12]
            return over.reshape(len(over) // 12, 12, -1, 12).any(axis=(1, 3)).sum() + 0.003 * over.sum()

        for _ in range(times):
            over = np.where(bare, bite(self.bed) - limits, 0)[:2700, :1800].reshape(225, 12, 150, 12).swapaxes(1, 2).reshape(225, 150, 144)
            peak, spot = over.max(axis=2), over.argmax(axis=2)
            for j, i in sorted(zip(*np.nonzero(peak > 0)), key=lambda k: -peak[k]):
                a, b = (12 * i + spot[j, i] % 12 - 901) / fine, (12 * j + spot[j, i] // 12 - 751) / fine
                area = self.around([(a, b)], 0.36)
                before, grade = cost(self.bed[area], area), 0.14 if limits[area].min() < limit else 0.2
                after = min((self.spall(pick, a, b, free, roof, grade) for _ in range(tries)), key=lambda z: cost(z, area))
                if cost(after, area) < before:
                    self.bed[area] = after

    def settle(self, hands, feet, path, room, lean=0.2, blank=None, chips=4, **style):
        holds = [*hands, *feet]
        self.bed = drape(self.bed)
        self.facet(holds, path, room, lean, **style)
        self.brace(hands, 0.009)
        self.brace(feet, 0.02)
        self.fit([*holds, *path], room)
        self.dress(holds, path, room, blank, times=chips)
        rim = round(901 - 1.98 * fine)
        self.bed[:, :rim] = np.minimum(self.bed[:, :rim], self.bed[:, rim : rim + 1] - 1.1 * (-1.98 - x_grid[:, :rim]))
        self.bed = np.minimum(self.bed, self.cover)

    def finish(self, holds, tucked=(), edge=0.7, keep=0.055):
        x, y, z = (v.reshape(901, 3, 601, 3).mean(axis=(1, 3)) for v in (x_grid, y_grid, self.bed))
        fade = ramp(0, edge, np.minimum(3 - abs(x), 4.5 - abs(y - 2)))
        far = np.min([np.hypot(x - u, y - v) for u, v, _ in holds], axis=0) + 0.015 * kink(9 * x + 4 * y, 3)
        bumps = shelves(self.name, x, y)
        z = z - ramp(keep, keep + 0.025, far) * bumps
        for a, b, fall in tucked:
            u, v, whole = x - a, y - b, z + bumps
            level = np.average(whole, weights=np.clip(1 - 100 * abs(u), 0, 1) * np.clip(1 - 100 * abs(v), 0, 1))
            z = z - np.maximum(0, whole - level - fall * np.minimum(0, v) + 0.15 * abs(u)) * ramp(0.05, 0.03, np.hypot(u, v))
        return np.rint(4000 * (z - surroundings(x, y)) * fade).astype("<i2")
