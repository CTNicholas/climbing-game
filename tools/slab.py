import json
import math
import re
from functools import cache
from random import Random
from types import SimpleNamespace

import numpy as np

import rift
from massif import chip, corners, hull, span
from pillar import grain, relief, root, weather
from seam import lattice, noise, swell

wear = {"glass": (0.24, 0.05, 1.37, -0.83), "book": (0.21, 0.046, 0, 0)}
x_grid, y_grid = rift.x_grid, rift.y_grid
probes = np.array([(0, -0.015, 0.023), (0, -0.044, 0.044), (-0.021, -0.02, 0.022), (0.021, -0.02, 0.022),
                   (-0.021, -0.018, 0), (0.021, -0.018, 0), (0, -0.009, 0.009)])


def ramp(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def kink(t, seed):
    i = np.floor(t).astype(np.int64)
    return lattice(i, seed) * (1 - t + i) + lattice(i + 1, seed) * (t - i)


def soften(z):
    p = np.pad(z, 1, mode="edge")
    p = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    return (p[:, :-2] + 2 * p[:, 1:-1] + p[:, 2:]) / 4


def drift(x, y, z):
    return (0.29 * relief(z + 0.24 * x, y) + 0.059 * grain(z, y),
            0.24 * relief(x, z - 0.42 * y) + 0.057 * grain(x + 0.39 * y, z))


@cache
def scans(formation):
    x, y = x_grid + wear[formation][2], y_grid + wear[formation][3]
    return weather(relief(x + 0.22 * y, y - 0.22 * x)), weather(grain(x, y)), weather(grain(y, x))


def worn(formation):
    broad, fine, *_ = wear[formation]
    chip, grit, _ = scans(formation)
    return broad * chip + fine * grit


def sample(field, x, y):
    u, v = np.clip(100 * x + 300, 0, 599.999), np.clip(100 * y + 250, 0, 899.999)
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    a, b = u - i, v - j
    return (1 - b) * ((1 - a) * field[j, i] + a * field[j, i + 1]) + b * ((1 - a) * field[j + 1, i] + a * field[j + 1, i + 1])


def weathered(formation, x, y, z):
    dx, dy = drift(x, y, z)
    return np.column_stack((x + dx, y + dy, z + sample(worn(formation), x + dx, y + dy)))


def shear(x, y):
    tile = np.fromfile(root / "public" / "stone" / "shear.bin", np.uint8).reshape(384, 384).astype(float)
    u, v = (0.199 * x + 0.096 * y + 0.186) * 384 - 0.5, (0.199 * y - 0.096 * x + 0.507) * 384 - 0.5
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    low, high = (tile[k % 384, i % 384] * (1 - u + i) + tile[k % 384, (i + 1) % 384] * (u - i) for k in (j, j + 1))
    return ((low * (1 - v + j) + high * (v - j)) - 128) * 0.00031


def stations():
    source = (root / "src" / "features" / "rock" / "shelves.ts").read_text()
    table = re.search(r"const stations: Flake\[\] = (\[.*?\n\])", source, re.S)[1]
    return json.loads(re.sub(r",(\s*\])", r"\1", table))


def margins():
    seed, flakes = 17239, []

    def sample():
        nonlocal seed
        seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF
        return seed / 4294967296

    for _ in range(185):
        a, b = 6 * sample() - 3.1, 8.5 * sample() - 2
        grade = (sample() - 0.49) * 0.96
        for _ in range(1 + int(6 * sample())):
            dx = (sample() - 0.5) * 0.61
            scale = sample() ** 2
            flakes.append((
                a + dx, b + dx * grade + (sample() - 0.5) * 0.36, grade + (sample() - 0.5) * 0.34,
                0.026 + scale * 0.09, 0.005 + scale * 0.014, 0.032 + sample() * 0.068,
            ))
    return [f for f in flakes if f[0] < -1.55 or f[0] > 1.6]


def shelves(x, y, chip, crumb):
    z = np.zeros_like(x)
    for a, b, grade, width, rise, skirt in stations() + margins():
        dx = x - a
        cut = b + grade * dx - y + 0.22 * chip + 0.002 * crumb
        near = (abs(dx) <= width) & (cut >= -0.021) & (cut <= skirt)
        dx, cut, crust = dx[near], cut[near], crumb[near]
        t = cut / skirt
        side = abs(dx / width + 0.18 * t + 0.042 * crust)
        end = np.clip((1 - side - 0.29 * np.maximum(0, t - 0.26)) * np.where(dx < 0, 3.1, 5.2), 0, 1)
        face = np.clip(1 - 0.74 * t, 0, 1) * ramp(1, 0.67, t)
        z[near] += rise * (ramp(-0.0079, 0.0065, cut) * face - 0.145 * ramp(0.012, 0, abs(cut + 0.009))) * end * (0.92 + 0.11 * crust)
    return z


def flank(x, y):
    edge = 0.111 * kink(0.76 * y, 4) + 0.036 * kink(3.6 * y, 31)
    crest = np.maximum(0, -x - 2.03 + edge * ramp(-3.55, -2.15, x))
    bevel = np.clip(-x - 1.67 + 0.055 * kink(1.28 * y, 17), 0, 0.86)
    lean = ramp(-1.25, -2.1, x) * (0.073 * noise(1.8 * x, 0.71 * y) - 0.042 * np.clip(y - 1, -3, 5))
    return np.where(x < -1.25, lean - 0.23 * bevel, 0) - crest * (1.01 + 0.16 * ramp(0.6, 5, crest))


def falls(field, x, y):
    side, below, above = probes.T
    return sample(field, x + side, y + below) - sample(field, x + side, y + above)


def bite(fall):
    pads = 0.005 + max(0, fall[6]) + 0.5 * (max(0, fall[4]) + max(0, fall[5]))
    return min(fall[:4] @ (0.56, 0.22, 0.15, 0.15), pads)


def brink(start, end, z=0.17, steep=1.9):
    (a, b), (c, d) = start, end
    length = math.hypot(c - a, d - b)
    return a, b, z, -steep * (d - b) / length, steep * (c - a) / length


def inside(line, x, y):
    order, start = np.full(x.shape, np.inf), 0
    side, along = np.zeros(x.shape), np.zeros(x.shape)
    for (a, b), (c, d) in zip(line, line[1:]):
        size = math.dist((a, b), (c, d))
        u, v = (c - a) / size, (d - b) / size
        t = np.clip((x - a) * u + (y - b) * v, 0, size)
        away = (y - b) * u - (x - a) * v
        gap = np.hypot(x - a - t * u, y - b - t * v)
        rank = gap - 1e-4 * abs(away)
        near = rank < order
        order, along = np.where(near, rank, order), np.where(near, start + t, along)
        side = np.where(near, np.copysign(gap, away), side)
        start += size
    return side, along


def stretch(line, reach):
    line = np.asarray(line, float)
    ends = [a + reach * (a - b) / math.dist(a, b) for a, b in ((line[0], line[1]), (line[-1], line[-2]))]
    return np.vstack((ends[0], line, ends[1]))


def lengths(line):
    return np.concatenate(([0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))))


def inset(line, width):
    run = np.diff(line, axis=0)
    left = np.column_stack((-run[:, 1], run[:, 0])) / np.hypot(*run.T)[:, None]
    a, b = np.vstack((left[:1], left)), np.vstack((left, left[-1:]))
    return line + width * (a + b) / np.maximum(0.5, 1 + np.sum(a * b, axis=1))[:, None]


def shatter(line, run, pick):
    points = [line[0]]
    for a, b in zip(line, line[1:]):
        length, t = math.dist(a, b), 0
        while (t := t + run * pick.uniform(0.45, 1.75)) < length - 0.4 * run:
            points.append(a + (b - a) * t / length)
        points.append(b)
    return np.array(points)


def fracture(spine, jog, pick):
    at = lengths(spine)
    edge, marks = [spine[0]], [0]
    for i in range(1, len(spine) - 1):
        before, after = spine[i] - spine[i - 1], spine[i + 1] - spine[i]
        size, rising = jog * pick.choice((0, 0, 0.35, 0.6, 1, 1.9)), math.copysign(1, before[1] + after[1])
        if not size:
            edge.append(spine[i])
            marks.append(at[i])
            continue
        turn = pick.uniform(-0.6, 0.15) if abs(after[1]) > 1.8 * after[0] else rising * pick.choice((1, 1, 1, -1)) * pick.uniform(0.9, 1.5)
        step = size * np.array([math.cos(turn), math.sin(turn)])
        step[0] = max(0, min(step[0], 0.6 * before[0], 0.6 * after[0]))
        share, gap = pick.uniform(0.2, 0.8), 0.1 * min(math.hypot(*before), math.hypot(*after))
        edge += [spine[i] - share * step, spine[i] + (1 - share) * step]
        marks += [at[i] - gap, at[i] + gap]
    return np.array(edge + [spine[-1]]), np.array(marks + [at[-1]])


def shelter(z):
    dark = np.zeros_like(z)
    for s in (1, 3, 8, 21, 55):
        p = np.pad(z, s, mode="edge")
        around = p[s:-s, 2 * s:] + p[s:-s, :-2 * s] + p[2 * s:, s:-s] + p[:-2 * s, s:-s]
        dark += np.clip((around / 2 - 2 * z) / (0.02 * s), -0.047, 0.86)
    return np.clip(np.exp(-0.79 * dark), 0.06, 1.06)


def weave(rings):
    points = np.stack([np.column_stack((xy, z)) for xy, z, _ in rings], axis=1)
    count, size, _ = points.shape
    ids = np.arange(count * size).reshape(count, size)
    after = np.roll(ids, -1, axis=1)
    a, b, c, d = (k.ravel() for k in (ids[:-1], after[:-1], ids[1:], after[1:]))
    first, last = np.full(size, count * size), np.full(size, count * size + 1)
    faces = np.vstack([np.column_stack(f) for f in ((a, b, d), (a, d, c), (first, after[0], ids[0]), (last, ids[-1], after[-1]))])
    points = np.vstack((points.reshape(-1, 3), points[0].mean(axis=0), points[-1].mean(axis=0)))
    p, q, r = points[faces].transpose(1, 0, 2)
    if np.sum(p * np.cross(q, r)) < 0:
        faces = faces[:, ::-1]
    shade = np.concatenate((np.stack([s for *_, s in rings], axis=1).ravel(), (0.4, 0.4)))
    return {"points": points.round(5).tolist(), "faces": faces.tolist(), "shade": shade.round(4).tolist()}


def join(skin, xyz, shells):
    for shape in shells:
        verts = [skin.verts.new(p) for p in shape["points"]]
        for face in shape["faces"]:
            skin.faces.new([verts[i] for i in face])
    return np.vstack([xyz, *(shape["points"] for shape in shells)])


class Slab:
    def __init__(self, formation, base, crook=0.05):
        x, y = x_grid, y_grid
        chip, grit, cross = scans(formation)
        self.worn = worn(formation)
        self.crumb = noise(32 * x, 28 * y)
        self.texture = 0.13 * shear(x, y) + 0.0014 * self.crumb
        self.u = x + 0.24 * chip + 0.02 * grit + crook * (kink(1.7 * y + 0.4 * x, 61) + 0.45 * kink(5.3 * y - 0.9 * x, 23))
        self.v = y - 0.2 * chip + 0.02 * cross + crook * (kink(1.5 * x - 0.3 * y, 83) + 0.45 * kink(4.9 * x + 0.8 * y, 29))
        self.ground = base(self.u, self.v)
        self.skin, self.added = self.ground.copy(), np.zeros(x.shape)
        self.rock = np.full(x.shape, -9.0)
        self.flank = flank(x, y)
        self.solids, self.rims = {}, {}

    def unwarp(self, points):
        goal = np.array(points, float)
        at = goal.copy()
        for _ in range(20):
            at += goal - np.column_stack((sample(self.u, *at.T), sample(self.v, *at.T)))
        return at

    def add(self, change):
        self.ground, self.skin, self.added = self.ground + change, self.skin + change, self.added + change

    def mass(self, name, *facets, edge, **style):
        body = np.minimum.reduce([z + a * (self.u - x) + b * (self.v - y) for x, y, z, a, b in facets])
        self.sheet(name, body, edge, **style)

    def sheet(self, name, body, line, over=False, reach=0.3, shy=0.025, run=0.27, jog=0.022, thin=0.02, lean=(-0.1, 0.45), pitch=0.02, width=0.085):
        pick = Random(name)
        spine = inset(self.unwarp(shatter(stretch(line, reach), run, pick)), shy)
        for i in range(1, len(spine)):
            spine[i, 0] = max(spine[i, 0], spine[i - 1, 0] + 0.003)
        edge, marks = fracture(spine, jog, pick)
        side, along = inside(stretch(spine, 9), x_grid, y_grid)
        near = abs(side) < 0.15
        side[near] = inside(stretch(edge, 9), x_grid[near], y_grid[near])[0]
        worn = np.clip(0.5 + 0.9 * noise(3.3 * x_grid + 7 * len(self.rims), 3.3 * y_grid), 0, 1)
        body = body - thin * worn * np.clip(1 - side / 0.24, 0, 1) ** 1.5
        rise = np.maximum(0, body) if over else body - self.skin
        end = 9 + lengths(spine)[-1]
        dying = np.clip(1 - side / 0.4, 0, 1) * (1 - ramp(9, 9 + reach, along) * ramp(end, end - reach, along))
        rise = rise - dying * np.maximum(0, rise)
        body = body if over else self.skin + rise
        on = (along > 9) & (along < end)
        slope = np.maximum(0, np.where(on & (rise > 0.012), np.maximum(8, rise / 0.022) * (side - 0.02), 1.9 * (side + 0.01)))
        if over:
            body = self.skin + rise
            self.ground = self.ground + np.minimum(rise, slope)
            self.skin, self.added = (field + np.where(side > 0, rise, 0) for field in (self.skin, self.added))
        else:
            self.ground = np.maximum(self.ground, np.minimum(body, self.ground + slope))
            self.skin = np.maximum(self.skin, np.where(side > 0, body, -9))
        cuts = np.maximum(1, np.ceil(np.hypot(*np.diff(edge, axis=0).T) / pitch)).astype(int)
        t = np.concatenate([i + np.arange(n) / n for i, n in enumerate(cuts)] + [[len(cuts)]])
        steps = np.arange(len(edge))
        at = np.interp(t, steps, marks)
        back = inset(spine, width)
        leans = [pick.uniform(*lean) for _ in cuts]
        nick = np.zeros(len(t))
        for _ in range(round(at[-1] / 0.3)):
            middle, size, reach = pick.uniform(0, at[-1]), pick.uniform(0.004, 0.013), pick.uniform(0.02, 0.05)
            nick = np.maximum(nick, size * np.clip(1.6 - 1.6 * abs(at - middle) / reach, 0, 1))
        self.rims[name] = SimpleNamespace(
            body=body - self.added, cover=on & (side > 0) & (side < 0.05), at=at, nick=nick, seed=len(self.rims),
            edge=np.column_stack([np.interp(t, steps, edge[:, k]) for k in (0, 1)]),
            back=np.column_stack([np.interp(at, lengths(spine), back[:, k]) for k in (0, 1)]),
            lean=np.interp(t, np.ravel([(i + 0.12, i + 0.88) for i in range(len(cuts))]), np.repeat(leans, 2)),
        )

    def trace(self, line, true=False):
        x, y = (x_grid, y_grid) if true else (self.u, self.v)
        far, turn, along, length = np.full_like(x, 99.0), np.zeros_like(x), np.zeros_like(x), 0
        for (a, b), (c, d) in zip(line, line[1:]):
            size = math.dist((a, b), (c, d))
            u, v = (c - a) / size, (d - b) / size
            t = np.clip((x - a) * u + (y - b) * v, 0, size)
            gap = np.hypot(x - a - t * u, y - b - t * v)
            near = gap < far
            turn = np.where(near, ((x - a) * v - (y - b) * u) / np.maximum(gap, 1e-9), turn)
            along, far = np.where(near, length + t, along), np.minimum(far, gap)
            length += size
        return far, turn, along, length

    def fold(self, height, left, right, *line):
        far, turn, *_ = self.trace(line)
        run = self.v + 0.8 * self.u
        width = (left + right + turn * (right - left)) * (1 + 0.45 * kink(2.7 * run + 9 * line[0][0], 71))
        self.add(height * (0.85 + 0.35 * kink(3.4 * run + 9 * line[0][1], 83)) * np.clip(1 - 2 * far / width, 0, 1))

    def scale(self, lift, centre, radius, *line, steep=1.7, true=False):
        u, v = (x_grid, y_grid) if true else (self.u, self.v)
        edges = [brink(a, b, 0, steep) for a, b in zip(line, line[1:])]
        body = np.minimum.reduce([a * (u - x) + b * (v - y) for x, y, _, a, b in edges])
        cap = lift * (1 - ((u - centre[0]) ** 2 + (v - centre[1]) ** 2) / radius ** 2)
        self.add(np.clip(np.minimum(body, cap), 0, lift))

    def flake(self, name, lift, centre, radius, *line, **style):
        cap = lift * (1 - ((self.u - centre[0]) ** 2 + (self.v - centre[1]) ** 2) / radius ** 2)
        self.sheet(name, cap, line, over=True, **{"reach": 0.12, "shy": 0.01, "run": 0.2, "jog": 0.014, "thin": 0.25 * lift} | style)

    def level(self, x, y):
        return float(sample(self.skin + self.flank, x, y))

    def keep(self, name, points, bevel):
        self.solids[name] = {"points": [[round(float(v), 4) for v in p] for p in points], "bevel": bevel}

    def wedge(self, name, front, root=0.26, shift=(0, 0), taper=0.84, bevel=0.004):
        front = np.array([(x, y, self.level(x, y) + lift) for x, y, lift in front])
        heel = taper * front + (1 - taper) * front.mean(axis=0)
        heel[:, :2] += shift
        heel[:, 2] = front[:, 2].min() - root
        points = np.vstack((front, heel))
        a, b = points[:, :2].min(axis=0) - 0.06, points[:, :2].max(axis=0) + 0.06
        left, bottom = np.maximum(0, (100 * a + (300, 250)).astype(int))
        right, above = np.maximum(0, (100 * b + (301, 251)).astype(int))
        area = np.s_[bottom:above, left:right]
        dx, dy = drift(x_grid[area], y_grid[area], (self.ground + self.flank)[area] + 0.03)
        low, high = span(hull(points), x_grid[area] - dx, y_grid[area] - dy)
        self.rock[area] = np.maximum(self.rock[area], np.where(high > low, high - self.flank[area], -9))
        self.keep(name, points, bevel)

    def block(self, name, *facets, back=-0.3, chips=3, size=0.07, bevel=0.006):
        planes = [(np.array([0, 0, -1.0]), -back)]
        for x, y, z, a, b in facets:
            length = math.sqrt(1 + a * a + b * b)
            planes.append((np.array([-a, -b, 1]) / length, (z - a * x - b * y) / length))
        self.keep(name, corners(chip(planes, Random(name), chips, size)), bevel)

    def settle(self, grade=0.18, strict=(), calm=0.15, end=1.76):
        x, y = x_grid, y_grid
        ground, rock = soften(self.ground) + self.worn + self.texture, self.rock + self.worn
        cover = np.full(x.shape, -9.0)
        for rim in self.rims.values():
            rim.top = soften(rim.body + self.added) + self.worn + self.texture
            cover = np.where(rim.cover, np.maximum(cover, rim.top), cover)
        self.start = np.maximum.reduce([ground, rock, cover])
        surface = self.start.copy()
        limit = np.full(x.shape, grade)
        for left, bottom, right, above in strict:
            outside = np.hypot(np.maximum(0, abs(x - (left + right) / 2) - (right - left) / 2),
                               np.maximum(0, abs(y - (bottom + above) / 2) - (above - bottom) / 2))
            limit = np.minimum(limit, calm + (grade - calm) * ramp(0, 0.3, outside))
        limit += 2.4 * np.clip(4 * np.maximum.reduce([x - end, -1.76 - x, -0.55 - y, y - 5]), 0, 1)
        for j in range(1, len(limit)):
            surface[j] = np.maximum(surface[j], surface[j - 1] - 0.01 * limit[j])
        behind = np.clip(1 - (surface - rock) / 0.004, 0, 1)
        proud = behind.copy()
        for k in (1, 2):
            level = np.roll(surface, -k, axis=0) > surface - 0.008
            behind = np.where(level, np.minimum(behind, np.roll(proud, -k, axis=0)), behind)
        self.front = surface
        self.stone = surface - 0.014 * behind + 0.0025 * (proud - behind)
        p = np.pad(surface, 1, mode="edge")
        lowest = np.minimum.reduce([p[1:-1, 2:], p[1:-1, :-2], p[2:, 1:-1], p[:-2, 1:-1]])
        tucked = (cover > np.maximum(ground, rock)) | (rock > ground) & (lowest < surface - 0.03)
        self.stone = np.where(tucked, np.minimum(self.stone, ground + surface - self.start), self.stone)

    def shift(self, change):
        self.front, self.stone = self.front + change, self.stone + change

    def cut(self, depth, width, *line, fade=0.14, true=True):
        far, _, along, length = self.trace(line, true)
        ends = np.clip(np.minimum(along, length - along) / fade, 0, 1)
        if not true:
            ends *= np.clip(0.62 + 0.75 * kink(6.1 * along, 47), 0, 1)
        self.shift(-depth * ends * np.clip(1.5 - 1.5 * far / width, 0, 1))

    def edges(self, holds, reach=0.3):
        lips, lines = [], []
        for i, (x, y, left, right, _, grade) in enumerate(holds):
            pick = Random(f"{x} {y}").uniform
            dx, dy = x_grid - x, y_grid - y
            crook = 0.12 * self.worn + 0.0035 * kink(23 * x_grid + 5 * y, i) + 0.002 * kink(57 * x_grid, i + 7)
            lip = grade * dx + crook - sample(crook, x, y) + 0.002 - dy
            skirt = min([pick(0.7, 1.1) * reach] + [y - v - 0.05 for u, v, *_ in holds if abs(u - x) < 0.16 and y - v > 0.05])
            t = np.clip(lip / skirt, 0, 1)
            side = np.where(dx < 0, -dx / left, dx / right) * (1 + pick(0.5, 1.5) * t) + pick(-0.3, 0.3) * t
            ends = np.clip((1 - side) * np.where(dx < 0, pick(1.2, 3), pick(1.2, 3)), 0, 1) * (1 - 0.35 * np.clip(side, 0, 1))
            lips.append(ends * np.clip(lip / 0.011 + 0.5, 0, 1) * (1 - t) ** 1.15)
            across = np.linspace(-left, right, 13)
            lines.append((across, y + grade * across + sample(crook, x + across, y + grade * across) - sample(crook, x, y) + 0.002))
        rises = np.zeros(len(holds))
        for _ in range(6):
            for i, (x, y, _, _, hold, _) in enumerate(holds):
                across, line = lines[i]
                best = [max(bite(falls(self.front, x + a, b + c)) for c in (-0.012, -0.004, 0.004)) for a, b in zip(across, line)]
                self.shift(-rises[i] * lips[i])
                if hold < 0.016:
                    lips[i] = lips[i] * np.interp(x_grid - x, across, np.clip(hold / np.maximum(best, 1e-4), 0.6, 1))
                rest, lift = falls(self.front, x, y), falls(lips[i], x, y)
                low, high = 0.0, 0.05
                for _ in range(14):
                    rises[i] = (low + high) / 2
                    low, high = (low, rises[i]) if bite(rest + rises[i] * lift) > hold else (rises[i], high)
                self.shift(rises[i] * lips[i])
        weak = [(x, y) for x, y, _, _, hold, _ in holds if hold - bite(falls(self.front, x, y)) > 0.0012]
        if weak:
            raise ValueError(f"These edges are too weak to hold: {weak}")

    def shells(self):
        change, bed, shade = self.front - self.start, self.stone + self.flank, shelter(self.stone + self.flank - 0.056 * y_grid)
        for name, rim in self.rims.items():
            spot, last = np.arange(len(rim.edge)), len(rim.edge) - 1
            run = rim.edge[np.minimum(spot + 4, last)] - rim.edge[np.maximum(spot - 4, 0)]
            out = np.column_stack((run[:, 1], -run[:, 0])) / np.hypot(*run.T)[:, None]
            foot = np.minimum.reduce([sample(bed, *(rim.edge + d * out).T) for d in (0.008, 0.017, 0.027)])
            top = rim.top + self.flank
            drop = sample(top, *rim.edge.T) + sample(change, *(0.8 * rim.edge + 0.2 * rim.back).T) - foot
            shown = np.convolve(drop > 0.002, np.ones(7), "same") > 0
            kept = shown | (spot % 7 == 0) | (spot == last)
            edge, back, out, foot, drop = (v[kept] for v in (rim.edge, rim.back, out, foot, drop))
            far, flat = np.hypot(*(back - edge).T), np.ones(len(edge))
            inland = lambda t: edge + np.reshape(t, (-1, 1)) * (back - edge)
            level = lambda t: sample(top, *inland(t).T) + sample(change, *inland(np.maximum(t, 0.2)).T)
            lift, face = np.minimum(0.0008, drop - 0.012), np.maximum(drop, 0.008)
            nick = np.minimum(rim.nick[kept], 0.35 * face)
            seam = sample(shade, *inland(0.8).T)
            rings = [(inland(t), level(t) + lift - dive, seam) for t, dive in ((1, 0.007), (0.7, 0.0012), (0.43, 0), (0.2, 0))]
            bevel = (0.0024 + 0.55 * nick) / far
            rings.append((inland(bevel), level(bevel) + lift, 1.02 * flat))
            crest = level(0) + lift - np.minimum(0.003 + nick, 0.4 * face)
            rings.append((edge, crest, 0.98 * flat))
            lean = rim.lean[kept] * np.minimum(face, 0.05)
            for k, f in enumerate((0.34, 0.7, 1)):
                rough = np.minimum(0.13 * face, 0.008) * kink(rim.at[kept] / 0.047 + 0.4 * k, 40 * rim.seed + k)
                rings.append((edge + (f * lean + rough)[:, None] * out, crest - f * (crest - foot), (0.95 - 0.34 * f) * flat))
            rings.append((rings[-1][0] - 0.006 * out, np.minimum(foot, crest) - 0.03, 0.4 * flat))
            rings.append((inland(0.85), np.minimum(foot, level(1)) - 0.045, 0.4 * flat))
            self.solids[name] = weave(rings)

    def finish(self):
        self.shells()
        x, y = x_grid, y_grid
        fade = np.clip(np.minimum(3 - abs(x), 4.5 - abs(y - 2)), 0, 1)
        fade = fade ** 2 * (3 - 2 * fade)
        chip = 0.019 * kink(5.6 * x - 1.21 * y, 19) + 0.008 * noise(15 * x, 14 * y) + 0.004 * kink(43 * x, 41)
        u, v = x - 0.195 * y, y + 0.19 * x
        game = swell(x, y) + 0.005 * kink(4.7 * u + 1.83 * v, 37) + self.texture + shelves(x, y, chip, self.crumb)
        self.game = 4000 * (game * fade + self.flank)
        return np.rint(4000 * (self.stone - game + 0.056 * y) * fade).astype("<i2")
